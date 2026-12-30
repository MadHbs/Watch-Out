const FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const VIDEO_EXT_RE = /\.(mp4|webm|mkv|mov|m4v|avi)$/i;
const SHORTCUT_MIME = "application/vnd.google-apps.shortcut";

interface DriveShortcutDetails {
  targetId?: string;
  targetMimeType?: string;
}

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
}

export interface DriveVideoItem extends DriveFileMeta {
  thumbnailLink?: string;
  videoMediaMetadata?: { durationMillis?: string };
}

interface RawDriveVideoItem extends DriveVideoItem {
  shortcutDetails?: DriveShortcutDetails;
}

export class DriveApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function throwDriveApiError(res: Response): Promise<never> {
  if (res.status === 401) {
    throw new DriveApiError("Sesi Google kedaluwarsa. Silakan login ulang.", 401);
  }
  const errBody = await res.json().catch(() => null) as {
    error?: { message?: string; errors?: Array<{ reason?: string }> };
  } | null;
  const reason = errBody?.error?.errors?.[0]?.reason;
  const detail = errBody?.error?.message;
  if (reason === "accessNotConfigured") {
    throw new DriveApiError(
      "Google Drive API belum diaktifkan di Google Cloud Console (APIs & Services > Library > Google Drive API).",
      403,
    );
  }
  if (reason === "insufficientPermissions") {
    throw new DriveApiError(
      "Izin Google Drive belum dicentang saat login. Klik Keluar, lalu login ulang dan centang akses Google Drive.",
      403,
    );
  }
  if (res.status === 403 || res.status === 404) {
    throw new DriveApiError(
      `File tidak ditemukan atau akun Google Anda tidak memiliki akses.${detail ? ` (${detail})` : ""}`,
      res.status,
    );
  }
  throw new DriveApiError(`Gagal mengakses Google Drive (HTTP ${res.status}).`, res.status);
}

/** Extracts a Google Drive file ID from common share/view URLs or a raw ID. */
export function parseDriveFileId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (FILE_ID_RE.test(trimmed)) return trimmed;

  const pathMatch = trimmed.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,120})/);
  if (pathMatch) return pathMatch[1];

  try {
    const url = new URL(trimmed);
    const idParam = url.searchParams.get("id");
    if (idParam && FILE_ID_RE.test(idParam)) return idParam;
  } catch {
    return null;
  }
  return null;
}

/** Verifies access to a Google Drive file (following video shortcuts) and returns its metadata. */
export async function fetchDriveFileMeta(
  fileId: string,
  accessToken: string,
  fetchFn: typeof fetch = fetch,
  depth = 0,
): Promise<DriveFileMeta> {
  const url =
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}` +
    `?fields=id,name,mimeType,size,shortcutDetails(targetId,targetMimeType)&supportsAllDrives=true`;
  const res = await fetchFn(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) await throwDriveApiError(res);

  const meta = (await res.json()) as DriveFileMeta & { shortcutDetails?: DriveShortcutDetails };
  if (meta.mimeType === SHORTCUT_MIME && meta.shortcutDetails?.targetId && depth < 1) {
    const target = await fetchDriveFileMeta(meta.shortcutDetails.targetId, accessToken, fetchFn, depth + 1);
    return {
      ...target,
      name: meta.name || target.name,
    };
  }
  const isVideo = meta.mimeType?.startsWith("video/") || VIDEO_EXT_RE.test(meta.name ?? "");
  if (!isVideo) {
    throw new Error(`File "${meta.name}" bukan file video (${meta.mimeType}).`);
  }
  return {
    id: meta.id,
    name: meta.name,
    mimeType: meta.mimeType,
    ...(meta.size !== undefined ? { size: meta.size } : {}),
  };
}

/** Hydrates metadata (thumbnail, duration, size) for a video shortcut's underlying target file. */
async function resolveShortcutVideo(
  item: RawDriveVideoItem,
  accessToken: string,
  fetchFn: typeof fetch,
): Promise<DriveVideoItem | null> {
  const targetId = item.shortcutDetails?.targetId;
  const targetMime = item.shortcutDetails?.targetMimeType ?? "";
  if (!targetId) return null;
  if (!targetMime.startsWith("video/") && !VIDEO_EXT_RE.test(item.name ?? "")) return null;

  const url =
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(targetId)}` +
    `?fields=id,name,mimeType,size,thumbnailLink,videoMediaMetadata(durationMillis)&supportsAllDrives=true`;
  const res = await fetchFn(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => null);
  if (!res || !res.ok) return null;

  const target = (await res.json()) as DriveVideoItem;
  const isVideo = target.mimeType?.startsWith("video/") ||
    VIDEO_EXT_RE.test(target.name ?? "") ||
    VIDEO_EXT_RE.test(item.name ?? "");
  if (!isVideo) return null;

  return {
    id: target.id,
    name: item.name || target.name,
    mimeType: target.mimeType,
    size: target.size,
    thumbnailLink: target.thumbnailLink,
    videoMediaMetadata: target.videoMediaMetadata,
  };
}

/** Counts total unique video files (including video shortcuts) matching a Drive query using lightweight pages. */
async function countDriveVideos(
  accessToken: string,
  query: string,
  fetchFn: typeof fetch,
): Promise<number | undefined> {
  const seenIds = new Set<string>();
  const seenTokens = new Set<string>();
  let pageToken: string | undefined;

  for (let page = 0; page < 10; page++) {
    const params = new URLSearchParams({
      q: query,
      pageSize: "1000",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      fields: "nextPageToken,files(id,name,mimeType,shortcutDetails(targetId,targetMimeType))",
    });
    if (pageToken) params.set("pageToken", pageToken);

    const res = await fetchFn(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }).catch(() => null);
    if (!res || !res.ok) return seenIds.size > 0 ? seenIds.size : undefined;

    const data = (await res.json()) as { files?: RawDriveVideoItem[]; nextPageToken?: string };
    for (const item of data.files ?? []) {
      if (item.mimeType === SHORTCUT_MIME) {
        const targetId = item.shortcutDetails?.targetId;
        const targetMime = item.shortcutDetails?.targetMimeType ?? "";
        if (targetId && (targetMime.startsWith("video/") || VIDEO_EXT_RE.test(item.name ?? ""))) {
          seenIds.add(targetId);
        }
      } else if (item.id) {
        seenIds.add(item.id);
      }
    }

    const next = data.nextPageToken;
    if (!next || seenTokens.has(next)) break;
    seenTokens.add(next);
    pageToken = next;
  }
  return seenIds.size;
}

/** Lists video files and video shortcuts from Google Drive (optionally scoped to a folder). */
export async function listDriveVideos(
  accessToken: string,
  opts: { q?: string; pageToken?: string; folderId?: string; includeTotal?: boolean } = {},
  fetchFn: typeof fetch = fetch,
): Promise<{ files: DriveVideoItem[]; nextPageToken?: string; totalCount?: number }> {
  const parts = [
    `(mimeType contains 'video/' or mimeType = '${SHORTCUT_MIME}')`,
    "trashed = false",
  ];
  const folderId = opts.folderId?.trim().replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  if (folderId) {
    parts.push(`'${folderId}' in parents`);
  }
  const search = opts.q?.trim().replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  if (search) {
    parts.push(`name contains '${search}'`);
  }
  const query = parts.join(" and ");

  const params = new URLSearchParams({
    q: query,
    pageSize: "24",
    orderBy: "modifiedTime desc",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
    fields:
      "nextPageToken,files(id,name,mimeType,size,thumbnailLink,videoMediaMetadata(durationMillis),shortcutDetails(targetId,targetMimeType))",
  });
  if (opts.pageToken) params.set("pageToken", opts.pageToken);

  const res = await fetchFn(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) await throwDriveApiError(res);

  const data = (await res.json()) as { files?: RawDriveVideoItem[]; nextPageToken?: string };
  const rawFiles = data.files ?? [];
  const [resolved, countedTotal] = await Promise.all([
    Promise.all(
      rawFiles.map((item) =>
        item.mimeType === SHORTCUT_MIME
          ? resolveShortcutVideo(item, accessToken, fetchFn)
          : Promise.resolve<DriveVideoItem>(item)
      ),
    ),
    opts.includeTotal && !opts.pageToken && data.nextPageToken
      ? countDriveVideos(accessToken, query, fetchFn)
      : Promise.resolve(undefined),
  ]);

  const seen = new Set<string>();
  const files: DriveVideoItem[] = [];
  for (const item of resolved) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    files.push(item);
  }
  const totalCount = opts.includeTotal && !opts.pageToken
    ? (data.nextPageToken ? Math.max(files.length, countedTotal ?? files.length) : files.length)
    : undefined;
  return {
    files,
    nextPageToken: data.nextPageToken,
    ...(totalCount !== undefined ? { totalCount } : {}),
  };
}

const STREAM_CHUNK_BYTES = 4 * 1024 * 1024;
export const WORKER_CHUNK_BYTES = 16 * 1024 * 1024;

/** Caps open-ended or large Range requests to maxChunkBytes chunks to fit runtime limits smoothly. */
export function buildBoundedRange(rawRange: string | null, maxChunkBytes = STREAM_CHUNK_BYTES): string {
  if (!rawRange) return `bytes=0-${maxChunkBytes - 1}`;
  const m = rawRange.trim().match(/^bytes=(\d+)-(\d*)$/i);
  if (!m) return rawRange;
  const start = Number(m[1]);
  if (!Number.isFinite(start) || start < 0) return rawRange;
  const maxEnd = start + maxChunkBytes - 1;
  if (!m[2]) return `bytes=${start}-${maxEnd}`;
  const end = Number(m[2]);
  if (!Number.isFinite(end) || end < start) return rawRange;
  return end - start + 1 > maxChunkBytes ? `bytes=${start}-${maxEnd}` : rawRange;
}

/** Streams a Google Drive video with bounded HTTP Range forwarding and 401 retry. */
export async function proxyDriveVideo(
  req: Request,
  fileId: string,
  getToken: (forceRefresh?: boolean) => Promise<string | null>,
  fetchFn: typeof fetch = fetch,
  fallbackMimeType?: string,
  maxChunkBytes = STREAM_CHUNK_BYTES,
): Promise<Response> {
  const upstreamRange = buildBoundedRange(req.headers.get("range"), maxChunkBytes);
  const upstreamUrl =
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}` +
    `?alt=media&supportsAllDrives=true`;

  const requestUpstream = async (token: string) =>
    await fetchFn(upstreamUrl, {
      headers: { Authorization: `Bearer ${token}`, Range: upstreamRange },
      signal: req.signal,
    });

  let token = await getToken(false);
  if (!token) return new Response("Token Google tidak tersedia", { status: 401 });

  let upstream = await requestUpstream(token);
  if (upstream.status === 401) {
    await upstream.body?.cancel();
    token = await getToken(true);
    if (!token) return new Response("Token Google kedaluwarsa", { status: 401 });
    upstream = await requestUpstream(token);
  }

  if (!upstream.ok && upstream.status !== 206) {
    const errText = await upstream.text().catch(() => "");
    console.error("Drive video stream error:", upstream.status, errText.slice(0, 300));
    return new Response("Gagal memutar video dari Google Drive", { status: upstream.status });
  }

  const outHeaders = new Headers();
  for (const key of ["content-type", "content-length", "content-range"]) {
    const val = upstream.headers.get(key);
    if (val) outHeaders.set(key, val);
  }
  const rawType = outHeaders.get("content-type");
  if (!rawType || rawType.includes("application/octet-stream")) {
    outHeaders.set(
      "content-type",
      fallbackMimeType?.startsWith("video/") ? fallbackMimeType : "video/mp4",
    );
  }
  outHeaders.set("accept-ranges", "bytes");
  outHeaders.set("cache-control", "private, max-age=60");

  return new Response(req.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}
