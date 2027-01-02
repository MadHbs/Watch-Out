import worker from "../cloudflare/worker.js";
import {
  DEFAULT_ADMIN_DRIVE_EMAIL,
  parseAppUsers,
  parseDriveFolderId,
  parseServiceAccountConfig,
  SessionStore,
  signServiceAccountJwt,
} from "../src/auth.ts";
import {
  type CfWebSocketLike,
  type CfWorkerEnv,
  createCloudflareHandler,
  RoomDirectoryCore,
  type SqlStorageLike,
  WatchRoomCore,
} from "../src/cf_store.ts";
import {
  buildBoundedRange,
  fetchDriveFileMeta,
  getDriveSeriesDetail,
  listDriveSeries,
  listDriveVideos,
  parseDriveFileId,
} from "../src/drive.ts";
import { RoomStore } from "../src/rooms.ts";
import { createHandler, resolveRedisConfig } from "../src/server.ts";
import { clearTmdbMemoryCache, lookupTmdbMetadata, lookupTmdbTrailer, parseMediaQuery } from "../src/tmdb.ts";

function assertEquals<T>(actual: T, expected: T): void {
  if (actual !== expected) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertMatch(actual: string, pattern: RegExp): void {
  if (!pattern.test(actual)) {
    throw new Error(`Expected "${actual}" to match ${pattern}`);
  }
}

function assertStringIncludes(actual: string, needle: string): void {
  if (!actual.includes(needle)) {
    throw new Error(`Expected string to include "${needle}"`);
  }
}

function makeTestApp(mockFetch?: typeof fetch) {
  const sessions = new SessionStore({
    clientId: "test-client-id",
    clientSecret: "test-client-secret",
    sessionSecret: "test-session-secret-1234567890",
    appUsers: parseAppUsers("Jihan:pass-j,Najmi:pass-n,Umi:pass-u"),
  });
  const rooms = new RoomStore();
  const handler = createHandler({ sessions, rooms, fetchFn: mockFetch });
  return { sessions, rooms, handler };
}

Deno.test("parseDriveFileId handles share URLs, query URLs, raw IDs, and invalid input", () => {
  assertEquals(
    parseDriveFileId("https://drive.google.com/file/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ/view?usp=sharing"),
    "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
  );
  assertEquals(
    parseDriveFileId("https://drive.google.com/open?id=1aBcDeFgHiJkLmNoPqRsTuVwXyZ"),
    "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
  );
  assertEquals(
    parseDriveFileId("1aBcDeFgHiJkLmNoPqRsTuVwXyZ"),
    "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
  );
  assertEquals(parseDriveFileId("https://example.com/video.mp4"), null);
  assertEquals(parseDriveFileId("short"), null);
  assertEquals(buildBoundedRange(null), "bytes=0-4194303");
  assertEquals(buildBoundedRange("bytes=0-"), "bytes=0-4194303");
  assertEquals(buildBoundedRange("bytes=100-500"), "bytes=100-500");
  assertEquals(buildBoundedRange("bytes=0-99999999"), "bytes=0-4194303");
});

Deno.test("fetchDriveFileMeta surfaces specific Google Drive API error reasons", async () => {
  const errFetch = (reason: string): typeof fetch => () =>
    Promise.resolve(
      Response.json({ error: { message: "API error", errors: [{ reason }] } }, { status: 403 }),
    );

  let msg1 = "";
  try {
    await fetchDriveFileMeta("1aBcDeFgHiJkLmNoPqRsTuVwXyZ", "tok", errFetch("accessNotConfigured"));
  } catch (e) {
    msg1 = (e as Error).message;
  }
  assertStringIncludes(msg1, "Google Drive API belum diaktifkan");

  let msg2 = "";
  try {
    await fetchDriveFileMeta("1aBcDeFgHiJkLmNoPqRsTuVwXyZ", "tok", errFetch("insufficientPermissions"));
  } catch (e) {
    msg2 = (e as Error).message;
  }
  assertStringIncludes(msg2, "Izin Google Drive belum dicentang");
});

Deno.test("listDriveVideos escapes search query and /api/drive/videos requires auth", async () => {
  let seenUrl = "";
  const mockFetch: typeof fetch = (input) => {
    seenUrl = String(input);
    return Promise.resolve(
      Response.json({
        nextPageToken: "p2",
        files: [
          {
            id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
            name: "Batman's Movie.mp4",
            mimeType: "video/mp4",
            size: "1234567",
            thumbnailLink: "https://lh3.googleusercontent.com/thumb",
          },
        ],
      }),
    );
  };

  const direct = await listDriveVideos("tok", { q: "Bat'man" }, mockFetch);
  assertEquals(direct.files.length, 1);
  assertStringIncludes(new URL(seenUrl).searchParams.get("q") ?? "", "name contains 'Bat\\'man'");

  const { sessions, handler } = makeTestApp(mockFetch);
  const unauthRes = await handler(new Request("http://localhost/api/drive/videos"));
  assertEquals(unauthRes.status, 401);

  const appCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];
  const noGoogleRes = await handler(
    new Request("http://localhost/api/drive/videos", { headers: { cookie: appCookie } }),
  );
  assertEquals(noGoogleRes.status, 401);

  const { cookie } = await sessions.createSession({
    userId: "user-1",
    name: "Andi",
    accessToken: "tok",
    expiresAt: Date.now() + 3600_000,
  });
  const okRes = await handler(
    new Request("http://localhost/api/drive/videos?q=Batman", {
      headers: { cookie: `${appCookie}; ${cookie.split(";")[0]}` },
    }),
  );
  assertEquals(okRes.status, 200);
  const body = await okRes.json();
  assertEquals(body.nextPageToken, "p2");
  assertEquals(body.files[0].name, "Batman's Movie.mp4");
});

Deno.test("private room enforces creator session and invite link key", async () => {
  const mockFetch: typeof fetch = (input, init) => {
    const url = String(input);
    if (url.includes("alt=media")) {
      const range = new Headers(init?.headers).get("range");
      return Promise.resolve(
        new Response(range ? "chunk" : "full", {
          status: range ? 206 : 200,
          headers: {
            "content-type": "video/mp4",
            ...(range ? { "content-range": "bytes 0-4/100", "content-length": "5" } : {}),
          },
        }),
      );
    }
    return Promise.resolve(
      Response.json({
        id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
        name: "Movie Night.mp4",
        mimeType: "video/mp4",
        size: "100",
      }),
    );
  };

  const { sessions, handler } = makeTestApp(mockFetch);

  // Unauthenticated room creation fails.
  const unauthRes = await handler(
    new Request("http://localhost/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ driveInput: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ" }),
    }),
  );
  assertEquals(unauthRes.status, 401);

  const appCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];
  const { cookie } = await sessions.createSession({
    userId: "user-1",
    name: "Andi",
    accessToken: "token-1",
    expiresAt: Date.now() + 3600_000,
  });
  const cookieHeader = `${appCookie}; ${cookie.split(";")[0]}`;

  const createRes = await handler(
    new Request("http://localhost/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: cookieHeader },
      body: JSON.stringify({
        driveInput: "https://drive.google.com/file/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ/view",
      }),
    }),
  );
  assertEquals(createRes.status, 201);
  const { roomId, roomUrl } = await createRes.json();
  assertMatch(roomUrl, new RegExp(`^/r/${roomId}\\?key=.+$`));

  // Guest without key is blocked.
  const noKeyRes = await handler(new Request(`http://localhost/r/${roomId}`));
  assertEquals(noKeyRes.status, 403);

  // Guest with wrong key is blocked.
  const wrongKeyRes = await handler(new Request(`http://localhost/r/${roomId}?key=wrong-key`));
  assertEquals(wrongKeyRes.status, 403);

  // Creator without ?key= is allowed via session cookie.
  const creatorRes = await handler(
    new Request(`http://localhost/r/${roomId}`, { headers: { cookie: cookieHeader } }),
  );
  assertEquals(creatorRes.status, 200);
  assertStringIncludes(await creatorRes.text(), "Movie Night.mp4");

  // Guest with valid invite link is allowed directly without login.
  const guestRes = await handler(new Request(`http://localhost${roomUrl}`));
  assertEquals(guestRes.status, 200);

  // Video proxy forwards Range header for valid invite key, blocks missing key.
  const blockedVideo = await handler(new Request(`http://localhost/api/rooms/${roomId}/video`));
  assertEquals(blockedVideo.status, 403);

  const key = new URL(`http://localhost${roomUrl}`).searchParams.get("key")!;
  const videoRes = await handler(
    new Request(`http://localhost/api/rooms/${roomId}/video?key=${encodeURIComponent(key)}`, {
      headers: { range: "bytes=0-4" },
    }),
  );
  assertEquals(videoRes.status, 206);
  assertEquals(videoRes.headers.get("content-range"), "bytes 0-4/100");
  assertEquals(await videoRes.text(), "chunk");

  // Guest cannot delete room; creator can.
  const delGuest = await handler(
    new Request(`http://localhost/api/rooms/${roomId}`, { method: "DELETE" }),
  );
  assertEquals(delGuest.status, 403);

  const delCreator = await handler(
    new Request(`http://localhost/api/rooms/${roomId}`, {
      method: "DELETE",
      headers: { cookie: cookieHeader },
    }),
  );
  assertEquals(delCreator.status, 200);

  const afterDel = await handler(new Request(`http://localhost${roomUrl}`));
  assertEquals(afterDel.status, 404);
});

Deno.test("app login gates dashboard and Google OAuth ?next=picker redirects to openPicker=1", async () => {
  const mockFetch: typeof fetch = (input) => {
    const url = String(input);
    if (url.includes("oauth2.googleapis.com/token")) {
      return Promise.resolve(Response.json({ access_token: "g-tok", expires_in: 3600 }));
    }
    return Promise.resolve(Response.json({ sub: "g-user-1", name: "Ahmad" }));
  };
  const { handler } = makeTestApp(mockFetch);

  // Home page shows login form before authentication.
  const homeUnauth = await handler(new Request("http://localhost/"));
  assertStringIncludes(await homeUnauth.text(), "Masuk ke Watch-Out");

  // Wrong password or removed admin rejected.
  const badLogin = await handler(
    new Request("http://localhost/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "secret-password" }),
    }),
  );
  assertEquals(badLogin.status, 401);

  // Valid multi-user login (case-insensitive username) returns wo_app cookie.
  const okLogin = await handler(
    new Request("http://localhost/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "jihan", password: "pass-j" }),
    }),
  );
  assertEquals(okLogin.status, 200);
  const appCookie = okLogin.headers.get("set-cookie")!.split(";")[0];

  // /auth/google?next=picker redirects to Google with state cookie carrying |picker.
  const oauthStart = await handler(
    new Request("http://localhost/auth/google?next=picker", { headers: { cookie: appCookie } }),
  );
  assertEquals(oauthStart.status, 302);
  const authUrl = new URL(oauthStart.headers.get("location")!);
  const state = authUrl.searchParams.get("state")!;
  const stateCookie = oauthStart.headers.get("set-cookie")!.split(";")[0];

  // Callback redirects directly back to /?openPicker=1.
  const oauthDone = await handler(
    new Request(`http://localhost/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`, {
      headers: { cookie: `${appCookie}; ${stateCookie}` },
    }),
  );
  assertEquals(oauthDone.status, 302);
  assertEquals(oauthDone.headers.get("location"), "/?openPicker=1");
});

class MockSocket extends EventTarget {
  readyState = WebSocket.OPEN;
  sent: Record<string, unknown>[] = [];
  closed = false;

  send(data: string) {
    this.sent.push(JSON.parse(data));
  }

  close() {
    this.readyState = WebSocket.CLOSED;
    this.closed = true;
    this.dispatchEvent(new Event("close"));
  }

  triggerOpen() {
    this.dispatchEvent(new Event("open"));
  }

  triggerMessage(payload: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(payload) }));
  }
}

Deno.test("WebSocket sync rejects unauthorized upgrade and broadcasts play/pause across viewers", async () => {
  const { sessions, rooms, handler } = makeTestApp();
  const { session } = await sessions.createSession({
    userId: "host-1",
    name: "Host",
    accessToken: "token",
    expiresAt: Date.now() + 3600_000,
  });
  const room = await rooms.createRoom(session, {
    id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
    name: "Film.mp4",
    mimeType: "video/mp4",
  });

  // Unauthorized WS upgrade is rejected with 403; authorized non-WS gets 426.
  const badWsRes = await handler(new Request(`http://localhost/ws?roomId=${room.id}`));
  assertEquals(badWsRes.status, 403);

  const nonUpgradeRes = await handler(
    new Request(`http://localhost/ws?roomId=${room.id}&key=${encodeURIComponent(room.inviteSecret)}`),
  );
  assertEquals(nonUpgradeRes.status, 426);

  const sockA = new MockSocket();
  const sockB = new MockSocket();
  rooms.attachClient(room, sockA as unknown as WebSocket, { isCreator: true, requestedName: "Andi" });
  rooms.attachClient(room, sockB as unknown as WebSocket, { isCreator: false, requestedName: "Budi" });

  sockA.triggerOpen();
  sockB.triggerOpen();

  const initA = sockA.sent.find((m) => m.type === "init");
  assertEquals(initA?.fileName, "Film.mp4");
  assertEquals(initA?.isCreator, true);

  sockA.triggerMessage({ type: "sync", action: "play", time: 12.5 });
  const playEvtB = sockB.sent.findLast((m) => m.type === "sync");
  assertEquals(playEvtB?.action, "play");
  assertEquals(playEvtB?.playing, true);
  assertEquals(playEvtB?.time, 12.5);
  assertEquals(playEvtB?.actor, "Andi");

  sockB.triggerMessage({ type: "sync", action: "pause", time: 25.0 });
  const pauseEvtA = sockA.sent.findLast((m) => m.type === "sync");
  assertEquals(pauseEvtA?.action, "pause");
  assertEquals(pauseEvtA?.playing, false);
  assertEquals(pauseEvtA?.time, 25.0);
  assertEquals(pauseEvtA?.actor, "Budi");

  // Chat ignores whitespace and broadcasts valid messages + keeps history for new joiners.
  sockA.triggerMessage({ type: "chat", text: "   " });
  assertEquals(sockB.sent.some((m) => m.type === "chat"), false);

  sockA.triggerMessage({ type: "chat", text: "Halo semua!" });
  const chatEvtB = sockB.sent.findLast((m) => m.type === "chat") as
    | { message: { id: string; sender: string; text: string } }
    | undefined;
  assertEquals(chatEvtB?.message.sender, "Andi");
  assertEquals(chatEvtB?.message.text, "Halo semua!");

  sockB.triggerMessage({
    type: "chat",
    text: "Siap nonton!",
    replyTo: { id: chatEvtB!.message.id },
  });
  const replyEvtA = sockA.sent.findLast((m) => m.type === "chat") as
    | { message: { sender: string; text: string; replyTo?: { id: string; sender: string; text: string } } }
    | undefined;
  assertEquals(replyEvtA?.message.sender, "Budi");
  assertEquals(replyEvtA?.message.text, "Siap nonton!");
  assertEquals(replyEvtA?.message.replyTo?.id, chatEvtB?.message.id);
  assertEquals(replyEvtA?.message.replyTo?.sender, "Andi");
  assertEquals(replyEvtA?.message.replyTo?.text, "Halo semua!");

  const sockC = new MockSocket();
  rooms.attachClient(room, sockC as unknown as WebSocket, { isCreator: false, requestedName: "Citra" });
  sockC.triggerOpen();
  const joinEvtB = sockB.sent.findLast((m) => m.type === "chat") as
    | { message: { kind?: string; text: string } }
    | undefined;
  assertEquals(joinEvtB?.message.kind, "system");
  assertEquals(joinEvtB?.message.text, "Citra bergabung ke room");

  const initC = sockC.sent.find((m) => m.type === "init") as
    | { messages: Array<{ kind?: string; text: string }> }
    | undefined;
  assertEquals(initC?.messages.length, 5);
  assertEquals(initC?.messages[0].kind, "system");
  assertEquals(initC?.messages[0].text, "Andi bergabung ke room");
  assertEquals(initC?.messages[2].text, "Halo semua!");
  assertEquals(initC?.messages[3].text, "Siap nonton!");
  assertEquals(initC?.messages[4].text, "Citra bergabung ke room");

  sockC.close();
  const leaveEvtB = sockB.sent.findLast((m) => m.type === "chat") as
    | { message: { kind?: string; text: string } }
    | undefined;
  assertEquals(leaveEvtB?.message.kind, "system");
  assertEquals(leaveEvtB?.message.text, "Citra keluar dari room");

  await rooms.closeRoom(room.id);
  assertEquals(sockA.closed, true);
  assertEquals(sockB.closed, true);
  // Closing the room must not append spurious leave messages after room_closed.
  const msgTypesAfterClose = sockB.sent.slice(-2).map((m) => m.type);
  assertEquals(msgTypesAfterClose.includes("room_closed"), true);
  assertEquals(sockB.sent.at(-1)?.type, "room_closed");
});

Deno.test("GET /api/rooms lists active rooms for logged-in users and removes closed rooms", async () => {
  const mockFetch: typeof fetch = (input) => {
    const url = String(input);
    if (url.includes("googleapis.com/drive/v3/files/")) {
      return Promise.resolve(
        Response.json({
          id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
          name: "Nobar Akhir Pekan.mp4",
          mimeType: "video/mp4",
        }),
      );
    }
    return Promise.resolve(new Response("ok"));
  };
  const { sessions, handler } = makeTestApp(mockFetch);

  const unauthRes = await handler(new Request("http://localhost/api/rooms"));
  assertEquals(unauthRes.status, 401);

  const loginHost = await handler(
    new Request("http://localhost/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "Jihan", password: "pass-j" }),
    }),
  );
  const hostAppCookie = loginHost.headers.get("set-cookie")!.split(";")[0];
  const { cookie: googleCookie } = await sessions.createSession({
    userId: "user-jihan",
    name: "Jihan",
    accessToken: "token-j",
    expiresAt: Date.now() + 3600_000,
  });
  const hostCookies = `${hostAppCookie}; ${googleCookie.split(";")[0]}`;

  const createRes = await handler(
    new Request("http://localhost/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: hostCookies },
      body: JSON.stringify({ driveInput: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ" }),
    }),
  );
  assertEquals(createRes.status, 201);
  const { roomId, roomUrl } = await createRes.json();
  const roomKey = new URL(`http://localhost${roomUrl}`).searchParams.get("key")!;

  const loginPeer = await handler(
    new Request("http://localhost/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "Najmi", password: "pass-n" }),
    }),
  );
  const peerCookie = loginPeer.headers.get("set-cookie")!.split(";")[0];

  const listRes = await handler(
    new Request("http://localhost/api/rooms", { headers: { cookie: peerCookie } }),
  );
  assertEquals(listRes.status, 200);
  const listBody = await listRes.json() as {
    rooms: Array<{ id: string; fileName: string; creatorName: string; roomUrl: string }>;
  };
  assertEquals(listBody.rooms.length, 1);
  assertEquals(listBody.rooms[0].id, roomId);
  assertEquals(listBody.rooms[0].fileName, "Nobar Akhir Pekan.mp4");
  assertEquals(listBody.rooms[0].creatorName, "Jihan");
  assertEquals(listBody.rooms[0].roomUrl, roomUrl);

  const peerRoomHtml = await (
    await handler(new Request(`http://localhost${roomUrl}`, { headers: { cookie: peerCookie } }))
  ).text();
  assertStringIncludes(peerRoomHtml, '"defaultName":"Najmi"');

  const guestRoomHtml = await (await handler(new Request(`http://localhost${roomUrl}`))).text();
  assertStringIncludes(guestRoomHtml, '"defaultName":null');
  assertStringIncludes(guestRoomHtml, 'id="name-modal"');
  assertStringIncludes(guestRoomHtml, 'id="guest-name-form"');

  const delRes = await handler(
    new Request(`http://localhost/api/rooms/${roomId}?key=${encodeURIComponent(roomKey)}`, {
      method: "DELETE",
      headers: { cookie: hostCookies },
    }),
  );
  assertEquals(delRes.status, 200);

  const afterDelRes = await handler(
    new Request("http://localhost/api/rooms", { headers: { cookie: peerCookie } }),
  );
  assertEquals(afterDelRes.status, 200);
  const afterBody = await afterDelRes.json() as { rooms: unknown[] };
  assertEquals(afterBody.rooms.length, 0);
});

Deno.test("PWA manifest, service worker, PNG icons, and mobile standalone tags work", async () => {
  const { sessions, rooms, handler } = makeTestApp();

  const manifestRes = await handler(new Request("http://localhost/manifest.webmanifest"));
  assertEquals(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assertEquals(manifest.display, "standalone");
  assertEquals(manifest.icons.length, 2);

  const swRes = await handler(new Request("http://localhost/sw.js"));
  assertEquals(swRes.status, 200);
  assertStringIncludes(await swRes.text(), "self.addEventListener");

  const iconRes = await handler(new Request("http://localhost/icon-192.png"));
  assertEquals(iconRes.status, 200);
  const iconBytes = new Uint8Array(await iconRes.arrayBuffer());
  assertEquals(iconBytes[0], 137);
  assertEquals(iconBytes[1], 80);
  assertEquals(iconBytes[2], 78);
  assertEquals(iconBytes[3], 71);

  for (const path of ["/logo.png", "/apple-touch-icon.png", "/icon-512.png"]) {
    const res = await handler(new Request(`http://localhost${path}`));
    assertEquals(res.status, 200);
    const bytes = new Uint8Array(await res.arrayBuffer());
    assertEquals(bytes[0], 137);
    assertEquals(bytes[1], 80);
    assertEquals(bytes[2], 78);
    assertEquals(bytes[3], 71);
  }

  const homeHtml = await (await handler(new Request("http://localhost/"))).text();
  assertStringIncludes(homeHtml, 'src="/logo.png"');
  assertStringIncludes(homeHtml, 'id="app-loader"');
  assertStringIncludes(homeHtml, "liquid-glass");
  assertStringIncludes(homeHtml, 'id="toggle-pass"');
  assertStringIncludes(homeHtml, 'name="apple-mobile-web-app-capable" content="yes"');
  assertStringIncludes(homeHtml, "viewport-fit=cover");
  assertEquals(homeHtml.includes("\u2014"), false);

  const authAppCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];
  const dashHtml = await (
    await handler(new Request("http://localhost/", { headers: { cookie: authAppCookie } }))
  ).text();
  assertStringIncludes(dashHtml, "quick-dock");
  assertStringIncludes(dashHtml, 'id="app-loader"');
  assertEquals(dashHtml.includes("\u2014"), false);

  const { session } = await sessions.createSession({
    userId: "host-1",
    name: "Host",
    accessToken: "token",
    expiresAt: Date.now() + 3600_000,
  });
  const room = await rooms.createRoom(session, {
    id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
    name: "Film.mp4",
    mimeType: "video/mp4",
  });
  const roomHtml = await (
    await handler(new Request(`http://localhost/r/${room.id}?key=${encodeURIComponent(room.inviteSecret)}`))
  ).text();
  assertStringIncludes(roomHtml, 'rel="manifest" href="/manifest.webmanifest"');
  assertStringIncludes(roomHtml, 'id="fs-back-btn"');
  assertStringIncludes(roomHtml, 'id="fs-chat-btn"');
  assertStringIncludes(roomHtml, 'id="fs-chat-drawer"');
  assertStringIncludes(roomHtml, 'id="fs-chat-form"');
  assertStringIncludes(roomHtml, 'id="chat-reply-bar"');
  assertStringIncludes(roomHtml, 'id="fs-chat-reply-bar"');
  assertStringIncludes(roomHtml, ".chat-msg.is-me");
  assertStringIncludes(roomHtml, ".chat-msg.is-other");
  assertStringIncludes(roomHtml, 'id="video-clock"');
  assertStringIncludes(roomHtml, 'id="fs-clock"');
  assertEquals(roomHtml.includes("\u2014"), false);
});

Deno.test("stateless session cookie and Redis RoomStore hydrate across serverless instances", async () => {
  const cfg = {
    clientId: "cid",
    clientSecret: "csec",
    sessionSecret: "shared-secret-across-instances-1234",
    appUsers: parseAppUsers("Jihan:p1,Najmi:p2,Umi:p3"),
  };
  const instanceA = new SessionStore(cfg);
  const instanceB = new SessionStore(cfg);

  const { session, cookie } = await instanceA.createSession({
    userId: "g-1",
    name: "Jihan",
    accessToken: "acc-1",
    refreshToken: "ref-1",
    expiresAt: Date.now() + 3600_000,
  });
  const hydrated = await instanceB.getSession(
    new Request("http://localhost/", { headers: { cookie: cookie.split(";")[0] } }),
  );
  assertEquals(hydrated?.userId, "g-1");
  assertEquals(hydrated?.accessToken, "acc-1");
  assertEquals(hydrated?.refreshToken, "ref-1");

  const kv = new Map<string, string>();
  let redisGets = 0;
  const redisFetch: typeof fetch = async (_url, init) => {
    const args = JSON.parse(String(init?.body)) as string[];
    const cmd = args[0];
    if (cmd === "SET") {
      kv.set(args[1], args[2]);
      return Response.json({ result: "OK" });
    }
    if (cmd === "GET") {
      redisGets++;
      return Response.json({ result: kv.get(args[1]) ?? null });
    }
    if (cmd === "DEL") {
      kv.delete(args[1]);
      return Response.json({ result: 1 });
    }
    return Response.json({ result: null });
  };

  const roomsA = new RoomStore({ url: "https://redis.test", token: "tok" }, redisFetch);
  const roomsB = new RoomStore({ url: "https://redis.test", token: "tok" }, redisFetch);

  const created = await roomsA.createRoom(session, {
    id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
    name: "Shared.mp4",
    mimeType: "video/mp4",
  });
  const loaded = await roomsB.getRoom(created.id);
  assertEquals(loaded?.file.name, "Shared.mp4");
  assertEquals(loaded?.inviteSecret, created.inviteSecret);

  const getsBeforeFastPath = redisGets;
  const fastLoaded = await roomsB.getRoom(created.id, undefined, { preferLocal: true });
  assertEquals(fastLoaded?.file.name, "Shared.mp4");
  assertEquals(redisGets, getsBeforeFastPath);

  await roomsA.closeRoom(created.id);
  assertEquals(await roomsB.getRoom(created.id), undefined);

  // Without Redis, s1. encrypted room token still hydrates on a separate serverless instance.
  const statelessA = new RoomStore(undefined, fetch, cfg.sessionSecret);
  const statelessB = new RoomStore(undefined, fetch, cfg.sessionSecret);
  const sRoom = await statelessA.createRoom(session, {
    id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
    name: "Stateless.mp4",
    mimeType: "video/mp4",
  });
  assertMatch(sRoom.inviteSecret, /^s1\./);
  const hydratedRoom = await statelessB.getRoom(sRoom.id, sRoom.inviteSecret);
  assertEquals(hydratedRoom?.file.name, "Stateless.mp4");
  assertEquals(hydratedRoom?.creatorSession.accessToken, "acc-1");
});

Deno.test("room queue, Next advance, and signed file token streaming work", async () => {
  const streamedIds: string[] = [];
  const mockFetch: typeof fetch = (input) => {
    const url = String(input);
    if (url.includes("alt=media")) {
      const m = url.match(/\/files\/([^?]+)/);
      if (m) streamedIds.push(m[1]);
      return Promise.resolve(
        new Response("video-bytes", {
          status: 206,
          headers: { "content-type": "video/mp4", "content-range": "bytes 0-10/100" },
        }),
      );
    }
    return Promise.resolve(
      Response.json({
        id: "2zYxWvUtSrQpOnMlKjIhGfEdCbA",
        name: "Sequel.mp4",
        mimeType: "video/mp4",
        size: "200",
      }),
    );
  };

  const { sessions, rooms, handler } = makeTestApp(mockFetch);
  const { session } = await sessions.createSession({
    userId: "host-1",
    name: "Jihan",
    accessToken: "tok",
    expiresAt: Date.now() + 3600_000,
  });
  const room = await rooms.createRoom(session, {
    id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
    name: "Part 1.mp4",
    mimeType: "video/mp4",
  });

  // Wait: makeTestApp RoomStore has no secret; test with explicit secret on RoomStore.
  const secretRooms = new RoomStore(undefined, mockFetch, "queue-secret-1234567890");
  const sHandler = createHandler({ sessions, rooms: secretRooms, fetchFn: mockFetch });
  const sRoom = await secretRooms.createRoom(session, {
    id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
    name: "Part 1.mp4",
    mimeType: "video/mp4",
  });

  // Unauthorized queue add rejected.
  const badQueue = await sHandler(
    new Request(`http://localhost/api/rooms/${sRoom.id}/queue`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ driveInput: "2zYxWvUtSrQpOnMlKjIhGfEdCbA" }),
    }),
  );
  assertEquals(badQueue.status, 403);

  // Valid invite key adds movie to queue.
  const okQueue = await sHandler(
    new Request(`http://localhost/api/rooms/${sRoom.id}/queue?key=${encodeURIComponent(sRoom.inviteSecret)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ driveInput: "2zYxWvUtSrQpOnMlKjIhGfEdCbA", actorName: "Najmi" }),
    }),
  );
  assertEquals(okQueue.status, 201);
  const qData = await okQueue.json();
  assertEquals(qData.queue.length, 1);
  assertEquals(qData.queue[0].name, "Sequel.mp4");

  const sock = new MockSocket();
  secretRooms.attachClient(sRoom, sock as unknown as WebSocket, { isCreator: false, requestedName: "Najmi" });
  sock.triggerOpen();

  sock.triggerMessage({ type: "next", currentFileId: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ" });
  // Give async signRoomFile microtask a tick.
  await new Promise((r) => setTimeout(r, 10));
  const trackEvt = sock.sent.findLast((m) => m.type === "track") as
    | { file: { id: string; name: string }; fileToken: string; queue: unknown[] }
    | undefined;
  assertEquals(trackEvt?.file.name, "Sequel.mp4");
  assertEquals(trackEvt?.queue.length, 0);

  // Duplicate next with stale currentFileId is ignored.
  sock.triggerMessage({ type: "next", currentFileId: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ" });
  await new Promise((r) => setTimeout(r, 10));
  assertEquals(sock.sent.filter((m) => m.type === "track").length, 1);

  // Tampered ft rejected; valid ft streams the queued movie.
  const badFt = await sHandler(
    new Request(`http://localhost/api/rooms/${sRoom.id}/video?key=${encodeURIComponent(sRoom.inviteSecret)}&ft=tampered.sig`),
  );
  assertEquals(badFt.status, 403);

  const okFt = await sHandler(
    new Request(
      `http://localhost/api/rooms/${sRoom.id}/video?key=${encodeURIComponent(sRoom.inviteSecret)}&ft=${encodeURIComponent(trackEvt!.fileToken)}`,
    ),
  );
  assertEquals(okFt.status, 206);
  assertEquals(streamedIds.at(-1), "2zYxWvUtSrQpOnMlKjIhGfEdCbA");
  await okFt.body?.cancel();
  void room;
  void handler;
  void rooms;
});

Deno.test("reconnect skips duplicate join notice and state_restore recovers cold stateless room", async () => {
  const secret = "stateless-reconnect-secret-1234";
  const sessions = new SessionStore({
    clientId: "cid",
    clientSecret: "csec",
    sessionSecret: secret,
    appUsers: parseAppUsers("Jihan:p1"),
  });
  const instanceA = new RoomStore(undefined, fetch, secret);
  const instanceB = new RoomStore(undefined, fetch, secret);

  const { session } = await sessions.createSession({
    userId: "u-jihan",
    name: "Jihan",
    accessToken: "acc",
    expiresAt: Date.now() + 3600_000,
  });
  const origRoom = await instanceA.createRoom(session, {
    id: "1aBcDeFgHiJkLmNoPqRsTuVwXyZ",
    name: "Rekonstruksi.mp4",
    mimeType: "video/mp4",
  });

  // Simulate serverless recycle: instanceB hydrates from s1. key with empty messages & time=0.
  const coldRoom = await instanceB.getRoom(origRoom.id, origRoom.inviteSecret);
  assertEquals(Boolean(coldRoom), true);

  const sockA = new MockSocket();
  instanceB.attachClient(coldRoom!, sockA as unknown as WebSocket, {
    isCreator: true,
    requestedName: "Jihan",
    reconnect: true,
  });
  sockA.triggerOpen();

  const initA = sockA.sent.find((m) => m.type === "init") as
    | { coldRoom: boolean; messages: unknown[] }
    | undefined;
  assertEquals(initA?.coldRoom, true);
  assertEquals(initA?.messages.length, 0);

  // Client restores playback & chat messages onto the cold serverless instance.
  sockA.triggerMessage({
    type: "state_restore",
    playback: { playing: true, time: 425.5, updatedAt: Date.now(), actor: "Jihan" },
    messages: [
      { id: "m1", senderId: "s1", sender: "Jihan", text: "Masih lanjut menit 7!", sentAt: 1000 },
    ],
  });

  // A peer reconnecting right after gets warm state and restored chat without resetting to 00:00.
  const sockB = new MockSocket();
  instanceB.attachClient(coldRoom!, sockB as unknown as WebSocket, {
    isCreator: false,
    requestedName: "Najmi",
    reconnect: true,
  });
  sockB.triggerOpen();
  const initB = sockB.sent.find((m) => m.type === "init") as
    | { coldRoom: boolean; playback: { playing: boolean; currentTime: number }; messages: Array<{ text: string }> }
    | undefined;
  assertEquals(initB?.coldRoom, false);
  assertEquals(initB?.playback.playing, true);
  assertEquals(initB!.playback.currentTime >= 425.5, true);
  assertEquals(initB?.messages.length, 1);
  assertEquals(initB?.messages[0].text, "Masih lanjut menit 7!");
});

Deno.test("resolveRedisConfig supports UPSTASH_REDIS_REST_* and Vercel KV_REST_API_* env vars", () => {
  const fromEnv = (vars: Record<string, string>) => resolveRedisConfig((k) => vars[k]);
  assertEquals(fromEnv({}), undefined);
  assertEquals(
    fromEnv({ UPSTASH_REDIS_REST_URL: "https://u.test", UPSTASH_REDIS_REST_TOKEN: "t1" })?.url,
    "https://u.test",
  );
  assertEquals(
    fromEnv({ KV_REST_API_URL: "https://kv.test", KV_REST_API_TOKEN: "t2" })?.token,
    "t2",
  );
  assertEquals(
    fromEnv({ UPSTASH_KV_REST_API_URL: "https://ukv.test", UPSTASH_KV_REST_API_TOKEN: "t3" })?.url,
    "https://ukv.test",
  );
  assertEquals(
    fromEnv({ STORAGE_KV_REST_API_URL: "https://skv.test", STORAGE_KV_REST_API_TOKEN: "t4" })?.token,
    "t4",
  );
});

Deno.test("Cloudflare video proxy offloads streaming, caps 16MB range, and refreshes 401 tokens", async () => {
  const driveRequests: Array<{ url: string; auth: string | null; range: string | null }> = [];
  let failOnceWith401 = false;
  let oauthCalls = 0;

  const mockFetch: typeof fetch = (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    if (url.includes("oauth2.googleapis.com/token")) {
      oauthCalls++;
      return Promise.resolve(
        Response.json({ access_token: `refreshed-tok-${oauthCalls}`, expires_in: 3600 }),
      );
    }
    if (url.includes("alt=media")) {
      const auth = headers.get("authorization");
      driveRequests.push({ url, auth, range: headers.get("range") });
      if (failOnceWith401 && auth === "Bearer initial-access-tok") {
        return Promise.resolve(new Response("Unauthorized", { status: 401 }));
      }
      return Promise.resolve(
        new Response("chunk-bytes", {
          status: 206,
          headers: {
            "content-type": "application/octet-stream",
            "content-range": "bytes 0-10/99999999",
            "content-length": "11",
          },
        }),
      );
    }
    return Promise.resolve(Response.json({ id: "1FileProxyTestId", name: "Proxy.mp4", mimeType: "video/mp4" }));
  };

  const proxySecret = "shared-proxy-secret-abcdef123456";
  const sessions = new SessionStore({
    clientId: "cid",
    clientSecret: "csec",
    sessionSecret: "app-session-secret-1234567890",
    appUsers: parseAppUsers("Najmi:pass"),
  });
  const rooms = new RoomStore(undefined, mockFetch, "room-secret-1234567890");
  const handler = createHandler({
    sessions,
    rooms,
    fetchFn: mockFetch,
    videoProxy: { url: "https://proxy.watchout.workers.dev/", secret: proxySecret },
  });

  const { session } = await sessions.createSession({
    userId: "host-proxy",
    name: "Najmi",
    accessToken: "initial-access-tok",
    refreshToken: "refresh-tok-xyz",
    expiresAt: Date.now() + 3600_000,
  });
  const room = await rooms.createRoom(session, {
    id: "1FileProxyTestId",
    name: "Harry Potter.mp4",
    mimeType: "video/mp4",
  });

  const roomHtmlRes = await handler(
    new Request(`http://localhost/r/${room.id}?key=${encodeURIComponent(room.inviteSecret)}`),
  );
  assertEquals(roomHtmlRes.status, 200);
  const roomHtml = await roomHtmlRes.text();
  assertStringIncludes(roomHtml, "https://proxy.watchout.workers.dev/video?token=v1.");
  assertStringIncludes(roomHtml, '"useVideoProxy":true');

  const unauthStream = await handler(new Request(`http://localhost/api/rooms/${room.id}/stream-url`));
  assertEquals(unauthStream.status, 403);

  const streamUrlRes = await handler(
    new Request(`http://localhost/api/rooms/${room.id}/stream-url?key=${encodeURIComponent(room.inviteSecret)}`),
  );
  assertEquals(streamUrlRes.status, 200);
  const streamData = await streamUrlRes.json() as { url: string; proxied: boolean };
  assertEquals(streamData.proxied, true);
  assertMatch(streamData.url, /^https:\/\/proxy\.watchout\.workers\.dev\/video\?token=v1\./);

  // Worker health + security checks
  const workerEnv = {
    VIDEO_PROXY_SECRET: proxySecret,
    GOOGLE_CLIENT_ID: "cid",
    GOOGLE_CLIENT_SECRET: "csec",
    __fetch: mockFetch,
  };
  const healthRes = await worker.fetch(new Request("https://proxy.watchout.workers.dev/health"), workerEnv, {});
  assertEquals(healthRes.status, 200);
  assertEquals(healthRes.headers.get("access-control-allow-origin"), "*");

  const badTokRes = await worker.fetch(
    new Request("https://proxy.watchout.workers.dev/video?token=v1.bad.sig"),
    workerEnv,
    {},
  );
  assertEquals(badTokRes.status, 403);

  // Worker decrypts ticket, caps open/huge range to 16 MB, and falls back mime from octet-stream -> video/mp4.
  const proxyRes = await worker.fetch(
    new Request(streamData.url, { headers: { Range: "bytes=0-99999999" } }),
    workerEnv,
    {},
  );
  assertEquals(proxyRes.status, 206);
  assertEquals(proxyRes.headers.get("access-control-allow-origin"), "*");
  assertEquals(proxyRes.headers.get("content-type"), "video/mp4");
  assertEquals(driveRequests.at(-1)?.range, `bytes=0-${16 * 1024 * 1024 - 1}`);
  assertEquals(await proxyRes.text(), "chunk-bytes");

  // Worker refreshes expired Google access token on 401 automatically.
  failOnceWith401 = true;
  const freshUrlRes = await handler(
    new Request(`http://localhost/api/rooms/${room.id}/stream-url?key=${encodeURIComponent(room.inviteSecret)}`),
  );
  const freshData = await freshUrlRes.json() as { url: string };
  const refreshedRes = await worker.fetch(new Request(freshData.url), workerEnv, {});
  assertEquals(refreshedRes.status, 206);
  assertEquals(oauthCalls, 1);
  assertEquals(driveRequests.at(-1)?.auth, "Bearer refreshed-tok-1");
  await refreshedRes.body?.cancel();
});

class MockHibernatingSocket implements CfWebSocketLike {
  readyState = WebSocket.OPEN;
  sent: Record<string, unknown>[] = [];
  closed = false;
  private attachment: unknown = null;

  // Minimal WebSocket shape for unit testing Durable Object hibernation without a real socket server.
  binaryType: BinaryType = "blob";
  bufferedAmount = 0;
  extensions = "";
  protocol = "";
  url = "";
  onclose = null;
  onerror = null;
  onmessage = null;
  onopen = null;
  CLOSED = WebSocket.CLOSED;
  CLOSING = WebSocket.CLOSING;
  CONNECTING = WebSocket.CONNECTING;
  OPEN = WebSocket.OPEN;
  addEventListener() {}
  removeEventListener() {}
  dispatchEvent() {
    return true;
  }

  serializeAttachment(val: unknown) {
    this.attachment = JSON.parse(JSON.stringify(val));
  }

  deserializeAttachment() {
    return this.attachment;
  }

  send(data: string | ArrayBufferLike | Blob | ArrayBufferView) {
    if (typeof data === "string") this.sent.push(JSON.parse(data));
  }

  close() {
    this.readyState = WebSocket.CLOSED;
    this.closed = true;
  }
}

function createMockSql(): SqlStorageLike {
  const roomState = new Map<string, string>();
  const activeRooms = new Map<string, Record<string, unknown>>();
  return {
    exec(query: string, ...bindings: unknown[]) {
      const q = query.trim().replace(/\s+/g, " ");
      if (q.startsWith("CREATE TABLE")) return { toArray: () => [] };
      if (q.startsWith("SELECT v FROM room_state")) {
        const val = roomState.get(String(bindings[0]));
        return { toArray: () => (val !== undefined ? [{ v: val }] : []) };
      }
      if (q.startsWith("INSERT INTO room_state")) {
        roomState.set(String(bindings[0]), String(bindings[1]));
        return { toArray: () => [] };
      }
      if (q.startsWith("DELETE FROM room_state")) {
        roomState.delete(String(bindings[0]));
        return { toArray: () => [] };
      }
      if (q.startsWith("DELETE FROM active_rooms WHERE last_activity_at")) {
        const cutoff = Number(bindings[0]);
        for (const [id, row] of activeRooms.entries()) {
          if (Number(row.last_activity_at) < cutoff) activeRooms.delete(id);
        }
        return { toArray: () => [] };
      }
      if (q.startsWith("DELETE FROM active_rooms WHERE id")) {
        activeRooms.delete(String(bindings[0]));
        return { toArray: () => [] };
      }
      if (q.startsWith("SELECT id, file_name, creator_name, invite_secret")) {
        const rows = Array.from(activeRooms.values())
          .sort((a, b) => Number(b.created_at) - Number(a.created_at))
          .slice(0, 100);
        return { toArray: () => rows };
      }
      if (q.startsWith("INSERT INTO active_rooms")) {
        activeRooms.set(String(bindings[0]), {
          id: bindings[0],
          file_name: bindings[1],
          creator_name: bindings[2],
          invite_secret: bindings[3],
          viewer_count: bindings[4],
          playing: bindings[5],
          created_at: bindings[6],
          last_activity_at: bindings[7],
        });
        return { toArray: () => [] };
      }
      throw new Error(`Unexpected mock SQL query: ${q}`);
    },
  };
}

Deno.test("Cloudflare Workers + Durable Objects run rooms, WebSocket hibernation, queue, and 16MB streaming", async () => {
  const driveRequests: Array<{ url: string; auth: string | null; range: string | null }> = [];
  let failVideo401Once = false;
  let oauthRefreshes = 0;

  const mockFetch: typeof fetch = (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    if (url.includes("oauth2.googleapis.com/token")) {
      oauthRefreshes++;
      if (oauthRefreshes === 1 && !init?.body?.toString().includes("refresh_token")) {
        return Promise.resolve(
          Response.json({ access_token: "cf-tok-1", refresh_token: "cf-ref-1", expires_in: 3600 }),
        );
      }
      return Promise.resolve(Response.json({ access_token: "cf-tok-refreshed", expires_in: 3600 }));
    }
    if (url.includes("openidconnect.googleapis.com/v1/userinfo")) {
      return Promise.resolve(Response.json({ sub: "cf-host-1", name: "Najmi" }));
    }
    if (url.includes("alt=media")) {
      const auth = headers.get("authorization");
      driveRequests.push({ url, auth, range: headers.get("range") });
      if (failVideo401Once && auth === "Bearer cf-tok-1") {
        failVideo401Once = false;
        return Promise.resolve(new Response("Expired", { status: 401 }));
      }
      return Promise.resolve(
        new Response("cf-video-bytes", {
          status: 206,
          headers: {
            "content-type": "application/octet-stream",
            "content-range": "bytes 0-13/50000000",
            "content-length": "14",
          },
        }),
      );
    }
    const idMatch = url.match(/\/files\/([^?]+)/);
    const id = idMatch?.[1] ?? "1CfMovieOneId";
    return Promise.resolve(
      Response.json({
        id,
        name: id === "2CfMovieTwoId" ? "Part 2.mp4" : "Harry Potter.mp4",
        mimeType: "video/mp4",
        size: "50000000",
      }),
    );
  };

  const dirSql = createMockSql();
  const dirCore = new RoomDirectoryCore(dirSql);
  const roomSqls = new Map<string, SqlStorageLike>();
  const roomSockets = new Map<string, MockHibernatingSocket[]>();
  const roomCores = new Map<string, WatchRoomCore>();
  const pendingPromises: Promise<unknown>[] = [];

  let env!: CfWorkerEnv;
  const makeWatchRoom = (name: string): WatchRoomCore => {
    let sql = roomSqls.get(name);
    if (!sql) {
      sql = createMockSql();
      roomSqls.set(name, sql);
      roomSockets.set(name, []);
    }
    const sockets = roomSockets.get(name)!;
    const core = new WatchRoomCore({
      sql,
      env,
      fetchFn: mockFetch,
      acceptWebSocket: (ws) => {
        sockets.push(ws as MockHibernatingSocket);
      },
      getWebSockets: () => sockets.filter((s) => s.readyState === WebSocket.OPEN),
      makeWebSocketPair: () => {
        const s = new MockHibernatingSocket();
        return [s, s];
      },
      createUpgradeResponse: () => new Response("upgraded", { status: 200, headers: { "x-ws-upgraded": "1" } }),
      waitUntil: (p) => {
        pendingPromises.push(p);
      },
    });
    roomCores.set(name, core);
    return core;
  };

  env = {
    GOOGLE_CLIENT_ID: "cf-cid",
    GOOGLE_CLIENT_SECRET: "cf-csec",
    SESSION_SECRET: "cf-session-secret-9876543210",
    APP_USERS: "Najmi:pass1,Jihan:pass2",
    WATCH_ROOM: {
      idFromName: (name) => name,
      get: (id) => ({
        fetch: (input, init) => {
          const name = String(id);
          const core = roomCores.get(name) ?? makeWatchRoom(name);
          const req = input instanceof Request ? input : new Request(input, init);
          return core.fetch(req);
        },
      }),
    },
    ROOM_DIRECTORY: {
      idFromName: (name) => name,
      get: () => ({
        fetch: (input, init) => {
          const req = input instanceof Request ? input : new Request(input, init);
          return dirCore.fetch(req);
        },
      }),
    },
  };

  const handler = createCloudflareHandler(env, mockFetch);

  // Public HTTP requests are automatically redirected to HTTPS (preserving path & query).
  const httpRedirectRes = await handler(new Request("http://watchout.my.id/r/demo?key=secret123"));
  assertEquals(httpRedirectRes.status, 301);
  assertEquals(httpRedirectRes.headers.get("location"), "https://watchout.my.id/r/demo?key=secret123");

  // Login + OAuth flow through stateless Worker handler
  const loginRes = await handler(
    new Request("https://watch-out.workers.dev/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "Najmi", password: "pass1" }),
    }),
  );
  assertEquals(loginRes.status, 200);
  const appCookie = loginRes.headers.get("set-cookie")!.split(";")[0];

  const oauthStart = await handler(
    new Request("https://watch-out.workers.dev/auth/google", { headers: { cookie: appCookie } }),
  );
  const state = new URL(oauthStart.headers.get("location")!).searchParams.get("state")!;
  const stateCookie = oauthStart.headers.get("set-cookie")!.split(";")[0];
  const oauthDone = await handler(
    new Request(`https://watch-out.workers.dev/auth/google/callback?code=c1&state=${encodeURIComponent(state)}`, {
      headers: { cookie: `${appCookie}; ${stateCookie}` },
    }),
  );
  const sidCookie = oauthDone.headers.get("set-cookie")!.split(";")[0];
  const hostCookie = `${appCookie}; ${sidCookie}`;

  // Create room -> initializes WatchRoomDO + RoomDirectoryDO
  const createRes = await handler(
    new Request("https://watch-out.workers.dev/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: hostCookie },
      body: JSON.stringify({ driveInput: "1CfMovieOneId" }),
    }),
  );
  assertEquals(createRes.status, 201);
  const { roomId, roomUrl } = await createRes.json() as { roomId: string; roomUrl: string };
  const key = new URL(`https://watch-out.workers.dev${roomUrl}`).searchParams.get("key")!;

  const listBeforeRes = await handler(
    new Request("https://watch-out.workers.dev/api/rooms", { headers: { cookie: hostCookie } }),
  );
  const listBefore = await listBeforeRes.json() as { rooms: Array<{ id: string; viewerCount: number; playing: boolean }> };
  assertEquals(listBefore.rooms.length, 1);
  assertEquals(listBefore.rooms[0].id, roomId);
  assertEquals(listBefore.rooms[0].viewerCount, 0);

  // Room page renders same-origin /video?token=v1... proxy URL cleanly
  const roomHtmlRes = await handler(
    new Request(`https://watch-out.workers.dev${roomUrl}`, { headers: { cookie: hostCookie } }),
  );
  assertEquals(roomHtmlRes.status, 200);
  const roomHtml = await roomHtmlRes.text();
  assertStringIncludes(roomHtml, 'src="/video?token=v1.');
  assertStringIncludes(roomHtml, '"useVideoProxy":true');

  // Extract ticket URL from /api/rooms/:id/stream-url and test 16MB streaming + 401 refresh
  const streamMetaRes = await handler(
    new Request(`https://watch-out.workers.dev/api/rooms/${roomId}/stream-url?key=${encodeURIComponent(key)}`),
  );
  const streamMeta = await streamMetaRes.json() as { url: string; proxied: boolean };
  assertEquals(streamMeta.proxied, true);
  assertMatch(streamMeta.url, /^\/video\?token=v1\./);

  failVideo401Once = true;
  const videoRes = await handler(
    new Request(`https://watch-out.workers.dev${streamMeta.url}`, { headers: { Range: "bytes=0-99999999" } }),
  );
  assertEquals(videoRes.status, 206);
  assertEquals(videoRes.headers.get("content-type"), "video/mp4");
  assertEquals(driveRequests.at(-1)?.range, `bytes=0-${16 * 1024 * 1024 - 1}`);
  assertEquals(driveRequests.at(-1)?.auth, "Bearer cf-tok-refreshed");
  assertEquals(await videoRes.text(), "cf-video-bytes");

  // Connect host + guest over WebSocket upgrade inside WatchRoomDO
  const hostWsRes = await handler(
    new Request(`https://watch-out.workers.dev/ws?roomId=${roomId}&key=${encodeURIComponent(key)}`, {
      headers: { upgrade: "websocket", cookie: hostCookie },
    }),
  );
  assertEquals(hostWsRes.headers.get("x-ws-upgraded"), "1");

  const guestWsRes = await handler(
    new Request(`https://watch-out.workers.dev/ws?roomId=${roomId}&key=${encodeURIComponent(key)}`, {
      headers: { upgrade: "websocket" },
    }),
  );
  assertEquals(guestWsRes.headers.get("x-ws-upgraded"), "1");
  await Promise.all(pendingPromises.splice(0));

  const sockets = roomSockets.get(roomId)!;
  assertEquals(sockets.length, 2);
  const [hostSock, guestSock] = sockets;
  const guestInit = guestSock.sent.find((m) => m.type === "init") as { viewers?: unknown[] } | undefined;
  assertEquals(guestInit?.viewers?.length ?? 0, 2);

  // Guest renames, host plays, guest chats -> updates SQLite & RoomDirectoryDO
  const roomCore = roomCores.get(roomId)!;
  await roomCore.webSocketMessage(guestSock, JSON.stringify({ type: "rename", name: "Jihan" }));
  await roomCore.webSocketMessage(hostSock, JSON.stringify({ type: "sync", action: "play", time: 42 }));
  await roomCore.webSocketMessage(guestSock, JSON.stringify({ type: "chat", text: "Gas nonton!" }));
  await Promise.all(pendingPromises.splice(0));

  const midDirRes = await handler(
    new Request("https://watch-out.workers.dev/api/rooms", { headers: { cookie: hostCookie } }),
  );
  const midDir = await midDirRes.json() as { rooms: Array<{ viewerCount: number; playing: boolean }> };
  assertEquals(midDir.rooms[0].viewerCount, 2);
  assertEquals(midDir.rooms[0].playing, true);

  // Queue second movie via HTTP POST /api/rooms/:id/queue
  const queueRes = await handler(
    new Request(`https://watch-out.workers.dev/api/rooms/${roomId}/queue?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ driveInput: "2CfMovieTwoId", actorName: "Jihan" }),
    }),
  );
  assertEquals(queueRes.status, 201);

  // SIMULATE DO HIBERNATION EVICTION: drop WatchRoomCore from RAM and reload fresh from SQLite!
  roomCores.delete(roomId);
  const wokenCore = makeWatchRoom(roomId);

  // After waking from hibernation, heartbeat preserves play state & guest name attachment!
  await wokenCore.webSocketMessage(guestSock, JSON.stringify({ type: "heartbeat" }));
  const stateReply = guestSock.sent.at(-1) as { type: string; playing: boolean; currentTime: number } | undefined;
  assertEquals(stateReply?.type, "state");
  assertEquals(stateReply?.playing, true);
  assertEquals(stateReply!.currentTime >= 42, true);

  // Host triggers Next after waking -> plays queued Part 2.mp4 and updates directory title
  await wokenCore.webSocketMessage(
    hostSock,
    JSON.stringify({ type: "next", currentFileId: "1CfMovieOneId" }),
  );
  await Promise.all(pendingPromises.splice(0));
  const trackMsg = guestSock.sent.findLast((m) => m.type === "track") as
    | { file: { name: string }; actor: string }
    | undefined;
  assertEquals(trackMsg?.file.name, "Part 2.mp4");
  assertEquals(trackMsg?.actor, "Najmi");

  // Guest leaves -> uses renamed attachment ("Jihan keluar dari room") and decrements directory viewerCount
  await wokenCore.webSocketClose(guestSock);
  guestSock.close();
  const leaveMsg = hostSock.sent.findLast((m) => m.type === "chat") as
    | { message: { text: string } }
    | undefined;
  assertEquals(leaveMsg?.message.text, "Jihan keluar dari room");

  // Close room deletes SQLite & directory row cleanly without spurious leave notice
  const delRes = await handler(
    new Request(`https://watch-out.workers.dev/api/rooms/${roomId}`, {
      method: "DELETE",
      headers: { cookie: hostCookie },
    }),
  );
  assertEquals(delRes.status, 200);
  assertEquals(hostSock.closed, true);

  const afterDirRes = await handler(
    new Request("https://watch-out.workers.dev/api/rooms", { headers: { cookie: hostCookie } }),
  );
  const afterDir = await afterDirRes.json() as { rooms: unknown[] };
  assertEquals(afterDir.rooms.length, 0);
});

Deno.test("Service Account mode serves admin Drive catalog without user Google OAuth and isolates room creators", async () => {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", keyPair.privateKey));
  let bin = "";
  for (const b of pkcs8) bin += String.fromCharCode(b);
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(bin)}\n-----END PRIVATE KEY-----`;

  assertEquals(
    parseDriveFolderId("https://drive.google.com/drive/folders/1AdminFolder1234567?usp=sharing"),
    "1AdminFolder1234567",
  );
  const parsedSa = parseServiceAccountConfig({
    json: JSON.stringify({
      client_email: "watchout-sa@watchout.iam.gserviceaccount.com",
      private_key: pem.replace(/\n/g, "\\n"),
    }),
    folderId: "https://drive.google.com/drive/folders/1AdminFolder1234567",
  });
  assertEquals(parsedSa?.clientEmail, "watchout-sa@watchout.iam.gserviceaccount.com");
  assertEquals(parsedSa?.folderId, "1AdminFolder1234567");
  assertEquals(parsedSa?.label, DEFAULT_ADMIN_DRIVE_EMAIL);

  // Verify real RS256 JWT signature against the matching public key.
  const jwt = await signServiceAccountJwt(parsedSa!);
  const [h, p, s] = jwt.split(".");
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const sigBin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const sigBytes = new Uint8Array(sigBin.length);
  for (let i = 0; i < sigBin.length; i++) sigBytes[i] = sigBin.charCodeAt(i);
  const verifiedSig = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    keyPair.publicKey,
    sigBytes,
    new TextEncoder().encode(`${h}.${p}`),
  );
  assertEquals(verifiedSig, true);

  let tokenCalls = 0;
  let lastDriveQuery = "";
  let mediaCalls = 0;
  const mockFetch: typeof fetch = (input, init) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      tokenCalls++;
      return Promise.resolve(Response.json({ access_token: `sa-tok-${tokenCalls}`, expires_in: 3600 }));
    }
    if (url.includes("googleapis.com/drive/v3/files?")) {
      lastDriveQuery = new URL(url).searchParams.get("q") ?? "";
      return Promise.resolve(
        Response.json({
          files: [
            {
              id: "1SaMovieFileId12345",
              name: "Interstellar.2014.1080p.mp4",
              mimeType: "video/mp4",
              size: "2400000000",
            },
          ],
        }),
      );
    }
    if (url.includes("alt=media")) {
      mediaCalls++;
      const auth = new Headers(init?.headers).get("authorization");
      if (mediaCalls === 1) {
        return Promise.resolve(new Response("expired", { status: 401 }));
      }
      return Promise.resolve(
        new Response(`stream:${auth}`, {
          status: 206,
          headers: {
            "content-type": "video/mp4",
            "content-range": "bytes 0-15/100",
            "content-length": "16",
          },
        }),
      );
    }
    if (url.includes("googleapis.com/drive/v3/files/1SaMovieFileId12345")) {
      return Promise.resolve(
        Response.json({
          id: "1SaMovieFileId12345",
          name: "Interstellar.2014.1080p.mp4",
          mimeType: "video/mp4",
          size: "2400000000",
        }),
      );
    }
    return Promise.resolve(new Response("not found", { status: 404 }));
  };

  // No GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET needed when Service Account is configured.
  const sessions = new SessionStore({
    clientId: "",
    clientSecret: "",
    sessionSecret: "sa-test-secret-1234567890",
    serviceAccount: parsedSa,
    appUsers: parseAppUsers("Jihan:pass-j,Najmi:pass-n"),
  });
  assertEquals(sessions.isConfigured(), true);
  assertEquals(sessions.hasServiceAccount(), true);

  const rooms = new RoomStore();
  const handler = createHandler({
    sessions,
    rooms,
    fetchFn: mockFetch,
    videoProxy: { secret: "sa-test-secret-1234567890" },
  });

  const jihanCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];
  const najmiCookie = (await sessions.createAppCookie("Najmi")).split(";")[0];

  // Home page shows embedded admin Drive library without OAuth prompt or em-dashes.
  const homeRes = await handler(new Request("http://localhost/", { headers: { cookie: jihanCookie } }));
  assertEquals(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assertStringIncludes(homeHtml, DEFAULT_ADMIN_DRIVE_EMAIL);
  assertStringIncludes(homeHtml, "Katalog Admin");
  assertStringIncludes(homeHtml, "Jelajahi Katalog");
  assertStringIncludes(homeHtml, 'id="catalog-quick-search"');
  assertEquals(homeHtml.includes("\u2014"), false);
  assertEquals(homeHtml.includes("Hubungkan Google Drive Anda"), false);

  // /api/drive/videos works with ONLY app login cookie and filters by configured folderId.
  const listRes = await handler(
    new Request("http://localhost/api/drive/videos", { headers: { cookie: jihanCookie } }),
  );
  assertEquals(listRes.status, 200);
  const listData = await listRes.json() as { files: Array<{ id: string }> };
  assertEquals(listData.files[0].id, "1SaMovieFileId12345");
  assertStringIncludes(lastDriveQuery, "'1AdminFolder1234567' in parents");

  // Jihan creates room without Google OAuth; Najmi cannot close Jihan's room.
  const createRes = await handler(
    new Request("http://localhost/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: jihanCookie },
      body: JSON.stringify({ driveInput: "1SaMovieFileId12345" }),
    }),
  );
  assertEquals(createRes.status, 201);
  const { roomId, roomUrl } = await createRes.json() as { roomId: string; roomUrl: string };

  const najmiNoKey = await handler(
    new Request(`http://localhost/r/${roomId}`, { headers: { cookie: najmiCookie } }),
  );
  assertEquals(najmiNoKey.status, 403);

  const najmiDelete = await handler(
    new Request(`http://localhost/api/rooms/${roomId}`, {
      method: "DELETE",
      headers: { cookie: najmiCookie },
    }),
  );
  assertEquals(najmiDelete.status, 403);

  // Room page gives logged-in user + Pilih Drive automatically and valid /video ticket with SA 401 refresh.
  const roomRes = await handler(
    new Request(`http://localhost${roomUrl}`, { headers: { cookie: najmiCookie } }),
  );
  assertEquals(roomRes.status, 200);
  const roomHtml = await roomRes.text();
  assertStringIncludes(roomHtml, 'id="queue-pick-btn"');
  assertStringIncludes(roomHtml, '"sharedDriveMode":true');
  assertEquals(roomHtml.includes("\u2014"), false);

  const ticketMatch = roomHtml.match(/\/video\?token=[^"\\]+/);
  assertEquals(Boolean(ticketMatch), true);
  const streamRes = await handler(
    new Request(`http://localhost${ticketMatch![0]}`, { headers: { range: "bytes=0-15" } }),
  );
  assertEquals(streamRes.status, 206);
  assertStringIncludes(await streamRes.text(), "Bearer sa-tok-2");

  // Creator Jihan can delete her room cleanly.
  const jihanDelete = await handler(
    new Request(`http://localhost/api/rooms/${roomId}`, {
      method: "DELETE",
      headers: { cookie: jihanCookie },
    }),
  );
  assertEquals(jihanDelete.status, 200);
});

Deno.test("Drive shortcuts resolve to target video metadata in listDriveVideos and fetchDriveFileMeta", async () => {
  const mockFetch: typeof fetch = (input) => {
    const url = String(input);
    if (url.includes("googleapis.com/drive/v3/files?")) {
      return Promise.resolve(
        Response.json({
          files: [
            {
              id: "1ShortcutPublicVideoId",
              name: "Inception (2010).mp4",
              mimeType: "application/vnd.google-apps.shortcut",
              shortcutDetails: {
                targetId: "1TargetPublicVideoId",
                targetMimeType: "video/mp4",
              },
            },
            {
              id: "1ShortcutPrivateVideoId",
              name: "Private.mp4",
              mimeType: "application/vnd.google-apps.shortcut",
              shortcutDetails: {
                targetId: "1TargetPrivateVideoId",
                targetMimeType: "video/mp4",
              },
            },
            {
              id: "1ShortcutFolderId",
              name: "Subfolder",
              mimeType: "application/vnd.google-apps.shortcut",
              shortcutDetails: {
                targetId: "1TargetFolderId",
                targetMimeType: "application/vnd.google-apps.folder",
              },
            },
          ],
        }),
      );
    }
    if (url.includes("files/1ShortcutPublicVideoId")) {
      return Promise.resolve(
        Response.json({
          id: "1ShortcutPublicVideoId",
          name: "Inception (2010).mp4",
          mimeType: "application/vnd.google-apps.shortcut",
          shortcutDetails: {
            targetId: "1TargetPublicVideoId",
            targetMimeType: "video/mp4",
          },
        }),
      );
    }
    if (url.includes("files/1TargetPublicVideoId")) {
      return Promise.resolve(
        Response.json({
          id: "1TargetPublicVideoId",
          name: "raw_upload_001.mp4",
          mimeType: "video/mp4",
          size: "1800000000",
          thumbnailLink: "https://lh3.googleusercontent.com/inception-thumb",
          videoMediaMetadata: { durationMillis: "8880000" },
        }),
      );
    }
    if (url.includes("files/1TargetPrivateVideoId")) {
      return Promise.resolve(Response.json({ error: { message: "Forbidden" } }, { status: 403 }));
    }
    return Promise.resolve(new Response("not found", { status: 404 }));
  };

  const listed = await listDriveVideos("tok", {}, mockFetch);
  assertEquals(listed.files.length, 1);
  assertEquals(listed.files[0].id, "1TargetPublicVideoId");
  assertEquals(listed.files[0].name, "Inception (2010).mp4");
  assertEquals(listed.files[0].size, "1800000000");
  assertEquals(listed.files[0].thumbnailLink, "https://lh3.googleusercontent.com/inception-thumb");

  const meta = await fetchDriveFileMeta("1ShortcutPublicVideoId", "tok", mockFetch);
  assertEquals(meta.id, "1TargetPublicVideoId");
  assertEquals(meta.name, "Inception (2010).mp4");
  assertEquals(meta.mimeType, "video/mp4");
});

Deno.test("listDriveVideos includeTotal returns total Drive video count across pages", async () => {
  const mockFetch: typeof fetch = (input) => {
    const url = new URL(String(input));
    const pageSize = url.searchParams.get("pageSize");
    const pageToken = url.searchParams.get("pageToken");
    if (pageSize === "1000") {
      if (!pageToken) {
        return Promise.resolve(
          Response.json({
            nextPageToken: "c2",
            files: [
              { id: "v1", name: "A.mp4", mimeType: "video/mp4" },
              { id: "v2", name: "B.mp4", mimeType: "video/mp4" },
              {
                id: "s1",
                name: "C.mp4",
                mimeType: "application/vnd.google-apps.shortcut",
                shortcutDetails: { targetId: "v3", targetMimeType: "video/mp4" },
              },
              {
                id: "s-folder",
                name: "Folder",
                mimeType: "application/vnd.google-apps.shortcut",
                shortcutDetails: { targetId: "f1", targetMimeType: "application/vnd.google-apps.folder" },
              },
            ],
          }),
        );
      }
      return Promise.resolve(
        Response.json({
          files: [
            { id: "v4", name: "D.mp4", mimeType: "video/mp4" },
            { id: "v2", name: "B.mp4", mimeType: "video/mp4" }, // duplicate ignored
          ],
        }),
      );
    }
    return Promise.resolve(
      Response.json({
        nextPageToken: "p2",
        files: [
          { id: "v1", name: "A.mp4", mimeType: "video/mp4" },
          { id: "v2", name: "B.mp4", mimeType: "video/mp4" },
        ],
      }),
    );
  };

  const res = await listDriveVideos("tok", { includeTotal: true }, mockFetch);
  assertEquals(res.files.length, 2);
  assertEquals(res.nextPageToken, "p2");
  assertEquals(res.totalCount, 4);
});

Deno.test("Drive series folders group into Series -> Seasons -> Episodes with natural sorting", async () => {
  const mockFetch: typeof fetch = (input) => {
    const url = new URL(String(input));
    const q = url.searchParams.get("q") ?? "";
    if (q.includes("mimeType contains 'image/'")) {
      return Promise.resolve(
        Response.json({
          files: [{ parents: ["1SeriesBreakingBad"], thumbnailLink: "https://lh3.googleusercontent.com/bb-poster" }],
        }),
      );
    }
    if (q.includes("'1RootFolderId123' in parents")) {
      return Promise.resolve(
        Response.json({
          files: [
            { id: "1WrapperSeriesId", name: "Series", mimeType: "application/vnd.google-apps.folder" },
            {
              id: "1ShortcutSeriesId",
              name: "Attack on Titan",
              mimeType: "application/vnd.google-apps.shortcut",
              shortcutDetails: { targetId: "1SeriesAoTId1234", targetMimeType: "application/vnd.google-apps.folder" },
            },
          ],
        }),
      );
    }
    if (q.includes("'1WrapperSeriesId' in parents")) {
      return Promise.resolve(
        Response.json({
          files: [
            { id: "1SeriesStrangerId", name: "Stranger Things", mimeType: "application/vnd.google-apps.folder" },
            { id: "1SeriesBreakingBad", name: "Breaking Bad", mimeType: "application/vnd.google-apps.folder" },
          ],
        }),
      );
    }
    if (q.includes("'1SeriesBreakingBad' in parents") && q.includes("application/vnd.google-apps.folder")) {
      return Promise.resolve(
        Response.json({
          files: [
            { id: "1Season10Id12345", name: "Season 10", mimeType: "application/vnd.google-apps.folder" },
            { id: "1Season2Id123456", name: "Season 2", mimeType: "application/vnd.google-apps.folder" },
            { id: "1Season1Id123456", name: "Season 1", mimeType: "application/vnd.google-apps.folder" },
          ],
        }),
      );
    }
    if (q.includes("'1Season1Id123456' in parents")) {
      return Promise.resolve(
        Response.json({
          files: [
            { id: "ep10", name: "S01E10 Finale.mp4", mimeType: "video/mp4" },
            { id: "ep2", name: "S01E2 Cat in the Bag.mp4", mimeType: "video/mp4" },
            { id: "ep1", name: "S01E1 Pilot.mp4", mimeType: "video/mp4" },
          ],
        }),
      );
    }
    if (q.includes("'1Season2Id123456' in parents")) {
      return Promise.resolve(
        Response.json({
          files: [{ id: "s2ep1", name: "S02E01 Seven Thirty-Seven.mp4", mimeType: "video/mp4" }],
        }),
      );
    }
    if (q.includes("'1SeriesBreakingBad' in parents")) {
      return Promise.resolve(Response.json({ files: [] }));
    }
    return Promise.resolve(Response.json({ files: [] }));
  };

  const series = await listDriveSeries("tok", { folderId: "1RootFolderId123" }, mockFetch);
  assertEquals(series.map((s) => s.name).join(","), "Attack on Titan,Breaking Bad,Stranger Things");
  assertEquals(series[0].id, "1SeriesAoTId1234");
  assertEquals(series[1].thumbnailLink, "https://lh3.googleusercontent.com/bb-poster");

  const detail1 = await getDriveSeriesDetail("tok", "1SeriesBreakingBad", {}, mockFetch);
  assertEquals(detail1.seasons.map((s) => s.name).join(","), "Season 1,Season 2,Season 10");
  assertEquals(detail1.activeSeasonId, "1Season1Id123456");
  assertEquals(detail1.episodes.map((e) => e.id).join(","), "ep1,ep2,ep10");

  const detail2 = await getDriveSeriesDetail("tok", "1SeriesBreakingBad", { seasonId: "1Season2Id123456" }, mockFetch);
  assertEquals(detail2.activeSeasonId, "1Season2Id123456");
  assertEquals(detail2.episodes[0].id, "s2ep1");

  // Also test HTTP endpoints with auth enforcement.
  const { sessions, handler } = makeTestApp(mockFetch);
  assertEquals((await handler(new Request("http://localhost/api/drive/series"))).status, 401);

  const appCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];
  const { cookie: gCookie } = await sessions.createSession({
    userId: "u1",
    name: "Jihan",
    accessToken: "tok",
    expiresAt: Date.now() + 3600_000,
  });
  const cookieHeader = `${appCookie}; ${gCookie.split(";")[0]}`;

  const apiDetail = await handler(
    new Request("http://localhost/api/drive/series/1SeriesBreakingBad?seasonId=1Season2Id123456", {
      headers: { cookie: cookieHeader },
    }),
  );
  assertEquals(apiDetail.status, 200);
  const body = await apiDetail.json() as { activeSeasonId: string; episodes: Array<{ id: string }> };
  assertEquals(body.activeSeasonId, "1Season2Id123456");
  assertEquals(body.episodes[0].id, "s2ep1");

  // Unset folderId: "film" & "film2" act as root containers and never appear as Series themselves.
  const rootUnwrapFetch: typeof fetch = (input) => {
    const q = new URL(String(input)).searchParams.get("q") ?? "";
    if (q.includes("mimeType contains 'image/'")) {
      return Promise.resolve(Response.json({ files: [] }));
    }
    return Promise.resolve(
      Response.json({
        files: [
          { id: "1FilmRootFolder", name: "film", mimeType: "application/vnd.google-apps.folder", parents: ["0MyDrive"] },
          { id: "1Film2RootFolder", name: "film2", mimeType: "application/vnd.google-apps.folder", parents: ["0MyDrive"] },
          { id: "1SeriesDarkId123", name: "Dark", mimeType: "application/vnd.google-apps.folder", parents: ["1FilmRootFolder"] },
          { id: "1DarkSeason1Id12", name: "Season 1", mimeType: "application/vnd.google-apps.folder", parents: ["1SeriesDarkId123"] },
          { id: "1SeriesLokiId123", name: "Loki", mimeType: "application/vnd.google-apps.folder", parents: ["1Film2RootFolder"] },
        ],
      }),
    );
  };
  const unwrappedSeries = await listDriveSeries("tok", {}, rootUnwrapFetch);
  assertEquals(unwrappedSeries.map((s) => s.name).join(","), "Dark,Loki");

  // moviesOnly scopes video query strictly to root film/film2 container folders (excluding nested series episodes).
  let moviesQuery = "";
  const moviesOnlyFetch: typeof fetch = (input) => {
    const q = new URL(String(input)).searchParams.get("q") ?? "";
    if (q.includes("application/vnd.google-apps.folder")) {
      return Promise.resolve(
        Response.json({
          files: [
            { id: "1FilmRootFolder", name: "film", mimeType: "application/vnd.google-apps.folder", parents: ["0MyDrive"] },
            { id: "1Film2RootFolder", name: "film2", mimeType: "application/vnd.google-apps.folder", parents: ["0MyDrive"] },
            { id: "1SeriesDarkId123", name: "Dark", mimeType: "application/vnd.google-apps.folder", parents: ["1FilmRootFolder"] },
          ],
        }),
      );
    }
    moviesQuery = q;
    return Promise.resolve(
      Response.json({
        files: [{ id: "m1", name: "Interstellar.mp4", mimeType: "video/mp4" }],
      }),
    );
  };
  const moviesRes = await listDriveVideos("tok", { moviesOnly: true, includeTotal: true }, moviesOnlyFetch);
  assertEquals(moviesRes.files.length, 1);
  assertEquals(moviesRes.totalCount, 1);
  assertStringIncludes(moviesQuery, "'1FilmRootFolder' in parents or '1Film2RootFolder' in parents");
});

Deno.test("TMDB parser, Bearer/v3 lookup, English overview fallback, and /api/metadata/lookup work", async () => {
  clearTmdbMemoryCache();
  const q1 = parseMediaQuery("Interstellar.2014.IMAX.1080p.BluRay.x264.mp4");
  assertEquals(q1.title, "Interstellar");
  assertEquals(q1.year, 2014);

  const q2 = parseMediaQuery("Lk21 De-Harry Potter and the Deathly Hallows Part 2 (2011).mp4");
  assertEquals(q2.title, "Harry Potter and the Deathly Hallows Part 2");
  assertEquals(q2.year, 2011);

  const q3 = parseMediaQuery("2001 A Space Odyssey (1968).mp4");
  assertEquals(q3.title, "2001 A Space Odyssey");
  assertEquals(q3.year, 1968);

  const seenAuths: string[] = [];
  const mockTmdbFetch: typeof fetch = (input, init) => {
    const url = new URL(String(input));
    const auth = new Headers(init?.headers).get("authorization") ?? "";
    if (auth) seenAuths.push(auth);
    if (url.pathname === "/3/search/movie") {
      return Promise.resolve(
        Response.json({
          results: [{
            id: 157336,
            title: "Interstellar",
            release_date: "2014-11-05",
            vote_average: 8.44,
            overview: "",
            genre_ids: [12, 18, 878],
            poster_path: "/poster.jpg",
            backdrop_path: "/backdrop.jpg",
          }],
        }),
      );
    }
    if (url.pathname === "/3/movie/157336") {
      return Promise.resolve(Response.json({ overview: "A team of explorers travel through a wormhole in space." }));
    }
    if (url.pathname === "/3/search/tv") {
      return Promise.resolve(
        Response.json({
          results: [{
            id: 1396,
            name: "Breaking Bad",
            first_air_date: "2008-01-20",
            vote_average: 8.91,
            overview: "Seorang guru kimia membuat metamfetamin demi keluarganya.",
            genre_ids: [18, 80],
            poster_path: "/bb-poster.jpg",
            backdrop_path: "/bb-bg.jpg",
          }],
        }),
      );
    }
    return Promise.resolve(Response.json({ results: [] }));
  };

  const bearer = "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ0ZXN0In0.sig";
  const movieMeta = await lookupTmdbMetadata("Interstellar.2014.1080p.mp4", "movie", bearer, mockTmdbFetch);
  assertEquals(movieMeta?.title, "Interstellar");
  assertEquals(movieMeta?.year, "2014");
  assertEquals(movieMeta?.rating, 8.4);
  assertEquals(movieMeta?.overview, "A team of explorers travel through a wormhole in space.");
  assertEquals(movieMeta?.genres.join(","), "Petualangan,Drama,Sci-Fi");
  assertEquals(movieMeta?.cardImageUrl, "https://image.tmdb.org/t/p/w500/poster.jpg");
  assertEquals(movieMeta?.backdropUrl, "https://image.tmdb.org/t/p/w1280/backdrop.jpg");
  assertEquals(seenAuths[0], `Bearer ${bearer}`);

  // Test HTTP endpoint auth & batch response
  const sessions = new SessionStore({
    clientId: "cid",
    clientSecret: "csec",
    sessionSecret: "tmdb-test-secret-1234567890",
    appUsers: parseAppUsers("Jihan:pass-j"),
  });
  const handler = createHandler({
    sessions,
    rooms: new RoomStore(),
    fetchFn: mockTmdbFetch,
    tmdbToken: bearer,
  });

  assertEquals(
    (await handler(new Request("http://localhost/api/metadata/lookup", { method: "POST", body: "{}" }))).status,
    401,
  );
  const appCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];
  const res = await handler(
    new Request("http://localhost/api/metadata/lookup", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: appCookie },
      body: JSON.stringify({
        items: [
          { id: "m1", name: "Interstellar.2014.1080p.mp4", kind: "movie" },
          { id: "s1", name: "Breaking Bad", kind: "tv" },
        ],
      }),
    }),
  );
  assertEquals(res.status, 200);
  const data = await res.json() as { metadata: Record<string, { rating?: number; overview?: string }> };
  assertEquals(data.metadata.m1.rating, 8.4);
  assertEquals(data.metadata.s1.rating, 8.9);
  assertStringIncludes(data.metadata.s1.overview ?? "", "guru kimia");
});

Deno.test("Hybrid admin + personal Drive source switcher toggles catalog, OAuth callback, folderId isolation, and room ownership", async () => {
  // Generate ephemeral RSA key for Service Account mode alongside OAuth config.
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const b64 = btoa(String.fromCharCode(...pkcs8)).match(/.{1,64}/g)!.join("\n");
  const privateKeyPem = `-----BEGIN PRIVATE KEY-----\n${b64}\n-----END PRIVATE KEY-----\n`;

  const driveQueries: Array<{ auth: string | null; q: string }> = [];
  const mockFetch: typeof fetch = (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    if (url.includes("oauth2.googleapis.com/token")) {
      const bodyStr = init?.body ? String(init.body) : "";
      if (bodyStr.includes("jwt-bearer")) {
        return Promise.resolve(Response.json({ access_token: "sa-admin-tok", expires_in: 3600 }));
      }
      return Promise.resolve(
        Response.json({ access_token: "user-personal-tok", refresh_token: "user-ref-tok", expires_in: 3600 }),
      );
    }
    if (url.includes("openidconnect.googleapis.com/v1/userinfo")) {
      return Promise.resolve(Response.json({ sub: "user-personal-sub", name: "Jihan Drive" }));
    }
    if (url.includes("drive/v3/files/")) {
      return Promise.resolve(Response.json({ id: "1AdminMovieId123", name: "AdminMovie.mp4", mimeType: "video/mp4" }));
    }
    if (url.includes("drive/v3/files")) {
      const auth = headers.get("authorization");
      const q = new URL(url).searchParams.get("q") ?? "";
      driveQueries.push({ auth, q });
      if (auth === "Bearer sa-admin-tok") {
        return Promise.resolve(Response.json({ files: [{ id: "1AdminMovieId123", name: "AdminMovie.mp4", mimeType: "video/mp4" }] }));
      }
      if (auth === "Bearer user-personal-tok") {
        return Promise.resolve(Response.json({ files: [{ id: "2PersonalMovieId", name: "PersonalMovie.mp4", mimeType: "video/mp4" }] }));
      }
    }
    return Promise.resolve(Response.json({ files: [] }));
  };

  const sessions = new SessionStore({
    clientId: "cid-personal",
    clientSecret: "csec-personal",
    sessionSecret: "hybrid-source-secret-1234567890",
    appUsers: parseAppUsers("Jihan:pass-j"),
    serviceAccount: {
      clientEmail: "sa@watch-out.iam.gserviceaccount.com",
      privateKey: privateKeyPem,
      folderId: "1AdminOnlyFolderId",
      label: "watchoutadmin@gmail.com",
    },
  });
  const rooms = new RoomStore(undefined, mockFetch, "hybrid-room-secret-123456");
  const handler = createHandler({
    sessions,
    rooms,
    fetchFn: mockFetch,
  });

  const appCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];

  // 1. Before personal OAuth: Home renders Katalog Admin active + Source : Drive with red disconnected lamp.
  const homeBeforeRes = await handler(new Request("http://localhost/", { headers: { cookie: appCookie } }));
  assertEquals(homeBeforeRes.status, 200);
  const homeBeforeHtml = await homeBeforeRes.text();
  assertStringIncludes(homeBeforeHtml, 'id="source-admin-btn"');
  assertStringIncludes(homeBeforeHtml, 'id="source-personal-btn"');
  assertStringIncludes(homeBeforeHtml, "Source : Drive");
  assertStringIncludes(homeBeforeHtml, 'id="personal-drive-dot" class="nf-dot is-disconnected"');
  assertEquals(homeBeforeHtml.includes("nf-gdrive-icon"), false);
  assertEquals(
    homeBeforeHtml.indexOf('id="personal-drive-dot"') < homeBeforeHtml.indexOf("Source : Drive"),
    true,
  );

  // Switching to personal without personal OAuth returns 401.
  const denySwitch = await handler(
    new Request("http://localhost/api/drive/source", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: appCookie },
      body: JSON.stringify({ source: "personal" }),
    }),
  );
  assertEquals(denySwitch.status, 401);

  // Create a room under admin source before switching to personal.
  const createRoomRes = await handler(
    new Request("http://localhost/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: appCookie },
      body: JSON.stringify({ driveInput: "1AdminMovieId123", source: "admin" }),
    }),
  );
  assertEquals(createRoomRes.status, 201);
  const createdRoom = await createRoomRes.json() as { roomId: string };

  // 2. Start personal OAuth via /auth/google?next=personal -> callback sets wo_sid + wo_drive_source=personal.
  const startRes = await handler(
    new Request("http://localhost/auth/google?next=personal", { headers: { cookie: appCookie } }),
  );
  assertEquals(startRes.status, 302);
  const authLoc = new URL(startRes.headers.get("location")!);
  const oauthState = authLoc.searchParams.get("state")!;
  const stateCookie = startRes.headers.get("set-cookie")!.split(";")[0];

  const cbRes = await handler(
    new Request(`http://localhost/auth/google/callback?code=authcode-1&state=${encodeURIComponent(oauthState)}`, {
      headers: { cookie: `${appCookie}; ${stateCookie}` },
    }),
  );
  assertEquals(cbRes.status, 302);
  assertEquals(cbRes.headers.get("location"), "/");
  const cbSetCookies = cbRes.headers.getSetCookie();
  const sidCookie = cbSetCookies.find((c) => c.startsWith("wo_sid="))!.split(";")[0];
  const srcCookie = cbSetCookies.find((c) => c.startsWith("wo_drive_source="))!.split(";")[0];
  assertEquals(srcCookie, "wo_drive_source=personal");

  const combinedCookie = `${appCookie}; ${sidCookie}; ${srcCookie}`;

  // 3. Home now shows Source : Drive active with green connected lamp & personal user name.
  const homeAfterRes = await handler(new Request("http://localhost/", { headers: { cookie: combinedCookie } }));
  assertEquals(homeAfterRes.status, 200);
  const homeAfterHtml = await homeAfterRes.text();
  assertStringIncludes(homeAfterHtml, 'id="personal-drive-dot" class="nf-dot is-connected"');
  assertStringIncludes(homeAfterHtml, "Jihan Drive");

  // 4. Listing videos with source=personal uses personal OAuth token WITHOUT admin folderId.
  driveQueries.length = 0;
  const personalVideosRes = await handler(
    new Request("http://localhost/api/drive/videos?source=personal", { headers: { cookie: combinedCookie } }),
  );
  assertEquals(personalVideosRes.status, 200);
  const personalVideos = await personalVideosRes.json() as { files: Array<{ name: string }> };
  assertEquals(personalVideos.files[0].name, "PersonalMovie.mp4");
  assertEquals(driveQueries.at(-1)?.auth, "Bearer user-personal-tok");
  assertEquals(driveQueries.at(-1)?.q.includes("1AdminOnlyFolderId"), false);

  // Listing videos with source=admin uses Service Account token WITH admin folderId.
  const adminVideosRes = await handler(
    new Request("http://localhost/api/drive/videos?source=admin", { headers: { cookie: combinedCookie } }),
  );
  assertEquals(adminVideosRes.status, 200);
  const adminVideos = await adminVideosRes.json() as { files: Array<{ name: string }> };
  assertEquals(adminVideos.files[0].name, "AdminMovie.mp4");
  assertEquals(driveQueries.at(-1)?.auth, "Bearer sa-admin-tok");
  assertStringIncludes(driveQueries.at(-1)?.q ?? "", "1AdminOnlyFolderId");

  // 5. Switch back to admin via POST /api/drive/source.
  const backAdminRes = await handler(
    new Request("http://localhost/api/drive/source", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: combinedCookie },
      body: JSON.stringify({ source: "admin" }),
    }),
  );
  assertEquals(backAdminRes.status, 200);
  assertStringIncludes(backAdminRes.headers.get("set-cookie") ?? "", "wo_drive_source=admin");

  // 6. Room created under admin source can still be deleted while user's Home source cookie is personal.
  const delRes = await handler(
    new Request(`http://localhost/api/rooms/${createdRoom.roomId}`, {
      method: "DELETE",
      headers: { cookie: combinedCookie },
    }),
  );
  assertEquals(delRes.status, 200);
});

Deno.test("TMDB trailer lookup picks best official YouTube trailer and /api/metadata/trailer enforces auth", async () => {
  clearTmdbMemoryCache();
  let videoFetches = 0;
  const mockFetch: typeof fetch = (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/3/movie/157336/videos") {
      videoFetches++;
      return Promise.resolve(
        Response.json({
          results: [
            { site: "Vimeo", type: "Trailer", official: true, key: "9999999", name: "Vimeo Trailer" },
            { site: "YouTube", type: "Teaser", official: true, key: "teaserKey123", name: "Official Teaser", iso_639_1: "en" },
            { site: "YouTube", type: "Trailer", official: true, key: "zSWdZVtXT7E", name: "Official Trailer", iso_639_1: "en" },
            { site: "YouTube", type: "Trailer", official: false, key: "bad<script>", name: "Invalid Key" },
          ],
        }),
      );
    }
    return Promise.resolve(Response.json({ results: [] }));
  };

  const bearer = "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ0ZXN0In0.sig";
  const trailer = await lookupTmdbTrailer(157336, "movie", bearer, mockFetch);
  assertEquals(trailer?.youtubeKey, "zSWdZVtXT7E");
  assertEquals(trailer?.name, "Official Trailer");

  // Second call hits in-memory cache (no extra TMDB subrequest).
  const cached = await lookupTmdbTrailer(157336, "movie", bearer, mockFetch);
  assertEquals(cached?.youtubeKey, "zSWdZVtXT7E");
  assertEquals(videoFetches, 1);

  const sessions = new SessionStore({
    clientId: "cid",
    clientSecret: "csec",
    sessionSecret: "trailer-test-secret-1234567890",
    appUsers: parseAppUsers("Jihan:pass-j"),
  });
  const handler = createHandler({
    sessions,
    rooms: new RoomStore(),
    fetchFn: mockFetch,
    tmdbToken: bearer,
  });

  // Unauthenticated rejected.
  assertEquals((await handler(new Request("http://localhost/api/metadata/trailer?tmdbId=157336&kind=movie"))).status, 401);

  const appCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];
  // Invalid ID rejected.
  assertEquals(
    (await handler(new Request("http://localhost/api/metadata/trailer?tmdbId=abc", { headers: { cookie: appCookie } }))).status,
    400,
  );
  // Valid ID returns cached YouTube trailer.
  const okRes = await handler(
    new Request("http://localhost/api/metadata/trailer?tmdbId=157336&kind=movie", { headers: { cookie: appCookie } }),
  );
  assertEquals(okRes.status, 200);
  const data = await okRes.json() as { trailer: { youtubeKey: string; name: string } | null };
  assertEquals(data.trailer?.youtubeKey, "zSWdZVtXT7E");
});

Deno.test("GET /api/drive/videos?sort=created&limit=10 orders by createdTime desc with capped pageSize and renders Film Terbaru section", async () => {
  const seenUrls: URL[] = [];
  const mockFetch: typeof fetch = (input) => {
    const url = new URL(String(input));
    seenUrls.push(url);
    return Promise.resolve(
      Response.json({
        files: [{ id: "1NewestMovieId12", name: "Dune Part Two (2024).mp4", mimeType: "video/mp4" }],
        nextPageToken: "next-tok-should-not-count",
      }),
    );
  };

  const { sessions, handler } = makeTestApp(mockFetch);
  const appCookie = (await sessions.createAppCookie("Jihan")).split(";")[0];
  const { cookie: gCookie } = await sessions.createSession({
    userId: "u-latest",
    name: "Jihan",
    accessToken: "tok",
    expiresAt: Date.now() + 3600_000,
  });
  const cookieHeader = `${appCookie}; ${gCookie.split(";")[0]}`;

  const homeHtml = await (await handler(new Request("http://localhost/", { headers: { cookie: cookieHeader } }))).text();
  assertStringIncludes(homeHtml, 'id="latest-section"');
  assertStringIncludes(homeHtml, "Film Terbaru");

  const res = await handler(
    new Request("http://localhost/api/drive/videos?sort=created&limit=10", {
      headers: { cookie: cookieHeader },
    }),
  );
  assertEquals(res.status, 200);
  const body = await res.json() as { files: Array<{ id: string }>; totalCount?: number };
  assertEquals(body.files[0].id, "1NewestMovieId12");
  // Capped limit query skips extra countDriveVideos pagination requests.
  assertEquals(body.totalCount, undefined);
  assertEquals(seenUrls.length, 1);
  assertEquals(seenUrls[0].searchParams.get("orderBy"), "createdTime desc");
  assertEquals(seenUrls[0].searchParams.get("pageSize"), "10");
});
