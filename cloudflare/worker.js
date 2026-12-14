const WORKER_CHUNK_BYTES = 16 * 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keyCache = new Map();
const tokenCache = new Map();

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, OPTIONS",
  "access-control-allow-headers": "Range",
  "access-control-expose-headers": "Content-Range, Content-Length, Accept-Ranges",
};

function fromBase64Url(str) {
  try {
    const pad = "=".repeat((4 - (str.length % 4)) % 4);
    const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function getAesKey(secret) {
  let key = keyCache.get(secret);
  if (!key) {
    const hash = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
    key = await crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["decrypt"]);
    if (keyCache.size > 8) keyCache.clear();
    keyCache.set(secret, key);
  }
  return key;
}

async function decryptTicket(token, secret) {
  if (!token || !token.startsWith("v1.") || !secret) return null;
  const cached = tokenCache.get(token);
  if (cached && Date.now() <= cached.exp) return cached;

  const body = token.slice(3);
  const dot = body.indexOf(".");
  if (dot <= 0) return null;
  const iv = fromBase64Url(body.slice(0, dot));
  const data = fromBase64Url(body.slice(dot + 1));
  if (!iv || !data || iv.length !== 12) return null;

  try {
    const key = await getAesKey(secret);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    const parsed = JSON.parse(decoder.decode(plain));
    if (!parsed || typeof parsed.f !== "string" || typeof parsed.a !== "string") return null;
    if (typeof parsed.exp === "number" && Date.now() > parsed.exp) return null;
    if (tokenCache.size >= 50) tokenCache.clear();
    tokenCache.set(token, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function buildBoundedRange(rawRange) {
  if (!rawRange) return `bytes=0-${WORKER_CHUNK_BYTES - 1}`;
  const m = rawRange.trim().match(/^bytes=(\d+)-(\d*)$/i);
  if (!m) return rawRange;
  const start = Number(m[1]);
  if (!Number.isFinite(start) || start < 0) return rawRange;
  const maxEnd = start + WORKER_CHUNK_BYTES - 1;
  if (!m[2]) return `bytes=${start}-${maxEnd}`;
  const end = Number(m[2]);
  if (!Number.isFinite(end) || end < start) return rawRange;
  return end - start + 1 > WORKER_CHUNK_BYTES ? `bytes=${start}-${maxEnd}` : rawRange;
}

async function refreshGoogleToken(refreshToken, env, fetchFn) {
  if (!refreshToken || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
  const res = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return typeof data.access_token === "string" ? data.access_token : null;
}

function withCors(body, status, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: { ...CORS_HEADERS, ...extraHeaders },
  });
}

export default {
  async fetch(req, env, _ctx) {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/health") {
      return Response.json({ ok: true, service: "watch-out-video-proxy" }, { headers: CORS_HEADERS });
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      return withCors("Method Not Allowed", 405);
    }

    const secret = (env && (env.VIDEO_PROXY_SECRET || env.SESSION_SECRET)) || "";
    if (!secret) return withCors("VIDEO_PROXY_SECRET belum diatur di Worker", 500);

    const token = url.searchParams.get("token");
    const ticket = await decryptTicket(token, secret);
    if (!ticket) return withCors("Token video tidak valid atau kedaluwarsa", 403);

    const fetchFn = env && env.__fetch ? env.__fetch : fetch;
    const rangeHeader = buildBoundedRange(req.headers.get("range"));
    const upstreamUrl =
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(ticket.f)}?alt=media&supportsAllDrives=true`;

    const requestDrive = (accessToken) =>
      fetchFn(upstreamUrl, {
        method: req.method,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Range: rangeHeader,
        },
        signal: req.signal,
      });

    let upstream = await requestDrive(ticket.a);
    if (upstream.status === 401 && ticket.r) {
      await upstream.body?.cancel();
      const renewed = await refreshGoogleToken(ticket.r, env, fetchFn);
      if (renewed) {
        ticket.a = renewed;
        upstream = await requestDrive(renewed);
      }
    }

    if (!upstream.ok && upstream.status !== 206) {
      return withCors("Gagal mengambil stream Google Drive", upstream.status);
    }

    const outHeaders = new Headers(CORS_HEADERS);
    for (const key of ["content-type", "content-length", "content-range"]) {
      const val = upstream.headers.get(key);
      if (val) outHeaders.set(key, val);
    }
    const rawType = outHeaders.get("content-type");
    if (!rawType || rawType.includes("application/octet-stream")) {
      outHeaders.set("content-type", ticket.m && ticket.m.startsWith("video/") ? ticket.m : "video/mp4");
    }
    outHeaders.set("accept-ranges", "bytes");
    outHeaders.set("cache-control", "private, max-age=120");

    return new Response(req.method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      headers: outHeaders,
    });
  },
};
