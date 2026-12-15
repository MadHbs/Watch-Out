import {
  encryptJson,
  isHttpsRequest,
  parseAppUsers,
  randomToken,
  SessionStore,
  type AuthConfig,
} from "./auth.ts";
import {
  DriveApiError,
  fetchDriveFileMeta,
  listDriveVideos,
  parseDriveFileId,
  proxyDriveVideo,
} from "./drive.ts";
import { authorizeRoomAccess, RoomStore, type Room } from "./rooms.ts";
import { APP_LOGO_PNG, renderAppIconPng, SERVICE_WORKER_JS, WEB_MANIFEST } from "./pwa.ts";
import { renderErrorPage, renderHomePage, renderRoomPage } from "./ui.ts";

export interface AppDeps {
  sessions: SessionStore;
  rooms: RoomStore;
  fetchFn?: typeof fetch;
  videoProxy?: { url: string; secret: string };
}

/** Loads key=value pairs from .env if present without overriding existing env vars. */
export async function loadDotEnv(path = ".env"): Promise<void> {
  try {
    const raw = await Deno.readTextFile(path);
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (Deno.env.get(key) === undefined) Deno.env.set(key, val);
    }
  } catch {
    // .env is optional; real environment variables may already be set.
  }
}

function localVideoUrl(roomId: string, inviteKey: string | null, fileToken?: string | null): string {
  const params = new URLSearchParams();
  if (inviteKey) params.set("key", inviteKey);
  if (fileToken) params.set("ft", fileToken);
  const q = params.toString();
  return `/api/rooms/${encodeURIComponent(roomId)}/video${q ? `?${q}` : ""}`;
}

export function createHandler(deps: AppDeps): (req: Request) => Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  const proxyUrl = deps.videoProxy?.url?.trim().replace(/\/+$/, "");
  const proxySecret = deps.videoProxy?.secret?.trim();
  const videoProxy = proxyUrl && proxySecret ? { url: proxyUrl, secret: proxySecret } : null;

  async function mintWorkerVideoUrl(
    room: Room,
    file: { id: string; mimeType?: string },
    forceRefresh = false,
  ): Promise<string | null> {
    if (!videoProxy) return null;
    const accessToken = await deps.sessions.getValidAccessToken(room.creatorSession, forceRefresh, fetchFn);
    if (!accessToken) return null;
    const ticket = await encryptJson(
      {
        f: file.id,
        m: file.mimeType || "video/mp4",
        a: accessToken,
        ...(room.creatorSession.refreshToken ? { r: room.creatorSession.refreshToken } : {}),
        exp: Date.now() + 1000 * 60 * 60 * 6,
      },
      videoProxy.secret,
    );
    return `${videoProxy.url}/video?token=${encodeURIComponent(`v1.${ticket}`)}`;
  }

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const { pathname } = url;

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
      const googleSession = appUser ? await deps.sessions.getSession(req) : null;
      return new Response(
        renderHomePage({
          configured: deps.sessions.isConfigured() && deps.sessions.isAppAuthConfigured(),
          appUser,
          googleUser: googleSession ? { name: googleSession.name } : null,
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
      if (!appUser) return new Response(null, { status: 302, headers: { location: "/" } });
      return deps.sessions.startOAuth(req);
    }

    if (req.method === "GET" && pathname === "/auth/google/callback") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) return new Response(null, { status: 302, headers: { location: "/" } });
      return await deps.sessions.handleCallback(req, fetchFn);
    }

    if (req.method === "POST" && pathname === "/auth/logout") {
      const clearGoogle = await deps.sessions.deleteSession(req);
      const headers = new Headers({ location: "/" });
      headers.append("set-cookie", clearGoogle);
      headers.append("set-cookie", deps.sessions.clearAppCookie(isHttpsRequest(req)));
      return new Response(null, { status: 302, headers });
    }

    if (req.method === "GET" && pathname === "/api/drive/videos") {
      const appUser = await deps.sessions.getAppUser(req);
      if (!appUser) {
        return Response.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
      }
      const session = await deps.sessions.getSession(req);
      if (!session) {
        return Response.json({ error: "Silakan hubungkan Google Drive terlebih dahulu." }, { status: 401 });
      }
      const q = url.searchParams.get("q") ?? undefined;
      const pageToken = url.searchParams.get("pageToken") ?? undefined;

      let token = await deps.sessions.getValidAccessToken(session, false, fetchFn);
      if (!token) {
        return Response.json({ error: "Sesi Google kedaluwarsa. Silakan login ulang." }, { status: 401 });
      }
      try {
        return Response.json(await listDriveVideos(token, { q, pageToken }, fetchFn));
      } catch (err) {
        if (err instanceof DriveApiError && err.status === 401) {
          token = await deps.sessions.getValidAccessToken(session, true, fetchFn);
          if (token) {
            try {
              return Response.json(await listDriveVideos(token, { q, pageToken }, fetchFn));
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
      const session = await deps.sessions.getSession(req);
      if (!session) {
        return Response.json({ error: "Hubungkan Google Drive terlebih dahulu lewat tombol Pilih Film." }, { status: 401 });
      }
      let body: { driveInput?: string };
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "Payload JSON tidak valid." }, { status: 400 });
      }
      const fileId = parseDriveFileId(body.driveInput ?? "");
      if (!fileId) {
        return Response.json({ error: "Link atau ID file Google Drive tidak valid." }, { status: 400 });
      }

      const token = await deps.sessions.getValidAccessToken(session, false, fetchFn);
      if (!token) {
        return Response.json({ error: "Sesi Google kedaluwarsa. Silakan login ulang." }, { status: 401 });
      }

      try {
        const meta = await fetchDriveFileMeta(fileId, token, fetchFn);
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
      const session = await deps.sessions.getSession(req);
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

      const appUser = await deps.sessions.getAppUser(req);
      const defaultName = appUser ?? (access.isCreator ? room.creatorName : session?.name ?? null);
      const streamUrl = await mintWorkerVideoUrl(room, room.file);
      return new Response(
        renderRoomPage({
          roomId: room.id,
          fileId: room.file.id,
          fileName: room.file.name,
          inviteKey,
          inviteUrl,
          isCreator: access.isCreator,
          hasGoogle: Boolean(appUser && session),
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

      const session = await deps.sessions.getSession(req);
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
        let token = await deps.sessions.getValidAccessToken(room.creatorSession, false, fetchFn);
        if (!token) {
          return Response.json({ error: "Sesi Google pembuat room kedaluwarsa." }, { status: 401 });
        }
        try {
          let meta;
          try {
            meta = await fetchDriveFileMeta(fileId, token, fetchFn);
          } catch (err) {
            if (err instanceof DriveApiError && err.status === 401) {
              token = await deps.sessions.getValidAccessToken(room.creatorSession, true, fetchFn);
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
        if (ft) {
          const verified = await deps.rooms.verifyRoomFileToken(room.id, ft);
          if (!verified) return new Response("Token film tidak valid.", { status: 403 });
          targetFileId = verified;
        }
        return await proxyDriveVideo(
          req,
          targetFileId,
          (force) => deps.sessions.getValidAccessToken(room.creatorSession, force, fetchFn),
          fetchFn,
          room.file.mimeType,
        );
      }
    }

    if (req.method === "GET" && pathname === "/ws") {
      const roomId = url.searchParams.get("roomId") ?? "";
      const key = url.searchParams.get("key");
      const room = await deps.rooms.getRoom(roomId, key);
      if (!room) return new Response("Room tidak ditemukan", { status: 404 });

      const session = await deps.sessions.getSession(req);
      const appUser = await deps.sessions.getAppUser(req);
      const access = authorizeRoomAccess(room, key, session);
      if (!access.allowed) return new Response("Akses ditolak", { status: 403 });

      if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") {
        return new Response("Expected WebSocket upgrade", { status: 426 });
      }

      const { socket, response } = Deno.upgradeWebSocket(req);
      deps.rooms.attachClient(room, socket, {
        isCreator: access.isCreator,
        requestedName: url.searchParams.get("name") || appUser || session?.name,
        reconnect: url.searchParams.get("reconnect") === "1",
      });
      return response;
    }

    return new Response("Not Found", { status: 404 });
  };
}

/** Resolves Upstash/Vercel Redis REST credentials from standard or prefixed env vars. */
export function resolveRedisConfig(
  getEnv: (key: string) => string | undefined = (k) => Deno.env.get(k),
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

if (import.meta.main) {
  const isDenoDeploy = Boolean(Deno.env.get("DENO_DEPLOYMENT_ID"));
  if (!isDenoDeploy) await loadDotEnv();
  const config: AuthConfig = {
    clientId: Deno.env.get("GOOGLE_CLIENT_ID") ?? "",
    clientSecret: Deno.env.get("GOOGLE_CLIENT_SECRET") ?? "",
    redirectUri: Deno.env.get("GOOGLE_REDIRECT_URI") || undefined,
    sessionSecret: Deno.env.get("SESSION_SECRET") || randomToken(32),
    appUsers: parseAppUsers(
      Deno.env.get("APP_USERS"),
      Deno.env.get("APP_USERNAME"),
      Deno.env.get("APP_PASSWORD"),
    ),
  };
  const redisCfg = resolveRedisConfig();
  const port = Number(Deno.env.get("PORT") ?? 8000);
  const videoProxyUrl = Deno.env.get("VIDEO_PROXY_URL")?.trim();
  const videoProxySecret = Deno.env.get("VIDEO_PROXY_SECRET")?.trim() || config.sessionSecret;
  const handler = createHandler({
    sessions: new SessionStore(config),
    rooms: new RoomStore(
      redisCfg,
      fetch,
      config.sessionSecret,
    ),
    videoProxy: videoProxyUrl ? { url: videoProxyUrl, secret: videoProxySecret } : undefined,
  });
  if (isDenoDeploy && !Deno.env.get("PORT")) {
    Deno.serve(handler);
  } else {
    Deno.serve({ port }, handler);
  }
}
