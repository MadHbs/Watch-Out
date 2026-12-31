export type MediaKind = "movie" | "tv";

export interface MediaMetadata {
  tmdbId: number;
  kind: MediaKind;
  title: string;
  year?: string;
  rating?: number;
  overview?: string;
  genres: string[];
  posterUrl?: string;
  backdropUrl?: string;
  cardImageUrl?: string;
}

export interface MediaTrailer {
  youtubeKey: string;
  name: string;
}

export interface MetadataLookupInput {
  id: string;
  name: string;
  kind?: MediaKind;
}

const TMDB_API_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG_BASE = "https://image.tmdb.org/t/p";
const MAX_MEMORY_CACHE = 400;
const EDGE_CACHE_TTL_SEC = 60 * 60 * 24 * 7;

const GENRE_MAP: Record<number, string> = {
  28: "Aksi",
  12: "Petualangan",
  16: "Animasi",
  35: "Komedi",
  80: "Kriminal",
  99: "Dokumenter",
  18: "Drama",
  10751: "Keluarga",
  14: "Fantasi",
  36: "Sejarah",
  27: "Horor",
  10402: "Musik",
  9648: "Misteri",
  10749: "Romantis",
  878: "Sci-Fi",
  10770: "TV Movie",
  53: "Thriller",
  10752: "Perang",
  37: "Western",
  10759: "Aksi & Petualangan",
  10762: "Anak",
  10763: "Berita",
  10764: "Reality",
  10765: "Sci-Fi & Fantasi",
  10766: "Sinetron",
  10767: "Talk Show",
  10768: "Perang & Politik",
};

const memCache = new Map<string, MediaMetadata | null>();
const trailerMemCache = new Map<string, MediaTrailer | null>();
const YOUTUBE_KEY_RE = /^[a-zA-Z0-9_-]{6,32}$/;

const NOISE_PREFIX_RE =
  /^(?:(?:lk21|layarkaca21|indoxxi|idlix|filmapik|dunia21|pahe|nontonfilm|ganool|drakorid)\b[\s._-]*|(?:de|id|en|sub)\s*-\s*)+/gi;
const BRACKET_TAG_RE = /\[[^\]]*\]|\{(?:[^}]*)\}/g;
const RELEASE_JUNK_RE =
  /\b(?:2160p|1080p|720p|480p|360p|4k|uhd|hdr10?p?|dv|dolby|atmos|imax|bluray|blu-ray|bdrip|brrip|web-dl|webdl|webrip|hdrip|hdtv|dvdrip|camrip|hdcam|ts|remux|remastered|extended|unrated|director'?s\s*cut|proper|repack|x264|x265|h264|h265|hevc|av1|10bit|aac|ac3|ddp?5\.?1|dts|dual\s*audio|multi|sub\s*indo|subindo|indo\s*sub|eng\s*sub|softsub|hardsub|yify|yts|rarbg|sparks|fgt|nf|amzn|dsnp|hmax|atvp|s\d{1,2}e\d{1,2}(?:-e?\d{1,2})?|episode\s*\d+|ep\s*\d+|season\s*\d+|complete)\b/gi;

/** Extracts a clean searchable movie/series title and optional release year from a Drive filename. */
export function parseMediaQuery(rawName: string): { title: string; year?: number } {
  let s = rawName
    .trim()
    .replace(/\.(mp4|mkv|webm|mov|m4v|avi|ts)$/i, "")
    .replace(BRACKET_TAG_RE, " ")
    .replace(/[._]+/g, " ");

  s = s.replace(NOISE_PREFIX_RE, " ").trim();

  // Extract parenthesized year like "(2014)" first.
  let year: number | undefined;
  const parenYear = s.match(/\((19\d{2}|20[0-3]\d)\)/);
  if (parenYear) {
    year = Number(parenYear[1]);
    s = s.slice(0, parenYear.index) + " " + s.slice((parenYear.index ?? 0) + parenYear[0].length);
  }

  // Cut trailing release metadata after common quality/codec tokens.
  const firstJunk = s.search(RELEASE_JUNK_RE);
  if (firstJunk > 1) {
    s = s.slice(0, firstJunk);
  }

  // If no parenthesized year yet, check for a standalone trailing/mid year (never at index 0 like "2001 A Space Odyssey").
  if (!year) {
    const matches = Array.from(s.matchAll(/\b(19\d{2}|20[0-3]\d)\b/g));
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      if ((m.index ?? 0) > 1) {
        year = Number(m[1]);
        s = s.slice(0, m.index).trim();
        break;
      }
    }
  }

  const title = s
    .replace(/[()]/g, " ")
    .replace(/\s+-\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  return { title: title || rawName.trim(), year };
}

function isBearerToken(token: string): boolean {
  return token.includes(".") || token.length > 40;
}

async function tmdbFetchJson<T>(
  path: string,
  params: Record<string, string>,
  tmdbToken: string,
  fetchFn: typeof fetch,
): Promise<T | null> {
  const url = new URL(`${TMDB_API_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  const headers: Record<string, string> = { accept: "application/json" };
  if (isBearerToken(tmdbToken)) {
    headers.Authorization = `Bearer ${tmdbToken}`;
  } else {
    url.searchParams.set("api_key", tmdbToken);
  }
  const res = await fetchFn(url.toString(), { headers }).catch(() => null);
  if (!res || !res.ok) return null;
  return (await res.json().catch(() => null)) as T | null;
}

interface TmdbSearchResult {
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  overview?: string;
  genre_ids?: number[];
  poster_path?: string | null;
  backdrop_path?: string | null;
}

function toMetadata(hit: TmdbSearchResult, kind: MediaKind, overviewOverride?: string): MediaMetadata {
  const dateStr = kind === "tv" ? hit.first_air_date : hit.release_date;
  const year = dateStr && dateStr.length >= 4 ? dateStr.slice(0, 4) : undefined;
  const rating = typeof hit.vote_average === "number" && hit.vote_average > 0
    ? Math.round(hit.vote_average * 10) / 10
    : undefined;
  const overview = (overviewOverride ?? hit.overview ?? "").trim() || undefined;
  const genres = (hit.genre_ids ?? [])
    .map((id) => GENRE_MAP[id])
    .filter((g): g is string => Boolean(g))
    .slice(0, 3);
  const posterUrl = hit.poster_path ? `${TMDB_IMG_BASE}/w500${hit.poster_path}` : undefined;
  const backdropUrl = hit.backdrop_path ? `${TMDB_IMG_BASE}/w1280${hit.backdrop_path}` : undefined;
  const cardImageUrl = posterUrl ?? (hit.backdrop_path ? `${TMDB_IMG_BASE}/w780${hit.backdrop_path}` : undefined);

  return {
    tmdbId: hit.id,
    kind,
    title: (kind === "tv" ? hit.name : hit.title) || "",
    ...(year ? { year } : {}),
    ...(rating ? { rating } : {}),
    ...(overview ? { overview } : {}),
    genres,
    ...(posterUrl ? { posterUrl } : {}),
    ...(backdropUrl ? { backdropUrl } : {}),
    ...(cardImageUrl ? { cardImageUrl } : {}),
  };
}

function getEdgeCache(): Cache | null {
  try {
    const g = globalThis as unknown as { caches?: { default?: Cache } };
    return g.caches?.default ?? null;
  } catch {
    return null;
  }
}

async function readCached(cacheKey: string): Promise<MediaMetadata | null | undefined> {
  if (memCache.has(cacheKey)) return memCache.get(cacheKey);
  const edge = getEdgeCache();
  if (!edge) return undefined;
  try {
    const hit = await edge.match(`https://tmdb-cache.watchout.internal/${encodeURIComponent(cacheKey)}`);
    if (!hit) return undefined;
    const parsed = (await hit.json()) as { value: MediaMetadata | null };
    if (memCache.size >= MAX_MEMORY_CACHE) memCache.clear();
    memCache.set(cacheKey, parsed.value);
    return parsed.value;
  } catch {
    return undefined;
  }
}

async function writeCached(cacheKey: string, value: MediaMetadata | null): Promise<void> {
  if (memCache.size >= MAX_MEMORY_CACHE) memCache.clear();
  memCache.set(cacheKey, value);
  const edge = getEdgeCache();
  if (!edge) return;
  try {
    await edge.put(
      `https://tmdb-cache.watchout.internal/${encodeURIComponent(cacheKey)}`,
      new Response(JSON.stringify({ value }), {
        headers: {
          "content-type": "application/json",
          "cache-control": `public, max-age=${value ? EDGE_CACHE_TTL_SEC : 3600}`,
        },
      }),
    );
  } catch {
    // Ignore edge cache write failures in non-Workers runtimes.
  }
}

/** Looks up TMDB poster, backdrop, rating, genres, and Indonesian/English synopsis for a Drive filename. */
export async function lookupTmdbMetadata(
  rawName: string,
  kind: MediaKind,
  tmdbToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<MediaMetadata | null> {
  const token = tmdbToken.trim();
  if (!token) return null;

  const { title, year } = parseMediaQuery(rawName);
  if (!title || title.length < 2) return null;

  const cacheKey = `${kind}:${title.toLowerCase()}:${year ?? ""}`;
  const cached = await readCached(cacheKey);
  if (cached !== undefined) return cached;

  const searchPath = kind === "tv" ? "/search/tv" : "/search/movie";
  const yearParam = kind === "tv" ? "first_air_date_year" : "year";

  let data = await tmdbFetchJson<{ results?: TmdbSearchResult[] }>(
    searchPath,
    {
      query: title,
      language: "id-ID",
      include_adult: "false",
      ...(year ? { [yearParam]: String(year) } : {}),
    },
    token,
    fetchFn,
  );

  // Retry once without year if a title contained a misleading number (e.g. "Blade Runner 2049").
  if ((!data?.results || data.results.length === 0) && year) {
    const fullTitle = `${title} ${year}`.trim();
    data = await tmdbFetchJson<{ results?: TmdbSearchResult[] }>(
      searchPath,
      { query: fullTitle, language: "id-ID", include_adult: "false" },
      token,
      fetchFn,
    );
    if (!data?.results?.length) {
      data = await tmdbFetchJson<{ results?: TmdbSearchResult[] }>(
        searchPath,
        { query: title, language: "id-ID", include_adult: "false" },
        token,
        fetchFn,
      );
    }
  }

  const best = data?.results?.[0];
  if (!best) {
    await writeCached(cacheKey, null);
    return null;
  }

  let overviewOverride: string | undefined;
  if (!best.overview?.trim()) {
    const detailPath = kind === "tv" ? `/tv/${best.id}` : `/movie/${best.id}`;
    const enDetail = await tmdbFetchJson<{ overview?: string }>(
      detailPath,
      { language: "en-US" },
      token,
      fetchFn,
    );
    if (enDetail?.overview?.trim()) overviewOverride = enDetail.overview.trim();
  }

  const meta = toMetadata(best, kind, overviewOverride);
  await writeCached(cacheKey, meta);
  return meta;
}

/** Batch-resolves up to 12 items concurrently to stay well under Cloudflare Workers subrequest limits. */
export async function lookupTmdbBatch(
  items: MetadataLookupInput[],
  tmdbToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<Record<string, MediaMetadata | null>> {
  const capped = items.slice(0, 12);
  const out: Record<string, MediaMetadata | null> = {};
  await Promise.all(
    capped.map(async (item) => {
      if (!item?.id || !item?.name) return;
      const kind: MediaKind = item.kind === "tv" ? "tv" : "movie";
      out[item.id] = await lookupTmdbMetadata(item.name, kind, tmdbToken, fetchFn);
    }),
  );
  return out;
}

interface TmdbVideoResult {
  site?: string;
  type?: string;
  key?: string;
  name?: string;
  official?: boolean;
  iso_639_1?: string;
}

function pickBestYoutubeTrailer(videos: TmdbVideoResult[]): MediaTrailer | null {
  const yt = videos.filter(
    (v) =>
      v &&
      v.site === "YouTube" &&
      typeof v.key === "string" &&
      YOUTUBE_KEY_RE.test(v.key) &&
      (v.type === "Trailer" || v.type === "Teaser"),
  );
  if (!yt.length) return null;

  const score = (v: TmdbVideoResult): number => {
    let s = 0;
    if (v.type === "Trailer") s += 100;
    else if (v.type === "Teaser") s += 50;
    if (v.official) s += 30;
    if (v.iso_639_1 === "en") s += 12;
    else if (v.iso_639_1 === "id") s += 10;
    if (/official\s+trailer/i.test(v.name ?? "")) s += 8;
    return s;
  };

  yt.sort((a, b) => score(b) - score(a));
  const best = yt[0];
  return {
    youtubeKey: best.key!,
    name: (best.name ?? "Official Trailer").trim() || "Official Trailer",
  };
}

/** Resolves the best official YouTube trailer key from TMDB for a movie or TV series. */
export async function lookupTmdbTrailer(
  tmdbId: number,
  kind: MediaKind,
  tmdbToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<MediaTrailer | null> {
  const token = tmdbToken.trim();
  if (!token || !Number.isInteger(tmdbId) || tmdbId <= 0) return null;

  const cacheKey = `trailer:${kind}:${tmdbId}`;
  if (trailerMemCache.has(cacheKey)) return trailerMemCache.get(cacheKey) ?? null;

  const edge = getEdgeCache();
  if (edge) {
    try {
      const hit = await edge.match(`https://tmdb-cache.watchout.internal/${encodeURIComponent(cacheKey)}`);
      if (hit) {
        const parsed = (await hit.json()) as { value: MediaTrailer | null };
        if (trailerMemCache.size >= MAX_MEMORY_CACHE) trailerMemCache.clear();
        trailerMemCache.set(cacheKey, parsed.value);
        return parsed.value;
      }
    } catch {
      // Ignore edge cache read failures.
    }
  }

  const videoPath = kind === "tv" ? `/tv/${tmdbId}/videos` : `/movie/${tmdbId}/videos`;
  const data = await tmdbFetchJson<{ results?: TmdbVideoResult[] }>(videoPath, {}, token, fetchFn);
  const trailer = pickBestYoutubeTrailer(Array.isArray(data?.results) ? data.results : []);

  if (trailerMemCache.size >= MAX_MEMORY_CACHE) trailerMemCache.clear();
  trailerMemCache.set(cacheKey, trailer);
  if (edge) {
    try {
      await edge.put(
        `https://tmdb-cache.watchout.internal/${encodeURIComponent(cacheKey)}`,
        new Response(JSON.stringify({ value: trailer }), {
          headers: {
            "content-type": "application/json",
            "cache-control": `public, max-age=${trailer ? EDGE_CACHE_TTL_SEC : 3600}`,
          },
        }),
      );
    } catch {
      // Ignore edge cache write failures in non-Workers runtimes.
    }
  }
  return trailer;
}

/** Clears the in-memory TMDB lookup cache (useful in unit tests). */
export function clearTmdbMemoryCache(): void {
  memCache.clear();
  trailerMemCache.clear();
}
