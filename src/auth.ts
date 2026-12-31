export interface AppUser {
  username: string;
  password: string;
}

export const DEFAULT_ADMIN_DRIVE_EMAIL = "watchoutadmin@gmail.com";

export type DriveSource = "admin" | "personal";

export interface ServiceAccountConfig {
  clientEmail: string;
  privateKey: string;
  folderId?: string;
  label?: string;
}

export interface AuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri?: string;
  sessionSecret: string;
  serviceAccount?: ServiceAccountConfig;
  appUsers?: AppUser[];
  /** @deprecated Prefer appUsers; kept for single-user backward compatibility. */
  appUsername?: string;
  /** @deprecated Prefer appUsers; kept for single-user backward compatibility. */
  appPassword?: string;
}

export interface UserSession {
  sid: string;
  userId: string;
  name: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  authMode?: "oauth" | "service_account";
  refreshPromise?: Promise<string | null>;
}

const APP_COOKIE = "wo_app";
const SESSION_COOKIE = "wo_sid";
const DRIVE_SOURCE_COOKIE = "wo_drive_source";
const OAUTH_STATE_COOKIE = "wo_oauth_state";
const DRIVE_READONLY_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const FOLDER_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

interface CachedSaToken {
  token: string;
  expiresAt: number;
  refreshPromise?: Promise<string | null>;
}

const saKeyCache = new Map<string, CryptoKey>();
const saTokenCache = new Map<string, CachedSaToken>();

/** Extracts a Google Drive folder ID from a raw ID or Drive folder URL. */
export function parseDriveFolderId(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (FOLDER_ID_RE.test(trimmed)) return trimmed;
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/);
  return match?.[1];
}

/** Parses Service Account credentials from full JSON key or separate email/private-key env vars. */
export function parseServiceAccountConfig(env: {
  json?: string;
  clientEmail?: string;
  privateKey?: string;
  folderId?: string;
  label?: string;
}): ServiceAccountConfig | undefined {
  let clientEmail = env.clientEmail?.trim() ?? "";
  let privateKey = env.privateKey?.trim() ?? "";

  const rawJson = env.json?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as { client_email?: unknown; private_key?: unknown };
      if (typeof parsed.client_email === "string" && parsed.client_email.trim()) {
        clientEmail = parsed.client_email.trim();
      }
      if (typeof parsed.private_key === "string" && parsed.private_key.trim()) {
        privateKey = parsed.private_key.trim();
      }
    } catch {
      // Ignore malformed JSON so fallback or misconfigured state stays explicit.
    }
  }

  if (!clientEmail || !privateKey) return undefined;
  return {
    clientEmail,
    privateKey: privateKey.replace(/\\n/g, "\n"),
    folderId: parseDriveFolderId(env.folderId),
    label: env.label?.trim() || DEFAULT_ADMIN_DRIVE_EMAIL,
  };
}

function pemToDer(pem: string): Uint8Array {
  const body = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function saCacheKey(sa: Pick<ServiceAccountConfig, "clientEmail" | "privateKey">): string {
  return `${sa.clientEmail}:${sa.privateKey.length}:${sa.privateKey.slice(-32)}`;
}

/** Signs a Google OAuth2 RS256 JWT assertion using Web Crypto (Workers & Deno compatible). */
export async function signServiceAccountJwt(
  sa: Pick<ServiceAccountConfig, "clientEmail" | "privateKey">,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<string> {
  const keyId = saCacheKey(sa);
  let key = saKeyCache.get(keyId);
  if (!key) {
    const der = pemToDer(sa.privateKey);
    key = await crypto.subtle.importKey(
      "pkcs8",
      der as BufferSource,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"],
    );
    if (saKeyCache.size >= 8) saKeyCache.clear();
    saKeyCache.set(keyId, key);
  }

  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claim = toBase64Url(
    encoder.encode(
      JSON.stringify({
        iss: sa.clientEmail,
        scope: DRIVE_READONLY_SCOPE,
        aud: GOOGLE_TOKEN_URL,
        iat: nowSec,
        exp: nowSec + 3600,
      }),
    ),
  );
  const signingInput = `${header}.${claim}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
}

/** Mints and caches a Google Drive access token for a configured Service Account. */
export async function getServiceAccountAccessToken(
  sa: ServiceAccountConfig,
  forceRefresh = false,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  const keyId = saCacheKey(sa);
  let entry = saTokenCache.get(keyId);
  if (!entry) {
    if (saTokenCache.size >= 8) saTokenCache.clear();
    entry = { token: "", expiresAt: 0 };
    saTokenCache.set(keyId, entry);
  }

  if (!forceRefresh && entry.token && Date.now() < entry.expiresAt - 60_000) {
    return entry.token;
  }

  if (!entry.refreshPromise) {
    entry.refreshPromise = (async () => {
      try {
        const assertion = await signServiceAccountJwt(sa);
        const res = await fetchFn(GOOGLE_TOKEN_URL, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { access_token?: string; expires_in?: number };
        if (!data.access_token) return null;
        entry!.token = data.access_token;
        entry!.expiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
        return entry!.token;
      } catch {
        return null;
      } finally {
        entry!.refreshPromise = undefined;
      }
    })();
  }
  return await entry.refreshPromise;
}

/** Parses APP_USERS (comma/newline "user:pass" or JSON) with APP_USERNAME/APP_PASSWORD fallback. */
export function parseAppUsers(
  rawUsers?: string,
  fallbackUser?: string,
  fallbackPass?: string,
): AppUser[] {
  const users: AppUser[] = [];
  const trimmed = rawUsers?.trim();
  if (trimmed) {
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item?.username && item?.password) {
              users.push({ username: String(item.username), password: String(item.password) });
            }
          }
        } else if (parsed && typeof parsed === "object") {
          for (const [username, password] of Object.entries(parsed)) {
            if (username && typeof password === "string" && password) {
              users.push({ username, password });
            }
          }
        }
      } catch {
        // Ignore malformed JSON and return empty list so login stays closed.
      }
    } else {
      for (const entry of trimmed.split(/[,\n]+/)) {
        const idx = entry.indexOf(":");
        if (idx <= 0) continue;
        const username = entry.slice(0, idx).trim();
        const password = entry.slice(idx + 1).trim();
        if (username && password) users.push({ username, password });
      }
    }
    return users;
  }
  if (fallbackUser && fallbackPass) {
    return [{ username: fallbackUser, password: fallbackPass }];
  }
  return [];
}

export function timingSafeEqual(a: string, b: string): boolean {
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) diff |= bufA[i] ^ bufB[i];
  return diff === 0;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array | null {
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

export function randomToken(byteLen = 24): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(byteLen)));
}

export async function hmacSign(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return `${value}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function hmacVerify(signed: string, secret: string): Promise<string | null> {
  const dot = signed.lastIndexOf(".");
  if (dot <= 0) return null;
  const value = signed.slice(0, dot);
  const expected = await hmacSign(value, secret);
  return timingSafeEqual(signed, expected) ? value : null;
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return await crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptJson(payload: unknown, secret: string): Promise<string> {
  const key = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(payload)),
  );
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(cipher))}`;
}

export async function decryptJson<T>(token: string, secret: string): Promise<T | null> {
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const iv = fromBase64Url(token.slice(0, dot));
  const data = fromBase64Url(token.slice(dot + 1));
  if (!iv || !data || iv.length !== 12) return null;
  try {
    const key = await deriveAesKey(secret);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      data as BufferSource,
    );
    return JSON.parse(decoder.decode(plain)) as T;
  } catch {
    return null;
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.get("cookie");
  if (!raw) return {};
  const cookies: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    try {
      cookies[k] = decodeURIComponent(v);
    } catch {
      cookies[k] = v;
    }
  }
  return cookies;
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return new URL(req.url).protocol === "https:";
}

export function buildCookie(
  name: string,
  value: string,
  opts: { maxAge?: number; secure?: boolean } = {},
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.secure) parts.push("Secure");
  return parts.join("; ");
}

export function resolveRedirectUri(req: Request, config: AuthConfig): string {
  if (config.redirectUri) return config.redirectUri;
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return `${proto}://${host}/auth/google/callback`;
}

export class SessionStore {
  private sessions = new Map<string, UserSession>();
  private users: AppUser[];

  constructor(private config: AuthConfig) {
    this.users = config.appUsers ??
      (config.appUsername && config.appPassword
        ? [{ username: config.appUsername, password: config.appPassword }]
        : []);
  }

  hasOAuth(): boolean {
    return Boolean(this.config.clientId && this.config.clientSecret);
  }

  hasServiceAccount(): boolean {
    return Boolean(
      this.config.serviceAccount?.clientEmail && this.config.serviceAccount?.privateKey,
    );
  }

  isConfigured(): boolean {
    return this.hasServiceAccount() || this.hasOAuth();
  }

  getDriveFolderId(): string | undefined {
    return this.config.serviceAccount?.folderId;
  }

  getDriveLabel(): string {
    return this.config.serviceAccount?.label || DEFAULT_ADMIN_DRIVE_EMAIL;
  }

  getOAuthCredentials(): { clientId: string; clientSecret: string } {
    return { clientId: this.config.clientId, clientSecret: this.config.clientSecret };
  }

  async getServiceAccountToken(
    forceRefresh = false,
    fetchFn: typeof fetch = fetch,
  ): Promise<string | null> {
    if (!this.config.serviceAccount) return null;
    return await getServiceAccountAccessToken(this.config.serviceAccount, forceRefresh, fetchFn);
  }

  getDriveSourceCookie(req: Request): DriveSource | null {
    const raw = parseCookies(req)[DRIVE_SOURCE_COOKIE];
    if (raw === "admin" || raw === "personal") return raw;
    return null;
  }

  createDriveSourceCookie(source: DriveSource, secure = false): string {
    return buildCookie(DRIVE_SOURCE_COOKIE, source, { maxAge: 60 * 60 * 24 * 30, secure });
  }

  clearDriveSourceCookie(secure = false): string {
    return buildCookie(DRIVE_SOURCE_COOKIE, "", { maxAge: 0, secure });
  }

  /** Resolves effective Drive source ("admin" vs "personal") from query override, cookie, and server capabilities. */
  resolveDriveSource(req: Request, explicit?: string | null): DriveSource {
    if (!this.hasServiceAccount()) return "personal";
    const candidate = explicit === "admin" || explicit === "personal"
      ? explicit
      : this.getDriveSourceCookie(req);
    return candidate === "personal" ? "personal" : "admin";
  }

  /** Resolves the active Drive session for the chosen source ("admin" Service Account vs "personal" OAuth cookie). */
  async resolveDriveSession(
    req: Request,
    appUser?: string | null,
    explicitSource?: DriveSource | null,
  ): Promise<UserSession | null> {
    const source = this.resolveDriveSource(req, explicitSource);
    if (source === "admin" && this.hasServiceAccount()) {
      const user = appUser !== undefined ? appUser : await this.getAppUser(req);
      if (!user) return null;
      const slug = user.trim().toLowerCase();
      return {
        sid: `sa:${slug}`,
        userId: `app:${slug}`,
        name: user,
        accessToken: "",
        expiresAt: 0,
        authMode: "service_account",
      };
    }
    return await this.getSession(req);
  }

  /** Resolves the session matching a specific room's creator auth mode so host permissions persist across source switches. */
  async resolveSessionForRoom(
    req: Request,
    roomAuthMode?: "oauth" | "service_account",
    appUser?: string | null,
  ): Promise<UserSession | null> {
    if (roomAuthMode === "service_account" && this.hasServiceAccount()) {
      return await this.resolveDriveSession(req, appUser, "admin");
    }
    return await this.getSession(req);
  }

  isAppAuthConfigured(): boolean {
    return this.users.length > 0;
  }

  verifyAppCredentials(username: string, password: string): string | null {
    const normalized = username.trim().toLowerCase();
    for (const user of this.users) {
      const sameUser = timingSafeEqual(normalized, user.username.toLowerCase());
      const samePass = timingSafeEqual(password, user.password);
      if (sameUser && samePass) {
        return user.username;
      }
    }
    return null;
  }

  async createAppCookie(username: string, secure = false): Promise<string> {
    const signed = await hmacSign(username, this.config.sessionSecret);
    return buildCookie(APP_COOKIE, signed, { maxAge: 60 * 60 * 24 * 7, secure });
  }

  async getAppUser(req: Request): Promise<string | null> {
    if (!this.isAppAuthConfigured()) return null;
    const raw = parseCookies(req)[APP_COOKIE];
    if (!raw) return null;
    const username = await hmacVerify(raw, this.config.sessionSecret);
    if (!username) return null;
    return this.users.some((u) => timingSafeEqual(username, u.username)) ? username : null;
  }

  clearAppCookie(secure = false): string {
    return buildCookie(APP_COOKIE, "", { maxAge: 0, secure });
  }

  async getSession(req: Request): Promise<UserSession | null> {
    const raw = parseCookies(req)[SESSION_COOKIE];
    if (!raw) return null;
    const payload = await decryptJson<Omit<UserSession, "refreshPromise">>(raw, this.config.sessionSecret);
    if (!payload?.sid || !payload.accessToken) return null;
    const cached = this.sessions.get(payload.sid);
    if (cached) return cached;
    const session: UserSession = { ...payload };
    this.sessions.set(session.sid, session);
    return session;
  }

  async createSession(
    data: Omit<UserSession, "sid">,
    secure = false,
  ): Promise<{ session: UserSession; cookie: string }> {
    const sid = randomToken(24);
    const session: UserSession = { sid, ...data };
    this.sessions.set(sid, session);
    const encrypted = await encryptJson(
      {
        sid: session.sid,
        userId: session.userId,
        name: session.name,
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        expiresAt: session.expiresAt,
        authMode: session.authMode ?? "oauth",
      },
      this.config.sessionSecret,
    );
    return {
      session,
      cookie: buildCookie(SESSION_COOKIE, encrypted, { maxAge: 60 * 60 * 24 * 7, secure }),
    };
  }

  async deleteSession(req: Request): Promise<string> {
    const raw = parseCookies(req)[SESSION_COOKIE];
    if (raw) {
      const payload = await decryptJson<{ sid?: string }>(raw, this.config.sessionSecret);
      if (payload?.sid) this.sessions.delete(payload.sid);
    }
    return buildCookie(SESSION_COOKIE, "", { maxAge: 0, secure: isHttpsRequest(req) });
  }

  /** Ensures a valid Drive access token (Service Account or OAuth), deduplicating concurrent refreshes. */
  async getValidAccessToken(
    session: UserSession,
    forceRefresh = false,
    fetchFn: typeof fetch = fetch,
  ): Promise<string | null> {
    if (
      this.hasServiceAccount() &&
      session.authMode === "service_account"
    ) {
      const token = await this.getServiceAccountToken(forceRefresh, fetchFn);
      if (!token) return null;
      session.accessToken = token;
      session.expiresAt = Date.now() + 55 * 60_000;
      return token;
    }

    const stillValid = !forceRefresh && Date.now() < session.expiresAt - 60_000;
    if (stillValid) return session.accessToken;
    if (!session.refreshToken) return forceRefresh ? null : session.accessToken;

    if (!session.refreshPromise) {
      session.refreshPromise = (async () => {
        try {
          const body = new URLSearchParams({
            client_id: this.config.clientId,
            client_secret: this.config.clientSecret,
            refresh_token: session.refreshToken!,
            grant_type: "refresh_token",
          });
          const res = await fetchFn(GOOGLE_TOKEN_URL, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body,
          });
          if (!res.ok) return null;
          const data = (await res.json()) as { access_token?: string; expires_in?: number };
          if (!data.access_token) return null;
          session.accessToken = data.access_token;
          session.expiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
          return session.accessToken;
        } finally {
          session.refreshPromise = undefined;
        }
      })();
    }
    return await session.refreshPromise;
  }

  startOAuth(req: Request): Response {
    if (!this.hasOAuth()) {
      return new Response("GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum dikonfigurasi.", { status: 500 });
    }
    const secure = isHttpsRequest(req);
    const state = randomToken(16);
    const rawNext = new URL(req.url).searchParams.get("next");
    const next = rawNext === "picker" || rawNext === "personal" ? rawNext : "";
    const stateCookieVal = next ? `${state}|${next}` : state;
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: resolveRedirectUri(req, this.config),
      response_type: "code",
      scope: "openid profile https://www.googleapis.com/auth/drive.readonly",
      access_type: "offline",
      prompt: "consent",
      state,
    });
    const headers = new Headers({
      location: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
    headers.append("set-cookie", buildCookie(OAUTH_STATE_COOKIE, stateCookieVal, { maxAge: 600, secure }));
    return new Response(null, { status: 302, headers });
  }

  async handleCallback(req: Request, fetchFn: typeof fetch = fetch): Promise<Response> {
    const url = new URL(req.url);
    const error = url.searchParams.get("error");
    if (error) {
      return new Response(`Login Google dibatalkan: ${error}`, { status: 400 });
    }

    const secure = isHttpsRequest(req);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const expectedRaw = parseCookies(req)[OAUTH_STATE_COOKIE];
    const [expectedState = "", next = ""] = (expectedRaw ?? "").split("|");
    if (!code || !state || !expectedState || !timingSafeEqual(state, expectedState)) {
      return new Response("State OAuth tidak valid.", { status: 400 });
    }

    const tokenRes = await fetchFn("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        redirect_uri: resolveRedirectUri(req, this.config),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) {
      return new Response("Gagal menukar kode OAuth Google.", { status: 502 });
    }

    const tokens = (await tokenRes.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    };

    const userRes = await fetchFn("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!userRes.ok) {
      return new Response("Gagal membaca profil akun Google.", { status: 502 });
    }
    const profile = (await userRes.json()) as { sub: string; name?: string };

    const { cookie } = await this.createSession(
      {
        userId: profile.sub,
        name: profile.name || "Pengguna Google",
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt: Date.now() + (tokens.expires_in ?? 3600) * 1000,
        authMode: "oauth",
      },
      secure,
    );

    const headers = new Headers({
      location: next === "picker" ? "/?openPicker=1" : "/",
    });
    headers.append("set-cookie", cookie);
    if (next === "personal") {
      headers.append("set-cookie", this.createDriveSourceCookie("personal", secure));
    }
    headers.append("set-cookie", buildCookie(OAUTH_STATE_COOKIE, "", { maxAge: 0, secure }));
    return new Response(null, { status: 302, headers });
  }
}
