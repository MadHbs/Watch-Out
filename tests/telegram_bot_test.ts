import { parseAdminIds, TelegramBotEngine } from "../telegram-bot/bot.ts";
import { DriveUploader } from "../telegram-bot/drive_upload.ts";
import {
  isSafePublicHttpUrl,
  resolveArchiveMovieAsset,
  resolveDirectLegalUrl,
  searchArchiveMovies,
} from "../telegram-bot/sources.ts";

function assertEquals<T>(actual: T, expected: T): void {
  if (actual !== expected) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertIncludes(actual: string, needle: string): void {
  if (!actual.includes(needle)) {
    throw new Error(`Expected "${actual}" to include "${needle}"`);
  }
}

Deno.test("isSafePublicHttpUrl blocks private/loopback/non-http URLs and allows public HTTPS", () => {
  assertEquals(isSafePublicHttpUrl("https://archive.org/download/demo/movie.mp4"), true);
  assertEquals(isSafePublicHttpUrl("http://127.0.0.1/video.mp4"), false);
  assertEquals(isSafePublicHttpUrl("http://localhost:8000/video.mp4"), false);
  assertEquals(isSafePublicHttpUrl("http://192.168.1.5/video.mp4"), false);
  assertEquals(isSafePublicHttpUrl("http://169.254.169.254/latest/meta-data"), false);
  assertEquals(isSafePublicHttpUrl("http://10.0.0.1/movie.mp4"), false);
  assertEquals(isSafePublicHttpUrl("file:///etc/passwd"), false);
});

Deno.test("searchArchiveMovies and resolveArchiveMovieAsset pick best playable MP4", async () => {
  const mockFetch: typeof fetch = (input) => {
    const url = String(input);
    if (url.includes("advancedsearch.php")) {
      return Promise.resolve(
        Response.json({
          response: {
            docs: [
              {
                identifier: "night_of_the_living_dead",
                title: "Night of the Living Dead",
                year: 1968,
                runtime: "01:35:52",
                downloads: 950000,
              },
            ],
          },
        }),
      );
    }
    if (url.includes("/metadata/night_of_the_living_dead")) {
      return Promise.resolve(
        Response.json({
          metadata: { title: "Night of the Living Dead", year: "1968" },
          files: [
            { name: "notld_512kb.mp4", format: "512Kb MPEG4", size: "350000000" },
            { name: "notld.ogv", format: "Ogg Video", size: "450000000" },
            { name: "night_of_the_living_dead.mp4", format: "h.264", size: "890000000", length: "5752" },
          ],
        }),
      );
    }
    return Promise.resolve(new Response("not found", { status: 404 }));
  };

  const results = await searchArchiveMovies("Night of the Living Dead", 5, mockFetch);
  assertEquals(results.length, 1);
  assertEquals(results[0].id, "night_of_the_living_dead");
  assertEquals(results[0].year, "1968");

  const asset = await resolveArchiveMovieAsset("night_of_the_living_dead", mockFetch);
  assertEquals(asset.fileName, "Night of the Living Dead (1968).mp4");
  assertEquals(
    asset.downloadUrl,
    "https://archive.org/download/night_of_the_living_dead/night_of_the_living_dead.mp4",
  );
  assertEquals(asset.mimeType, "video/mp4");
  assertEquals(asset.sizeBytes, 890_000_000);
  assertEquals(asset.durationSec, 5752);

  // Also test archive.org/details/ convenience URL resolution.
  const viaUrl = await resolveDirectLegalUrl(
    "https://archive.org/details/night_of_the_living_dead",
    undefined,
    mockFetch,
  );
  assertEquals(viaUrl.fileName, "Night of the Living Dead (1968).mp4");
});

Deno.test("DriveUploader streams chunked resumable uploads with exact Content-Range headers", async () => {
  const payload = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const seenRanges: string[] = [];
  const receivedChunks: number[] = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "admin-oauth-tok", expires_in: 3600 });
    }
    if (url === "https://cdn.example.com/legal-short.mp4") {
      return new Response(payload, {
        status: 200,
        headers: { "content-type": "video/mp4", "content-length": String(payload.byteLength) },
      });
    }
    if (url.includes("uploadType=resumable")) {
      return new Response(null, {
        status: 200,
        headers: { location: "https://upload.example.com/session-1" },
      });
    }
    if (url === "https://upload.example.com/session-1") {
      const headers = new Headers(init?.headers);
      seenRanges.push(headers.get("content-range") ?? "");
      const bodyBytes = new Uint8Array(await new Response(init?.body).arrayBuffer());
      receivedChunks.push(...bodyBytes);
      if (receivedChunks.length < payload.byteLength) {
        return new Response(null, { status: 308 });
      }
      return Response.json({
        id: "drive-file-99",
        name: "Big Buck Bunny.mp4",
        mimeType: "video/mp4",
        size: String(receivedChunks.length),
      });
    }
    return new Response("not found", { status: 404 });
  };

  const uploader = new DriveUploader(
    {
      folderId: "1WatchOutFolderId",
      oauth: { clientId: "cid", clientSecret: "csec", refreshToken: "rtok" },
    },
    mockFetch,
  );

  const progressTicks: number[] = [];
  const uploaded = await uploader.streamUrlToDrive({
    downloadUrl: "https://cdn.example.com/legal-short.mp4",
    fileName: "Big Buck Bunny.mp4",
    mimeType: "video/mp4",
    chunkBytes: 4,
    onProgress: (p) => progressTicks.push(p.uploadedBytes),
  });

  assertEquals(uploaded.id, "drive-file-99");
  assertEquals(seenRanges.join(","), "bytes 0-3/10,bytes 4-7/10,bytes 8-9/10");
  assertEquals(receivedChunks.join(","), "0,1,2,3,4,5,6,7,8,9");
  assertEquals(progressTicks.join(","), "4,8,10");
});

Deno.test("TelegramBotEngine enforces admin whitelist and handles search -> inline download -> Drive upload", async () => {
  const tgCalls: Array<{ method: string; body: Record<string, unknown> }> = [];
  let msgSeq = 100;

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith("https://api.telegram.org/botTEST_TOKEN/")) {
      const method = url.split("/").pop()!;
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      tgCalls.push({ method, body });
      return Response.json({ ok: true, result: { message_id: ++msgSeq, chat: { id: body.chat_id ?? 1 } } });
    }
    if (url.includes("archive.org/advancedsearch.php")) {
      return Response.json({
        response: {
          docs: [{ identifier: "big_buck_bunny", title: "Big Buck Bunny", year: 2008, runtime: "00:09:56" }],
        },
      });
    }
    if (url.includes("archive.org/metadata/big_buck_bunny")) {
      return Response.json({
        metadata: { title: "Big Buck Bunny", year: "2008" },
        files: [{ name: "bbb.mp4", format: "h.264", size: "12" }],
      });
    }
    if (url.includes("archive.org/download/big_buck_bunny/bbb.mp4")) {
      return new Response("hello-video!", {
        status: 200,
        headers: { "content-type": "video/mp4", "content-length": "12" },
      });
    }
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "admin-tok", expires_in: 3600 });
    }
    if (url.includes("uploadType=resumable")) {
      return new Response(null, { status: 200, headers: { location: "https://upload.example.com/s2" } });
    }
    if (url === "https://upload.example.com/s2") {
      return Response.json({ id: "file-bbb", name: "Big Buck Bunny (2008).mp4", mimeType: "video/mp4", size: "12" });
    }
    return new Response("not found", { status: 404 });
  };

  const uploader = new DriveUploader(
    {
      folderId: "1WatchOutFolderId",
      oauth: { clientId: "cid", clientSecret: "csec", refreshToken: "rtok" },
    },
    mockFetch,
  );
  const bot = new TelegramBotEngine({
    botToken: "TEST_TOKEN",
    adminIds: parseAdminIds("777001, 777002"),
    watchOutUrl: "https://watchout.my.id",
    uploader,
    fetchFn: mockFetch,
  });

  // 1. Non-admin user is rejected.
  await bot.handleUpdate({
    update_id: 1,
    message: { message_id: 1, from: { id: 999999 }, chat: { id: 999999 }, text: "Big Buck Bunny" },
  });
  assertIncludes(String(tgCalls.at(-1)?.body.text ?? ""), "Akses ditolak");

  // 2. Admin searches by typing a movie title directly.
  await bot.handleUpdate({
    update_id: 2,
    message: { message_id: 2, from: { id: 777001 }, chat: { id: 777001 }, text: "Big Buck Bunny" },
  });
  const searchEdit = tgCalls.findLast((c) => c.method === "editMessageText");
  assertIncludes(String(searchEdit?.body.text ?? ""), "Big Buck Bunny (2008)");
  const markup = searchEdit?.body.reply_markup as { inline_keyboard: Array<Array<{ callback_data: string }>> };
  const dlCallback = markup.inline_keyboard[0][0].callback_data;
  assertIncludes(dlCallback, "dl:");

  // 3. Admin taps the inline button to stream-download into Watch-Out Google Drive.
  await bot.handleUpdate({
    update_id: 3,
    callback_query: {
      id: "cb-1",
      from: { id: 777001 },
      message: { message_id: 102, chat: { id: 777001 } },
      data: dlCallback,
    },
  });
  const doneEdit = tgCalls.findLast((c) => c.method === "editMessageText");
  assertIncludes(String(doneEdit?.body.text ?? ""), "Selesai masuk ke katalog Watch-Out");
  assertIncludes(String(doneEdit?.body.text ?? ""), "Big Buck Bunny (2008).mp4");
  assertIncludes(String(doneEdit?.body.text ?? ""), "https://watchout.my.id");
});
