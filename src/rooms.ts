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

export interface RoomClient {
  id: string;
  name: string;
  isCreator: boolean;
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
  syncTimer?: ReturnType<typeof setInterval>;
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

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const clean = raw.trim().replace(/\s+/g, " ").slice(0, 24);
  return clean || fallback;
}

function parseReplyRef(raw: unknown, messages?: ChatMessage[]): ChatReplyRef | undefined {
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
    if (!this.secret) return undefined;
    return await hmacSign(`${roomId}:${fileId}`, this.secret);
  }

  async verifyRoomFileToken(roomId: string, token: string): Promise<string | null> {
    if (!this.secret) return null;
    const verified = await hmacVerify(token, this.secret);
    if (!verified || !verified.startsWith(`${roomId}:`)) return null;
    return verified.slice(roomId.length + 1) || null;
  }

  async addToQueue(room: Room, file: DriveFileMeta, addedBy: string): Promise<QueueItem[]> {
    if (room.queue.length >= 25) {
      throw new Error("Antrean penuh (maksimal 25 film).");
    }
    const item: QueueItem = {
      ...file,
      queueId: randomToken(6),
      addedBy,
      fileToken: await this.signRoomFile(room.id, file.id),
    };
    room.queue.push(item);
    room.hasActivity = true;
    room.lastActivityAt = Date.now();
    this.broadcast(room, { type: "queue", queue: room.queue });
    await this.saveRoom(room);
    return room.queue;
  }

  async removeFromQueue(room: Room, queueId: string): Promise<QueueItem[]> {
    const next = room.queue.filter((item) => item.queueId !== queueId);
    if (next.length === room.queue.length) return room.queue;
    room.queue = next;
    room.hasActivity = true;
    room.lastActivityAt = Date.now();
    this.broadcast(room, { type: "queue", queue: room.queue });
    await this.saveRoom(room);
    return room.queue;
  }

  async advanceQueue(
    room: Room,
    actor: string,
    expectedCurrentFileId?: string,
    targetQueueId?: string,
  ): Promise<DriveFileMeta | null> {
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
    room.activeFileToken = next.fileToken ?? await this.signRoomFile(room.id, next.id);
    room.playback = {
      action: "play",
      playing: true,
      time: 0,
      updatedAt: now,
      actor,
    };
    room.hasActivity = true;
    room.lastActivityAt = now;

    this.broadcast(room, {
      type: "track",
      file: room.file,
      fileToken: room.activeFileToken,
      queue: room.queue,
      playback: { ...room.playback, currentTime: 0 },
      actor,
    });
    await this.saveRoom(room);
    return room.file;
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
        joinMsg = this.pushSystemMessage(room, `${client.name} bergabung ke room`);
      }
      this.send(client.socket, {
        type: "init",
        clientId,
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
        viewers: this.listViewers(room),
      });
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
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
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
          return;
        }
        const now = Date.now();
        room.playback = {
          action,
          playing: action === "play" ? true : action === "pause" ? false : room.playback.playing,
          time,
          updatedAt: now,
          actor: client.name,
        };
        room.hasActivity = true;
        this.broadcast(room, {
          type: "sync",
          action,
          playing: room.playback.playing,
          time: room.playback.time,
          updatedAt: now,
          actor: client.name,
          senderId: client.id,
        });
        void this.saveRoom(room);
      } else if (msg.type === "heartbeat") {
        this.send(client.socket, {
          type: "state",
          playing: room.playback.playing,
          currentTime: computeCurrentTime(room.playback),
          actor: room.playback.actor,
        });
      } else if (msg.type === "rename") {
        client.name = sanitizeName(msg.name, client.name);
        this.broadcastPresence(room);
      } else if (msg.type === "next") {
        void this.advanceQueue(
          room,
          client.name,
          typeof msg.currentFileId === "string" ? msg.currentFileId : undefined,
          typeof msg.queueId === "string" ? msg.queueId : undefined,
        );
      } else if (msg.type === "queue_remove") {
        if (typeof msg.queueId === "string") void this.removeFromQueue(room, msg.queueId);
      } else if (msg.type === "state_restore") {
        // Restore state onto a freshly recycled serverless instance before it has newer activity.
        const isColdInstance = !room.hasActivity && room.messages.every((m) => m.kind === "system");
        if (!isColdInstance) return;

        let changed = false;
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
          for (const other of room.clients.values()) {
            if (other.id !== clientId) {
              this.send(other.socket, {
                type: "sync",
                action: room.playback.action ?? (room.playback.playing ? "play" : "pause"),
                playing: room.playback.playing,
                time: room.playback.time,
                updatedAt: room.playback.updatedAt,
                actor: room.playback.actor,
                senderId: client.id,
              });
            }
          }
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
              if (!existingIds.has(m.id)) {
                for (const other of room.clients.values()) {
                  if (other.id !== clientId) this.send(other.socket, { type: "chat", message: m });
                }
              }
            }
            changed = true;
          }
        }
        if (changed) {
          room.hasActivity = true;
          void this.saveRoom(room);
        }
      } else if (msg.type === "chat") {
        if (typeof msg.text !== "string") return;
        const text = msg.text.trim().slice(0, 500);
        if (!text) return;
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
        this.broadcast(room, { type: "chat", message: chatMsg });
        void this.saveRoom(room);
      }
    });

    socket.addEventListener("close", () => {
      if (!room.clients.delete(clientId)) return;
      room.lastActivityAt = Date.now();
      if (this.rooms.has(room.id)) {
        this.broadcastPresence(room);
        const leaveMsg = this.pushSystemMessage(room, `${client.name} keluar dari room`);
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

  private pushSystemMessage(room: Room, text: string): ChatMessage {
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
