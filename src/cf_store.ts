import { type ActiveRoomSummary, createAppHandler, type RoomBackend } from "./app.ts";
import {
  type AuthConfig,
  parseAppUsers,
  parseServiceAccountConfig,
  randomToken,
  SessionStore,
  type UserSession,
} from "./auth.ts";
import { type DriveFileMeta, proxyDriveVideo, WORKER_CHUNK_BYTES } from "./drive.ts";
import {
  addRoomQueueItem,
  authorizeRoomAccess,
  buildRoomInitPayload,
  type ChatMessage,
  handleRoomMessage,
  type PlaybackState,
  pushRoomSystemMessage,
  type QueueItem,
  type Room,
  type RoomClientRef,
  type RoomViewer,
  sanitizeName,
  signRoomFileId,
  verifyRoomFileTokenWithSecret,
} from "./rooms.ts";

const ROOM_TTL_MS = 86_400_000;

export interface SqlCursorLike {
  toArray(): Array<Record<string, unknown>>;
}

export interface SqlStorageLike {
  exec(query: string, ...bindings: unknown[]): SqlCursorLike;
}

export interface CfWebSocketLike extends WebSocket {
  serializeAttachment?: (value: unknown) => void;
  deserializeAttachment?: () => unknown;
}

export interface CfDoStub {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface CfDoNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): CfDoStub;
}

export interface CfWorkerEnv {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string;
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?: string;
  GOOGLE_DRIVE_FOLDER_ID?: string;
  GOOGLE_DRIVE_LABEL?: string;
  TMDB_API_KEY?: string;
  TMDB_ACCESS_TOKEN?: string;
  SESSION_SECRET?: string;
  APP_USERS?: string;
  APP_USERNAME?: string;
  APP_PASSWORD?: string;
  VIDEO_PROXY_URL?: string;
  VIDEO_PROXY_SECRET?: string;
  WATCH_ROOM: CfDoNamespace;
  ROOM_DIRECTORY: CfDoNamespace;
}

interface PersistedRoomSnapshot {
  id: string;
  inviteSecret: string;
  creatorId: string;
  creatorName: string;
  creatorSession: Omit<UserSession, "refreshPromise">;
  file: DriveFileMeta;
  activeFileToken?: string;
  queue: QueueItem[];
  playback: PlaybackState;
  messages: ChatMessage[];
  createdAt: number;
  lastActivityAt: number;
  hasActivity: boolean;
  guestSeq: number;
}

interface SocketMeta {
  clientId: string;
  name: string;
  isCreator: boolean;
}

function buildAuthConfig(env: CfWorkerEnv): AuthConfig {
  return {
    clientId: env.GOOGLE_CLIENT_ID ?? "",
    clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
    redirectUri: env.GOOGLE_REDIRECT_URI || undefined,
    sessionSecret: env.SESSION_SECRET?.trim() ?? "",
    serviceAccount: parseServiceAccountConfig({
      json: env.GOOGLE_SERVICE_ACCOUNT_JSON,
      clientEmail: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      privateKey: env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,
      folderId: env.GOOGLE_DRIVE_FOLDER_ID,
      label: env.GOOGLE_DRIVE_LABEL,
    }),
    appUsers: parseAppUsers(env.APP_USERS, env.APP_USERNAME, env.APP_PASSWORD),
  };
}

function buildVideoProxyConfig(env: CfWorkerEnv, sessionSecret: string): { url?: string; secret: string } | undefined {
  const url = env.VIDEO_PROXY_URL?.trim();
  const secret = env.VIDEO_PROXY_SECRET?.trim() || sessionSecret;
  return secret ? { url: url || undefined, secret } : undefined;
}

function readSocketMeta(ws: CfWebSocketLike): SocketMeta | null {
  try {
    const raw = ws.deserializeAttachment?.();
    if (!raw || typeof raw !== "object") return null;
    const rec = raw as Record<string, unknown>;
    if (typeof rec.clientId !== "string" || typeof rec.name !== "string") return null;
    return {
      clientId: rec.clientId,
      name: rec.name,
      isCreator: Boolean(rec.isCreator),
    };
  } catch {
    return null;
  }
}

function safeSend(ws: WebSocket, payload: unknown): void {
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore sockets closing concurrently during edge hibernation/disconnect.
  }
}

function toRoomObject(snap: PersistedRoomSnapshot): Room {
  return {
    id: snap.id,
    inviteSecret: snap.inviteSecret,
    creatorId: snap.creatorId,
    creatorName: snap.creatorName,
    creatorSession: { ...snap.creatorSession },
    file: snap.file,
    activeFileToken: snap.activeFileToken,
    queue: snap.queue ?? [],
    playback: snap.playback,
    messages: snap.messages ?? [],
    clients: new Map(),
    createdAt: snap.createdAt,
    lastActivityAt: snap.lastActivityAt,
    hasActivity: Boolean(snap.hasActivity),
    guestSeq: snap.guestSeq ?? 0,
  };
}

function toSnapshot(room: Room): PersistedRoomSnapshot {
  return {
    id: room.id,
    inviteSecret: room.inviteSecret,
    creatorId: room.creatorId,
    creatorName: room.creatorName,
    creatorSession: {
      sid: room.creatorSession.sid,
      userId: room.creatorSession.userId,
      name: room.creatorSession.name,
      accessToken: room.creatorSession.accessToken,
      refreshToken: room.creatorSession.refreshToken,
      expiresAt: room.creatorSession.expiresAt,
      authMode: room.creatorSession.authMode,
    },
    file: room.file,
    activeFileToken: room.activeFileToken,
    queue: room.queue,
    playback: room.playback,
    messages: room.messages,
    createdAt: room.createdAt,
    lastActivityAt: room.lastActivityAt,
    hasActivity: Boolean(room.hasActivity),
    guestSeq: room.guestSeq ?? 0,
  };
}

/** SQLite-backed global index of active public-listed room cards for logged-in home views. */
export class RoomDirectoryCore {
  private initialized = false;

  constructor(private sql: SqlStorageLike) {}

  private ensureSchema(): void {
    if (this.initialized) return;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS active_rooms (
        id TEXT PRIMARY KEY,
        file_name TEXT NOT NULL,
        creator_name TEXT NOT NULL,
        invite_secret TEXT NOT NULL,
        viewer_count INTEGER NOT NULL DEFAULT 0,
        playing INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        last_activity_at INTEGER NOT NULL
      )
    `);
    this.initialized = true;
  }

  async fetch(req: Request): Promise<Response> {
    this.ensureSchema();
    const url = new URL(req.url);

    if (req.method === "GET" && url.pathname === "/_internal/rooms") {
      const cutoff = Date.now() - ROOM_TTL_MS;
      this.sql.exec("DELETE FROM active_rooms WHERE last_activity_at < ?", cutoff);
      const rows = this.sql.exec(
        "SELECT id, file_name, creator_name, invite_secret, viewer_count, playing, created_at FROM active_rooms ORDER BY created_at DESC LIMIT 100",
      ).toArray();
      const rooms: ActiveRoomSummary[] = rows.map((row) => ({
        id: String(row.id),
        fileName: String(row.file_name),
        creatorName: String(row.creator_name),
        viewerCount: Number(row.viewer_count ?? 0),
        playing: Boolean(row.playing),
        roomUrl: `/r/${String(row.id)}?key=${encodeURIComponent(String(row.invite_secret))}`,
        createdAt: Number(row.created_at ?? 0),
      }));
      return Response.json({ rooms });
    }

    if (req.method === "POST" && url.pathname === "/_internal/rooms") {
      const body = (await req.json()) as {
        id: string;
        fileName: string;
        creatorName: string;
        inviteSecret: string;
        viewerCount: number;
        playing: boolean;
        createdAt: number;
        lastActivityAt: number;
      };
      this.sql.exec(
        `INSERT INTO active_rooms (id, file_name, creator_name, invite_secret, viewer_count, playing, created_at, last_activity_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           file_name = excluded.file_name,
           creator_name = excluded.creator_name,
           invite_secret = excluded.invite_secret,
           viewer_count = excluded.viewer_count,
           playing = excluded.playing,
           last_activity_at = excluded.last_activity_at`,
        body.id,
        body.fileName,
        body.creatorName,
        body.inviteSecret,
        body.viewerCount,
        body.playing ? 1 : 0,
        body.createdAt,
        body.lastActivityAt,
      );
      return Response.json({ ok: true });
    }

    const delMatch = url.pathname.match(/^\/_internal\/rooms\/([a-zA-Z0-9_-]+)$/);
    if (req.method === "DELETE" && delMatch) {
      this.sql.exec("DELETE FROM active_rooms WHERE id = ?", delMatch[1]);
      return Response.json({ ok: true });
    }

    return new Response("Not Found", { status: 404 });
  }
}

export interface WatchRoomDeps {
  sql: SqlStorageLike;
  env: CfWorkerEnv;
  acceptWebSocket: (ws: CfWebSocketLike) => void;
  getWebSockets: () => CfWebSocketLike[];
  makeWebSocketPair: () => [CfWebSocketLike, CfWebSocketLike];
  createUpgradeResponse: (clientSocket: CfWebSocketLike) => Response;
  waitUntil?: (p: Promise<unknown>) => void;
  fetchFn?: typeof fetch;
}

/** Per-room Durable Object core backed by SQLite state + Cloudflare WebSocket Hibernation. */
export class WatchRoomCore {
  private schemaReady = false;
  private roomCache: Room | null = null;
  private closingClientIds = new Set<string>();
  private appHandler: (req: Request) => Promise<Response>;

  constructor(private deps: WatchRoomDeps) {
    const authConfig = buildAuthConfig(deps.env);
    const sessions = new SessionStore(authConfig);
    const secret = authConfig.sessionSecret;
    const videoProxy = buildVideoProxyConfig(deps.env, secret);

    const backend: RoomBackend = {
      listActiveRooms: () => Promise.resolve([]),
      createRoom: () => Promise.reject(new Error("Unsupported inside room DO")),
      getRoom: (id) => Promise.resolve(this.loadRoomIfMatch(id)),
      closeRoom: async (id) => {
        const room = this.loadRoomIfMatch(id);
        if (!room) return;
        await this.closeAndDeleteRoom(room.id);
      },
      addToQueue: async (room, file, addedBy) => {
        const queue = await addRoomQueueItem(room, file, addedBy, secret);
        this.broadcastAll({ type: "queue", queue });
        this.saveRoom(room);
        return queue;
      },
      verifyRoomFileToken: (roomId, token) => verifyRoomFileTokenWithSecret(roomId, token, secret),
      attachClient: () => {
        throw new Error("Use upgradeWebSocket inside DO");
      },
    };

    this.appHandler = createAppHandler({
      sessions,
      rooms: backend,
      fetchFn: deps.fetchFn,
      videoProxy,
      maxStreamChunkBytes: WORKER_CHUNK_BYTES,
      onSessionTokenUpdated: (room) => {
        this.saveRoom(room);
      },
      upgradeWebSocket: (req, room, opts) => this.handleWsUpgrade(req, room, opts),
    });
  }

  private ensureSchema(): void {
    if (this.schemaReady) return;
    this.deps.sql.exec("CREATE TABLE IF NOT EXISTS room_state (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    this.schemaReady = true;
  }

  private loadRoom(): Room | undefined {
    if (this.roomCache) {
      if (Date.now() - this.roomCache.lastActivityAt <= ROOM_TTL_MS) return this.roomCache;
      void this.closeAndDeleteRoom(this.roomCache.id);
      return undefined;
    }
    this.ensureSchema();
    const rows = this.deps.sql.exec("SELECT v FROM room_state WHERE k = ?", "snap").toArray();
    const raw = rows[0]?.v;
    if (typeof raw !== "string") return undefined;
    try {
      const snap = JSON.parse(raw) as PersistedRoomSnapshot;
      if (Date.now() - snap.lastActivityAt > ROOM_TTL_MS) {
        void this.closeAndDeleteRoom(snap.id);
        return undefined;
      }
      this.roomCache = toRoomObject(snap);
      return this.roomCache;
    } catch {
      return undefined;
    }
  }

  private loadRoomIfMatch(id: string): Room | undefined {
    const room = this.loadRoom();
    return room?.id === id ? room : undefined;
  }

  private saveRoom(room: Room): void {
    this.ensureSchema();
    this.roomCache = room;
    this.deps.sql.exec(
      "INSERT INTO room_state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
      "snap",
      JSON.stringify(toSnapshot(room)),
    );
  }

  private directoryStub(): CfDoStub {
    return this.deps.env.ROOM_DIRECTORY.get(this.deps.env.ROOM_DIRECTORY.idFromName("global"));
  }

  private syncDirectory(room: Room, viewerCount = this.listViewers().length): Promise<void> {
    return this.directoryStub().fetch("https://do.internal/_internal/rooms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: room.id,
        fileName: room.file.name,
        creatorName: room.creatorName,
        inviteSecret: room.inviteSecret,
        viewerCount,
        playing: room.playback.playing,
        createdAt: room.createdAt,
        lastActivityAt: room.lastActivityAt,
      }),
    }).then(() => undefined).catch(() => undefined);
  }

  private schedule(p: Promise<unknown>): void {
    if (this.deps.waitUntil) this.deps.waitUntil(p);
  }

  private listViewers(excludeClientId?: string, extra?: RoomViewer): RoomViewer[] {
    const byId = new Map<string, RoomViewer>();
    for (const ws of this.deps.getWebSockets()) {
      const meta = readSocketMeta(ws);
      if (!meta || meta.clientId === excludeClientId || this.closingClientIds.has(meta.clientId)) continue;
      byId.set(meta.clientId, { id: meta.clientId, name: meta.name, isCreator: meta.isCreator });
    }
    if (extra && extra.id !== excludeClientId && !this.closingClientIds.has(extra.id)) {
      byId.set(extra.id, extra);
    }
    return Array.from(byId.values());
  }

  private broadcastAll(payload: unknown, excludeClientId?: string): void {
    const json = JSON.stringify(payload);
    for (const ws of this.deps.getWebSockets()) {
      const meta = readSocketMeta(ws);
      if (excludeClientId && meta?.clientId === excludeClientId) continue;
      try {
        ws.send(json);
      } catch {
        // Ignore sockets closing concurrently.
      }
    }
  }

  private async closeAndDeleteRoom(roomId: string): Promise<void> {
    this.broadcastAll({ type: "room_closed" });
    this.roomCache = null;
    this.ensureSchema();
    this.deps.sql.exec("DELETE FROM room_state WHERE k = ?", "snap");
    for (const ws of this.deps.getWebSockets()) {
      const meta = readSocketMeta(ws);
      if (meta) this.closingClientIds.add(meta.clientId);
      try {
        ws.close(1000, "Room ditutup oleh pembuat");
      } catch {
        // Ignore already-closed sockets.
      }
    }
    await this.directoryStub().fetch(`https://do.internal/_internal/rooms/${encodeURIComponent(roomId)}`, {
      method: "DELETE",
    }).catch(() => undefined);
  }

  private handleWsUpgrade(
    _req: Request,
    room: Room,
    opts: { isCreator: boolean; requestedName?: string | null; reconnect?: boolean },
  ): Response {
    const [clientSocket, serverSocket] = this.deps.makeWebSocketPair();
    const clientId = randomToken(8);
    const hasCustomName = Boolean(typeof opts.requestedName === "string" && opts.requestedName.trim());
    let fallbackName = room.creatorName;
    if (!opts.isCreator) {
      if (!hasCustomName) room.guestSeq = (room.guestSeq ?? 0) + 1;
      fallbackName = `Penonton ${room.guestSeq || 1}`;
    }
    const client: RoomClientRef = {
      id: clientId,
      name: sanitizeName(opts.requestedName, fallbackName),
      isCreator: opts.isCreator,
    };

    serverSocket.serializeAttachment?.({
      clientId: client.id,
      name: client.name,
      isCreator: client.isCreator,
    } satisfies SocketMeta);
    this.deps.acceptWebSocket(serverSocket);

    const coldRoom = !room.hasActivity && room.messages.length === 0 && room.playback.updatedAt <= room.createdAt;
    room.lastActivityAt = Date.now();
    const joinMsg = opts.reconnect ? null : pushRoomSystemMessage(room, `${client.name} bergabung ke room`);
    const viewers = this.listViewers(undefined, client);

    safeSend(serverSocket, buildRoomInitPayload(room, client, viewers, coldRoom));
    this.broadcastAll({ type: "presence", viewers });
    if (joinMsg) {
      this.broadcastAll({ type: "chat", message: joinMsg }, client.id);
    }
    this.saveRoom(room);
    this.schedule(this.syncDirectory(room, viewers.length));
    return this.deps.createUpgradeResponse(clientSocket);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);

    if (req.method === "POST" && url.pathname === "/_internal/init") {
      const snap = (await req.json()) as PersistedRoomSnapshot;
      const room = toRoomObject(snap);
      this.saveRoom(room);
      await this.syncDirectory(room, 0);
      return Response.json({ ok: true }, { status: 201 });
    }

    if (req.method === "POST" && url.pathname === "/_internal/token") {
      const room = this.loadRoom();
      if (!room) return new Response("Not Found", { status: 404 });
      const body = (await req.json()) as { accessToken?: string; expiresAt?: number };
      if (typeof body.accessToken === "string" && body.accessToken) {
        room.creatorSession.accessToken = body.accessToken;
        if (typeof body.expiresAt === "number") room.creatorSession.expiresAt = body.expiresAt;
        this.saveRoom(room);
      }
      return Response.json({ ok: true });
    }

    if (req.method === "GET" && url.pathname === "/_internal/video-auth") {
      const room = this.loadRoom();
      if (!room) return new Response("Room tidak ditemukan", { status: 404 });
      const authConfig = buildAuthConfig(this.deps.env);
      const sessions = new SessionStore(authConfig);
      const session = await sessions.resolveSessionForRoom(req, room.creatorSession.authMode);
      const key = url.searchParams.get("key");
      const access = authorizeRoomAccess(room, key, session);
      if (!access.allowed) return new Response("Akses ditolak: room privat.", { status: 403 });

      const ft = url.searchParams.get("ft");
      let fileId = room.file.id;
      let mimeType = room.file.mimeType;
      if (ft) {
        const verified = await verifyRoomFileTokenWithSecret(room.id, ft, authConfig.sessionSecret);
        if (!verified) return new Response("Token film tidak valid.", { status: 403 });
        fileId = verified;
        if (verified !== room.file.id) {
          mimeType = room.queue.find((q) => q.id === verified)?.mimeType ?? "video/mp4";
        }
      }
      const prevAccess = room.creatorSession.accessToken;
      const token = await sessions.getValidAccessToken(room.creatorSession, false, this.deps.fetchFn);
      if (!token) return new Response("Token Google tidak tersedia", { status: 401 });
      if (room.creatorSession.accessToken !== prevAccess) this.saveRoom(room);
      return Response.json({
        fileId,
        mimeType,
        accessToken: token,
        refreshToken: room.creatorSession.refreshToken,
        authMode: room.creatorSession.authMode,
      });
    }

    return await this.appHandler(req);
  }

  async webSocketMessage(ws: CfWebSocketLike, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string") return;
    const room = this.loadRoom();
    if (!room) return;
    const meta = readSocketMeta(ws);
    if (!meta) return;

    const secret = buildAuthConfig(this.deps.env).sessionSecret;
    const client: RoomClientRef = { id: meta.clientId, name: meta.name, isCreator: meta.isCreator };
    const result = await handleRoomMessage(
      room,
      client,
      message,
      {
        sendToClient: (payload) => safeSend(ws, payload),
        broadcastAll: (payload) => this.broadcastAll(payload),
        broadcastOthers: (payload) => this.broadcastAll(payload, client.id),
        getViewers: () => this.listViewers(),
        onRename: (updated) => {
          ws.serializeAttachment?.({
            clientId: updated.id,
            name: updated.name,
            isCreator: updated.isCreator,
          } satisfies SocketMeta);
        },
      },
      secret,
    );

    if (result.stateChanged) this.saveRoom(room);
    if (result.directoryChanged) this.schedule(this.syncDirectory(room));
  }

  async webSocketClose(ws: CfWebSocketLike): Promise<void> {
    const meta = readSocketMeta(ws);
    if (!meta || this.closingClientIds.has(meta.clientId)) return;
    this.closingClientIds.add(meta.clientId);
    const room = this.loadRoom();
    if (!room) return;

    room.lastActivityAt = Date.now();
    const viewers = this.listViewers(meta.clientId);
    this.broadcastAll({ type: "presence", viewers }, meta.clientId);
    const leaveMsg = pushRoomSystemMessage(room, `${meta.name} keluar dari room`);
    this.broadcastAll({ type: "chat", message: leaveMsg }, meta.clientId);
    this.saveRoom(room);
    await this.syncDirectory(room, viewers.length);
  }

  async webSocketError(ws: CfWebSocketLike): Promise<void> {
    await this.webSocketClose(ws);
  }
}

/** Handles stateless Cloudflare Worker HTTP requests, routing per-room requests cleanly to Durable Objects. */
export function createCloudflareHandler(
  env: CfWorkerEnv,
  fetchFn: typeof fetch = fetch,
): (req: Request) => Promise<Response> {
  const authConfig = buildAuthConfig(env);
  const sessions = new SessionStore(authConfig);
  const secret = authConfig.sessionSecret;
  const videoProxy = buildVideoProxyConfig(env, secret);

  const workerBackend: RoomBackend = {
    listActiveRooms: async () => {
      const stub = env.ROOM_DIRECTORY.get(env.ROOM_DIRECTORY.idFromName("global"));
      const res = await stub.fetch("https://do.internal/_internal/rooms");
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: ActiveRoomSummary[] };
      return data.rooms ?? [];
    },
    createRoom: async (creatorSession, file) => {
      const id = randomToken(6);
      const now = Date.now();
      const inviteSecret = randomToken(24);
      const activeFileToken = await signRoomFileId(id, file.id, secret);
      const snap: PersistedRoomSnapshot = {
        id,
        inviteSecret,
        creatorId: creatorSession.userId,
        creatorName: creatorSession.name,
        creatorSession: {
          sid: creatorSession.sid,
          userId: creatorSession.userId,
          name: creatorSession.name,
          accessToken: creatorSession.accessToken,
          refreshToken: creatorSession.refreshToken,
          expiresAt: creatorSession.expiresAt,
          authMode: creatorSession.authMode,
        },
        file,
        activeFileToken,
        queue: [],
        playback: {
          playing: false,
          time: 0,
          updatedAt: now,
          actor: creatorSession.name,
        },
        messages: [],
        createdAt: now,
        lastActivityAt: now,
        hasActivity: false,
        guestSeq: 0,
      };
      const stub = env.WATCH_ROOM.get(env.WATCH_ROOM.idFromName(id));
      const res = await stub.fetch("https://do.internal/_internal/init", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(snap),
      });
      if (!res.ok) throw new Error("Gagal menginisialisasi room.");
      return toRoomObject(snap);
    },
    getRoom: () => Promise.resolve(undefined),
    closeRoom: () => Promise.resolve(),
    addToQueue: () => Promise.reject(new Error("Routed directly to WatchRoomDO")),
    verifyRoomFileToken: () => Promise.resolve(null),
    attachClient: () => {
      throw new Error("Routed directly to WatchRoomDO");
    },
  };

  const statelessApp = createAppHandler({
    sessions,
    rooms: workerBackend,
    fetchFn,
    tmdbToken: env.TMDB_API_KEY?.trim() || env.TMDB_ACCESS_TOKEN?.trim() || undefined,
    videoProxy,
    maxStreamChunkBytes: WORKER_CHUNK_BYTES,
  });

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const { pathname } = url;

    const xfProto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim();
    const isLocalHost = url.hostname === "localhost" || url.hostname === "127.0.0.1" ||
      url.hostname === "::1" || url.hostname === "do.internal";
    if (url.protocol === "http:" && xfProto !== "https" && !isLocalHost) {
      const httpsUrl = new URL(req.url);
      httpsUrl.protocol = "https:";
      return Response.redirect(
        httpsUrl.toString(),
        req.method === "GET" || req.method === "HEAD" ? 301 : 308,
      );
    }

    if (!secret && !pathname.startsWith("/logo") && !pathname.startsWith("/icon") && pathname !== "/manifest.webmanifest" && pathname !== "/sw.js" && pathname !== "/health") {
      if (pathname === "/" && req.method === "GET") {
        // Let home page render clear missing-config banner if SESSION_SECRET wasn't added yet.
        return await statelessApp(req);
      }
      if (pathname !== "/video") {
        return new Response("SESSION_SECRET belum diatur di Cloudflare Worker.", { status: 500 });
      }
    }

    const roomPageMatch = pathname.match(/^\/r\/([a-zA-Z0-9_-]+)$/);
    if (req.method === "GET" && roomPageMatch) {
      const stub = env.WATCH_ROOM.get(env.WATCH_ROOM.idFromName(roomPageMatch[1]));
      return await stub.fetch(req);
    }

    const apiRoomMatch = pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)(?:\/(video|queue|stream-url))?$/);
    if (apiRoomMatch) {
      const [, roomId, sub] = apiRoomMatch;
      const stub = env.WATCH_ROOM.get(env.WATCH_ROOM.idFromName(roomId));
      if (req.method === "GET" && sub === "video") {
        // Stream Drive chunks through the stateless Worker rather than holding the Durable Object open.
        const authUrl = new URL("https://do.internal/_internal/video-auth");
        const key = url.searchParams.get("key");
        const ft = url.searchParams.get("ft");
        if (key) authUrl.searchParams.set("key", key);
        if (ft) authUrl.searchParams.set("ft", ft);
        const authRes = await stub.fetch(authUrl.toString(), {
          headers: req.headers.has("cookie") ? { cookie: req.headers.get("cookie")! } : undefined,
        });
        if (!authRes.ok) return authRes;
        const meta = (await authRes.json()) as {
          fileId: string;
          mimeType?: string;
          accessToken: string;
          refreshToken?: string;
          authMode?: "oauth" | "service_account";
        };
        const tempSession: UserSession = {
          sid: "stream",
          userId: "stream",
          name: "stream",
          accessToken: meta.accessToken,
          refreshToken: meta.refreshToken,
          expiresAt: Date.now() + 300_000,
          authMode: meta.authMode,
        };
        return await proxyDriveVideo(
          req,
          meta.fileId,
          async (force) => {
            if (!force) return tempSession.accessToken;
            const refreshed = await sessions.getValidAccessToken(tempSession, true, fetchFn);
            if (refreshed) {
              await stub.fetch("https://do.internal/_internal/token", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ accessToken: tempSession.accessToken, expiresAt: tempSession.expiresAt }),
              }).catch(() => undefined);
            }
            return refreshed;
          },
          fetchFn,
          meta.mimeType,
          WORKER_CHUNK_BYTES,
        );
      }
      return await stub.fetch(req);
    }

    if (req.method === "GET" && pathname === "/ws") {
      const roomId = url.searchParams.get("roomId") ?? "";
      if (!roomId) return new Response("Room tidak ditemukan", { status: 404 });
      const stub = env.WATCH_ROOM.get(env.WATCH_ROOM.idFromName(roomId));
      return await stub.fetch(req);
    }

    return await statelessApp(req);
  };
}
