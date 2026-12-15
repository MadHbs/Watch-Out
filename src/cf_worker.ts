import { DurableObject } from "cloudflare:workers";
import {
  type CfWebSocketLike,
  type CfWorkerEnv,
  createCloudflareHandler,
  RoomDirectoryCore,
  WatchRoomCore,
} from "./cf_store.ts";

/** Global SQLite-backed directory tracking active watch rooms across the Worker. */
export class RoomDirectoryDO extends DurableObject<CfWorkerEnv> {
  private core: RoomDirectoryCore;

  constructor(ctx: DurableObjectState, env: CfWorkerEnv) {
    super(ctx, env);
    this.core = new RoomDirectoryCore(ctx.storage.sql);
  }

  fetch(req: Request): Promise<Response> {
    return this.core.fetch(req);
  }
}

/** Per-room SQLite + WebSocket Hibernation Durable Object for sync, chat, and queue state. */
export class WatchRoomDO extends DurableObject<CfWorkerEnv> {
  private core: WatchRoomCore;

  constructor(ctx: DurableObjectState, env: CfWorkerEnv) {
    super(ctx, env);
    this.core = new WatchRoomCore({
      sql: ctx.storage.sql,
      env,
      acceptWebSocket: (ws) => ctx.acceptWebSocket(ws),
      getWebSockets: () => ctx.getWebSockets() as CfWebSocketLike[],
      makeWebSocketPair: () => {
        const pair = new WebSocketPair();
        return [pair[0] as CfWebSocketLike, pair[1] as CfWebSocketLike];
      },
      createUpgradeResponse: (clientSocket) =>
        new Response(null, { status: 101, webSocket: clientSocket } as ResponseInit),
      waitUntil: (p) => ctx.waitUntil(p),
    });
  }

  fetch(req: Request): Promise<Response> {
    return this.core.fetch(req);
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    return this.core.webSocketMessage(ws as CfWebSocketLike, message);
  }

  webSocketClose(ws: WebSocket): Promise<void> {
    return this.core.webSocketClose(ws as CfWebSocketLike);
  }

  webSocketError(ws: WebSocket): Promise<void> {
    return this.core.webSocketError(ws as CfWebSocketLike);
  }
}

export default {
  fetch(req: Request, env: CfWorkerEnv): Promise<Response> {
    return createCloudflareHandler(env)(req);
  },
};
