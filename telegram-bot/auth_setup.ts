import { loadDotEnv } from "../src/server.ts";

/**
 * One-time local OAuth helper to mint GOOGLE_ADMIN_REFRESH_TOKEN for watchoutadmin@gmail.com.
 * Needed because Google Service Accounts have 0 GB upload quota on personal @gmail.com drives.
 */
await loadDotEnv();

const clientId = Deno.env.get("GOOGLE_CLIENT_ID")?.trim() ?? "";
const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")?.trim() ?? "";
const port = Number(Deno.env.get("BOT_AUTH_PORT") ?? 8790);
const redirectUri = `http://127.0.0.1:${port}/callback`;

if (!clientId || !clientSecret) {
  console.error(
    "Error: GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET harus diisi dulu di .env\n" +
    `(Pastikan juga menambahkan ${redirectUri} di Authorized redirect URIs pada Google Cloud Console).`,
  );
  Deno.exit(1);
}

const authUrl = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: "code",
  scope: "https://www.googleapis.com/auth/drive",
  access_type: "offline",
  prompt: "consent",
  login_hint: Deno.env.get("GOOGLE_DRIVE_LABEL")?.trim() || "watchoutadmin@gmail.com",
}).toString();

console.log("\n=== Setup Upload Google Drive untuk watchoutadmin@gmail.com ===\n");
console.log("1. Pastikan URI ini terdaftar di Google Cloud Console (OAuth Client > Authorized redirect URIs):");
console.log(`   ${redirectUri}\n`);
console.log("2. Buka link berikut di browser lalu login dengan watchoutadmin@gmail.com:\n");
console.log(`   ${authUrl}\n`);
console.log("Menunggu callback dari Google...\n");

const controller = new AbortController();

Deno.serve({ port, hostname: "127.0.0.1", signal: controller.signal }, async (req) => {
  const url = new URL(req.url);
  if (url.pathname !== "/callback") {
    return new Response("Not Found", { status: 404 });
  }
  const err = url.searchParams.get("error");
  if (err) {
    setTimeout(() => controller.abort(), 300);
    return new Response(`OAuth dibatalkan: ${err}`, { status: 400 });
  }
  const code = url.searchParams.get("code");
  if (!code) return new Response("Kode OAuth tidak ditemukan.", { status: 400 });

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = (await tokenRes.json()) as { refresh_token?: string; error?: string; error_description?: string };
  if (!tokenRes.ok || !data.refresh_token) {
    console.error("Gagal mendapatkan refresh_token:", data);
    setTimeout(() => controller.abort(), 300);
    return new Response(
      `Gagal mendapatkan refresh_token: ${data.error_description || data.error || "Coba ulangi dan centang izin Google Drive."}`,
      { status: 500 },
    );
  }

  console.log("✅ BERHASIL! Tambahkan baris berikut ke file .env kamu:\n");
  console.log(`GOOGLE_ADMIN_REFRESH_TOKEN=${data.refresh_token}\n`);
  setTimeout(() => controller.abort(), 300);
  return new Response(
    "Berhasil! Silakan kembali ke terminal untuk menyalin GOOGLE_ADMIN_REFRESH_TOKEN ke file .env.",
    { headers: { "content-type": "text/plain; charset=utf-8" } },
  );
});
