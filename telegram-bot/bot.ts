import { parseDriveFolderId, parseServiceAccountConfig } from "../src/auth.ts";
import { loadDotEnv } from "../src/server.ts";
import { DriveUploader } from "./drive_upload.ts";
import {
  type LegalMovieResult,
  type LegalVideoAsset,
  resolveArchiveMovieAsset,
  resolveDirectLegalUrl,
  searchArchiveMovies,
} from "./sources.ts";

export interface TelegramUser {
  id: number;
  first_name?: string;
  username?: string;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: { id: number };
  text?: string;
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

interface InlineButton {
  text: string;
  callback_data: string;
}

interface ActiveJob {
  id: string;
  title: string;
  abort: AbortController;
}

export interface BotConfig {
  botToken: string;
  adminIds: Set<number>;
  watchOutUrl: string;
  uploader: DriveUploader;
  fetchFn?: typeof fetch;
}

function fmtBytes(bytes?: number | string): string {
  const b = Number(bytes ?? 0);
  if (!Number.isFinite(b) || b <= 0) return "?";
  if (b >= 1e9) return `${(b / 1e9).toFixed(2)} GB`;
  if (b >= 1e6) return `${(b / 1e6).toFixed(1)} MB`;
  return `${Math.round(b / 1e3)} KB`;
}

function fmtDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}j ${m}m` : `${m}m`;
}

function renderProgressBar(uploaded: number, total?: number): string {
  if (!total || total <= 0) return "▓▓▓░░░░░░░";
  const ratio = Math.max(0, Math.min(1, uploaded / total));
  const filled = Math.round(ratio * 10);
  return `${"▓".repeat(filled)}${"░".repeat(10 - filled)} ${Math.round(ratio * 100)}%`;
}

function escMdHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function parseAdminIds(raw?: string): Set<number> {
  const out = new Set<number>();
  for (const part of (raw ?? "").split(/[,\s]+/)) {
    const num = Number(part.trim());
    if (Number.isSafeInteger(num) && num > 0) out.add(num);
  }
  return out;
}

export class TelegramBotEngine {
  private fetchFn: typeof fetch;
  private apiBase: string;
  // Short-lived token maps keep callback_data compact (<64 bytes limit in Telegram API).
  private searchCache = new Map<string, LegalMovieResult>();
  private deleteCache = new Map<string, { id: string; name: string }>();
  private activeJobs = new Map<number, ActiveJob>();
  private seq = 0;

  constructor(private cfg: BotConfig) {
    this.fetchFn = cfg.fetchFn ?? fetch;
    this.apiBase = `https://api.telegram.org/bot${cfg.botToken}`;
  }

  private nextKey(prefix: string): string {
    this.seq = (this.seq + 1) % 100_000;
    return `${prefix}:${this.seq}`;
  }

  private async tgCall<T = unknown>(method: string, payload: Record<string, unknown>): Promise<T | null> {
    const res = await this.fetchFn(`${this.apiBase}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; result?: T };
    return data.ok ? (data.result ?? null) : null;
  }

  private async sendMessage(
    chatId: number,
    html: string,
    buttons?: InlineButton[][],
  ): Promise<TelegramMessage | null> {
    return await this.tgCall<TelegramMessage>("sendMessage", {
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      ...(buttons?.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
    });
  }

  private async editMessage(
    chatId: number,
    messageId: number,
    html: string,
    buttons?: InlineButton[][],
  ): Promise<void> {
    await this.tgCall("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: html,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: buttons ?? [] },
    });
  }

  private async answerCallback(callbackId: string, text?: string): Promise<void> {
    await this.tgCall("answerCallbackQuery", {
      callback_query_id: callbackId,
      ...(text ? { text } : {}),
    });
  }

  private isAuthorized(userId?: number): boolean {
    return Boolean(userId && this.cfg.adminIds.has(userId));
  }

  async handleUpdate(update: TelegramUpdate): Promise<void> {
    if (update.callback_query) {
      await this.handleCallback(update.callback_query);
      return;
    }
    if (update.message) {
      await this.handleMessage(update.message);
    }
  }

  private async handleMessage(msg: TelegramMessage): Promise<void> {
    const chatId = msg.chat.id;
    const userId = msg.from?.id;
    if (!this.isAuthorized(userId)) {
      console.warn(`[Bot] Ditolak akses dari Telegram user ID: ${userId ?? "unknown"}`);
      await this.sendMessage(chatId, "Akses ditolak. Bot ini khusus untuk admin Watch-Out.");
      return;
    }

    const text = (msg.text ?? "").trim();
    if (!text) return;

    if (text === "/start" || text === "/help") {
      await this.sendMessage(
        chatId,
        [
          "<b>Watch-Out Legal Movie Bot</b>",
          "Unduh film legal langsung ke katalog Google Drive <code>watchoutadmin@gmail.com</code>.",
          "",
          "<b>Perintah:</b>",
          "• <code>/cari &lt;judul&gt;</code> atau ketik judul film langsung — cari film Public Domain / Creative Commons di Internet Archive",
          "• <code>/url &lt;link_video&gt; [nama]</code> atau tempel link video langsung — mirror direct link <code>.mp4/.mkv/.webm</code> atau halaman <code>archive.org/details/...</code>",
          "• <code>/list</code> — lihat daftar film di katalog Drive Watch-Out",
          "• <code>/delete</code> — hapus film dari katalog Drive",
          "• <code>/status</code> — cek status bot &amp; koneksi Drive",
          "• <code>/cancel</code> — batalkan download yang sedang berjalan",
        ].join("\n"),
      );
      return;
    }

    if (text === "/status") {
      const job = this.activeJobs.get(chatId);
      await this.sendMessage(
        chatId,
        [
          "<b>Status Bot Watch-Out</b>",
          `• Auth Drive: <code>${escMdHtml(this.cfg.uploader.authModeLabel())}</code>`,
          `• Web App: ${escMdHtml(this.cfg.watchOutUrl)}`,
          `• Proses aktif: ${job ? escMdHtml(job.title) : "Tidak ada"}`,
        ].join("\n"),
      );
      return;
    }

    if (text === "/cancel") {
      const job = this.activeJobs.get(chatId);
      if (!job) {
        await this.sendMessage(chatId, "Tidak ada proses unduhan yang sedang berjalan.");
        return;
      }
      job.abort.abort();
      await this.sendMessage(chatId, `Membatalkan unduhan <b>${escMdHtml(job.title)}</b>...`);
      return;
    }

    if (text === "/list") {
      await this.handleListCommand(chatId);
      return;
    }

    if (text === "/delete") {
      await this.handleDeleteCommand(chatId);
      return;
    }

    if (text.startsWith("/url")) {
      const rest = text.slice(4).trim();
      const [rawUrl, ...nameParts] = rest.split(/\s+/);
      if (!rawUrl) {
        await this.sendMessage(
          chatId,
          "Format: <code>/url https://contoh.com/film.mp4 Nama Film</code>",
        );
        return;
      }
      await this.startDirectUrlDownload(chatId, rawUrl, nameParts.join(" "));
      return;
    }

    if (text.startsWith("/cari")) {
      const query = text.slice(5).trim();
      if (!query) {
        await this.sendMessage(chatId, "Format: <code>/cari Night of the Living Dead</code>");
        return;
      }
      await this.handleSearch(chatId, query);
      return;
    }

    if (/^https?:\/\//i.test(text)) {
      const [rawUrl, ...nameParts] = text.split(/\s+/);
      await this.startDirectUrlDownload(chatId, rawUrl, nameParts.join(" "));
      return;
    }

    if (!text.startsWith("/")) {
      await this.handleSearch(chatId, text);
      return;
    }

    await this.sendMessage(chatId, "Perintah tidak dikenali. Ketik /help untuk melihat daftar perintah.");
  }

  private async handleListCommand(chatId: number): Promise<void> {
    try {
      const files = await this.cfg.uploader.listVideos();
      if (!files.length) {
        await this.sendMessage(chatId, "Katalog Google Drive Watch-Out masih kosong.");
        return;
      }
      const lines = files.slice(0, 20).map((f, idx) => {
        const dur = f.videoMediaMetadata?.durationMillis
          ? fmtDuration(Math.floor(Number(f.videoMediaMetadata.durationMillis) / 1000))
          : "";
        const meta = [fmtBytes(f.size), dur].filter(Boolean).join(" | ");
        return `${idx + 1}. <b>${escMdHtml(f.name)}</b> <i>(${escMdHtml(meta)})</i>`;
      });
      await this.sendMessage(
        chatId,
        `<b>Katalog Film Watch-Out (${files.length} film)</b>\n\n${lines.join("\n")}\n\nBuka: ${escMdHtml(this.cfg.watchOutUrl)}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat katalog.";
      await this.sendMessage(chatId, `Gagal membaca katalog Drive: ${escMdHtml(msg)}`);
    }
  }

  private async handleDeleteCommand(chatId: number): Promise<void> {
    try {
      const files = await this.cfg.uploader.listVideos();
      if (!files.length) {
        await this.sendMessage(chatId, "Tidak ada film di katalog Drive untuk dihapus.");
        return;
      }
      if (this.deleteCache.size > 100) this.deleteCache.clear();
      const buttons: InlineButton[][] = [];
      for (const f of files.slice(0, 12)) {
        const key = this.nextKey("d");
        this.deleteCache.set(key, { id: f.id, name: f.name });
        const label = f.name.length > 44 ? `${f.name.slice(0, 41)}...` : f.name;
        buttons.push([{ text: `🗑 ${label}`, callback_data: `del_ask:${key}` }]);
      }
      await this.sendMessage(chatId, "Pilih film yang ingin dihapus dari katalog Drive:", buttons);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat katalog.";
      await this.sendMessage(chatId, `Gagal memuat daftar film: ${escMdHtml(msg)}`);
    }
  }

  private async handleSearch(chatId: number, query: string): Promise<void> {
    const statusMsg = await this.sendMessage(
      chatId,
      `Mencari film legal "<b>${escMdHtml(query)}</b>" di Internet Archive...`,
    );
    try {
      const results = await searchArchiveMovies(query, 6, this.fetchFn);
      if (!results.length) {
        const noRes =
          `Tidak ditemukan film legal untuk "<b>${escMdHtml(query)}</b>" di Internet Archive.\n` +
          `Coba kata kunci bahasa Inggris (mis. <code>Charade</code>, <code>Night of the Living Dead</code>, <code>Big Buck Bunny</code>) atau kirim direct link video via <code>/url</code>.`;
        if (statusMsg) await this.editMessage(chatId, statusMsg.message_id, noRes);
        else await this.sendMessage(chatId, noRes);
        return;
      }

      if (this.searchCache.size > 120) this.searchCache.clear();
      const lines: string[] = [];
      const buttons: InlineButton[][] = [];
      results.forEach((item, idx) => {
        const key = this.nextKey("s");
        this.searchCache.set(key, item);
        const yr = item.year ? ` (${item.year})` : "";
        const rt = item.runtime ? ` | ${item.runtime}` : "";
        lines.push(`${idx + 1}. <b>${escMdHtml(item.title)}${escMdHtml(yr)}</b>${escMdHtml(rt)}`);
        const shortLabel = `${idx + 1}. ${item.title}${yr}`;
        buttons.push([{
          text: `⬇️ ${shortLabel.length > 48 ? shortLabel.slice(0, 45) + "..." : shortLabel}`,
          callback_data: `dl:${key}`,
        }]);
      });

      const body =
        `<b>Hasil Film Legal (Internet Archive)</b>\nPilih film untuk langsung diunduh ke Google Drive Watch-Out:\n\n` +
        lines.join("\n");
      if (statusMsg) await this.editMessage(chatId, statusMsg.message_id, body, buttons);
      else await this.sendMessage(chatId, body, buttons);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mencari film.";
      if (statusMsg) await this.editMessage(chatId, statusMsg.message_id, `Error pencarian: ${escMdHtml(msg)}`);
      else await this.sendMessage(chatId, `Error pencarian: ${escMdHtml(msg)}`);
    }
  }

  private async handleCallback(cb: TelegramCallbackQuery): Promise<void> {
    if (!this.isAuthorized(cb.from.id)) {
      await this.answerCallback(cb.id, "Akses ditolak.");
      return;
    }
    const chatId = cb.message?.chat.id;
    const messageId = cb.message?.message_id;
    const data = cb.data ?? "";
    if (!chatId || !messageId) {
      await this.answerCallback(cb.id);
      return;
    }

    if (data.startsWith("cancel:")) {
      const jobId = data.slice(7);
      const job = this.activeJobs.get(chatId);
      if (job && job.id === jobId) {
        job.abort.abort();
        await this.answerCallback(cb.id, "Membatalkan unduhan...");
      } else {
        await this.answerCallback(cb.id, "Proses sudah selesai.");
      }
      return;
    }

    if (data.startsWith("dl:")) {
      const key = data.slice(3);
      const item = this.searchCache.get(key);
      if (!item) {
        await this.answerCallback(cb.id, "Hasil pencarian kedaluwarsa, silakan /cari ulang.");
        return;
      }
      await this.answerCallback(cb.id, "Menyiapkan unduhan...");
      await this.startArchiveDownload(chatId, item);
      return;
    }

    if (data.startsWith("del_ask:")) {
      const key = data.slice(8);
      const target = this.deleteCache.get(key);
      if (!target) {
        await this.answerCallback(cb.id, "Daftar kedaluwarsa, jalankan /delete ulang.");
        return;
      }
      await this.answerCallback(cb.id);
      await this.editMessage(
        chatId,
        messageId,
        `Yakin ingin menghapus permanen <b>${escMdHtml(target.name)}</b> dari Google Drive?`,
        [[
          { text: "✅ Ya, Hapus", callback_data: `del_yes:${key}` },
          { text: "Batal", callback_data: "del_no" },
        ]],
      );
      return;
    }

    if (data === "del_no") {
      await this.answerCallback(cb.id, "Dibatalkan.");
      await this.editMessage(chatId, messageId, "Penghapusan dibatalkan.");
      return;
    }

    if (data.startsWith("del_yes:")) {
      const key = data.slice(8);
      const target = this.deleteCache.get(key);
      if (!target) {
        await this.answerCallback(cb.id, "Data kedaluwarsa.");
        return;
      }
      await this.answerCallback(cb.id, "Menghapus...");
      try {
        await this.cfg.uploader.deleteFile(target.id);
        this.deleteCache.delete(key);
        await this.editMessage(chatId, messageId, `✅ <b>${escMdHtml(target.name)}</b> telah dihapus dari katalog Drive.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal menghapus file.";
        await this.editMessage(chatId, messageId, `❌ Gagal menghapus: ${escMdHtml(msg)}`);
      }
      return;
    }

    await this.answerCallback(cb.id);
  }

  private async startArchiveDownload(chatId: number, item: LegalMovieResult): Promise<void> {
    if (this.activeJobs.has(chatId)) {
      await this.sendMessage(chatId, "Masih ada unduhan yang berjalan. Tunggu selesai atau ketik /cancel.");
      return;
    }
    const statusMsg = await this.sendMessage(
      chatId,
      `Memeriksa file video terbaik untuk <b>${escMdHtml(item.title)}</b>...`,
    );
    try {
      const asset = await resolveArchiveMovieAsset(item.id, this.fetchFn);
      await this.runUploadJob(chatId, statusMsg?.message_id, asset);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyiapkan video.";
      if (statusMsg) await this.editMessage(chatId, statusMsg.message_id, `❌ ${escMdHtml(msg)}`);
      else await this.sendMessage(chatId, `❌ ${escMdHtml(msg)}`);
    }
  }

  private async startDirectUrlDownload(chatId: number, rawUrl: string, customName?: string): Promise<void> {
    if (this.activeJobs.has(chatId)) {
      await this.sendMessage(chatId, "Masih ada unduhan yang berjalan. Tunggu selesai atau ketik /cancel.");
      return;
    }
    const statusMsg = await this.sendMessage(chatId, "Memeriksa link video legal...");
    try {
      const asset = await resolveDirectLegalUrl(rawUrl, customName, this.fetchFn);
      await this.runUploadJob(chatId, statusMsg?.message_id, asset);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Link tidak valid.";
      if (statusMsg) await this.editMessage(chatId, statusMsg.message_id, `❌ ${escMdHtml(msg)}`);
      else await this.sendMessage(chatId, `❌ ${escMdHtml(msg)}`);
    }
  }

  private async runUploadJob(chatId: number, statusMsgId: number | undefined, asset: LegalVideoAsset): Promise<void> {
    const jobId = this.nextKey("j");
    const abort = new AbortController();
    this.activeJobs.set(chatId, { id: jobId, title: asset.fileName, abort });

    const cancelButtons: InlineButton[][] = [[{ text: "❌ Batalkan", callback_data: `cancel:${jobId}` }]];
    const sizeInfo = asset.sizeBytes ? fmtBytes(asset.sizeBytes) : "ukuran dinamis";
    const initialText =
      `⏳ <b>Mengunduh &amp; mengunggah ke Drive...</b>\n` +
      `Film: <code>${escMdHtml(asset.fileName)}</code>\n` +
      `Ukuran: <code>${escMdHtml(sizeInfo)}</code>`;

    let msgId = statusMsgId;
    if (msgId) {
      await this.editMessage(chatId, msgId, initialText, cancelButtons);
    } else {
      const created = await this.sendMessage(chatId, initialText, cancelButtons);
      msgId = created?.message_id;
    }

    let lastEditAt = 0;
    try {
      const uploaded = await this.cfg.uploader.streamUrlToDrive({
        downloadUrl: asset.downloadUrl,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        expectedSizeBytes: asset.sizeBytes,
        signal: abort.signal,
        onProgress: (p) => {
          const now = Date.now();
          if (!msgId || now - lastEditAt < 2500) return;
          lastEditAt = now;
          const bar = renderProgressBar(p.uploadedBytes, p.totalBytes);
          const speed = `${(p.bytesPerSec / 1e6).toFixed(1)} MB/s`;
          const text =
            `⏳ <b>Streaming ke Google Drive...</b>\n` +
            `Film: <code>${escMdHtml(asset.fileName)}</code>\n` +
            `<code>${bar}</code>\n` +
            `<code>${fmtBytes(p.uploadedBytes)} / ${fmtBytes(p.totalBytes)} • ${speed}</code>`;
          void this.editMessage(chatId, msgId, text, cancelButtons);
        },
      });

      const doneText =
        `✅ <b>Selesai masuk ke katalog Watch-Out!</b>\n\n` +
        `🎬 <b>${escMdHtml(uploaded.name)}</b>\n` +
        `📦 Ukuran: <code>${escMdHtml(fmtBytes(uploaded.size ?? asset.sizeBytes))}</code>\n` +
        `🍿 Siap ditonton di: ${escMdHtml(this.cfg.watchOutUrl)}`;
      if (msgId) await this.editMessage(chatId, msgId, doneText);
      else await this.sendMessage(chatId, doneText);
    } catch (err) {
      const cancelled = abort.signal.aborted;
      const errText = cancelled
        ? `🚫 Unduhan <b>${escMdHtml(asset.fileName)}</b> dibatalkan.`
        : `❌ Gagal memproses <b>${escMdHtml(asset.fileName)}</b>:\n${escMdHtml(err instanceof Error ? err.message : String(err))}`;
      if (msgId) await this.editMessage(chatId, msgId, errText);
      else await this.sendMessage(chatId, errText);
    } finally {
      this.activeJobs.delete(chatId);
    }
  }

  /** Long-polling loop for running on Mac, Linux VPS, or Docker without needing a public webhook domain. */
  async startPolling(): Promise<never> {
    let offset = 0;
    console.log(`[Watch-Out Bot] Aktif (${this.cfg.uploader.authModeLabel()}). Menunggu pesan Telegram...`);
    while (true) {
      try {
        const res = await this.fetchFn(
          `${this.apiBase}/getUpdates?timeout=30&offset=${offset}&allowed_updates=${encodeURIComponent(JSON.stringify(["message", "callback_query"]))}`,
        );
        if (!res.ok) {
          console.error(`[Watch-Out Bot] getUpdates HTTP ${res.status}, mencoba ulang dalam 3 detik...`);
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        const data = (await res.json()) as { ok?: boolean; result?: TelegramUpdate[] };
        for (const update of data.result ?? []) {
          offset = Math.max(offset, update.update_id + 1);
          // Process each update concurrently so /cancel works immediately while an upload is running.
          void this.handleUpdate(update).catch((err) => {
            console.error("[Watch-Out Bot] Error menangani update:", err);
          });
        }
      } catch (err) {
        console.error("[Watch-Out Bot] Koneksi terputus, mencoba ulang dalam 3 detik:", err);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
}

if (import.meta.main) {
  await loadDotEnv();
  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN")?.trim() ?? "";
  const adminIds = parseAdminIds(Deno.env.get("TELEGRAM_ADMIN_IDS"));
  const folderId = parseDriveFolderId(Deno.env.get("GOOGLE_DRIVE_FOLDER_ID"));
  const watchOutUrl = Deno.env.get("WATCHOUT_URL")?.trim() || "https://watchout.my.id";

  if (!botToken) {
    console.error("Error: TELEGRAM_BOT_TOKEN belum diatur di .env");
    Deno.exit(1);
  }
  if (adminIds.size === 0) {
    console.error("Error: TELEGRAM_ADMIN_IDS belum diatur di .env (isi ID Telegram numerik admin, mis. dari @userinfobot).");
    Deno.exit(1);
  }

  const clientId = Deno.env.get("GOOGLE_CLIENT_ID")?.trim() ?? "";
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")?.trim() ?? "";
  const adminRefreshToken = Deno.env.get("GOOGLE_ADMIN_REFRESH_TOKEN")?.trim() ?? "";

  const serviceAccount = parseServiceAccountConfig({
    json: Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON"),
    clientEmail: Deno.env.get("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
    privateKey: Deno.env.get("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY"),
    folderId: Deno.env.get("GOOGLE_DRIVE_FOLDER_ID"),
    label: Deno.env.get("GOOGLE_DRIVE_LABEL"),
  });

  const uploader = new DriveUploader({
    folderId,
    oauth: clientId && clientSecret && adminRefreshToken
      ? { clientId, clientSecret, refreshToken: adminRefreshToken }
      : undefined,
    serviceAccount,
  });

  if (!uploader.isConfigured()) {
    console.error(
      "Error: Kredensial Google Drive untuk upload belum disetel.\n" +
      "Jalankan `deno task bot:auth` dengan akun watchoutadmin@gmail.com lalu isi GOOGLE_ADMIN_REFRESH_TOKEN di .env.",
    );
    Deno.exit(1);
  }

  const bot = new TelegramBotEngine({ botToken, adminIds, watchOutUrl, uploader });
  await bot.startPolling();
}
