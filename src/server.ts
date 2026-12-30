import {
  createAppHandler,
  resolveRedisConfig as resolveRedisFromGetter,
  type AppDeps,
  type RoomBackend,
} from "./app.ts";
import { parseAppUsers, parseServiceAccountConfig, randomToken, SessionStore, type AuthConfig } from "./auth.ts";
import { RoomStore } from "./rooms.ts";

export type { AppDeps, RoomBackend };

/** Loads key=value pairs from .env if present without overriding existing env vars. */
export async function loadDotEnv(path = ".env"): Promise<void> {
  try {
    const raw = await Deno.readTextFile(path);
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (Deno.env.get(key) === undefined) Deno.env.set(key, val);
    }
  } catch {
    // .env is optional; real environment variables may already be set.
  }
}

/** Creates the HTTP + WebSocket handler backed by Deno.upgradeWebSocket. */
export function createHandler(deps: AppDeps): (req: Request) => Promise<Response> {
  return createAppHandler({
    ...deps,
    upgradeWebSocket: deps.upgradeWebSocket ?? ((req, room, opts) => {
      const { socket, response } = Deno.upgradeWebSocket(req);
      deps.rooms.attachClient(room, socket, opts);
      return response;
    }),
  });
}

/** Resolves Upstash/Vercel Redis REST credentials from standard or prefixed env vars. */
export function resolveRedisConfig(
  getEnv: (key: string) => string | undefined = (k) => Deno.env.get(k),
): { url: string; token: string } | undefined {
  return resolveRedisFromGetter(getEnv);
}

if (import.meta.main) {
  const isDenoDeploy = Boolean(Deno.env.get("DENO_DEPLOYMENT_ID"));
  if (!isDenoDeploy) await loadDotEnv();
  const config: AuthConfig = {
    clientId: Deno.env.get("GOOGLE_CLIENT_ID") ?? "",
    clientSecret: Deno.env.get("GOOGLE_CLIENT_SECRET") ?? "",
    redirectUri: Deno.env.get("GOOGLE_REDIRECT_URI") || undefined,
    sessionSecret: Deno.env.get("SESSION_SECRET") || randomToken(32),
    serviceAccount: parseServiceAccountConfig({
      json: Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON"),
      clientEmail: Deno.env.get("GOOGLE_SERVICE_ACCOUNT_EMAIL"),
      privateKey: Deno.env.get("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY"),
      folderId: Deno.env.get("GOOGLE_DRIVE_FOLDER_ID"),
      label: Deno.env.get("GOOGLE_DRIVE_LABEL"),
    }),
    appUsers: parseAppUsers(
      Deno.env.get("APP_USERS"),
      Deno.env.get("APP_USERNAME"),
      Deno.env.get("APP_PASSWORD"),
    ),
  };
  const redisCfg = resolveRedisConfig();
  const port = Number(Deno.env.get("PORT") ?? 8000);
  const videoProxyUrl = Deno.env.get("VIDEO_PROXY_URL")?.trim();
  const videoProxySecret = Deno.env.get("VIDEO_PROXY_SECRET")?.trim() || config.sessionSecret;
  const handler = createHandler({
    sessions: new SessionStore(config),
    rooms: new RoomStore(
      redisCfg,
      fetch,
      config.sessionSecret,
    ),
    tmdbToken: Deno.env.get("TMDB_API_KEY")?.trim() || Deno.env.get("TMDB_ACCESS_TOKEN")?.trim() || undefined,
    videoProxy: videoProxyUrl ? { url: videoProxyUrl, secret: videoProxySecret } : undefined,
  });
  if (isDenoDeploy && !Deno.env.get("PORT")) {
    Deno.serve(handler);
  } else {
    Deno.serve({ port }, handler);
  }
}
