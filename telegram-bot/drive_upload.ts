import {
  getServiceAccountAccessToken,
  type ServiceAccountConfig,
} from "../src/auth.ts";
import { type DriveVideoItem, listDriveVideos } from "../src/drive.ts";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true";
// Google Drive Resumable Upload requires chunks to be multiples of 256 KiB; 8 MiB balances speed & low RAM.
export const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

export interface DriveUploaderConfig {
  folderId?: string;
  oauth?: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
  };
  serviceAccount?: ServiceAccountConfig;
}

export interface UploadProgress {
  uploadedBytes: number;
  totalBytes?: number;
  bytesPerSec: number;
}

export interface UploadedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
}

export class DriveUploader {
  private cachedOAuthToken = "";
  private cachedOAuthExpiresAt = 0;

  constructor(
    private config: DriveUploaderConfig,
    private fetchFn: typeof fetch = fetch,
  ) {}

  authModeLabel(): string {
    if (this.config.oauth) return "OAuth Admin (watchoutadmin@gmail.com)";
    if (this.config.serviceAccount) return "Service Account (Shared Drive)";
    return "Belum dikonfigurasi";
  }

  isConfigured(): boolean {
    return Boolean(this.config.oauth || this.config.serviceAccount);
  }

  async getAccessToken(forceRefresh = false): Promise<string> {
    if (this.config.oauth) {
      if (!forceRefresh && this.cachedOAuthToken && Date.now() < this.cachedOAuthExpiresAt - 60_000) {
        return this.cachedOAuthToken;
      }
      const res = await this.fetchFn(GOOGLE_TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: this.config.oauth.clientId,
          client_secret: this.config.oauth.clientSecret,
          refresh_token: this.config.oauth.refreshToken,
          grant_type: "refresh_token",
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Gagal refresh token Google OAuth admin (HTTP ${res.status}): ${text.slice(0, 180)}`);
      }
      const data = (await res.json()) as { access_token?: string; expires_in?: number };
      if (!data.access_token) throw new Error("Token akses Google OAuth kosong.");
      this.cachedOAuthToken = data.access_token;
      this.cachedOAuthExpiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
      return this.cachedOAuthToken;
    }

    if (this.config.serviceAccount) {
      const token = await getServiceAccountAccessToken(this.config.serviceAccount, forceRefresh, this.fetchFn);
      if (!token) throw new Error("Gagal mendapatkan token akses Google Service Account.");
      return token;
    }

    throw new Error(
      "Kredensial Google Drive belum disetel. Jalankan `deno task bot:auth` untuk login watchoutadmin@gmail.com.",
    );
  }

  async listVideos(q?: string): Promise<DriveVideoItem[]> {
    const token = await this.getAccessToken();
    const res = await listDriveVideos(token, { q, folderId: this.config.folderId }, this.fetchFn);
    return res.files;
  }

  async deleteFile(fileId: string): Promise<void> {
    const token = await this.getAccessToken();
    const res = await this.fetchFn(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!res.ok && res.status !== 204) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Gagal menghapus file dari Drive (HTTP ${res.status}): ${txt.slice(0, 160)}`);
    }
  }

  /** Streams a remote video response straight into Google Drive via chunked Resumable Upload. */
  async streamUrlToDrive(opts: {
    downloadUrl: string;
    fileName: string;
    mimeType: string;
    expectedSizeBytes?: number;
    chunkBytes?: number;
    signal?: AbortSignal;
    onProgress?: (p: UploadProgress) => void;
  }): Promise<UploadedDriveFile> {
    const chunkSize = opts.chunkBytes ?? UPLOAD_CHUNK_BYTES;
    const token = await this.getAccessToken();

    const sourceRes = await this.fetchFn(opts.downloadUrl, {
      redirect: "follow",
      signal: opts.signal,
      headers: { "user-agent": "WatchOutTelegramBot/1.0" },
    });
    if (!sourceRes.ok || !sourceRes.body) {
      throw new Error(`Gagal mengunduh file video dari sumber (HTTP ${sourceRes.status}).`);
    }

    const headerLen = Number(sourceRes.headers.get("content-length") ?? 0);
    const totalBytes = Number.isFinite(headerLen) && headerLen > 0
      ? headerLen
      : opts.expectedSizeBytes;

    // Step 1: Initiate Google Drive resumable upload session.
    const metaPayload: Record<string, unknown> = {
      name: opts.fileName,
      mimeType: opts.mimeType,
    };
    if (this.config.folderId) {
      metaPayload.parents = [this.config.folderId];
    }

    const initHeaders: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "content-type": "application/json; charset=utf-8",
      "x-upload-content-type": opts.mimeType,
    };
    if (totalBytes) {
      initHeaders["x-upload-content-length"] = String(totalBytes);
    }

    const initRes = await this.fetchFn(DRIVE_UPLOAD_URL, {
      method: "POST",
      headers: initHeaders,
      body: JSON.stringify(metaPayload),
      signal: opts.signal,
    });
    if (!initRes.ok) {
      const errText = await initRes.text().catch(() => "");
      await sourceRes.body.cancel().catch(() => undefined);
      if (errText.includes("storageQuotaExceeded")) {
        throw new Error(
          "Service Account tidak punya kuota upload di Gmail pribadi (@gmail.com). Jalankan `deno task bot:auth` sekali dengan watchoutadmin@gmail.com lalu isi GOOGLE_ADMIN_REFRESH_TOKEN di .env.",
        );
      }
      throw new Error(`Gagal memulai upload Google Drive (HTTP ${initRes.status}): ${errText.slice(0, 220)}`);
    }

    const uploadUri = initRes.headers.get("location");
    if (!uploadUri) {
      await sourceRes.body.cancel().catch(() => undefined);
      throw new Error("Google Drive tidak mengembalikan URL upload resumable.");
    }

    // Step 2: Pump stream chunks into fixed-size buffers and PUT sequentially.
    const reader = sourceRes.body.getReader();
    const startedAt = Date.now();
    let offset = 0;
    let buf = new Uint8Array(chunkSize);
    let bufLen = 0;
    let uploadedFile: UploadedDriveFile | null = null;

    const sendChunk = async (bytes: Uint8Array, isFinal: boolean): Promise<UploadedDriveFile | null> => {
      const start = offset;
      const end = offset + bytes.byteLength - 1;
      const totalLabel = isFinal ? String(offset + bytes.byteLength) : (totalBytes ? String(totalBytes) : "*");
      const putRes = await this.fetchFn(uploadUri, {
        method: "PUT",
        headers: {
          "content-type": opts.mimeType,
          "content-length": String(bytes.byteLength),
          "content-range": `bytes ${start}-${end}/${totalLabel}`,
        },
        body: bytes as BodyInit,
        signal: opts.signal,
      });

      offset += bytes.byteLength;
      const elapsedSec = Math.max(0.2, (Date.now() - startedAt) / 1000);
      opts.onProgress?.({
        uploadedBytes: offset,
        totalBytes: isFinal ? offset : totalBytes,
        bytesPerSec: offset / elapsedSec,
      });

      if (putRes.status === 308) {
        await putRes.body?.cancel().catch(() => undefined);
        return null;
      }
      if (putRes.ok) {
        return (await putRes.json()) as UploadedDriveFile;
      }
      const errBody = await putRes.text().catch(() => "");
      throw new Error(`Upload chunk gagal (HTTP ${putRes.status}): ${errBody.slice(0, 180)}`);
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        let readPos = 0;
        while (readPos < value.byteLength) {
          const take = Math.min(chunkSize - bufLen, value.byteLength - readPos);
          buf.set(value.subarray(readPos, readPos + take), bufLen);
          bufLen += take;
          readPos += take;

          if (bufLen === chunkSize) {
            const isExactEnd = Boolean(totalBytes && offset + bufLen >= totalBytes);
            const result = await sendChunk(buf.subarray(0, bufLen), isExactEnd);
            if (result) uploadedFile = result;
            buf = new Uint8Array(chunkSize);
            bufLen = 0;
          }
        }
      }

      if (bufLen > 0) {
        uploadedFile = await sendChunk(buf.subarray(0, bufLen), true);
      } else if (!uploadedFile && offset > 0) {
        // Finalize unknown-length stream when the last chunk landed cleanly on a chunk boundary.
        const finRes = await this.fetchFn(uploadUri, {
          method: "PUT",
          headers: { "content-range": `bytes */${offset}` },
          signal: opts.signal,
        });
        if (finRes.ok) uploadedFile = (await finRes.json()) as UploadedDriveFile;
      }
    } catch (err) {
      await reader.cancel().catch(() => undefined);
      throw err;
    }

    if (!uploadedFile) {
      throw new Error("Upload selesai namun Google Drive tidak mengembalikan metadata file.");
    }
    return uploadedFile;
  }
}
