import {
  decryptJson,
  type DriveSource,
  encryptJson,
  isHttpsRequest,
  type AuthConfig,
  SessionStore,
  type UserSession,
} from "./auth.ts";
import {
  DriveApiError,
  type DriveFileMeta,
  fetchDriveFileMeta,
  getDriveSeriesDetail,
  listDriveSeries,
  listDriveVideos,
  parseDriveFileId,
  proxyDriveVideo,
  WORKER_CHUNK_BYTES,
} from "./drive.ts";
import { authorizeRoomAccess, type QueueItem, type Room } from "./rooms.ts";
import { APP_LOGO_PNG, renderAppIconPng, SERVICE_WORKER_JS, WEB_MANIFEST } from "./pwa.ts";
import { lookupTmdbBatch, lookupTmdbTrailer, type MediaKind, type MetadataLookupInput } from "./tmdb.ts";
import { renderErrorPage, renderHomePage, renderRoomPage } from "./ui.ts";

export interface ActiveRoomSummary {
  id: string;
  fileName: string;
  creatorName: string;
  viewerCount: number;
  playing: boolean;
  roomUrl: string;
  createdAt: number;
}

export interface RoomBackend {
  listActiveRooms(): Promise<ActiveRoomSummary[]>;
  createRoom(creatorSession: UserSession, file: DriveFileMeta): Promise<Room>;
  getRoom(id: string, inviteKey?: string | null, opts?: { preferLocal?: boolean }): Promise<Room | undefined>;
  closeRoom(id: string): Promise<void>;
  addToQueue(room: Room, file: DriveFileMeta, addedBy: string): Promise<QueueItem[]>;
  verifyRoomFileToken(roomId: string, token: string): Promise<string | null>;
  attachClient(
    room: Room,
    socket: WebSocket,
    opts: { isCreator: boolean; requestedName?: string | null; reconnect?: boolean },
  ): unknown;
}

export interface AppDeps {
  sessions: SessionStore;
  rooms: RoomBackend;
  fetchFn?: typeof fetch;
  tmdbToken?: string;
  videoProxy?: { url?: string; secret: string };
  maxStreamChunkBytes?: number;
  onSessionTokenUpdated?: (room: Room) => Promise<void> | void;
  upgradeWebSocket?: (
    req: Request,
    room: Room,
    opts: { isCreator: boolean; requestedName?: string | null; reconnect?: boolean },
  ) => Promise<Response> | Response;
}

interface VideoTicketPayload {
  f: string;
  m?: string;
  a: string;
  r?: string;
  sa?: 1;
  exp?: number;
}

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, OPTIONS",
  "access-control-allow-headers": "Range",
  "access-control-expose-headers": "Content-Range, Content-Length, Accept-Ranges",
};

function withCors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

function localVideoUrl(roomId: string, inviteKey: string | null, fileToken?: string | null): string {
  const params = new URLSearchParams();
  if (inviteKey) params.set("key", inviteKey);
  if (fileToken) params.set("ft", fileToken);
  const q = params.toString();
  return `/api/rooms/${encodeURIComponent(roomId)}/video${q ? `?${q}` : ""}`;
}

/** Handles encrypted v1 video ticket streaming directly from edge Workers without touching Durable Objects. */
export async function handleVideoTicketRequest(
  req: Request,
  opts: {
    secret: string;
    authConfig?: Pick<AuthConfig, "clientId" | "clientSecret">;
    getServiceAccountToken?: (forceRefresh?: boolean) => Promise<string | null>;
    fetchFn?: typeof fetch;
    maxChunkBytes?: number;
  },
): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    return withCors(new Response("Method Not Allowed", { status: 405 }));
  }

  const token = new URL(req.url).searchParams.get("token");
  if (!token?.startsWith("v1.") || !opts.secret) {
    return withCors(new Response("Token video tidak valid atau kedaluwarsa", { status: 403 }));
  }

  const ticket = await decryptJson<VideoTicketPayload>(token.slice(3), opts.secret);
  if (!ticket || typeof ticket.f !== "string" || typeof ticket.a !== "string") {
    return withCors(new Response("Token video tidak valid atau kedaluwarsa", { status: 403 }));
  }
  if (typeof ticket.exp === "number" && Date.now() > ticket.exp) {
    return withCors(new Response("Token video kedaluwarsa", { status: 403 }));
  }

  const fetchFn = opts.fetchFn ?? fetch;
  let currentAccess = ticket.a;
  const getToken = async (forceRefresh = false): Promise<string | null> => {
    if (!forceRefresh) return currentAccess;
    if ((ticket.sa === 1 || !ticket.r) && opts.getServiceAccountToken) {
      const saToken = await opts.getServiceAccountToken(true);
      if (!saToken) return null;
      currentAccess = saToken;
      return currentAccess;
    }
    if (!ticket.r || !opts.authConfig?.clientId || !opts.authConfig?.clientSecret) return null;
    const res = await fetchFn("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: opts.authConfig.clientId,
        client_secret: opts.authConfig.clientSecret,
        refresh_token: ticket.r,
        grant_type: "refresh_token",
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    if (!data.access_token) return null;
    currentAccess = data.access_token;
    return currentAccess;
  };

  const proxied = await proxyDriveVideo(
    req,
    ticket.f,
    getToken,
    fetchFn,
    ticket.m,
    opts.maxChunkBytes ?? WORKER_CHUNK_BYTES,
  );
  return withCors(proxied);
}

/** Creates a runtime-agnostic Web Standard HTTP/WS request handler for Watch-Out. */
export function createAppHandler(deps: AppDeps): (req: Request) => Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  const tmdbToken = deps.tmdbToken?.trim() ?? "";
  const proxyUrl = deps.videoProxy?.url?.trim().replace(/\/+$/, "") ?? "";
  const proxySecret = deps.videoProxy?.secret?.trim() ?? "";
  const videoProxy = proxySecret ? { url: proxyUrl, secret: proxySecret } : null;

  async function getCreatorAccessToken(room: Room, forceRefresh = false): Promise<string | null> {
    const prevAccess = room.creatorSession.accessToken;
    const prevExp = room.creatorSession.expiresAt;
    const token = await deps.sessions.getValidAccessToken(room.creatorSession, forceRefresh, fetchFn);
    if (token && (room.creatorSession.accessToken !== prevAccess || room.creatorSession.expiresAt !== prevExp)) {
      await deps.onSessionTokenUpdated?.(room);
    }
    return token;
  }

  async function mintWorkerVideoUrl(
    room: Room,
    file: { id: string; mimeType?: string },
    forceRefresh = false,
  ): Promise<string | null> {
    if (!videoProxy) return null;
    const accessToken = await getCreatorAccessToken(room, forceRefresh);
    if (!accessToken) return null;
    const isServiceAccount =
      room.creatorSession.authMode === "service_account" ||
      (!room.creatorSession.refreshToken && deps.sessions.hasServiceAccount());
    const ticket = await encryptJson(
      {
        f: file.id,
        m: file.mimeType || "video/mp4",
        a: accessToken,
        ...(room.creatorSession.refreshToken ? { r: room.creatorSession.refreshToken } : {}),
        ...(isServiceAccount ? { sa: 1 as const } : {}),
        exp: Date.now() + 1000 * 60 * 60 * 6,
      },
      videoProxy.secret,
    );
    const base = videoProxy.url ? `${videoProxy.url}/video` : "/video";
    return `${base}?token=${encodeURIComponent(`v1.${ticket}`)}`;
  }

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const { pathname } = url;

    if (req.method === "GET" && pathname === "/health") {
      return Response.json({ ok: true, service: "watch-out" }, { headers: CORS_HEADERS });
    }

    if (pathname === "/video" && videoProxy) {
      return await handleVideoTicketRequest(req, {
        secret: videoProxy.secret,
        authConfig: deps.sessions.getOAuthCredentials(),
        getServiceAccountToken: deps.sessions.hasServiceAccount()
          ? (force) => deps.sessions.getServiceAccountToken(force, fetchFn)
          : undefined,
        fetchFn,
        maxChunkBytes: deps.maxStreamChunkBytes ?? WORKER_CHUNK_BYTES,
      });
    }

    if (req.method === "GET" && pathname === "/manifest.webmanifest") {
      return new Response(WEB_MANIFEST, {
        headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600" },
      });
    }

    if (req.method === "GET" && pathname === "/sw.js") {
      return new Response(SERVICE_WORKER_JS, {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-cache" },
      });
    }

    if (req.method === "GET" && pathname === "/logo.png") {
      return new Response(APP_LOGO_PNG as BodyInit, {
        headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
      });
    }

    if (req.method === "GET" && (pathname === "/icon-192.png" || pathname === "/apple-touch-icon.png")) {
      const png = await renderAppIconPng(192);
      return new Response(png as BodyInit, {
        headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
      });
    }

    if (req.method === "GET" && pathname === "/icon-512.png") {
      const png = await renderAppIconPng(512);
      return new Response(png as BodyInit, {
        headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
      });
    }

    if (req.method === "GET" && pathname === "/") {
      const appUser = await deps.sessions.getAppUser(req);
      const hasAdminDrive = deps.sessions.hasServiceAccount();
      const hasOAuth = deps.sessions.hasOAuth();
      const personalSession = appUser ? await deps.sessions.getSession(req) : null;
      const requestedSource = url.searchParams.get("source");
      let activeSource: DriveSource = deps.sessions.resolveDriveSource(req, requestedSource);
      if (activeSource === "personal" && hasAdminDrive && !personalSession) {
        activeSource = "admin";
      }
      return new Response(
        renderHomePage({
          configured: deps.sessions.isConfigured() && deps.sessions.isAppAuthConfigured(),
          appUser,
          googleUser: activeSource === "admin" && hasAdminDrive
            ? { name: deps.sessions.getDriveLabel() }
            : (personalSession ? { name: personalSession.name } : null),
          sharedDriveMode: hasAdminDrive,
          driveLabel: hasAdminDrive ? deps.sessions.getDriveLabel() : undefined,
          activeSource,
          personalGoogleUser: personalSession ? { name: personalSession.name } : null,
          canUsePersonalOAuth: hasOAuth,
          tmdbEnabled: Boolean(tmdbToken),
        }),
        { headers: { "content-type": "text/html; charset=utf-8" } },
      );
    }

    if (req.method === "POST" && pathname === "/auth/login") {
      if (!deps.sessions.isAppAuthConfigured()) {
        return Response.json({ error: "APP_USERS belum dikonfigurasi." }, { status: 500 });
      }
      let body: { username?: string; password?: string };
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "Payload tidak valid." }, { status: 400 });
      }
      const username = typeof body.username === "string" ? body.username.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const verifiedUser = deps.sessions.verifyAppCredentials(username, password);
      if (!verifiedUser) {
        return Response.json({ error: "Username atau password salah." }, { status: 401 });
      }
      const cookie = await deps.sessions.createAppCookie(verifiedUser, isHttpsRequest(req));
      return Response.json({ ok: true }, { headers: { "set-cookie": cookie } });
    }

    if (req.method === "GET" && pathname === "/auth/google") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser || !deps.sessions.hasOAuth()) {
        return new Response(null, { status: 302, headers: { location: "/" } });
      }
      return deps.sessions.startOAuth(req);
    }

    if (req.method === "GET" && pathname === "/auth/google/callback") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser || !deps.sessions.hasOAuth()) {
        return new Response(null, { status: 302, headers: { location: "/" } });
      }
      return await deps.sessions.handleCallback(req, fetchFn);
    }

    if (req.method === "POST" && pathname === "/auth/logout") {
      const clearGoogle = await deps.sessions.deleteSession(req);
      const secure = isHttpsRequest(req);
      const headers = new Headers({ location: "/" });
      headers.append("set-cookie", clearGoogle);
      headers.append("set-cookie", deps.sessions.clearAppCookie(secure));
      headers.append("set-cookie", deps.sessions.clearDriveSourceCookie(secure));
      return new Response(null, { status: 302, headers });
    }

    if (req.method === "POST" && pathname === "/api/drive/source") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      let body: { source?: string };
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "Payload tidak valid." }, { status: 400 });
      }
      const nextSource = body.source === "admin" || body.source === "personal" ? body.source : null;
      if (!nextSource) {
        return Response.json({ error: "Source tidak valid." }, { status: 400 });
      }
      if (nextSource === "admin" && !deps.sessions.hasServiceAccount()) {
        return Response.json({ error: "Katalog Admin belum dikonfigurasi." }, { status: 400 });
      }
      if (nextSource === "personal") {
        const personalSession = await deps.sessions.getSession(req);
        if (!personalSession) {
          return Response.json({ error: "Google Drive pribadi belum terhubung." }, { status: 401 });
        }
      }
      return Response.json(
        { ok: true, source: nextSource },
        {
          headers: {
            "set-cookie": deps.sessions.createDriveSourceCookie(nextSource, isHttpsRequest(req)),
          },
        },
      );
    }

    if (req.method === "GET" && pathname === "/api/drive/videos") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      const source = deps.sessions.resolveDriveSource(req, url.searchParams.get("source"));
      const session = await deps.sessions.resolveDriveSession(req, appUser, source);
      if (!session) {
        return Response.json({ error: "Silakan hubungkan Google Drive terlebih dahulu." }, { status: 401 });
      }
      const q = url.searchParams.get("q") ?? undefined;
      const pageToken = url.searchParams.get("pageToken") ?? undefined;
      const moviesOnly = url.searchParams.get("scope") === "movies";
      const sort = url.searchParams.get("sort") === "created" ? "created" : "modified";
      const rawLimit = Number(url.searchParams.get("limit"));
      const pageSize = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 24) : undefined;
      const folderId = source === "admin" ? deps.sessions.getDriveFolderId() : undefined;

      let token = await deps.sessions.getValidAccessToken(session, false, fetchFn);
      if (!token) {
        const isAdminSource = source === "admin" && deps.sessions.hasServiceAccount();
        const msg = isAdminSource
          ? "Gagal terhubung ke Google Drive admin. Periksa konfigurasi Service Account."
          : "Sesi Google kedaluwarsa. Silakan login ulang.";
        return Response.json({ error: msg }, { status: isAdminSource ? 502 : 401 });
      }
      const includeTotal = !pageToken && pageSize === undefined;
      try {
        return Response.json(
          await listDriveVideos(token, { q, pageToken, folderId, includeTotal, moviesOnly, sort, pageSize }, fetchFn),
        );
      } catch (err) {
        if (err instanceof DriveApiError && err.status === 401) {
          token = await deps.sessions.getValidAccessToken(session, true, fetchFn);
          if (token) {
            try {
              return Response.json(
                await listDriveVideos(token, { q, pageToken, folderId, includeTotal, moviesOnly, sort, pageSize }, fetchFn),
              );
            } catch (retryErr) {
              const msg = retryErr instanceof Error ? retryErr.message : "Gagal memuat Drive.";
              return Response.json({ error: msg }, { status: 400 });
            }
          }
        }
        const message = err instanceof Error ? err.message : "Gagal memuat daftar video Drive.";
        return Response.json({ error: message }, { status: 400 });
      }
    }

    if (req.method === "GET" && pathname === "/api/drive/series") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      const source = deps.sessions.resolveDriveSource(req, url.searchParams.get("source"));
      const session = await deps.sessions.resolveDriveSession(req, appUser, source);
      if (!session) {
        return Response.json({ error: "Silakan hubungkan Google Drive terlebih dahulu." }, { status: 401 });
      }
      const folderId = source === "admin" ? deps.sessions.getDriveFolderId() : undefined;
      let token = await deps.sessions.getValidAccessToken(session, false, fetchFn);
      if (!token) {
        const isAdminSource = source === "admin" && deps.sessions.hasServiceAccount();
        const msg = isAdminSource
          ? "Gagal terhubung ke Google Drive admin. Periksa konfigurasi Service Account."
          : "Sesi Google kedaluwarsa. Silakan login ulang.";
        return Response.json({ error: msg }, { status: isAdminSource ? 502 : 401 });
      }
      try {
        return Response.json({ series: await listDriveSeries(token, { folderId }, fetchFn) });
      } catch (err) {
        if (err instanceof DriveApiError && err.status === 401) {
          token = await deps.sessions.getValidAccessToken(session, true, fetchFn);
          if (token) {
            try {
              return Response.json({ series: await listDriveSeries(token, { folderId }, fetchFn) });
            } catch (retryErr) {
              const msg = retryErr instanceof Error ? retryErr.message : "Gagal memuat series.";
              return Response.json({ error: msg }, { status: 400 });
            }
          }
        }
        const message = err instanceof Error ? err.message : "Gagal memuat daftar series.";
        return Response.json({ error: message }, { status: 400 });
      }
    }

    const seriesDetailMatch = pathname.match(/^\/api\/drive\/series\/([a-zA-Z0-9_-]{10,120})$/);
    if (req.method === "GET" && seriesDetailMatch) {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      const source = deps.sessions.resolveDriveSource(req, url.searchParams.get("source"));
      const session = await deps.sessions.resolveDriveSession(req, appUser, source);
      if (!session) {
        return Response.json({ error: "Silakan hubungkan Google Drive terlebih dahulu." }, { status: 401 });
      }
      const seriesId = seriesDetailMatch[1];
      const rawSeasonId = url.searchParams.get("seasonId") ?? undefined;
      const seasonId = rawSeasonId ? (parseDriveFileId(rawSeasonId) ?? undefined) : undefined;
      let token = await deps.sessions.getValidAccessToken(session, false, fetchFn);
      if (!token) {
        const isAdminSource = source === "admin" && deps.sessions.hasServiceAccount();
        const msg = isAdminSource
          ? "Gagal terhubung ke Google Drive admin. Periksa konfigurasi Service Account."
          : "Sesi Google kedaluwarsa. Silakan login ulang.";
        return Response.json({ error: msg }, { status: isAdminSource ? 502 : 401 });
      }
      try {
        return Response.json(await getDriveSeriesDetail(token, seriesId, { seasonId }, fetchFn));
      } catch (err) {
        if (err instanceof DriveApiError && err.status === 401) {
          token = await deps.sessions.getValidAccessToken(session, true, fetchFn);
          if (token) {
            try {
              return Response.json(await getDriveSeriesDetail(token, seriesId, { seasonId }, fetchFn));
            } catch (retryErr) {
              const msg = retryErr instanceof Error ? retryErr.message : "Gagal memuat season & episode.";
              return Response.json({ error: msg }, { status: 400 });
            }
          }
        }
        const message = err instanceof Error ? err.message : "Gagal memuat daftar episode series.";
        return Response.json({ error: message }, { status: 400 });
      }
    }

    if (req.method === "POST" && pathname === "/api/metadata/lookup") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      if (!tmdbToken) {
        return Response.json({ metadata: {} });
      }
      let body: { items?: MetadataLookupInput[] };
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "Payload tidak valid." }, { status: 400 });
      }
      const items = Array.isArray(body.items) ? body.items : [];
      const metadata = await lookupTmdbBatch(items, tmdbToken, fetchFn);
      return Response.json(
        { metadata },
        { headers: { "cache-control": "private, max-age=3600" } },
      );
    }

    if (req.method === "GET" && pathname === "/api/metadata/trailer") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      if (!tmdbToken) {
        return Response.json({ trailer: null });
      }
      const rawId = Number(url.searchParams.get("tmdbId"));
      if (!Number.isInteger(rawId) || rawId <= 0) {
        return Response.json({ error: "ID TMDB tidak valid." }, { status: 400 });
      }
      const kind: MediaKind = url.searchParams.get("kind") === "tv" ? "tv" : "movie";
      const trailer = await lookupTmdbTrailer(rawId, kind, tmdbToken, fetchFn);
      return Response.json(
        { trailer },
        { headers: { "cache-control": "private, max-age=3600" } },
      );
    }

    if (req.method === "GET" && pathname === "/api/rooms") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      return Response.json({ rooms: await deps.rooms.listActiveRooms() });
    }

    if (req.method === "POST" && pathname === "/api/rooms") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      let body: { driveInput?: string; source?: string };
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "Payload JSON tidak valid." }, { status: 400 });
      }
      const source = deps.sessions.resolveDriveSource(req, body.source);
      const session = await deps.sessions.resolveDriveSession(req, appUser, source);
      if (!session) {
        return Response.json({ error: "Hubungkan Google Drive terlebih dahulu lewat tombol Pilih Film." }, { status: 401 });
      }
      const fileId = parseDriveFileId(body.driveInput ?? "");
      if (!fileId) {
        return Response.json({ error: "Link atau ID file Google Drive tidak valid." }, { status: 400 });
      }

      let token = await deps.sessions.getValidAccessToken(session, false, fetchFn);
      if (!token) {
        const isAdminSource = source === "admin" && deps.sessions.hasServiceAccount();
        const msg = isAdminSource
          ? "Gagal terhubung ke Google Drive admin. Periksa konfigurasi Service Account."
          : "Sesi Google kedaluwarsa. Silakan login ulang.";
        return Response.json({ error: msg }, { status: isAdminSource ? 502 : 401 });
      }

      try {
        let meta;
        try {
          meta = await fetchDriveFileMeta(fileId, token, fetchFn);
        } catch (err) {
          if (err instanceof DriveApiError && err.status === 401) {
            token = await deps.sessions.getValidAccessToken(session, true, fetchFn);
            if (!token) throw err;
            meta = await fetchDriveFileMeta(fileId, token, fetchFn);
          } else {
            throw err;
          }
        }
        const room = await deps.rooms.createRoom(session, meta);
        const roomUrl = `/r/${room.id}?key=${encodeURIComponent(room.inviteSecret)}`;
        return Response.json({ roomId: room.id, roomUrl }, { status: 201 });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Gagal memeriksa file Google Drive.";
        return Response.json({ error: message }, { status: 400 });
      }
    }

    const roomMatch = pathname.match(/^\/r\/([a-zA-Z0-9_-]+)$/);
    if (req.method === "GET" && roomMatch) {
      const key = url.searchParams.get("key");
      const room = await deps.rooms.getRoom(roomMatch[1], key);
      if (!room) {
        return renderErrorPage("Room Tidak Ditemukan", "Room ini sudah ditutup atau link tidak valid.", 404);
      }
      const appUser = await deps.sessions.getAppUser(req);
      const session = await deps.sessions.resolveSessionForRoom(req, room.creatorSession.authMode, appUser);
      const access = authorizeRoomAccess(room, key, session);
      if (!access.allowed) {
        return renderErrorPage(
          "Room Privat",
          "Anda memerlukan link undangan yang valid dari pembuat room untuk masuk.",
          403,
        );
      }
      const inviteKey = access.isCreator || key ? room.inviteSecret : null;
      const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
      const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
      const inviteUrl = inviteKey
        ? `${proto}://${host}/r/${room.id}?key=${encodeURIComponent(room.inviteSecret)}`
        : null;

      const defaultName = appUser ?? (access.isCreator ? room.creatorName : session?.name ?? null);
      const streamUrl = await mintWorkerVideoUrl(room, room.file);
      const activeDriveSession = appUser ? await deps.sessions.resolveDriveSession(req, appUser) : null;
      return new Response(
        renderRoomPage({
          roomId: room.id,
          fileId: room.file.id,
          fileName: room.file.name,
          inviteKey,
          inviteUrl,
          isCreator: access.isCreator,
          hasGoogle: Boolean(appUser && activeDriveSession),
          sharedDriveMode: deps.sessions.hasServiceAccount() && deps.sessions.resolveDriveSource(req) === "admin",
          driveLabel: deps.sessions.hasServiceAccount() ? deps.sessions.getDriveLabel() : undefined,
          defaultName,
          streamUrl,
          useVideoProxy: Boolean(videoProxy),
        }),
        { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } },
      );
    }

    const apiRoomMatch = pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)(?:\/(video|queue|stream-url))?$/);
    if (apiRoomMatch) {
      const [, roomId, sub] = apiRoomMatch;
      const key = url.searchParams.get("key");
      const room = await deps.rooms.getRoom(roomId, key, {
        preferLocal: req.method === "GET" && (sub === "video" || sub === "stream-url"),
      });
      if (!room) return new Response("Room tidak ditemukan", { status: 404 });

      const session = await deps.sessions.resolveSessionForRoom(req, room.creatorSession.authMode);
      if (req.method === "DELETE" && !sub) {
        if (!session || session.userId !== room.creatorId) {
          return new Response("Hanya pembuat room yang dapat menutup room.", { status: 403 });
        }
        await deps.rooms.closeRoom(room.id);
        return Response.json({ ok: true });
      }

      if (req.method === "POST" && sub === "queue") {
        const access = authorizeRoomAccess(room, key, session);
        if (!access.allowed) {
          return Response.json({ error: "Akses ditolak: room privat." }, { status: 403 });
        }
        let body: { driveInput?: string; actorName?: string };
        try {
          body = await req.json();
        } catch {
          return Response.json({ error: "Payload JSON tidak valid." }, { status: 400 });
        }
        const fileId = parseDriveFileId(body.driveInput ?? "");
        if (!fileId) {
          return Response.json({ error: "Link atau ID file Google Drive tidak valid." }, { status: 400 });
        }
        let token = await getCreatorAccessToken(room, false);
        if (!token) {
          return Response.json({ error: "Sesi Google pembuat room kedaluwarsa." }, { status: 401 });
        }
        try {
          let meta;
          try {
            meta = await fetchDriveFileMeta(fileId, token, fetchFn);
          } catch (err) {
            if (err instanceof DriveApiError && err.status === 401) {
              token = await getCreatorAccessToken(room, true);
              if (!token) throw err;
              meta = await fetchDriveFileMeta(fileId, token, fetchFn);
            } else {
              throw err;
            }
          }
          const addedBy = typeof body.actorName === "string" && body.actorName.trim()
            ? body.actorName.trim().slice(0, 24)
            : (access.isCreator ? room.creatorName : "Penonton");
          const queue = await deps.rooms.addToQueue(room, meta, addedBy);
          return Response.json({ queue }, { status: 201 });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Gagal menambahkan film ke antrean.";
          return Response.json({ error: message }, { status: 400 });
        }
      }

      if (req.method === "GET" && sub === "stream-url") {
        const access = authorizeRoomAccess(room, key, session);
        if (!access.allowed) {
          return Response.json({ error: "Akses ditolak: room privat." }, { status: 403 });
        }
        const ft = url.searchParams.get("ft");
        let targetFile: { id: string; mimeType?: string } = room.file;
        if (ft) {
          const verified = await deps.rooms.verifyRoomFileToken(room.id, ft);
          if (!verified) {
            return Response.json({ error: "Token film tidak valid." }, { status: 403 });
          }
          if (verified !== room.file.id) {
            const queued = room.queue.find((q) => q.id === verified);
            targetFile = queued ?? { id: verified, mimeType: "video/mp4" };
          }
        }
        if (!videoProxy) {
          const inviteKey = access.isCreator || key ? room.inviteSecret : null;
          return Response.json(
            { url: localVideoUrl(room.id, inviteKey, ft), proxied: false },
            { headers: { "cache-control": "private, no-store" } },
          );
        }
        const refresh = url.searchParams.get("refresh") === "1";
        const proxiedUrl = await mintWorkerVideoUrl(room, targetFile, refresh);
        if (!proxiedUrl) {
          return Response.json({ error: "Sesi Google pembuat room kedaluwarsa." }, { status: 401 });
        }
        return Response.json(
          { url: proxiedUrl, proxied: true },
          { headers: { "cache-control": "private, no-store" } },
        );
      }

      if (req.method === "GET" && sub === "video") {
        const access = authorizeRoomAccess(room, key, session);
        if (!access.allowed) {
          return new Response("Akses ditolak: room privat.", { status: 403 });
        }
        const ft = url.searchParams.get("ft");
        let targetFileId = room.file.id;
        let targetMime = room.file.mimeType;
        if (ft) {
          const verified = await deps.rooms.verifyRoomFileToken(room.id, ft);
          if (!verified) return new Response("Token film tidak valid.", { status: 403 });
          targetFileId = verified;
          if (verified !== room.file.id) {
            targetMime = room.queue.find((q) => q.id === verified)?.mimeType ?? "video/mp4";
          }
        }
        return await proxyDriveVideo(
          req,
          targetFileId,
          (force) => getCreatorAccessToken(room, force),
          fetchFn,
          targetMime,
          deps.maxStreamChunkBytes,
        );
      }
    }

    if (req.method === "GET" && pathname === "/ws") {
      const roomId = url.searchParams.get("roomId") ?? "";
      const key = url.searchParams.get("key");
      const room = await deps.rooms.getRoom(roomId, key);
      if (!room) return new Response("Room tidak ditemukan", { status: 404 });

      const appUser = await deps.sessions.getAppUser(req);
      const session = await deps.sessions.resolveSessionForRoom(req, room.creatorSession.authMode, appUser);
      const access = authorizeRoomAccess(room, key, session);
      if (!access.allowed) return new Response("Akses ditolak", { status: 403 });

      if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") {
        return new Response("Expected WebSocket upgrade", { status: 426 });
      }

      if (!deps.upgradeWebSocket) {
        return new Response("WebSocket upgrade adapter tidak tersedia.", { status: 501 });
      }

      return await deps.upgradeWebSocket(req, room, {
        isCreator: access.isCreator,
        requestedName: url.searchParams.get("name") || appUser || session?.name,
        reconnect: url.searchParams.get("reconnect") === "1",
      });
    }

    return new Response("Not Found", { status: 404 });
  };
}

/** Resolves Upstash/Vercel Redis REST credentials from standard or prefixed env vars. */
export function resolveRedisConfig(
  getEnv: (key: string) => string | undefined,
): { url: string; token: string } | undefined {
  const pairs: Array<[string, string]> = [
    ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
    ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
    ["UPSTASH_KV_REST_API_URL", "UPSTASH_KV_REST_API_TOKEN"],
    ["STORAGE_KV_REST_API_URL", "STORAGE_KV_REST_API_TOKEN"],
  ];
  for (const [urlKey, tokenKey] of pairs) {
    const url = getEnv(urlKey)?.trim();
    const token = getEnv(tokenKey)?.trim();
    if (url && token) return { url, token };
  }
  return undefined;
}
