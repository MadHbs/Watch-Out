const ARCHIVE_SEARCH_URL = "https://archive.org/advancedsearch.php";
const VIDEO_EXT_RE = /\.(mp4|mkv|webm|mov|m4v|ogv)$/i;

export interface LegalMovieResult {
  id: string;
  title: string;
  year?: string;
  runtime?: string;
  downloads?: number;
  pageUrl: string;
}

export interface LegalVideoAsset {
  title: string;
  fileName: string;
  downloadUrl: string;
  mimeType: string;
  sizeBytes?: number;
  durationSec?: number;
  sourcePage: string;
}

interface ArchiveDoc {
  identifier?: string;
  title?: string | string[];
  year?: string | number;
  runtime?: string;
  downloads?: number;
}

interface ArchiveMetaFile {
  name?: string;
  format?: string;
  size?: string;
  length?: string;
  source?: string;
}

function sanitizeFileName(raw: string, fallbackExt = ".mp4"): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (!cleaned) return `WatchOut_Movie${fallbackExt}`;
  return VIDEO_EXT_RE.test(cleaned) ? cleaned : `${cleaned}${fallbackExt}`;
}

function guessMimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mkv")) return "video/x-matroska";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".ogv")) return "video/ogg";
  return "video/mp4";
}

function parseArchiveDuration(raw?: string): number | undefined {
  if (!raw) return undefined;
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) return Math.round(num);
  const parts = raw.split(":").map((p) => Number(p));
  if (parts.every((n) => Number.isFinite(n))) {
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + Math.round(parts[2]);
    if (parts.length === 2) return parts[0] * 60 + Math.round(parts[1]);
  }
  return undefined;
}

/** Searches legal public-domain & Creative Commons movies on Internet Archive (archive.org). */
export async function searchArchiveMovies(
  query: string,
  limit = 6,
  fetchFn: typeof fetch = fetch,
): Promise<LegalMovieResult[]> {
  const clean = query.trim().replace(/[()"{}\[\]\\]/g, " ").replace(/\s+/g, " ");
  if (!clean) return [];

  const q = `mediatype:(movies) AND collection:(feature_films OR opensource_movies OR scifi_horror OR film_noir OR classic_tv) AND (title:(${clean}) OR "${clean}")`;
  const params = new URLSearchParams({
    q,
    output: "json",
    rows: String(Math.max(1, Math.min(limit, 10))),
    page: "1",
  });
  for (const field of ["identifier", "title", "year", "runtime", "downloads"]) {
    params.append("fl[]", field);
  }
  params.append("sort[]", "downloads desc");

  const res = await fetchFn(`${ARCHIVE_SEARCH_URL}?${params.toString()}`, {
    headers: { "user-agent": "WatchOutTelegramBot/1.0" },
  });
  if (!res.ok) {
    throw new Error(`Gagal mencari di Internet Archive (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
  const docs = data.response?.docs ?? [];
  return docs
    .filter((d): d is ArchiveDoc & { identifier: string } => typeof d.identifier === "string" && Boolean(d.identifier))
    .map((d) => ({
      id: d.identifier,
      title: Array.isArray(d.title) ? String(d.title[0] ?? d.identifier) : String(d.title ?? d.identifier),
      year: d.year ? String(d.year) : undefined,
      runtime: typeof d.runtime === "string" ? d.runtime : undefined,
      downloads: typeof d.downloads === "number" ? d.downloads : undefined,
      pageUrl: `https://archive.org/details/${encodeURIComponent(d.identifier)}`,
    }));
}

/** Resolves the best playable MP4/video asset for an Internet Archive item identifier. */
export async function resolveArchiveMovieAsset(
  identifier: string,
  fetchFn: typeof fetch = fetch,
): Promise<LegalVideoAsset> {
  const safeId = identifier.trim();
  if (!/^[a-zA-Z0-9._-]{2,120}$/.test(safeId)) {
    throw new Error("Identifier Internet Archive tidak valid.");
  }

  const res = await fetchFn(`https://archive.org/metadata/${encodeURIComponent(safeId)}`, {
    headers: { "user-agent": "WatchOutTelegramBot/1.0" },
  });
  if (!res.ok) {
    throw new Error(`Gagal membaca metadata film dari Internet Archive (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as {
    metadata?: { title?: string | string[]; year?: string | number };
    files?: ArchiveMetaFile[];
  };
  const files = Array.isArray(data.files) ? data.files : [];
  const rawTitle = Array.isArray(data.metadata?.title)
    ? String(data.metadata?.title[0] ?? safeId)
    : String(data.metadata?.title ?? safeId);
  const year = data.metadata?.year ? String(data.metadata.year) : "";

  const candidates = files
    .filter((f): f is ArchiveMetaFile & { name: string } => {
      if (typeof f.name !== "string" || !VIDEO_EXT_RE.test(f.name)) return false;
      if (f.name.includes(".thumbs/") || f.name.endsWith("_512kb.mp4")) return false;
      return true;
    })
    .map((f) => {
      const size = Number(f.size ?? 0);
      const isMp4 = f.name.toLowerCase().endsWith(".mp4");
      const isH264 = /h\.?264|mpeg4/i.test(f.format ?? "");
      const isOriginal = f.source === "original";
      // Prefer browser-compatible H.264 MP4 under ~3.5 GB so Watch-Out streams smoothly on mobile & desktop.
      let score = 0;
      if (isMp4) score += 100;
      if (isH264) score += 40;
      if (isOriginal && isMp4) score += 15;
      if (size > 20 * 1024 * 1024 && size <= 3.5 * 1024 * 1024 * 1024) score += 25;
      if (size > 3.5 * 1024 * 1024 * 1024) score -= 30;
      return { file: f, size: Number.isFinite(size) && size > 0 ? size : undefined, score };
    })
    .sort((a, b) => b.score - a.score || (b.size ?? 0) - (a.size ?? 0));

  const picked = candidates[0];
  if (!picked) {
    throw new Error("Item ini tidak memiliki file video MP4/WebM yang bisa langsung diputar.");
  }

  const extMatch = picked.file.name.match(VIDEO_EXT_RE);
  const ext = extMatch ? extMatch[0].toLowerCase() : ".mp4";
  const displayName = year && !rawTitle.includes(year) ? `${rawTitle} (${year})` : rawTitle;
  const encodedPath = picked.file.name.split("/").map((seg) => encodeURIComponent(seg)).join("/");

  return {
    title: displayName,
    fileName: sanitizeFileName(displayName, ext),
    downloadUrl: `https://archive.org/download/${encodeURIComponent(safeId)}/${encodedPath}`,
    mimeType: guessMimeFromName(picked.file.name),
    sizeBytes: picked.size,
    durationSec: parseArchiveDuration(picked.file.length),
    sourcePage: `https://archive.org/details/${encodeURIComponent(safeId)}`,
  };
}

/** Rejects non-HTTP(S) schemes and private/loopback hosts to prevent SSRF when mirroring URLs. */
export function isSafePublicHttpUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  if (host === "::1" || host === "0:0:0:0:0:0:0:1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) {
    return false;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (
      a === 0 || a === 10 || a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return false;
    }
  }
  return true;
}

/** Validates a direct legal video URL (including archive.org details links) and resolves download metadata. */
export async function resolveDirectLegalUrl(
  rawUrl: string,
  customName?: string,
  fetchFn: typeof fetch = fetch,
): Promise<LegalVideoAsset> {
  const trimmed = rawUrl.trim();
  if (!isSafePublicHttpUrl(trimmed)) {
    throw new Error("URL tidak valid atau mengarah ke jaringan privat/lokal.");
  }

  // Convenience: if user pastes an archive.org/details/<id> page URL, resolve its MP4 asset directly.
  const archiveDetails = trimmed.match(/^https?:\/\/(?:www\.)?archive\.org\/details\/([a-zA-Z0-9._-]+)/i);
  if (archiveDetails) {
    const asset = await resolveArchiveMovieAsset(archiveDetails[1], fetchFn);
    if (customName?.trim()) {
      const extMatch = asset.fileName.match(VIDEO_EXT_RE);
      asset.fileName = sanitizeFileName(customName, extMatch ? extMatch[0] : ".mp4");
      asset.title = customName.trim();
    }
    return asset;
  }

  const headRes = await fetchFn(trimmed, {
    method: "HEAD",
    redirect: "follow",
    headers: { "user-agent": "WatchOutTelegramBot/1.0" },
  }).catch(() => null);

  const finalUrl = headRes?.url && isSafePublicHttpUrl(headRes.url) ? headRes.url : trimmed;
  const contentType = (headRes?.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const contentLength = Number(headRes?.headers.get("content-length") ?? 0);
  const urlPath = new URL(finalUrl).pathname;
  const rawLastSeg = decodeURIComponent(urlPath.split("/").filter(Boolean).pop() ?? "");

  const looksLikeVideo =
    contentType.startsWith("video/") ||
    VIDEO_EXT_RE.test(rawLastSeg) ||
    (contentType === "application/octet-stream" && VIDEO_EXT_RE.test(rawLastSeg));

  if (headRes && headRes.ok && !looksLikeVideo) {
    throw new Error(
      `Link tersebut bukan file video langsung (Content-Type: ${contentType || "tidak diketahui"}). Gunakan direct link .mp4/.mkv/.webm atau link archive.org.`,
    );
  }

  const fallbackExt = VIDEO_EXT_RE.exec(rawLastSeg)?.[0]?.toLowerCase() ??
    (contentType === "video/webm" ? ".webm" : contentType === "video/x-matroska" ? ".mkv" : ".mp4");
  const chosenName = customName?.trim() || rawLastSeg || "WatchOut_Video";
  const fileName = sanitizeFileName(chosenName, fallbackExt);

  return {
    title: chosenName.replace(VIDEO_EXT_RE, ""),
    fileName,
    downloadUrl: finalUrl,
    mimeType: contentType.startsWith("video/") ? contentType : guessMimeFromName(fileName),
    sizeBytes: Number.isFinite(contentLength) && contentLength > 0 ? contentLength : undefined,
    sourcePage: trimmed,
  };
}
