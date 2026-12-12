<div align="center">
  <img src=".github/logo.png" alt="Watch-Out Logo" width="150" />
  <h1>Watch Out</h1>
  <p>Aplikasi web nonton bareng film Google Drive secara real-time dengan room privat berbasis link undangan, chat interaktif, antrean putar, dan dukungan PWA untuk iOS serta Android.</p>

  <p>
    <a href="https://watch-out-indol.vercel.app"><img src="https://img.shields.io/badge/Live_App-watch--out--indol.vercel.app-D91632?style=for-the-badge" alt="Live App" /></a>
    <img src="https://img.shields.io/badge/Runtime-Deno_2.9-09090D?style=for-the-badge&logo=deno&logoColor=white" alt="Deno 2.9" />
    <img src="https://img.shields.io/badge/Language-TypeScript-13131A?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-5C0A18?style=for-the-badge" alt="MIT License" /></a>
  </p>
</div>

---

## Fitur Utama

| Fitur | Ringkasan |
| --- | --- |
| **Sinkronisasi Real-Time** | Play, pause, seek, dan koreksi drift otomatis via WebSocket (`/ws`) serta pemulihan state (`state_restore`) saat reconnect serverless. |
| **Room Privat & Daftar Room Aktif** | Room diakses lewat link bertoken `?key=...` atau melalui daftar **Room Sedang Berjalan** (`GET /api/rooms`) bagi pengguna yang login, dan langsung terhapus saat host menutup room. |
| **Google Drive Picker & Queue** | Pilih video langsung dari katalog Google Drive tanpa menyalin link manual, tambahkan film ke antrean (maks. 25 film), serta tombol **Next** / auto-advance. |
| **Chat Bergaya WhatsApp & Reply** | Gelembung pesan rata kanan/kiri, fitur **Balas** (reply) beserta lompat ke pesan kutipan, notifikasi penonton bergabung/keluar, dan jendela chat transparan saat mode layar penuh. |
| **Mobile PWA & Countdown Realtime** | Dukungan Add to Home Screen (`standalone`) di iOS dan Android, layar penuh + rotasi lanskap otomatis, prompt nama tamu, serta pembaca waktu berjalan dan sisa durasi realtime. |
| **Antarmuka Obsidian Crimson** | Loading screen liquid glass, login dengan tampilan logo Watch-Out, serta dock aksi cepat yang responsif untuk layar ponsel maupun desktop. |

---

## Struktur Proyek

| File | Fungsi |
| --- | --- |
| [`src/server.ts`](src/server.ts) | Router HTTP dan WebSocket (`Deno.serve`, `Deno.upgradeWebSocket`) untuk API room, auth, Drive, aset PWA, dan streaming video. |
| [`src/auth.ts`](src/auth.ts) | Autentikasi user aplikasi (`APP_USERS`), Google OAuth 2.0, serta cookie terenkripsi AES-256-GCM dan verifikasi HMAC. |
| [`src/drive.ts`](src/drive.ts) | Pemanggil Google Drive API v3 (`listDriveVideos`, `fetchDriveFileMeta`) dan proxy streaming `Range` video berbatas 2 MB per chunk. |
| [`src/rooms.ts`](src/rooms.ts) | Manajemen state room, broadcast sinkronisasi, chat + reply, antrean film, penyimpanan Upstash Redis, dan token stateless `s1.`. |
| [`src/ui.ts`](src/ui.ts) | Renderer HTML/CSS/JS untuk halaman login, dashboard, player room, mode layar penuh, dan modal pemilih Drive. |
| [`src/pwa.ts`](src/pwa.ts) | Web App Manifest (`/manifest.webmanifest`), Service Worker (`/sw.js`), dan penyaji ikon PNG. |
| [`src/logo_assets.ts`](src/logo_assets.ts) | Aset PNG tersemat untuk `/logo.png`, `/icon-192.png`, `/apple-touch-icon.png`, dan `/icon-512.png`. |
| [`tests/app_test.ts`](tests/app_test.ts) | Suite pengujian unit dan integrasi handler HTTP, WebSocket, auth, queue, dan PWA. |

---

## Persiapan Google OAuth

1. Buka [Google Cloud Console](https://console.cloud.google.com/) dan pilih project Anda.
2. Aktifkan **Google Drive API** di menu **APIs & Services > Library**.
3. Di **Google Auth Platform > Audience** (atau **OAuth consent screen**), atur **External** dan tambahkan email akun Google pembuat room ke **Test users** selama status aplikasi masih *Testing*.
4. Di **Data Access / Scopes**, pastikan scope `https://www.googleapis.com/auth/drive.readonly` dan `openid profile` terdaftar.
5. Di **Credentials > OAuth 2.0 Client IDs**, tambahkan **Authorized redirect URIs**:
   - Lokal: `http://localhost:8000/auth/google/callback`
   - Produksi Vercel: `https://<domain-project-anda>.vercel.app/auth/google/callback`

---

## Menjalankan Secara Lokal

```bash
cp .env.example .env
# Lengkapi variabel environment di .env
deno task start
```

Aplikasi berjalan secara default di `http://localhost:8000` (atau gunakan `deno task dev` untuk mode watch).

### Variabel Environment

| Variabel | Keterangan | Wajib |
| --- | --- | --- |
| `APP_USERS` | Daftar akun login format `user1:pass1,user2:pass2` atau JSON. | Ya |
| `GOOGLE_CLIENT_ID` | Client ID OAuth 2.0 dari Google Cloud Console. | Ya |
| `GOOGLE_CLIENT_SECRET` | Client Secret OAuth 2.0 dari Google Cloud Console. | Ya |
| `SESSION_SECRET` | Kunci acak panjang untuk enkripsi cookie sesi dan token room `s1.`. | Ya (Produksi) |
| `GOOGLE_REDIRECT_URI` | Biarkan kosong di Vercel agar otomatis mengikuti domain deployment. | Opsional |
| `UPSTASH_REDIS_REST_URL` | Endpoint REST Upstash Redis untuk sinkronisasi lintas instance. | Opsional (Disarankan) |
| `UPSTASH_REDIS_REST_TOKEN` | Token autentikasi Upstash Redis. | Opsional (Disarankan) |
| `PORT` | Port HTTP server lokal (default `8000`; `Dockerfile.vercel` memakai `80`). | Opsional |

---

## Deploy ke Vercel

Repository ini dilengkapi [`Dockerfile.vercel`](Dockerfile.vercel) berbasis `denoland/deno:2.9.8` untuk berjalan di Vercel.

1. Push kode ke GitHub dan pastikan `.env` tetap diabaikan (`.gitignore`).
2. Import repository di [Vercel](https://vercel.com/new) sehingga `Dockerfile.vercel` terdeteksi otomatis.
3. Isi **Environment Variables** di **Project Settings > Environment Variables** pada Vercel (`APP_USERS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, serta `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` jika memakai Redis).
4. Lakukan redeploy dan pastikan URL callback produksi sudah terdaftar di Google Cloud Console.

---

## Pengujian

```bash
deno check src/server.ts tests/app_test.ts
deno task test
```

Seluruh pengujian di [`tests/app_test.ts`](tests/app_test.ts) berjalan dengan mock `fetch` dan mock `WebSocket` tanpa koneksi jaringan eksternal.

## Lisensi

Proyek ini dirilis di bawah lisensi [MIT](LICENSE).
