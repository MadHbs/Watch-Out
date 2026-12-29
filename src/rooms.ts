import {
  decryptJson,
  encryptJson,
  hmacSign,
  hmacVerify,
  randomToken,
  timingSafeEqual,
  type UserSession,
} from "./auth.ts";
import type { DriveFileMeta } from "./drive.ts";

export interface PlaybackState {
  action?: "play" | "pause" | "seek";
  playing: boolean;
  time: number;
  updatedAt: number;
  actor: string;
}

export interface ChatReplyRef {
  id: string;
  sender: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  sender: string;
  text: string;
  sentAt: number;
  kind?: "chat" | "system";
  replyTo?: ChatReplyRef;
}

export interface RoomClientRef {
  id: string;
  name: string;
  isCreator: boolean;
}

export interface RoomViewer {
  id: string;
  name: string;
  isCreator: boolean;
}

export interface RoomClient extends RoomClientRef {
  socket: WebSocket;
}

export interface QueueItem extends DriveFileMeta {
  queueId: string;
  addedBy?: string;
  fileToken?: string;
}

export interface Room {
  id: string;
  inviteSecret: string;
  creatorId: string;
  creatorName: string;
  creatorSession: UserSession;
  file: DriveFileMeta;
  activeFileToken?: string;
  queue: QueueItem[];
  playback: PlaybackState;
  messages: ChatMessage[];
  clients: Map<string, RoomClient>;
  createdAt: number;
  lastActivityAt: number;
  hasActivity?: boolean;
  guestSeq?: number;
  syncTimer?: ReturnType<typeof setInterval>;
}

export interface RoomIo {
  sendToClient: (payload: unknown) => void;
  broadcastAll: (payload: unknown) => void;
  broadcastOthers: (payload: unknown) => void;
  getViewers: () => RoomViewer[];
  onRename?: (client: RoomClientRef) => void;
}

export interface HandleMessageResult {
  stateChanged: boolean;
  directoryChanged: boolean;
}

export interface RedisConfig {
  url: string;
  token: string;
}

interface StoredRoomSnapshot {
  id: string;
  inviteSecret: string;
  creatorId: string;
  creatorName: string;
  creatorSession: Omit<UserSession, "refreshPromise">;
  file: DriveFileMeta;
  activeFileToken?: string;
  queue?: QueueItem[];
  playback: PlaybackState;
  messages: ChatMessage[];
  createdAt: number;
  lastActivityAt: number;
}

export function computeCurrentTime(playback: PlaybackState, now = Date.now()): number {
  if (!playback.playing) return Math.max(0, playback.time);
  return Math.max(0, playback.time + Math.max(0, now - playback.updatedAt) / 1000);
}

export function authorizeRoomAccess(
  room: Room,
  key: string | null,
  session: UserSession | null,
): { allowed: boolean; isCreator: boolean } {
  const isCreator = Boolean(session && session.userId === room.creatorId);
  if (isCreator) return { allowed: true, isCreator: true };
  if (key && timingSafeEqual(key, room.inviteSecret)) {
    return { allowed: true, isCreator: false };
  }
  return { allowed: false, isCreator: false };
}

export function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const clean = raw.trim().replace(/\s+/g, " ").slice(0, 24);
  return clean || fallback;
}

export function parseReplyRef(raw: unknown, messages?: ChatMessage[]): ChatReplyRef | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.id !== "string" || !rec.id.trim()) return undefined;
  const id = rec.id.slice(0, 32);
  if (messages) {
    const target = messages.find((m) => m.id === id && m.kind !== "system");
    if (target) return { id: target.id, sender: target.sender, text: target.text.slice(0, 120) };
  }
  if (typeof rec.text !== "string" || !rec.text.trim()) return undefined;
  return {
    id,
    sender: sanitizeName(rec.sender, "Penonton"),
    text: rec.text.trim().slice(0, 120),
  };
}

export async function signRoomFileId(roomId: string, fileId: string, secret?: string): Promise<string | undefined> {
  if (!secret) return undefined;
  return await hmacSign(`${roomId}:${fileId}`, secret);
}

export async function verifyRoomFileTokenWithSecret(
  roomId: string,
  token: string,
  secret?: string,
): Promise<string | null> {
  if (!secret) return null;
  const verified = await hmacVerify(token, secret);
  if (!verified || !verified.startsWith(`${roomId}:`)) return null;
  return verified.slice(roomId.length + 1) || null;
}

export function pushRoomSystemMessage(room: Room, text: string): ChatMessage {
  const sysMsg: ChatMessage = {
    id: randomToken(6),
    senderId: "system",
    sender: "Sistem",
    text,
    sentAt: Date.now(),
    kind: "system",
  };
  // shortcut: in-memory last 100 messages per room, persist or paginate if long watch parties need full logs
  room.messages.push(sysMsg);
  if (room.messages.length > 100) room.messages.shift();
  return sysMsg;
}

export function buildRoomInitPayload(
  room: Room,
  client: RoomClientRef,
  viewers: RoomViewer[],
  coldRoom: boolean,
): Record<string, unknown> {
  return {
    type: "init",
    clientId: client.id,
    isCreator: client.isCreator,
    coldRoom,
    file: room.file,
    fileToken: room.activeFileToken,
    fileName: room.file.name,
    queue: room.queue,
    playback: {
      ...room.playback,
      currentTime: computeCurrentTime(room.playback),
    },
    messages: room.messages,
    viewers,
  };
}

export async function addRoomQueueItem(
  room: Room,
  file: DriveFileMeta,
  addedBy: string,
  secret?: string,
): Promise<QueueItem[]> {
  if (room.queue.length >= 25) {
    throw new Error("Antrean penuh (maksimal 25 film).");
  }
  const item: QueueItem = {
    ...file,
    queueId: randomToken(6),
    addedBy,
    fileToken: await signRoomFileId(room.id, file.id, secret),
  };
  room.queue.push(item);
  room.hasActivity = true;
  room.lastActivityAt = Date.now();
  return room.queue;
}

export function removeRoomQueueItem(room: Room, queueId: string): { queue: QueueItem[]; changed: boolean } {
  const next = room.queue.filter((item) => item.queueId !== queueId);
  if (next.length === room.queue.length) return { queue: room.queue, changed: false };
  room.queue = next;
  room.hasActivity = true;
  room.lastActivityAt = Date.now();
  return { queue: room.queue, changed: true };
}

export async function advanceRoomQueue(
  room: Room,
  actor: string,
  expectedCurrentFileId?: string,
  targetQueueId?: string,
  secret?: string,
): Promise<{ file: DriveFileMeta; event: Record<string, unknown> } | null> {
  if (expectedCurrentFileId && expectedCurrentFileId !== room.file.id) return null;
  if (!room.queue.length) return null;

  let idx = 0;
  if (targetQueueId) {
    idx = room.queue.findIndex((q) => q.queueId === targetQueueId);
    if (idx < 0) return null;
  }
  const [next] = room.queue.splice(idx, 1);
  const now = Date.now();
  room.file = { id: next.id, name: next.name, mimeType: next.mimeType, size: next.size };
  room.activeFileToken = next.fileToken ?? await signRoomFileId(room.id, next.id, secret);
  room.playback = {
    action: "play",
    playing: true,
    time: 0,
    updatedAt: now,
    actor,
  };
  room.hasActivity = true;
  room.lastActivityAt = now;

  return {
    file: room.file,
    event: {
      type: "track",
      file: room.file,
      fileToken: room.activeFileToken,
      queue: room.queue,
      playback: { ...room.playback, currentTime: 0 },
      actor,
    },
  };
}

/** Processes an incoming WebSocket message synchronously except for async queue signing. */
export function handleRoomMessage(
  room: Room,
  client: RoomClientRef,
  rawData: string,
  io: RoomIo,
  secret?: string,
): HandleMessageResult | Promise<HandleMessageResult> {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(rawData);
  } catch {
    return { stateChanged: false, directoryChanged: false };
  }
  room.lastActivityAt = Date.now();

  if (msg.type === "sync") {
    const action = msg.action;
    const time = msg.time;
    if (
      (action !== "play" && action !== "pause" && action !== "seek") ||
      typeof time !== "number" ||
      !Number.isFinite(time) ||
      time < 0
    ) {
      return { stateChanged: false, directoryChanged: false };
    }
    const prevPlaying = room.playback.playing;
    const now = Date.now();
    room.playback = {
      action,
      playing: action === "play" ? true : action === "pause" ? false : room.playback.playing,
      time,
      updatedAt: now,
      actor: client.name,
    };
    room.hasActivity = true;
    io.broadcastAll({
      type: "sync",
      action,
      playing: room.playback.playing,
      time: room.playback.time,
      updatedAt: now,
      actor: client.name,
      senderId: client.id,
    });
    return { stateChanged: true, directoryChanged: prevPlaying !== room.playback.playing };
  }

  if (msg.type === "heartbeat") {
    io.sendToClient({
      type: "state",
      playing: room.playback.playing,
      currentTime: computeCurrentTime(room.playback),
      actor: room.playback.actor,
    });
    return { stateChanged: false, directoryChanged: false };
  }

  if (msg.type === "rename") {
    client.name = sanitizeName(msg.name, client.name);
    io.onRename?.(client);
    io.broadcastAll({ type: "presence", viewers: io.getViewers() });
    return { stateChanged: false, directoryChanged: false };
  }

  if (msg.type === "next") {
    return advanceRoomQueue(
      room,
      client.name,
      typeof msg.currentFileId === "string" ? msg.currentFileId : undefined,
      typeof msg.queueId === "string" ? msg.queueId : undefined,
      secret,
    ).then((advanced) => {
      if (!advanced) return { stateChanged: false, directoryChanged: false };
      io.broadcastAll(advanced.event);
      return { stateChanged: true, directoryChanged: true };
    });
  }

  if (msg.type === "queue_remove") {
    if (typeof msg.queueId !== "string") return { stateChanged: false, directoryChanged: false };
    const { queue, changed } = removeRoomQueueItem(room, msg.queueId);
    if (!changed) return { stateChanged: false, directoryChanged: false };
    io.broadcastAll({ type: "queue", queue });
    return { stateChanged: true, directoryChanged: false };
  }

  if (msg.type === "state_restore") {
    const isColdInstance = !room.hasActivity && room.messages.every((m) => m.kind === "system");
    if (!isColdInstance) return { stateChanged: false, directoryChanged: false };

    let changed = false;
    let playbackChanged = false;
    const rawPb = msg.playback as Record<string, unknown> | undefined;
    if (
      rawPb &&
      typeof rawPb.playing === "boolean" &&
      typeof rawPb.time === "number" &&
      Number.isFinite(rawPb.time) &&
      rawPb.time >= 0
    ) {
      room.playback = {
        action: rawPb.playing ? "play" : "pause",
        playing: rawPb.playing,
        time: rawPb.time,
        updatedAt: Date.now(),
        actor: sanitizeName(rawPb.actor, client.name),
      };
      changed = true;
      playbackChanged = true;
      io.broadcastOthers({
        type: "sync",
        action: room.playback.action ?? (room.playback.playing ? "play" : "pause"),
        playing: room.playback.playing,
        time: room.playback.time,
        updatedAt: room.playback.updatedAt,
        actor: room.playback.actor,
        senderId: client.id,
      });
    }

    if (Array.isArray(msg.messages)) {
      const existing = [...room.messages];
      const seen = new Set<string>();
      const merged: ChatMessage[] = [];
      for (const rawItem of msg.messages.slice(-100)) {
        if (!rawItem || typeof rawItem !== "object") continue;
        const item = rawItem as Record<string, unknown>;
        if (
          typeof item.id !== "string" ||
          typeof item.text !== "string" ||
          !item.text.trim() ||
          typeof item.sentAt !== "number" ||
          !Number.isFinite(item.sentAt)
        ) {
          continue;
        }
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push({
          id: item.id.slice(0, 32),
          senderId: typeof item.senderId === "string" ? item.senderId.slice(0, 32) : "restored",
          sender: sanitizeName(item.sender, "Penonton"),
          text: item.text.trim().slice(0, 500),
          sentAt: item.sentAt,
          kind: item.kind === "system" ? "system" : undefined,
          replyTo: parseReplyRef(item.replyTo),
        });
      }
      for (const m of existing) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          merged.push(m);
        }
      }
      if (merged.length) {
        merged.sort((a, b) => a.sentAt - b.sentAt);
        const existingIds = new Set(existing.map((m) => m.id));
        room.messages = merged.slice(-100);
        for (const m of room.messages) {
          if (!existingIds.has(m.id)) io.broadcastOthers({ type: "chat", message: m });
        }
        changed = true;
      }
    }
    if (changed) room.hasActivity = true;
    return { stateChanged: changed, directoryChanged: playbackChanged };
  }

  if (msg.type === "chat") {
    if (typeof msg.text !== "string") return { stateChanged: false, directoryChanged: false };
    const text = msg.text.trim().slice(0, 500);
    if (!text) return { stateChanged: false, directoryChanged: false };
    room.hasActivity = true;
    const replyTo = parseReplyRef(msg.replyTo, room.messages);
    const chatMsg: ChatMessage = {
      id: randomToken(6),
      senderId: client.id,
      sender: client.name,
      text,
      sentAt: Date.now(),
      ...(replyTo ? { replyTo } : {}),
    };
    // shortcut: in-memory last 100 messages per room, persist or paginate if long watch parties need full logs
    room.messages.push(chatMsg);
    if (room.messages.length > 100) room.messages.shift();
    io.broadcastAll({ type: "chat", message: chatMsg });
    return { stateChanged: true, directoryChanged: false };
  }

  return { stateChanged: false, directoryChanged: false };
}

export class RoomStore {
  private rooms = new Map<string, Room>();
  private guestSeq = 0;

  constructor(
    private redis?: RedisConfig,
    private fetchFn: typeof fetch = fetch,
    private secret?: string,
  ) {}

  private async redisCmd<T = unknown>(args: unknown[]): Promise<T | null> {
    if (!this.redis) return null;
    try {
      const res = await this.fetchFn(this.redis.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.redis.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(args),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { result?: T };
      return data.result ?? null;
    } catch {
      return null;
    }
  }

  private async saveRoom(room: Room): Promise<void> {
    if (!this.redis) return;
    const snap: StoredRoomSnapshot = {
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
    };
    await this.redisCmd(["SET", `wo:room:${room.id}`, JSON.stringify(snap), "EX", 86400]);
    await this.redisCmd(["SADD", "wo:active_rooms", room.id]);
  }

  async listActiveRooms(): Promise<
    Array<{
      id: string;
      fileName: string;
      creatorName: string;
      viewerCount: number;
      playing: boolean;
      roomUrl: string;
      createdAt: number;
    }>
  > {
    if (this.redis) {
      const ids = await this.redisCmd<string[]>(["SMEMBERS", "wo:active_rooms"]);
      if (Array.isArray(ids) && ids.length > 0) {
        const keys = ids.map((id) => `wo:room:${id}`);
        const rawList = await this.redisCmd<(string | null)[]>(["MGET", ...keys]);
        if (Array.isArray(rawList)) {
          const staleIds: string[] = [];
          const active: Array<{
            id: string;
            fileName: string;
            creatorName: string;
            viewerCount: number;
            playing: boolean;
            roomUrl: string;
            createdAt: number;
          }> = [];
          rawList.forEach((raw, idx) => {
            const id = ids[idx];
            if (!raw) {
              staleIds.push(id);
              return;
            }
            try {
              const snap = JSON.parse(raw) as StoredRoomSnapshot;
              const local = this.rooms.get(id);
              active.push({
                id: snap.id,
                fileName: snap.file.name,
                creatorName: snap.creatorName,
                viewerCount: local ? local.clients.size : 0,
                playing: snap.playback.playing,
                roomUrl: `/r/${snap.id}?key=${encodeURIComponent(snap.inviteSecret)}`,
                createdAt: snap.createdAt,
              });
            } catch {
              staleIds.push(id);
            }
          });
          if (staleIds.length) void this.redisCmd(["SREM", "wo:active_rooms", ...staleIds]);
          return active.sort((a, b) => b.createdAt - a.createdAt);
        }
      }
      return [];
    }

    return Array.from(this.rooms.values())
      .map((room) => ({
        id: room.id,
        fileName: room.file.name,
        creatorName: room.creatorName,
        viewerCount: room.clients.size,
        playing: room.playback.playing,
        roomUrl: `/r/${room.id}?key=${encodeURIComponent(room.inviteSecret)}`,
        createdAt: room.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  async signRoomFile(roomId: string, fileId: string): Promise<string | undefined> {
    return await signRoomFileId(roomId, fileId, this.secret);
  }

  async verifyRoomFileToken(roomId: string, token: string): Promise<string | null> {
    return await verifyRoomFileTokenWithSecret(roomId, token, this.secret);
  }

  async addToQueue(room: Room, file: DriveFileMeta, addedBy: string): Promise<QueueItem[]> {
    const queue = await addRoomQueueItem(room, file, addedBy, this.secret);
    this.broadcast(room, { type: "queue", queue });
    await this.saveRoom(room);
    return queue;
  }

  async removeFromQueue(room: Room, queueId: string): Promise<QueueItem[]> {
    const { queue, changed } = removeRoomQueueItem(room, queueId);
    if (!changed) return queue;
    this.broadcast(room, { type: "queue", queue });
    await this.saveRoom(room);
    return queue;
  }

  async advanceQueue(
    room: Room,
    actor: string,
    expectedCurrentFileId?: string,
    targetQueueId?: string,
  ): Promise<DriveFileMeta | null> {
    const advanced = await advanceRoomQueue(room, actor, expectedCurrentFileId, targetQueueId, this.secret);
    if (!advanced) return null;
    this.broadcast(room, advanced.event);
    await this.saveRoom(room);
    return advanced.file;
  }

  async createRoom(creatorSession: UserSession, file: DriveFileMeta): Promise<Room> {
    const id = randomToken(6);
    const now = Date.now();
    const activeFileToken = await this.signRoomFile(id, file.id);
    let inviteSecret = randomToken(24);
    if (!this.redis && this.secret) {
      // Stateless AES-GCM token allows any serverless instance to stream video without Redis.
      const compact = {
        id,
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
        createdAt: now,
      };
      inviteSecret = "s1." + await encryptJson(compact, this.secret);
    }
    const room: Room = {
      id,
      inviteSecret,
      creatorId: creatorSession.userId,
      creatorName: creatorSession.name,
      creatorSession,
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
      clients: new Map(),
      createdAt: now,
      lastActivityAt: now,
    };
    this.rooms.set(id, room);
    await this.saveRoom(room);
    return room;
  }

  async getRoom(
    id: string,
    inviteKey?: string | null,
    opts?: { preferLocal?: boolean },
  ): Promise<Room | undefined> {
    const local = this.rooms.get(id);
    if (local && opts?.preferLocal) return local;
    if (!this.redis) {
      if (local) return local;
      if (inviteKey?.startsWith("s1.") && this.secret) {
        const snap = await decryptJson<{
          id: string;
          creatorId: string;
          creatorName: string;
          creatorSession: Omit<UserSession, "refreshPromise">;
          file: DriveFileMeta;
          createdAt: number;
        }>(inviteKey.slice(3), this.secret);
        if (snap && snap.id === id) {
          const room: Room = {
            id: snap.id,
            inviteSecret: inviteKey,
            creatorId: snap.creatorId,
            creatorName: snap.creatorName,
            creatorSession: { ...snap.creatorSession },
            file: snap.file,
            activeFileToken: await this.signRoomFile(snap.id, snap.file.id),
            queue: [],
            playback: {
              playing: false,
              time: 0,
              updatedAt: snap.createdAt,
              actor: snap.creatorName,
            },
            messages: [],
            clients: new Map(),
            createdAt: snap.createdAt,
            lastActivityAt: Date.now(),
          };
          this.rooms.set(id, room);
          return room;
        }
      }
      return undefined;
    }

    const raw = await this.redisCmd<string>(["GET", `wo:room:${id}`]);
    if (!raw) {
      if (local) await this.closeLocalRoom(local);
      return undefined;
    }
    try {
      const snap = JSON.parse(raw) as StoredRoomSnapshot;
      if (local) {
        if (snap.playback.updatedAt > local.playback.updatedAt) local.playback = snap.playback;
        if (snap.lastActivityAt > local.lastActivityAt) {
          local.lastActivityAt = snap.lastActivityAt;
          if (snap.file.id !== local.file.id) {
            local.file = snap.file;
            local.activeFileToken = snap.activeFileToken;
          }
          if (Array.isArray(snap.queue)) local.queue = snap.queue;
        }
        if (Array.isArray(snap.messages) && snap.messages.length) {
          const knownIds = new Set(local.messages.map((m) => m.id));
          for (const m of snap.messages) {
            if (!knownIds.has(m.id)) {
              local.messages.push(m);
              knownIds.add(m.id);
            }
          }
          local.messages.sort((a, b) => a.sentAt - b.sentAt);
          if (local.messages.length > 100) local.messages.splice(0, local.messages.length - 100);
        }
        return local;
      }
      const room: Room = {
        ...snap,
        queue: snap.queue ?? [],
        creatorSession: { ...snap.creatorSession },
        clients: new Map(),
      };
      this.rooms.set(id, room);
      return room;
    } catch {
      return undefined;
    }
  }

  private closeLocalRoom(room: Room): void {
    if (room.syncTimer !== undefined) clearInterval(room.syncTimer);
    this.broadcast(room, { type: "room_closed" });
    this.rooms.delete(room.id);
    for (const client of room.clients.values()) {
      try {
        client.socket.close(1000, "Room ditutup oleh pembuat");
      } catch {
        // Ignore already-closed sockets.
      }
    }
  }

  async closeRoom(id: string): Promise<void> {
    const room = this.rooms.get(id);
    if (room) this.closeLocalRoom(room);
    if (this.redis) {
      await this.redisCmd(["DEL", `wo:room:${id}`]);
      await this.redisCmd(["SREM", "wo:active_rooms", id]);
    }
  }

  private ensureRedisSyncLoop(room: Room): void {
    if (!this.redis || room.syncTimer !== undefined) return;
    const timer = setInterval(async () => {
      if (!this.rooms.has(room.id) || room.clients.size === 0) {
        clearInterval(room.syncTimer);
        room.syncTimer = undefined;
        return;
      }
      const raw = await this.redisCmd<string>(["GET", `wo:room:${room.id}`]);
      if (raw === null) {
        await this.closeRoom(room.id);
        return;
      }
      let snap: StoredRoomSnapshot;
      try {
        snap = JSON.parse(raw);
      } catch {
        return;
      }
      const snapQueue = snap.queue ?? [];
      if (snap.file.id !== room.file.id) {
        room.file = snap.file;
        room.activeFileToken = snap.activeFileToken;
        room.queue = snapQueue;
        room.playback = snap.playback;
        this.broadcast(room, {
          type: "track",
          file: room.file,
          fileToken: room.activeFileToken,
          queue: room.queue,
          playback: { ...room.playback, currentTime: computeCurrentTime(room.playback) },
          actor: room.playback.actor,
        });
      } else {
        if (JSON.stringify(snapQueue) !== JSON.stringify(room.queue)) {
          room.queue = snapQueue;
          this.broadcast(room, { type: "queue", queue: room.queue });
        }
        if (snap.playback.updatedAt > room.playback.updatedAt) {
          room.playback = snap.playback;
          this.broadcast(room, {
            type: "sync",
            action: snap.playback.action ?? (snap.playback.playing ? "play" : "pause"),
            playing: snap.playback.playing,
            time: snap.playback.time,
            updatedAt: snap.playback.updatedAt,
            actor: snap.playback.actor,
            senderId: "remote",
          });
        }
      }
      const knownIds = new Set(room.messages.map((m) => m.id));
      for (const msg of snap.messages) {
        if (!knownIds.has(msg.id)) {
          room.messages.push(msg);
          if (room.messages.length > 100) room.messages.shift();
          this.broadcast(room, { type: "chat", message: msg });
        }
      }
    }, 1000);
    room.syncTimer = timer;
    if (typeof Deno !== "undefined" && typeof Deno.unrefTimer === "function") {
      Deno.unrefTimer(timer);
    }
  }

  /** Attaches a WebSocket client to a private room and wires sync handlers. */
  attachClient(
    room: Room,
    socket: WebSocket,
    opts: { isCreator: boolean; requestedName?: string | null; reconnect?: boolean },
  ): RoomClient {
    const clientId = randomToken(8);
    const fallbackName = opts.isCreator
      ? room.creatorName
      : `Penonton ${++this.guestSeq}`;
    const client: RoomClient = {
      id: clientId,
      name: sanitizeName(opts.requestedName, fallbackName),
      isCreator: opts.isCreator,
      socket,
    };

    socket.addEventListener("open", () => {
      const coldRoom = !room.hasActivity && room.messages.length === 0 && room.playback.updatedAt <= room.createdAt;
      room.clients.set(clientId, client);
      room.lastActivityAt = Date.now();
      this.ensureRedisSyncLoop(room);
      let joinMsg: ChatMessage | null = null;
      if (!opts.reconnect) {
        joinMsg = pushRoomSystemMessage(room, `${client.name} bergabung ke room`);
      }
      this.send(client.socket, buildRoomInitPayload(room, client, this.listViewers(room), coldRoom));
      this.broadcastPresence(room);
      if (joinMsg) {
        for (const other of room.clients.values()) {
          if (other.id !== clientId) this.send(other.socket, { type: "chat", message: joinMsg });
        }
        void this.saveRoom(room);
      }
    });

    socket.addEventListener("message", (event) => {
      if (typeof event.data !== "string") return;
      const result = handleRoomMessage(
        room,
        client,
        event.data,
        {
          sendToClient: (payload) => this.send(client.socket, payload),
          broadcastAll: (payload) => this.broadcast(room, payload),
          broadcastOthers: (payload) => {
            for (const other of room.clients.values()) {
              if (other.id !== clientId) this.send(other.socket, payload);
            }
          },
          getViewers: () => this.listViewers(room),
        },
        this.secret,
      );
      if (result instanceof Promise) {
        void result.then((res) => {
          if (res.stateChanged) void this.saveRoom(room);
        });
      } else if (result.stateChanged) {
        void this.saveRoom(room);
      }
    });

    socket.addEventListener("close", () => {
      if (!room.clients.delete(clientId)) return;
      room.lastActivityAt = Date.now();
      if (this.rooms.has(room.id)) {
        this.broadcastPresence(room);
        const leaveMsg = pushRoomSystemMessage(room, `${client.name} keluar dari room`);
        this.broadcast(room, { type: "chat", message: leaveMsg });
        void this.saveRoom(room);
      }
      if (room.clients.size === 0 && room.syncTimer !== undefined) {
        clearInterval(room.syncTimer);
        room.syncTimer = undefined;
      }
    });

    return client;
  }

  private listViewers(room: Room) {
    return Array.from(room.clients.values()).map((c) => ({
      id: c.id,
      name: c.name,
      isCreator: c.isCreator,
    }));
  }

  private broadcastPresence(room: Room): void {
    this.broadcast(room, {
      type: "presence",
      viewers: this.listViewers(room),
    });
  }

  private send(socket: WebSocket, payload: unknown): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload));
    }
  }

  private broadcast(room: Room, payload: unknown): void {
    const json = JSON.stringify(payload);
    for (const client of room.clients.values()) {
      if (client.socket.readyState === WebSocket.OPEN) {
        client.socket.send(json);
      }
    }
  }
}
