# Watch-Out

Web app untuk menonton film Google Drive bersama secara real-time (sinkronisasi play, pause, dan seek) dengan room privat berbasis link undangan, chat room, dan dukungan PWA full screen di iOS/Android.

## Persiapan Google OAuth

1. Buka [Google Cloud Console](https://console.cloud.google.com/) dan pilih project Anda.
2. Aktifkan **Google Drive API** di menu **APIs & Services > Library**.
3. Di **Google Auth Platform > Audience** (atau **OAuth consent screen**), setel **External**, dan tambahkan email akun Google pembuat room ke **Test users** (selama status masih *Testing*).
4. Di **Data Access / Scopes**, pastikan scope `https://www.googleapis.com/auth/drive.readonly` dan `openid profile` terdaftar.
5. Di **Credentials > OAuth 2.0 Client IDs**, tambahkan **Authorized redirect URIs**:
   - Lokal: `http://localhost:8000/auth/google/callback`
   - Produksi Vercel: `https://<nama-project-anda>.vercel.app/auth/google/callback`

## Menjalankan Secara Lokal

```bash
cp .env.example .env
# Isi APP_USERS, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, dan SESSION_SECRET di .env
deno task start
```

Buka `http://localhost:8000`.

## Deploy ke Vercel via GitHub

Proyek ini menyertakan `Dockerfile.vercel` agar berjalan dengan runtime Deno di Vercel Container Functions.

1. Push repo ke GitHub (pastikan `.env` tidak ikut ter-commit; sudah diabaikan di `.gitignore`).
2. Import repository di [Vercel](https://vercel.com/new). Vercel akan otomatis mendeteksi `Dockerfile.vercel`.
3. Tambahkan **Environment Variables** di Project Settings Vercel:
   - `APP_USERS` (daftar akun `username:password` dipisah koma)
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `SESSION_SECRET` (string acak panjang, wajib diisi agar sesi tidak berubah antar instance)
   - *(Jangan set `GOOGLE_REDIRECT_URI` ke localhost agar otomatis mengikuti domain `https://...vercel.app/auth/google/callback`)*
   - *(Opsional & disarankan)* `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` (bisa dibuat lewat Vercel Marketplace > Upstash Redis) agar room privat, playback, dan chat tetap sinkron jika traffic dibagi ke beberapa instance Vercel.
4. Redeploy setelah menyimpan Environment Variables, lalu tambahkan URL `https://<domain-vercel-anda>/auth/google/callback` ke **Authorized redirect URIs** di Google Cloud Console.

## Menjalankan Pengujian

```bash
deno task test
```
