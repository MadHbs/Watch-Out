function escHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function pwaHead(title: string): string {
  return `
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="Watch-Out" />
  <meta name="theme-color" content="#070709" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="apple-touch-icon" sizes="192x192" href="/icon-192.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700&display=swap" />
  <title>${escHtml(title)}</title>`;
}

const SW_REGISTER_SCRIPT = `
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
`;

const BASE_CSS = `
  :root {
    --bg: #070709;
    --surface: #121216;
    --surface-2: #1A1A21;
    --border: #2C2C38;
    --border-strong: #5E6273;
    --text: #F5F6FA;
    --muted: #B3B7C2;
    --accent: #E50914;
    --accent-hover: #C80812;
    --accent-soft: rgba(229, 9, 20, 0.16);
    --danger: #FCA5A5;
    --ok: #22C55E;
    --ease: cubic-bezier(0.22, 1, 0.36, 1);
  }
  *, *::before, *::after { box-sizing: border-box; }
  html {
    background: var(--bg);
    color: var(--text);
    font-family: "Manrope", "SF Pro Display", system-ui, sans-serif;
    -webkit-text-size-adjust: 100%;
  }
  body {
    margin: 0;
    min-height: 100dvh;
    background:
      linear-gradient(180deg, rgba(168, 12, 20, 0.42) 0%, rgba(75, 7, 12, 0.18) 260px, rgba(7, 7, 9, 0) 560px),
      var(--bg);
    color: var(--text);
    line-height: 1.5;
    font-size: 16px;
    padding-bottom: max(24px, env(safe-area-inset-bottom));
  }
  a[href], button:not(:disabled), [role="button"], label[for] { cursor: pointer; }
  button:disabled { cursor: not-allowed; opacity: 0.6; }
  :focus-visible {
    outline: 2px solid #FFFFFF;
    outline-offset: 2px;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .app-header {
    position: sticky;
    top: 0;
    z-index: 20;
    padding-top: env(safe-area-inset-top);
    background: rgba(7, 7, 9, 0.84);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
  }
  .header-inner {
    max-width: 1240px;
    margin: 0 auto;
    padding: 10px max(16px, env(safe-area-inset-right)) 10px max(16px, env(safe-area-inset-left));
    min-height: 56px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: var(--text);
    font-weight: 700;
    font-size: 18px;
    letter-spacing: 0.02em;
    min-height: 44px;
  }
  .brand-mark {
    width: 30px;
    height: 30px;
    border-radius: 7px;
    background: linear-gradient(135deg, var(--accent) 0%, #5A060B 100%);
    display: grid;
    place-items: center;
    flex-shrink: 0;
    transition: transform 240ms var(--ease);
  }
  .brand:hover .brand-mark { transform: scale(1.06); }
  .wrap {
    max-width: 1240px;
    margin: 0 auto;
    padding: 20px max(16px, env(safe-area-inset-right)) 16px max(16px, env(safe-area-inset-left));
  }
  h1, h2 { text-wrap: balance; margin: 0; }
  p { text-wrap: pretty; }
  @keyframes stageIn {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes msgIn {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 20px;
    min-width: 0;
  }
  .hero-card {
    max-width: 640px;
    margin: 24px auto 0;
    background: linear-gradient(180deg, #17171D 0%, var(--surface) 100%);
    border: 1px solid #3B2024;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    animation: stageIn 440ms var(--ease) both;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    min-width: 44px;
    padding: 10px 16px;
    border-radius: 10px;
    border: 1px solid var(--border-strong);
    background: var(--surface-2);
    color: var(--text);
    font-family: inherit;
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    transition: background-color 220ms var(--ease), border-color 220ms var(--ease), transform 220ms var(--ease);
  }
  .btn:hover:not(:disabled) { background: #24242E; border-color: #82879B; }
  .btn:active:not(:disabled) { transform: scale(0.98); }
  .btn-primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #FFFFFF;
    box-shadow: 0 8px 24px rgba(229, 9, 20, 0.28);
  }
  .btn-primary:hover:not(:disabled) {
    background: var(--accent-hover);
    border-color: var(--accent-hover);
  }
  .btn-danger {
    background: rgba(229, 9, 20, 0.14);
    border-color: #B91C1C;
    color: #FECACA;
  }
  .btn-danger:hover:not(:disabled) {
    background: rgba(229, 9, 20, 0.26);
    border-color: #EF4444;
  }
  .input {
    width: 100%;
    min-height: 44px;
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid var(--border-strong);
    background: #0B0B0E;
    color: var(--text);
    font-family: inherit;
    font-size: 16px;
    transition: border-color 220ms var(--ease);
  }
  .input::placeholder { color: #8E94A4; }
  .input:hover { border-color: #82879B; }
  .muted { color: var(--muted); font-size: 14px; }
  .label { display: block; font-size: 14px; font-weight: 600; margin-bottom: 6px; color: var(--text); }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text);
  }
  .tag-crimson {
    background: var(--accent-soft);
    border-color: rgba(229, 9, 20, 0.45);
    color: #FECACA;
  }
  .error-box {
    color: #FECACA;
    background: rgba(185, 28, 28, 0.2);
    border: 1px solid rgba(239, 68, 68, 0.5);
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 14px;
  }
  @media (min-width: 760px) {
    .wrap { padding: 28px max(24px, env(safe-area-inset-right)) 24px max(24px, env(safe-area-inset-left)); }
    .card { padding: 24px; }
    .hero-card { margin-top: 40px; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      transition-duration: 0.01ms !important;
      animation-duration: 0.01ms !important;
    }
  }
`;

function headerShell(rightHtml = ""): string {
  return `
  <header class="app-header">
    <div class="header-inner">
      <a class="brand" href="/">
        <span class="brand-mark" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="#FFFFFF" aria-hidden="true">
            <path d="M4 2.5v11l9-5.5-9-5.5z" />
          </svg>
        </span>
        <span>Watch-Out</span>
      </a>
      ${rightHtml ? `<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">${rightHtml}</div>` : ""}
    </div>
  </header>`;
}

export function renderHomePage(opts: {
  configured: boolean;
  appUser: string | null;
  googleUser: { name: string } | null;
}): string {
  const headerRight = opts.appUser
    ? `<button id="install-app-btn" class="btn" type="button" style="display:none;">Pasang Aplikasi</button>
       <form method="POST" action="/auth/logout" style="margin:0;">
         <button class="btn" type="submit">Keluar</button>
       </form>`
    : `<button id="install-app-btn" class="btn" type="button" style="display:none;">Pasang Aplikasi</button>`;

  const content = !opts.configured
    ? `
      <section class="card hero-card">
        <span class="tag tag-crimson">Konfigurasi Diperlukan</span>
        <h1 style="margin-top: 12px; font-size: clamp(24px, 4vw, 32px);">Lengkapi Pengaturan Server</h1>
        <p class="muted" style="margin: 10px 0 0;">
          Setel <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>, dan <code>APP_USERS</code> di environment server, lalu jalankan ulang.
        </p>
      </section>`
    : !opts.appUser
    ? `
      <section class="card hero-card" style="max-width: 460px;">
        <h1 style="font-size: clamp(24px, 4vw, 30px);">Masuk ke Watch-Out</h1>
        <p class="muted" style="margin: 8px 0 20px;">
          Masuk dengan akun aplikasi Anda untuk membuat room nonton privat dari Google Drive.
        </p>
        <form id="login-form" style="display:grid; gap:14px;">
          <div>
            <label class="label" for="username">Username</label>
            <input id="username" class="input" type="text" required autocomplete="username" placeholder="Masukkan username" />
          </div>
          <div>
            <label class="label" for="password">Password</label>
            <input id="password" class="input" type="password" required autocomplete="current-password" placeholder="Masukkan password" />
          </div>
          <div id="login-err" class="error-box" role="alert" style="display:none;"></div>
          <button id="login-btn" class="btn btn-primary" type="submit" style="width:100%;">Masuk</button>
        </form>
      </section>
      <script>
        const loginForm = document.getElementById("login-form");
        const loginErr = document.getElementById("login-err");
        const loginBtn = document.getElementById("login-btn");
        loginForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          loginErr.style.display = "none";
          loginBtn.disabled = true;
          loginBtn.textContent = "Memeriksa...";
          try {
            const res = await fetch("/auth/login", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                username: document.getElementById("username").value,
                password: document.getElementById("password").value,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Login gagal.");
            location.href = "/";
          } catch (err) {
            loginErr.textContent = err.message;
            loginErr.style.display = "block";
            loginBtn.disabled = false;
            loginBtn.textContent = "Masuk";
          }
        });
      </script>`
    : `
      <section class="card hero-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
          <div>
            <h1 style="font-size: clamp(24px, 4vw, 32px);">Buat Room Nonton</h1>
            <p class="muted" style="margin: 6px 0 0;">
              Masuk sebagai <strong>${escHtml(opts.appUser)}</strong>
            </p>
          </div>
          <span class="tag ${opts.googleUser ? "tag-crimson" : ""}">
            ${opts.googleUser ? `Drive: ${escHtml(opts.googleUser.name)}` : "Drive belum terhubung"}
          </span>
        </div>

        <form id="create-form" style="margin-top: 22px; display:grid; gap:14px;">
          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <button id="pick-drive-btn" class="btn btn-primary" type="button" style="flex:1 1 220px;">
              Pilih Film dari Drive
            </button>
          </div>

          <div id="selected-preview" class="selected-preview">
            <img id="selected-thumb" width="92" height="52" referrerpolicy="no-referrer" alt="Preview poster film terpilih" />
            <div style="min-width:0; flex:1;">
              <div id="selected-name" style="font-weight:600; font-size:15px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>
              <div id="selected-meta" class="muted" style="font-size:13px;"></div>
            </div>
          </div>

          <div>
            <label class="label" for="drive-input">Link atau ID File Google Drive</label>
            <input
              id="drive-input"
              class="input"
              type="text"
              required
              placeholder="Atau tempel link video Google Drive di sini"
            />
          </div>

          <div id="err" class="error-box" role="alert" style="display:none;"></div>
          <button id="submit-btn" class="btn" type="submit" style="width:100%;">Buat Room Privat</button>
        </form>
      </section>

      <div id="drive-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="drive-modal-title">
        <div class="modal-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
            <h2 id="drive-modal-title" style="font-size:20px;">Pilih Film dari Google Drive</h2>
            <button id="close-modal-btn" class="btn" type="button">Tutup</button>
          </div>
          <form id="drive-search-form" style="display:flex; gap:8px; flex-wrap:wrap;">
            <label class="sr-only" for="drive-search-input">Cari judul film</label>
            <input id="drive-search-input" class="input" type="search" placeholder="Cari judul film..." style="flex:1 1 200px;" />
            <button class="btn btn-primary" type="submit">Cari</button>
          </form>
          <div id="drive-status" class="muted" aria-live="polite"></div>
          <div id="drive-grid" class="drive-grid"></div>
          <button id="drive-more-btn" class="btn" type="button" style="display:none; align-self:center;">Muat Lebih Banyak</button>
        </div>
      </div>

      <script>
        const HAS_GOOGLE = ${Boolean(opts.googleUser)};
        const form = document.getElementById("create-form");
        const input = document.getElementById("drive-input");
        const errEl = document.getElementById("err");
        const btn = document.getElementById("submit-btn");
        const pickBtn = document.getElementById("pick-drive-btn");
        const modal = document.getElementById("drive-modal");
        const closeModalBtn = document.getElementById("close-modal-btn");
        const searchForm = document.getElementById("drive-search-form");
        const searchInput = document.getElementById("drive-search-input");
        const driveStatus = document.getElementById("drive-status");
        const driveGrid = document.getElementById("drive-grid");
        const moreBtn = document.getElementById("drive-more-btn");
        const selBox = document.getElementById("selected-preview");
        const selThumb = document.getElementById("selected-thumb");
        const selName = document.getElementById("selected-name");
        const selMeta = document.getElementById("selected-meta");

        let nextPageToken = null;
        let activeQuery = "";

        function fmtBytes(bytesStr) {
          const b = Number(bytesStr);
          if (!Number.isFinite(b) || b <= 0) return "";
          if (b >= 1e9) return (b / 1e9).toFixed(2) + " GB";
          return Math.round(b / 1e6) + " MB";
        }

        function fmtDuration(msStr) {
          const s = Math.floor(Number(msStr) / 1000);
          if (!Number.isFinite(s) || s <= 0) return "";
          const h = Math.floor(s / 3600);
          const m = Math.floor((s % 3600) / 60);
          const r = s % 60;
          const mm = String(m).padStart(2, "0");
          const ss = String(r).padStart(2, "0");
          return h > 0 ? h + ":" + mm + ":" + ss : mm + ":" + ss;
        }

        function closeModal() {
          modal.classList.remove("is-open");
          document.body.classList.remove("modal-lock");
          pickBtn.focus();
        }

        function selectVideo(v) {
          input.value = v.id;
          selName.textContent = v.name;
          selMeta.textContent = [fmtDuration(v.videoMediaMetadata?.durationMillis), fmtBytes(v.size)].filter(Boolean).join(" | ") || v.mimeType;
          if (v.thumbnailLink) {
            selThumb.src = v.thumbnailLink;
            selThumb.style.display = "block";
          } else {
            selThumb.style.display = "none";
          }
          selBox.style.display = "flex";
          btn.classList.add("btn-primary");
          errEl.style.display = "none";
          modal.classList.remove("is-open");
          document.body.classList.remove("modal-lock");
          btn.focus();
        }

        function showLoadingSkeletons() {
          driveGrid.textContent = "";
          for (let i = 0; i < 6; i++) {
            const skel = document.createElement("div");
            skel.className = "drive-skeleton";
            driveGrid.appendChild(skel);
          }
        }

        function renderVideoCard(v, idx) {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "drive-item";
          card.style.animationDelay = Math.min(idx, 8) * 35 + "ms";

          const thumb = document.createElement("div");
          thumb.className = "drive-thumb";
          if (v.thumbnailLink) {
            const img = document.createElement("img");
            img.src = v.thumbnailLink;
            img.width = 320;
            img.height = 180;
            img.alt = v.name;
            img.referrerPolicy = "no-referrer";
            img.loading = "lazy";
            img.onerror = () => { img.remove(); thumb.textContent = "Preview tidak tersedia"; };
            thumb.appendChild(img);
          } else {
            thumb.textContent = "Preview tidak tersedia";
          }
          const dur = fmtDuration(v.videoMediaMetadata?.durationMillis);
          if (dur) {
            const badge = document.createElement("span");
            badge.className = "drive-dur";
            badge.textContent = dur;
            thumb.appendChild(badge);
          }

          const info = document.createElement("div");
          info.className = "drive-info";
          const title = document.createElement("div");
          title.className = "drive-title";
          title.textContent = v.name;
          const meta = document.createElement("div");
          meta.className = "muted";
          meta.style.fontSize = "12px";
          meta.textContent = fmtBytes(v.size) || "Video";
          info.append(title, meta);

          card.append(thumb, info);
          card.addEventListener("click", () => selectVideo(v));
          driveGrid.appendChild(card);
        }

        async function loadDriveVideos(append = false) {
          if (!append) {
            nextPageToken = null;
            showLoadingSkeletons();
          }
          driveStatus.textContent = "Memuat daftar video dari Google Drive...";
          moreBtn.style.display = "none";
          try {
            const params = new URLSearchParams();
            if (activeQuery) params.set("q", activeQuery);
            if (append && nextPageToken) params.set("pageToken", nextPageToken);
            const res = await fetch("/api/drive/videos?" + params.toString());
            if (res.status === 401) {
              location.href = "/auth/google?next=picker";
              return;
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Gagal memuat Drive.");
            if (!append) driveGrid.textContent = "";
            data.files.forEach((v, idx) => renderVideoCard(v, idx));
            nextPageToken = data.nextPageToken || null;
            moreBtn.style.display = nextPageToken ? "inline-flex" : "none";
            driveStatus.textContent = driveGrid.children.length
              ? "Ketuk salah satu film untuk memilih:"
              : "Tidak ada video yang cocok di Google Drive Anda.";
          } catch (err) {
            if (!append) driveGrid.textContent = "";
            driveStatus.textContent = "Gagal memuat daftar film: " + err.message;
          }
        }

        function openDrivePicker() {
          if (!HAS_GOOGLE) {
            location.href = "/auth/google?next=picker";
            return;
          }
          document.body.classList.add("modal-lock");
          modal.classList.add("is-open");
          closeModalBtn.focus();
          if (!driveGrid.children.length) loadDriveVideos(false);
        }

        pickBtn.addEventListener("click", openDrivePicker);
        closeModalBtn.addEventListener("click", closeModal);
        modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
        document.addEventListener("keydown", (e) => {
          if (e.key === "Escape" && modal.classList.contains("is-open")) closeModal();
        });
        searchForm.addEventListener("submit", (e) => {
          e.preventDefault();
          activeQuery = searchInput.value.trim();
          loadDriveVideos(false);
        });
        moreBtn.addEventListener("click", () => loadDriveVideos(true));
        input.addEventListener("input", () => { selBox.style.display = "none"; });

        if (HAS_GOOGLE && new URLSearchParams(location.search).get("openPicker") === "1") {
          history.replaceState({}, "", "/");
          openDrivePicker();
        }

        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          errEl.style.display = "none";
          btn.disabled = true;
          btn.textContent = "Memeriksa file Drive...";
          try {
            const res = await fetch("/api/rooms", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ driveInput: input.value }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Gagal membuat room.");
            location.href = data.roomUrl;
          } catch (err) {
            errEl.textContent = err.message;
            errEl.style.display = "block";
            btn.disabled = false;
            btn.textContent = "Buat Room Privat";
          }
        });
      </script>`;

  const homeCss = `
    body.modal-lock { overflow: hidden; }
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(5, 5, 8, 0.84);
      display: flex;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      align-items: center;
      justify-content: center;
      padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
      z-index: 50;
      transition: opacity 260ms var(--ease), visibility 260ms var(--ease);
    }
    .modal-backdrop.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }
    .modal-card {
      width: 100%;
      max-width: 880px;
      height: min(700px, 86dvh);
      min-height: 360px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);
      transform: translateY(16px) scale(0.98);
      opacity: 0;
      transition: transform 320ms var(--ease), opacity 280ms var(--ease);
    }
    .modal-card > :not(.drive-grid) { flex-shrink: 0; }
    .modal-backdrop.is-open .modal-card {
      transform: translateY(0) scale(1);
      opacity: 1;
    }
    .drive-grid {
      flex: 1 1 0%;
      min-height: 180px;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
      grid-auto-rows: max-content;
      align-content: start;
      gap: 12px;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      padding: 4px 2px;
    }
    @keyframes skelSweep {
      from { transform: translateX(-100%); }
      to { transform: translateX(100%); }
    }
    .drive-skeleton {
      position: relative;
      overflow: hidden;
      min-height: 140px;
      aspect-ratio: 16 / 11;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: #14141B;
    }
    .drive-skeleton::after {
      content: "";
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.06) 50%, transparent 100%);
      animation: skelSweep 1.2s var(--ease) infinite;
    }
    .drive-item {
      width: 100%;
      text-align: left;
      padding: 0;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: #0D0D11;
      color: var(--text);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      animation: stageIn 320ms var(--ease) both;
      transition: transform 240ms var(--ease), border-color 240ms var(--ease);
    }
    .drive-item:hover { border-color: var(--accent); transform: translateY(-2px); }
    .drive-item:active { transform: scale(0.98); }
    .drive-thumb {
      position: relative;
      width: 100%;
      min-height: 120px;
      flex-shrink: 0;
      aspect-ratio: 16 / 9;
      background: #1A1A22;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--muted);
      font-size: 13px;
      overflow: hidden;
    }
    .drive-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transition: transform 320ms var(--ease);
    }
    .drive-item:hover .drive-thumb img { transform: scale(1.04); }
    .drive-dur {
      position: absolute;
      right: 8px;
      bottom: 8px;
      background: rgba(7, 7, 9, 0.86);
      color: #FFFFFF;
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
    }
    .drive-info { padding: 10px 12px; min-width: 0; }
    .drive-title {
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .selected-preview {
      display: none;
      align-items: center;
      gap: 12px;
      padding: 10px;
      border-radius: 10px;
      border: 1px solid rgba(229, 9, 20, 0.5);
      background: rgba(229, 9, 20, 0.12);
      animation: stageIn 280ms var(--ease) both;
    }
    .selected-preview img {
      width: 92px;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-radius: 6px;
      background: #1A1A22;
      flex-shrink: 0;
    }
  `;

  return `<!doctype html>
<html lang="id">
<head>
  ${pwaHead("Watch-Out | Nonton Bareng Google Drive")}
  <style>${BASE_CSS}${homeCss}</style>
</head>
<body>
  ${headerShell(headerRight)}
  <main class="wrap">${content}</main>
  <script>
    ${SW_REGISTER_SCRIPT}
    let installPrompt = null;
    const installBtn = document.getElementById("install-app-btn");
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      installPrompt = e;
      if (installBtn) installBtn.style.display = "inline-flex";
    });
    if (installBtn) {
      installBtn.addEventListener("click", async () => {
        if (!installPrompt) return;
        installPrompt.prompt();
        await installPrompt.userChoice;
        installPrompt = null;
        installBtn.style.display = "none";
      });
    }
  </script>
</body>
</html>`;
}

export function renderErrorPage(title: string, message: string, status = 403): Response {
  const html = `<!doctype html>
<html lang="id">
<head>
  ${pwaHead(`${title} | Watch-Out`)}
  <style>${BASE_CSS}</style>
</head>
<body>
  ${headerShell()}
  <main class="wrap">
    <section class="card hero-card" style="max-width:520px; text-align:center;">
      <h1 style="font-size: clamp(22px, 4vw, 28px);">${escHtml(title)}</h1>
      <p class="muted" style="margin: 10px 0 18px;">${escHtml(message)}</p>
      <a class="btn btn-primary" href="/">Kembali ke Beranda</a>
    </section>
  </main>
  <script>${SW_REGISTER_SCRIPT}</script>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export function renderRoomPage(opts: {
  roomId: string;
  fileName: string;
  inviteKey: string | null;
  inviteUrl: string | null;
  isCreator: boolean;
}): string {
  const cfg = safeJson({
    roomId: opts.roomId,
    inviteKey: opts.inviteKey,
    inviteUrl: opts.inviteUrl,
    isCreator: opts.isCreator,
  });

  const videoSrc = `/api/rooms/${encodeURIComponent(opts.roomId)}/video` +
    (opts.inviteKey ? `?key=${encodeURIComponent(opts.inviteKey)}` : "");

  const headerRight = `
    ${opts.inviteUrl ? `<button id="copy-btn" class="btn btn-primary" type="button">Salin Link Room</button>` : ""}
    ${opts.isCreator ? `<button id="close-room-btn" class="btn btn-danger" type="button">Tutup Room</button>` : ""}
  `;

  const roomCss = `
    .room-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }
    .room-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      align-items: start;
    }
    .room-main { display: grid; gap: 16px; min-width: 0; animation: stageIn 420ms var(--ease); }
    body.fs-lock .room-main { animation: none; transform: none; }
    .room-rail {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      min-width: 0;
      animation: stageIn 460ms var(--ease) 70ms backwards;
    }
    @media (min-width: 680px) and (max-width: 1079px) {
      .room-rail { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    }
    @media (min-width: 1080px) {
      .room-layout { grid-template-columns: minmax(0, 1fr) 360px; }
    }
    .player-shell {
      position: relative;
      background: #000000;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #35191D;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
    }
    video {
      width: 100%;
      aspect-ratio: 16 / 9;
      max-height: 72dvh;
      display: block;
      background: #000000;
    }
    video::-webkit-media-controls-fullscreen-button { display: none; }
    .fs-enter-btn {
      position: absolute;
      top: 12px;
      right: 12px;
      z-index: 4;
      background: rgba(12, 12, 16, 0.8);
      border-color: rgba(255, 255, 255, 0.3);
      color: #FFFFFF;
    }
    .fs-enter-btn:hover:not(:disabled) { background: rgba(24, 24, 32, 0.92); border-color: #FFFFFF; }
    .player-shell.is-fs .fs-enter-btn { display: none; }
    .player-shell.is-fs {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100dvh;
      z-index: 100;
      border-radius: 0;
      border: 0;
      box-shadow: none;
    }
    .player-shell.is-fs.fs-rotated {
      top: 50%;
      left: 50%;
      right: auto;
      bottom: auto;
      width: 100dvh;
      height: 100vw;
      transform: translate(-50%, -50%) rotate(90deg);
      transform-origin: center center;
    }
    .player-shell.is-fs video {
      width: 100%;
      height: 100%;
      max-height: 100dvh;
      object-fit: contain;
    }
    .player-shell.is-fs.fs-rotated video { max-height: 100%; }
    .player-shell.is-fs.fs-rotated .fs-bar {
      top: 12px;
      left: max(16px, env(safe-area-inset-top));
      right: max(16px, env(safe-area-inset-bottom));
    }
    .player-shell.is-fs.fs-rotated .fs-chat-drawer {
      top: 64px;
      right: max(16px, env(safe-area-inset-bottom));
      width: min(340px, calc(100dvh - 32px));
      max-height: calc(100vw - 124px);
    }
    body.fs-lock { overflow: hidden; }
    body.fs-lock .app-header { display: none; }
    .fs-bar {
      display: none;
      position: absolute;
      top: max(12px, env(safe-area-inset-top));
      left: max(12px, env(safe-area-inset-left));
      right: max(12px, env(safe-area-inset-right));
      z-index: 6;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      pointer-events: none;
    }
    .player-shell.is-fs .fs-bar { display: flex; }
    .fs-ctrl-btn {
      pointer-events: auto;
      background: rgba(12, 12, 16, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.28);
      color: #FFFFFF;
    }
    .fs-ctrl-btn:hover:not(:disabled) { background: rgba(24, 24, 32, 0.92); border-color: #FFFFFF; }
    .fs-ctrl-btn[aria-expanded="true"] {
      background: var(--accent);
      border-color: var(--accent);
    }
    .fs-chat-drawer {
      display: none;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      position: absolute;
      top: calc(max(12px, env(safe-area-inset-top)) + 54px);
      right: max(12px, env(safe-area-inset-right));
      width: min(350px, calc(100vw - 24px - env(safe-area-inset-left) - env(safe-area-inset-right)));
      max-height: calc(100dvh - max(12px, env(safe-area-inset-top)) - max(12px, env(safe-area-inset-bottom)) - 134px);
      z-index: 7;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      border-radius: 14px;
      background: rgba(12, 12, 16, 0.72);
      backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.24);
      color: #FFFFFF;
      transform: translateY(-10px) scale(0.97);
      transition: opacity 260ms var(--ease), transform 260ms var(--ease), visibility 260ms var(--ease);
    }
    .player-shell.is-fs .fs-chat-drawer { display: flex; }
    .player-shell.is-fs .fs-chat-drawer.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
      transform: translateY(0) scale(1);
    }
    .fs-chat-list {
      flex: 1 1 auto;
      min-height: 96px;
      overflow-y: auto;
      display: grid;
      align-content: start;
      gap: 8px;
      padding-right: 4px;
    }
    .fs-chat-drawer .chat-meta { color: #E5E7EB; }
    .fs-chat-drawer .chat-sender { color: #FECACA; }
    .fs-chat-drawer .chat-sender.me { color: #BBF7D0; }
    .autoplay-gate {
      position: absolute;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(7, 7, 9, 0.82);
    }
    .viewer-list { list-style: none; padding: 0; margin: 12px 0 0; display: grid; gap: 8px; }
    .viewer-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      background: #0D0D11;
      border: 1px solid var(--border);
      font-size: 14px;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--ok);
      display: inline-block;
      flex-shrink: 0;
    }
    .chat-list {
      height: 240px;
      overflow-y: auto;
      display: grid;
      align-content: start;
      gap: 10px;
      margin: 12px 0;
      padding: 12px;
      border-radius: 10px;
      background: #0B0B0E;
      border: 1px solid var(--border);
    }
    .chat-msg { font-size: 14px; word-break: break-word; }
    .chat-msg.is-live { animation: msgIn 240ms var(--ease) both; }
    .chat-meta { font-size: 12px; color: var(--muted); display: flex; gap: 8px; align-items: baseline; }
    .chat-sender { font-weight: 600; color: #FCA5A5; }
    .chat-sender.me { color: #86EFAC; }
  `;

  return `<!doctype html>
<html lang="id">
<head>
  ${pwaHead(`${opts.fileName} | Watch-Out`)}
  <style>${BASE_CSS}${roomCss}</style>
</head>
<body>
  ${headerShell(headerRight)}
  <main class="wrap">
    <div class="room-head">
      <div style="min-width:0;">
        <span class="tag tag-crimson">Room Privat</span>
        <h1 style="margin-top:8px; font-size: clamp(20px, 3vw, 26px); overflow-wrap:anywhere;">${escHtml(opts.fileName)}</h1>
      </div>
    </div>

    <div class="room-layout">
      <div class="room-main">
        <div id="player-shell" class="player-shell">
          <video id="player" controls playsinline webkit-playsinline preload="metadata" src="${escHtml(videoSrc)}"></video>

          <button id="fs-enter-btn" class="btn fs-enter-btn" type="button" aria-label="Masuk mode layar penuh">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
              <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />
            </svg>
            <span>Layar Penuh</span>
          </button>

          <div class="fs-bar">
            <button id="fs-back-btn" class="btn fs-ctrl-btn" type="button" aria-label="Keluar dari mode layar penuh">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M10 3L5 8l5 5" />
              </svg>
              <span>Kembali</span>
            </button>
            <button id="fs-chat-btn" class="btn fs-ctrl-btn" type="button" aria-expanded="false" aria-controls="fs-chat-drawer">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <path d="M2.5 3.5h11v7.5H6l-3.5 2.5V3.5z" />
              </svg>
              <span id="fs-chat-label">Chat</span>
            </button>
          </div>

          <section id="fs-chat-drawer" class="fs-chat-drawer" aria-label="Window chat layar penuh">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <strong style="font-size:15px;">Chat Room</strong>
              <button id="fs-chat-close" class="btn fs-ctrl-btn" type="button" aria-label="Tutup window chat">Tutup</button>
            </div>
            <div id="fs-chat-list" class="fs-chat-list">
              <div id="fs-chat-empty" style="color:#E5E7EB; font-size:13px;">Belum ada pesan.</div>
            </div>
            <form id="fs-chat-form" style="display:flex; gap:8px;">
              <label class="sr-only" for="fs-chat-input">Balas chat</label>
              <input id="fs-chat-input" class="input" type="text" enterkeyhint="send" maxlength="500" placeholder="Balas chat..." autocomplete="off" style="background: rgba(7, 7, 9, 0.76); flex: 1 1 auto;" />
              <button class="btn btn-primary" type="submit">Kirim</button>
            </form>
          </section>

          <div id="autoplay-gate" class="autoplay-gate">
            <button id="unlock-btn" class="btn btn-primary" type="button">Ketuk untuk Gabung dan Sinkronkan</button>
          </div>
        </div>

        <section class="card" aria-labelledby="sync-heading">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
            <div>
              <h2 id="sync-heading" style="font-size:13px; color:var(--muted); font-weight:600;">Status Sinkronisasi</h2>
              <div id="sync-status" style="font-weight:600; margin-top:4px;" aria-live="polite">Menghubungkan ke room...</div>
            </div>
            <button id="resync-btn" class="btn" type="button">Sinkronkan Ulang</button>
          </div>
          <p class="muted" style="margin:12px 0 0;">
            Saat salah satu penonton menekan pause, play, atau menggeser durasi, pemutar semua penonton lain ikut tersinkron.
          </p>
        </section>
      </div>

      <aside class="room-rail" aria-label="Chat dan daftar penonton">
        <section class="card" aria-labelledby="chat-heading">
          <h2 id="chat-heading" style="font-size:16px;">Chat Room</h2>
          <div id="chat-list" class="chat-list">
            <div id="chat-empty" class="muted">Belum ada pesan. Mulai obrolan di sini.</div>
          </div>
          <form id="chat-form" style="display:flex; gap:8px;">
            <label class="sr-only" for="chat-input">Tulis pesan chat</label>
            <input id="chat-input" class="input" type="text" enterkeyhint="send" maxlength="500" placeholder="Tulis pesan..." autocomplete="off" style="flex:1 1 auto;" />
            <button class="btn btn-primary" type="submit">Kirim</button>
          </form>
        </section>

        <section class="card" aria-labelledby="viewers-heading">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <h2 id="viewers-heading" style="font-size:16px;">Penonton</h2>
            <span id="viewer-count" class="tag">0 online</span>
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <label class="sr-only" for="name-input">Nama tampilan Anda</label>
            <input id="name-input" class="input" type="text" maxlength="24" placeholder="Nama Anda" style="flex:1 1 auto;" />
            <button id="name-btn" class="btn" type="button">Ubah</button>
          </div>
          <ul id="viewer-list" class="viewer-list"></ul>
        </section>
      </aside>
    </div>
  </main>

  <script>
    ${SW_REGISTER_SCRIPT}
    const CFG = ${cfg};
    const playerShell = document.getElementById("player-shell");
    const video = document.getElementById("player");
    const fsEnterBtn = document.getElementById("fs-enter-btn");
    const fsBackBtn = document.getElementById("fs-back-btn");
    const fsChatBtn = document.getElementById("fs-chat-btn");
    const fsChatLabel = document.getElementById("fs-chat-label");
    const fsChatDrawer = document.getElementById("fs-chat-drawer");
    const fsChatClose = document.getElementById("fs-chat-close");
    const fsChatListEl = document.getElementById("fs-chat-list");
    const fsChatEmptyEl = document.getElementById("fs-chat-empty");
    const fsChatForm = document.getElementById("fs-chat-form");
    const fsChatInput = document.getElementById("fs-chat-input");
    const statusEl = document.getElementById("sync-status");
    const viewerCountEl = document.getElementById("viewer-count");
    const viewerListEl = document.getElementById("viewer-list");
    const gateEl = document.getElementById("autoplay-gate");
    const unlockBtn = document.getElementById("unlock-btn");
    const copyBtn = document.getElementById("copy-btn");
    const closeRoomBtn = document.getElementById("close-room-btn");
    const resyncBtn = document.getElementById("resync-btn");
    const nameInput = document.getElementById("name-input");
    const nameBtn = document.getElementById("name-btn");
    const chatListEl = document.getElementById("chat-list");
    const chatEmptyEl = document.getElementById("chat-empty");
    const chatForm = document.getElementById("chat-form");
    const chatInput = document.getElementById("chat-input");

    const savedName = localStorage.getItem("watchout_name") || "";
    if (savedName) nameInput.value = savedName;

    let ws = null;
    let myClientId = null;
    let isApplyingRemote = false;
    let applyTimer = null;
    let roomClosed = false;
    let pendingState = null;
    let fsFallback = false;
    let fsUnread = 0;

    function fmtTime(sec) {
      const s = Math.max(0, Math.floor(sec || 0));
      const m = Math.floor(s / 60);
      const r = s % 60;
      const h = Math.floor(m / 60);
      const mm = String(m % 60).padStart(2, "0");
      const ss = String(r).padStart(2, "0");
      return h > 0 ? h + ":" + mm + ":" + ss : mm + ":" + ss;
    }

    function markRemoteApplying() {
      isApplyingRemote = true;
      clearTimeout(applyTimer);
      applyTimer = setTimeout(() => { isApplyingRemote = false; }, 450);
    }

    async function applyPlayback(playing, targetTime, actor, label) {
      pendingState = { playing, targetTime, actor };
      markRemoteApplying();
      if (Number.isFinite(targetTime) && Math.abs(video.currentTime - targetTime) > 0.6) {
        video.currentTime = targetTime;
      }
      if (playing) {
        try {
          if (video.paused) await video.play();
          gateEl.style.display = "none";
          statusEl.textContent = label || ("Diputar oleh " + actor + " (" + fmtTime(targetTime) + ")");
        } catch {
          gateEl.style.display = "flex";
          statusEl.textContent = "Ketuk tombol di pemutar untuk ikut memutar";
        }
      } else {
        if (!video.paused) video.pause();
        gateEl.style.display = "none";
        statusEl.textContent = label || ("Dijeda oleh " + actor + " pada " + fmtTime(targetTime));
      }
    }

    function sendSync(action) {
      if (isApplyingRemote || !ws || ws.readyState !== WebSocket.OPEN) return;
      if (video.error || video.readyState === 0) return;
      ws.send(JSON.stringify({ type: "sync", action, time: video.currentTime }));
    }

    video.addEventListener("error", async () => {
      let detail = "Video gagal dimuat.";
      try {
        const res = await fetch(video.currentSrc, { headers: { Range: "bytes=0-1" } });
        if (!res.ok && res.status !== 206) {
          const msg = await res.text().catch(() => "");
          detail = "Video gagal dimuat (HTTP " + res.status + (msg ? ": " + msg : "") + ")";
        }
      } catch {}
      statusEl.textContent = detail;
    });
    video.addEventListener("loadedmetadata", () => {
      if (pendingState && Math.abs(video.currentTime - pendingState.targetTime) > 0.6) {
        markRemoteApplying();
        video.currentTime = pendingState.targetTime;
      }
    });
    video.addEventListener("play", () => sendSync("play"));
    video.addEventListener("pause", () => {
      if (video.seeking) return;
      sendSync("pause");
    });
    video.addEventListener("seeked", () => sendSync("seek"));

    unlockBtn.addEventListener("click", async () => {
      gateEl.style.display = "none";
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "heartbeat" }));
      }
      if (pendingState && pendingState.playing) {
        markRemoteApplying();
        try { await video.play(); } catch {}
      }
    });

    resyncBtn.addEventListener("click", () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "heartbeat" }));
      }
    });

    nameBtn.addEventListener("click", () => {
      const val = nameInput.value.trim().slice(0, 24);
      localStorage.setItem("watchout_name", val);
      if (ws && ws.readyState === WebSocket.OPEN && val) {
        ws.send(JSON.stringify({ type: "rename", name: val }));
      }
    });

    function isNativeFs() {
      return document.fullscreenElement === playerShell || document.webkitFullscreenElement === playerShell;
    }

    function updateFsChatLabel() {
      const open = fsChatDrawer.classList.contains("is-open");
      fsChatBtn.setAttribute("aria-expanded", String(open));
      fsChatLabel.textContent = !open && fsUnread > 0 ? "Chat (" + fsUnread + ")" : "Chat";
    }

    function setFsChatOpen(open) {
      fsChatDrawer.classList.toggle("is-open", open);
      if (open) {
        fsUnread = 0;
        fsChatListEl.scrollTop = fsChatListEl.scrollHeight;
      }
      updateFsChatLabel();
    }

    function syncFsUi() {
      const active = isNativeFs() || fsFallback;
      const rotated = active && window.innerHeight > window.innerWidth;
      playerShell.classList.toggle("is-fs", active);
      playerShell.classList.toggle("fs-fallback", fsFallback);
      playerShell.classList.toggle("fs-rotated", rotated);
      document.body.classList.toggle("fs-lock", active);
      if (!active) {
        setFsChatOpen(false);
        try { screen.orientation?.unlock?.(); } catch {}
      }
    }

    async function enterFullscreen() {
      let enteredNative = false;
      try {
        if (playerShell.requestFullscreen) {
          await playerShell.requestFullscreen();
          enteredNative = true;
        } else if (playerShell.webkitRequestFullscreen) {
          playerShell.webkitRequestFullscreen();
          enteredNative = true;
        }
      } catch {
        // Fallback to full-viewport CSS theater mode on iPhone/unsupported browsers.
      }
      if (enteredNative) {
        try { await screen.orientation?.lock?.("landscape"); } catch {}
        fsFallback = false;
      } else {
        fsFallback = true;
      }
      syncFsUi();
    }

    async function exitFullscreen() {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => {});
      } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
      try { screen.orientation?.unlock?.(); } catch {}
      fsFallback = false;
      syncFsUi();
      fsEnterBtn.focus();
    }

    fsEnterBtn.addEventListener("click", enterFullscreen);
    fsBackBtn.addEventListener("click", exitFullscreen);
    fsChatBtn.addEventListener("click", () => {
      const next = !fsChatDrawer.classList.contains("is-open");
      setFsChatOpen(next);
      if (next) fsChatInput.focus();
    });
    fsChatClose.addEventListener("click", () => {
      setFsChatOpen(false);
      fsChatBtn.focus();
    });
    document.addEventListener("fullscreenchange", syncFsUi);
    document.addEventListener("webkitfullscreenchange", syncFsUi);
    window.addEventListener("resize", syncFsUi);
    window.addEventListener("orientationchange", syncFsUi);
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (fsChatDrawer.classList.contains("is-open")) {
        e.preventDefault();
        setFsChatOpen(false);
        fsChatBtn.focus();
      } else if (fsFallback) {
        exitFullscreen();
      }
    });
    fsChatInput.addEventListener("focus", () => {
      setTimeout(() => fsChatInput.scrollIntoView({ block: "nearest" }), 180);
    });

    function sendChatFrom(field) {
      const text = field.value.trim();
      if (!text || !ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: "chat", text }));
      field.value = "";
    }

    function wireChatForm(formEl, field) {
      formEl.addEventListener("submit", (e) => {
        e.preventDefault();
        sendChatFrom(field);
      });
      field.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.keyCode === 13) && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          sendChatFrom(field);
        }
      });
    }

    wireChatForm(chatForm, chatInput);
    wireChatForm(fsChatForm, fsChatInput);

    function appendChatTo(listEl, emptyEl, m, animate) {
      if (emptyEl) emptyEl.style.display = "none";
      const wrap = document.createElement("div");
      wrap.className = animate ? "chat-msg is-live" : "chat-msg";
      const meta = document.createElement("div");
      meta.className = "chat-meta";
      const sender = document.createElement("span");
      const isMe = m.senderId === myClientId;
      sender.className = "chat-sender" + (isMe ? " me" : "");
      sender.textContent = m.sender + (isMe ? " (Anda)" : "");
      const time = document.createElement("span");
      time.textContent = new Date(m.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const body = document.createElement("div");
      body.textContent = m.text;
      meta.append(sender, time);
      wrap.append(meta, body);
      listEl.appendChild(wrap);
      listEl.scrollTop = listEl.scrollHeight;
    }

    function appendChat(m, isLive = true) {
      appendChatTo(chatListEl, chatEmptyEl, m, isLive);
      appendChatTo(fsChatListEl, fsChatEmptyEl, m, isLive);
      if (isLive && playerShell.classList.contains("is-fs") && !fsChatDrawer.classList.contains("is-open") && m.senderId !== myClientId) {
        fsUnread++;
        updateFsChatLabel();
      }
    }

    if (copyBtn && CFG.inviteUrl) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(CFG.inviteUrl);
          copyBtn.textContent = "Link Tersalin!";
          setTimeout(() => { copyBtn.textContent = "Salin Link Room"; }, 1800);
        } catch {
          prompt("Salin link room privat ini:", CFG.inviteUrl);
        }
      });
    }

    if (closeRoomBtn) {
      closeRoomBtn.addEventListener("click", async () => {
        if (!confirm("Tutup room ini untuk semua penonton?")) return;
        await fetch("/api/rooms/" + encodeURIComponent(CFG.roomId), { method: "DELETE" });
        location.href = "/";
      });
    }

    function renderViewers(viewers) {
      viewerCountEl.textContent = viewers.length + " online";
      viewerListEl.textContent = "";
      for (const v of viewers) {
        const li = document.createElement("li");
        li.className = "viewer-item";
        const left = document.createElement("span");
        left.style.cssText = "display:flex;align-items:center;gap:8px;min-width:0;";
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
        name.textContent = v.name + (v.id === myClientId ? " (Anda)" : "");
        left.append(dot, name);
        li.appendChild(left);
        if (v.isCreator) {
          const host = document.createElement("span");
          host.className = "tag tag-crimson";
          host.textContent = "Host";
          li.appendChild(host);
        }
        viewerListEl.appendChild(li);
      }
    }

    function connect() {
      if (roomClosed) return;
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({ roomId: CFG.roomId });
      if (CFG.inviteKey) params.set("key", CFG.inviteKey);
      if (nameInput.value.trim()) params.set("name", nameInput.value.trim());

      ws = new WebSocket(proto + "//" + location.host + "/ws?" + params.toString());

      ws.addEventListener("message", (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === "init") {
          myClientId = msg.clientId;
          renderViewers(msg.viewers);
          chatListEl.querySelectorAll(".chat-msg").forEach((el) => el.remove());
          fsChatListEl.querySelectorAll(".chat-msg").forEach((el) => el.remove());
          if (chatEmptyEl) chatEmptyEl.style.display = msg.messages.length ? "none" : "block";
          if (fsChatEmptyEl) fsChatEmptyEl.style.display = msg.messages.length ? "none" : "block";
          for (const m of msg.messages) appendChat(m, false);
          applyPlayback(
            msg.playback.playing,
            msg.playback.currentTime,
            msg.playback.actor,
            msg.playback.playing
              ? "Tersinkronisasi | Diputar oleh " + msg.playback.actor
              : "Tersinkronisasi | Dijeda pada " + fmtTime(msg.playback.currentTime),
          );
        } else if (msg.type === "presence") {
          renderViewers(msg.viewers);
        } else if (msg.type === "chat") {
          appendChat(msg.message);
        } else if (msg.type === "sync") {
          if (msg.senderId === myClientId) {
            statusEl.textContent = msg.playing
              ? "Diputar oleh Anda (" + fmtTime(msg.time) + ")"
              : "Dijeda oleh Anda pada " + fmtTime(msg.time);
            return;
          }
          const label = msg.action === "pause"
            ? "Dijeda oleh " + msg.actor + " pada " + fmtTime(msg.time)
            : msg.action === "seek"
            ? msg.actor + " melompat ke " + fmtTime(msg.time)
            : "Diputar oleh " + msg.actor + " (" + fmtTime(msg.time) + ")";
          applyPlayback(msg.playing, msg.time, msg.actor, label);
        } else if (msg.type === "state") {
          if (Math.abs(video.currentTime - msg.currentTime) > 1.5 || video.paused === msg.playing) {
            applyPlayback(msg.playing, msg.currentTime, msg.actor);
          }
        } else if (msg.type === "room_closed") {
          roomClosed = true;
          video.pause();
          statusEl.textContent = "Room telah ditutup oleh pembuat room.";
          location.href = "/";
        }
      });

      ws.addEventListener("close", () => {
        if (roomClosed) return;
        statusEl.textContent = "Koneksi terputus, menyambung ulang...";
        setTimeout(connect, 2000);
      });
    }

    setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN && !isApplyingRemote && !video.seeking) {
        ws.send(JSON.stringify({ type: "heartbeat" }));
      }
    }, 5000);

    connect();
  </script>
</body>
</html>`;
}
