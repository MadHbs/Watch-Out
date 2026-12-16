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
  <meta name="theme-color" content="#09090D" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="apple-touch-icon" sizes="192x192" href="/apple-touch-icon.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Manrope:wght@500;600;700&display=swap" />
  <title>${escHtml(title)}</title>`;
}

const SW_REGISTER_SCRIPT = `
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
`;

const APP_LOADER_HTML = `
  <div id="app-loader" class="app-loader" aria-live="polite" aria-label="Memuat Watch-Out">
    <div class="loader-aura" aria-hidden="true"></div>
    <div class="loader-stage">
      <div class="loader-lens liquid-glass">
        <img src="/logo.png" alt="" width="62" height="42" fetchpriority="high" />
        <span class="loader-sheen" aria-hidden="true"></span>
      </div>
      <div class="loader-meta">
        <span class="loader-brand">Watch-Out</span>
        <span id="loader-text" class="loader-sub">Menyiapkan ruang nonton...</span>
      </div>
      <div class="loader-track" aria-hidden="true"><span class="loader-bar"></span></div>
    </div>
  </div>
`;

const APP_LOADER_SCRIPT = `
  (function () {
    const loader = document.getElementById("app-loader");
    const loaderText = document.getElementById("loader-text");
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let hidden = false;

    function hideLoader(immediate) {
      if (!loader || hidden) return;
      hidden = true;
      const elapsed = performance.now() - t0;
      const wait = immediate || reduced ? 0 : Math.max(0, 480 - elapsed);
      setTimeout(() => {
        loader.classList.add("is-hidden");
        setTimeout(() => { loader.style.display = "none"; }, reduced ? 0 : 460);
      }, wait);
    }

    window.__woShowLoader = function (msg) {
      if (!loader) return;
      hidden = false;
      if (loaderText && msg) loaderText.textContent = msg;
      loader.style.display = "grid";
      void loader.offsetWidth;
      loader.classList.remove("is-hidden");
    };

    if (document.readyState === "complete") {
      hideLoader(false);
    } else {
      window.addEventListener("load", () => hideLoader(false), { once: true });
      setTimeout(() => hideLoader(false), 1200);
    }
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) hideLoader(true);
    });
  })();
`;

const BASE_CSS = `
  :root {
    --bg: #050507;
    --surface-low: #0D0D12;
    --surface: #13131A;
    --surface-high: #1B1B24;
    --surface-btn: #23232D;
    --border: rgba(255, 255, 255, 0.09);
    --border-strong: rgba(255, 255, 255, 0.22);
    --text: #F4F4F6;
    --muted: #B4B6C2;
    --primary: #D91632;
    --primary-hover: #B91029;
    --primary-container: #5C0A18;
    --tertiary: #4ADE80;
    --rose: #FCA5A5;
    --ease: cubic-bezier(0.22, 1, 0.36, 1);
    --spring: cubic-bezier(0.34, 1.4, 0.64, 1);
  }
  *, *::before, *::after { box-sizing: border-box; }
  html {
    background: var(--bg);
    color: var(--text);
    font-family: "Manrope", "SF Pro Display", system-ui, sans-serif;
    -webkit-text-size-adjust: 100%;
    scroll-behavior: smooth;
  }
  body {
    margin: 0;
    min-height: 100dvh;
    background:
      radial-gradient(ellipse 95% 420px at 50% -40px, rgba(164, 16, 40, 0.48) 0%, rgba(74, 8, 22, 0.24) 44%, rgba(5, 5, 7, 0) 78%),
      var(--bg);
    color: var(--text);
    line-height: 1.5;
    font-size: 16px;
    overflow-x: clip;
    padding-bottom: max(28px, env(safe-area-inset-bottom));
  }
  a[href], button:not(:disabled), [role="button"], label[for] { cursor: pointer; }
  button:disabled { cursor: not-allowed; opacity: 0.6; }
  :focus-visible { outline: 2px solid #FFFFFF; outline-offset: 2px; }
  .mono { font-family: "JetBrains Mono", ui-monospace, monospace; }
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
  .liquid-glass {
    background: linear-gradient(155deg, rgba(38, 24, 30, 0.68) 0%, rgba(15, 15, 20, 0.82) 100%);
    backdrop-filter: blur(24px) saturate(165%);
    -webkit-backdrop-filter: blur(24px) saturate(165%);
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.22),
      0 20px 50px rgba(0, 0, 0, 0.56);
  }
  @keyframes loaderAura {
    0% { opacity: 0.45; transform: translate(-50%, -50%) scale(0.84); }
    50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.06); }
    100% { opacity: 0.45; transform: translate(-50%, -50%) scale(0.84); }
  }
  @keyframes loaderSheen {
    0% { transform: translateX(-140%) skewX(-20deg); }
    100% { transform: translateX(220%) skewX(-20deg); }
  }
  @keyframes loaderFlow {
    0% { transform: translateX(-60%) scaleX(0.45); }
    50% { transform: translateX(35%) scaleX(0.85); }
    100% { transform: translateX(130%) scaleX(0.45); }
  }
  @keyframes loaderSettle {
    from { opacity: 0; transform: translateY(14px) scale(0.92); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .app-loader {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: grid;
    place-items: center;
    background: rgba(5, 5, 8, 0.92);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
    transition: opacity 420ms var(--ease), transform 520ms var(--ease), visibility 420ms var(--ease);
  }
  .app-loader.is-hidden {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transform: scale(1.045);
  }
  .loader-aura {
    position: absolute;
    top: 46%;
    left: 50%;
    width: 280px;
    height: 280px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(217, 22, 50, 0.36) 0%, rgba(92, 10, 24, 0.14) 50%, rgba(5, 5, 8, 0) 74%);
    filter: blur(14px);
    pointer-events: none;
    animation: loaderAura 2.6s var(--ease) infinite;
  }
  .loader-stage {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 14px;
    animation: loaderSettle 520ms var(--spring) both;
  }
  .loader-lens {
    position: relative;
    overflow: hidden;
    width: 84px;
    height: 84px;
    border-radius: 24px;
    display: grid;
    place-items: center;
    background: linear-gradient(155deg, rgba(255, 255, 255, 0.16) 0%, rgba(28, 18, 22, 0.72) 100%);
  }
  .loader-lens img {
    width: 62px;
    height: 42px;
    object-fit: contain;
    filter: drop-shadow(0 6px 16px rgba(0, 0, 0, 0.5));
  }
  .loader-sheen {
    position: absolute;
    inset: 0;
    width: 55%;
    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.32) 50%, transparent 100%);
    animation: loaderSheen 1.5s var(--ease) infinite;
  }
  .loader-meta { display: grid; justify-items: center; gap: 2px; text-align: center; }
  .loader-brand { font-size: 17px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #FFFFFF; }
  .loader-sub { font-size: 13px; color: var(--muted); }
  .loader-track {
    position: relative;
    overflow: hidden;
    width: 140px;
    height: 3px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
  }
  .loader-bar {
    position: absolute;
    inset: 0;
    width: 60%;
    border-radius: 999px;
    background: linear-gradient(90deg, #FB7185 0%, #D91632 55%, #881337 100%);
    animation: loaderFlow 1.25s var(--ease) infinite;
  }
  .app-header {
    position: sticky;
    top: 0;
    z-index: 20;
    padding-top: env(safe-area-inset-top);
    background: rgba(5, 5, 7, 0.52);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }
  .header-inner {
    max-width: 1240px;
    margin: 0 auto;
    padding: 10px max(16px, env(safe-area-inset-right)) 10px max(16px, env(safe-area-inset-left));
    min-height: 58px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: var(--text);
    font-weight: 700;
    font-size: clamp(14px, 3.8vw, 16px);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    min-height: 44px;
  }
  .brand-mark {
    width: 44px;
    height: 30px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: transform 240ms var(--spring);
  }
  .brand-mark img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.5));
    display: block;
  }
  .brand:hover .brand-mark { transform: scale(1.07); }
  .header-capsule {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
  }
  .avatar-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: linear-gradient(135deg, #F4243D 0%, #881337 100%);
    color: #FFFFFF;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.03em;
  }
  .wrap {
    max-width: 1240px;
    margin: 0 auto;
    padding: 18px max(16px, env(safe-area-inset-right)) 24px max(16px, env(safe-area-inset-left));
  }
  h1, h2 { text-wrap: balance; margin: 0; }
  p { text-wrap: pretty; }
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes stageIn {
    from { opacity: 0; transform: translateY(14px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes msgIn {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 22px;
    padding: 18px;
    min-width: 0;
    max-width: 100%;
    overflow-x: clip;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    min-width: 44px;
    padding: 10px 18px;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: var(--surface-btn);
    color: var(--text);
    font-family: inherit;
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    transition: background-color 220ms var(--ease), border-color 220ms var(--ease), transform 220ms var(--spring);
  }
  .btn:hover:not(:disabled) { background: #2E2E3A; border-color: rgba(255, 255, 255, 0.36); }
  .btn:active:not(:disabled) { transform: scale(0.97); }
  .btn-primary {
    background: linear-gradient(135deg, #F4243D 0%, var(--primary) 65%, var(--primary-hover) 100%);
    border-color: rgba(255, 255, 255, 0.16);
    color: #FFFFFF;
    box-shadow: 0 8px 24px rgba(217, 22, 50, 0.32);
  }
  .btn-primary:hover:not(:disabled) {
    background: linear-gradient(135deg, #E11D48 0%, var(--primary-hover) 100%);
    border-color: rgba(255, 255, 255, 0.28);
  }
  .btn-icon {
    width: 44px;
    padding: 0;
    border-radius: 999px;
  }
  .btn-danger {
    background: rgba(217, 22, 50, 0.16);
    border-color: #BE123C;
    color: #FECDD3;
  }
  .btn-danger:hover:not(:disabled) {
    background: rgba(217, 22, 50, 0.3);
    border-color: #FB7185;
  }
  .input {
    width: 100%;
    min-height: 46px;
    padding: 10px 14px;
    border-radius: 14px;
    border: 1px solid var(--border-strong);
    background: rgba(11, 11, 16, 0.85);
    color: var(--text);
    font-family: inherit;
    font-size: 16px;
    transition: border-color 220ms var(--ease), box-shadow 220ms var(--ease);
  }
  .input::placeholder { color: #8E94A4; }
  .input:hover { border-color: rgba(255, 255, 255, 0.34); }
  .input:focus { border-color: #FB7185; box-shadow: 0 0 0 3px rgba(217, 22, 50, 0.2); outline: none; }
  .muted { color: var(--muted); font-size: 14px; }
  .label { display: block; font-size: 14px; font-weight: 600; margin-bottom: 6px; color: var(--text); }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.03em;
    background: var(--surface-high);
    border: 1px solid var(--border);
    color: var(--text);
  }
  .tag-crimson {
    background: rgba(217, 22, 50, 0.2);
    border-color: rgba(244, 63, 94, 0.48);
    color: #FECDD3;
  }
  .tag-mint {
    background: rgba(6, 78, 59, 0.5);
    border-color: rgba(74, 222, 128, 0.45);
    color: var(--tertiary);
  }
  .error-box {
    color: #FECACA;
    background: rgba(153, 27, 27, 0.3);
    border: 1px solid rgba(248, 113, 113, 0.52);
    border-radius: 12px;
    padding: 10px 12px;
    font-size: 14px;
  }
  @media (min-width: 760px) {
    .wrap { padding: 26px max(24px, env(safe-area-inset-right)) 24px max(24px, env(safe-area-inset-left)); }
    .card { padding: 22px; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      transition-duration: 0.01ms !important;
      animation-duration: 0.01ms !important;
    }
  }
`;

const MODAL_CSS = `
  body.modal-lock { overflow: hidden; }
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(5, 5, 9, 0.86);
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
  .modal-backdrop.is-open { opacity: 1; visibility: visible; pointer-events: auto; }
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
    border-radius: 18px;
    padding: 16px;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);
    transform: translateY(16px) scale(0.98);
    opacity: 0;
    transition: transform 320ms var(--ease), opacity 280ms var(--ease);
  }
  .modal-card > :not(.drive-grid) { flex-shrink: 0; }
  .modal-backdrop.is-open .modal-card { transform: translateY(0) scale(1); opacity: 1; }
  .drive-grid {
    flex: 1 1 0%;
    min-height: 180px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-rows: max-content;
    align-content: start;
    gap: 10px;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding: 4px 2px;
  }
  @media (min-width: 680px) {
    .drive-grid { grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 12px; }
  }
  @keyframes skelSweep {
    from { transform: translateX(-100%); }
    to { transform: translateX(100%); }
  }
  .drive-skeleton {
    position: relative;
    overflow: hidden;
    min-height: 132px;
    aspect-ratio: 16 / 11;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--surface-low);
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
    background: var(--surface-low);
    color: var(--text);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    animation: stageIn 320ms var(--ease) both;
    transition: transform 240ms var(--ease), border-color 240ms var(--ease);
  }
  .drive-item:hover { border-color: var(--primary); transform: translateY(-2px); }
  .drive-item:active { transform: scale(0.98); }
  .drive-thumb {
    position: relative;
    width: 100%;
    min-height: 100px;
    flex-shrink: 0;
    aspect-ratio: 16 / 9;
    background: var(--surface-high);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
    font-size: 12px;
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
    right: 6px;
    bottom: 6px;
    background: rgba(9, 9, 13, 0.88);
    color: #FFFFFF;
    padding: 2px 6px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
  }
  .drive-info { padding: 10px; min-width: 0; }
  .drive-title {
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const DRIVE_MODAL_HTML = `
  <div id="drive-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="drive-modal-title">
    <div class="modal-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
        <div>
          <h2 id="drive-modal-title" style="font-size:19px;">Katalog Film Drive</h2>
          <div id="drive-status" class="muted" style="font-size:13px;" aria-live="polite"></div>
        </div>
        <button id="close-modal-btn" class="btn" type="button">Tutup</button>
      </div>
      <form id="drive-search-form" style="display:flex; gap:8px; flex-wrap:wrap;">
        <label class="sr-only" for="drive-search-input">Cari judul film</label>
        <input id="drive-search-input" class="input" type="search" enterkeyhint="search" placeholder="Cari judul film di Drive..." style="flex:1 1 200px;" />
        <button class="btn btn-primary" type="submit">Cari</button>
      </form>
      <div id="drive-grid" class="drive-grid"></div>
      <button id="drive-more-btn" class="btn" type="button" style="display:none; align-self:center;">Muat Lebih Banyak</button>
    </div>
  </div>
`;

function headerShell(rightHtml = ""): string {
  return `
  <header class="app-header">
    <div class="header-inner">
      <a class="brand" href="/">
        <span class="brand-mark" aria-hidden="true">
          <img src="/logo.png" alt="" width="44" height="30" />
        </span>
        <span>Watch-Out</span>
      </a>
      ${rightHtml ? `<div class="header-capsule">${rightHtml}</div>` : ""}
    </div>
  </header>`;
}

export function renderHomePage(opts: {
  configured: boolean;
  appUser: string | null;
  googleUser: { name: string } | null;
}): string {
  const initials = opts.appUser ? opts.appUser.slice(0, 2).toUpperCase() : "";
  const headerRight = opts.appUser
    ? `<button id="header-search-btn" class="btn btn-icon" type="button" aria-label="Cari film di Google Drive">
         <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
           <circle cx="7" cy="7" r="4.5" />
           <path d="M10.5 10.5L14 14" />
         </svg>
       </button>
       <button id="install-app-btn" class="btn" type="button" style="display:none;">Pasang</button>
       <span class="avatar-badge" title="${escHtml(opts.appUser)}">${escHtml(initials)}</span>
       <form method="POST" action="/auth/logout" style="margin:0;">
         <button class="btn" type="submit" style="min-height:44px; padding:8px 14px; font-size:13px;">Keluar</button>
       </form>`
    : `<button id="install-app-btn" class="btn" type="button" style="display:none; min-height:44px;">Pasang</button>`;

  const content = !opts.configured
    ? `
      <section class="card spotlight-card" style="max-width: 580px; margin: 28px auto 0;">
        <span class="tag tag-crimson">Konfigurasi Diperlukan</span>
        <h1 style="margin-top: 12px; font-size: clamp(24px, 4vw, 32px);">Lengkapi Pengaturan Server</h1>
        <p class="muted" style="margin: 10px 0 0;">
          Setel <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>, dan <code>APP_USERS</code> di environment server, lalu jalankan ulang.
        </p>
      </section>`
    : !opts.appUser
    ? `
      <section class="login-shell">
        <div class="login-hero">
          <div class="login-logo-aura" aria-hidden="true"></div>
          <div class="login-logo-badge">
            <img src="/logo.png" alt="Logo Watch-Out" width="98" height="66" fetchpriority="high" />
          </div>
          <h1 class="login-title">Masuk ke Watch-Out</h1>
          <p class="muted login-sub">Nonton film Google Drive bersama teman dengan sinkronisasi privat dan chat realtime.</p>
        </div>

        <div class="login-glass-card liquid-glass">
          <form id="login-form" style="display:grid; gap:14px;">
            <div>
              <label class="label" for="username">Username</label>
              <input id="username" class="input" type="text" required autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" placeholder="Masukkan username" />
            </div>
            <div>
              <label class="label" for="password">Password</label>
              <div class="pass-wrap">
                <input id="password" class="input" type="password" required autocomplete="current-password" enterkeyhint="done" placeholder="Masukkan password" style="padding-right: 78px;" />
                <button id="toggle-pass" class="pass-toggle" type="button" aria-label="Tampilkan password" aria-pressed="false">Lihat</button>
              </div>
            </div>
            <div id="login-err" class="error-box" role="alert" style="display:none;"></div>
            <button id="login-btn" class="btn btn-primary" type="submit" style="width:100%; min-height:48px; margin-top:4px;">Masuk</button>
          </form>
        </div>
      </section>
      <script>
        const loginForm = document.getElementById("login-form");
        const loginErr = document.getElementById("login-err");
        const loginBtn = document.getElementById("login-btn");
        const passInput = document.getElementById("password");
        const togglePass = document.getElementById("toggle-pass");
        togglePass.addEventListener("click", () => {
          const nextShow = passInput.type === "password";
          passInput.type = nextShow ? "text" : "password";
          togglePass.textContent = nextShow ? "Tutup" : "Lihat";
          togglePass.setAttribute("aria-pressed", String(nextShow));
        });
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
                password: passInput.value,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Login gagal.");
            if (window.__woShowLoader) window.__woShowLoader("Membuka beranda...");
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
      <div class="dash-stack">
        <div class="wallet-hero">
          <section id="spotlight" class="spotlight-card">
            <img id="spotlight-bg" class="spotlight-bg" width="1280" height="720" referrerpolicy="no-referrer" alt="" />
            <div class="spotlight-scrim" aria-hidden="true"></div>
            <div class="spotlight-body">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                <span class="tag ${opts.googleUser ? "tag-mint" : "tag-crimson"} mono">
                  ${opts.googleUser ? `DRIVE: ${escHtml(opts.googleUser.name.toUpperCase())}` : "DRIVE BELUM TERHUBUNG"}
                </span>
                <span id="spotlight-meta" class="tag mono" style="display:none;"></span>
              </div>
              <h1 id="spotlight-title" style="margin-top: 14px; font-size: clamp(23px, 4.2vw, 32px);">
                Siap Nonton Bareng?
              </h1>
              <p id="spotlight-desc" class="muted" style="margin: 6px 0 0; max-width: 54ch; color:#E4E4EA;">
                Pilih film dari Google Drive Anda, lalu bagikan link privatnya ke teman.
              </p>
            </div>
          </section>

          <div class="quick-dock liquid-glass" role="toolbar" aria-label="Aksi cepat Watch-Out">
            <button id="pick-drive-btn" class="quick-action" type="button">
              <span class="quick-circle is-primary" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M4 2.5v11l9-5.5-9-5.5z" />
                </svg>
              </span>
              <span>Pilih Film</span>
            </button>
            <button id="focus-link-btn" class="quick-action" type="button">
              <span class="quick-circle" aria-hidden="true">
                <svg width="19" height="19" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7">
                  <path d="M6.5 9.5l3-3M5 11a3 3 0 010-4.2l1.6-1.6a3 3 0 014.2 4.2M11 5a3 3 0 010 4.2L9.4 10.8a3 3 0 01-4.2-4.2" />
                </svg>
              </span>
              <span>Link Drive</span>
            </button>
            <button id="focus-rooms-btn" class="quick-action" type="button">
              <span class="quick-circle" aria-hidden="true">
                <svg width="19" height="19" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7">
                  <rect x="2" y="3" width="12" height="8.5" rx="2" />
                  <path d="M5.5 14h5" />
                </svg>
              </span>
              <span>Room Aktif</span>
            </button>
            <button id="quick-refresh-btn" class="quick-action" type="button">
              <span class="quick-circle" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7">
                  <path d="M13.5 8a5.5 5.5 0 11-1.4-3.7M13.5 2.5v3h-3" />
                </svg>
              </span>
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <section id="rooms-section" class="card rooms-panel" style="animation: stageIn 460ms var(--ease) 70ms backwards;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
            <div>
              <h2 style="font-size:18px;">Room Sedang Berjalan</h2>
              <p id="rooms-status" class="muted" style="margin:2px 0 0; font-size:13px;" aria-live="polite">Memuat room aktif...</p>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <span id="rooms-count" class="tag mono">0 AKTIF</span>
              <button id="refresh-rooms-btn" class="btn" type="button" style="min-height:44px;">Segarkan</button>
            </div>
          </div>
          <div id="rooms-list" class="rooms-list"></div>
        </section>

        <section class="card" style="animation: stageIn 480ms var(--ease) 110ms backwards;">
          <form id="create-form" style="display:grid; grid-template-columns: minmax(0, 1fr); gap:12px; min-width:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <label class="label" for="drive-input" style="margin:0;">Link atau ID File Google Drive</label>
              <span class="muted mono" style="font-size:12px;">ROOM PRIVAT</span>
            </div>
            <div id="selected-preview" class="selected-preview">
              <img id="selected-thumb" width="92" height="52" referrerpolicy="no-referrer" alt="Preview poster film terpilih" />
              <div style="min-width:0; flex:1;">
                <div id="selected-name" style="font-weight:600; font-size:15px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>
                <div id="selected-meta" class="muted mono" style="font-size:12px;"></div>
              </div>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap; min-width:0;">
              <input
                id="drive-input"
                class="input"
                type="text"
                required
                enterkeyhint="go"
                placeholder="https://drive.google.com/file/d/.../view"
                style="flex: 1 1 220px; min-width: 0;"
              />
              <button id="submit-btn" class="btn btn-primary" type="submit" style="flex: 0 1 auto;">Buat Room Privat</button>
            </div>
            <div id="err" class="error-box" role="alert" style="display:none;"></div>
          </form>
        </section>
      </div>

      <nav class="mobile-nav liquid-glass" aria-label="Navigasi cepat">
        <a class="mobile-nav-item is-active" href="#top" id="mnav-home">
          <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 1.5L1.5 7v7.5h4.5V10h4v4.5h4.5V7L8 1.5z" />
          </svg>
          <span>Beranda</span>
        </a>
        <button class="mobile-nav-item" type="button" id="mnav-pick">
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </svg>
          <span>Pilih Film</span>
        </button>
        <button class="mobile-nav-item" type="button" id="mnav-link">
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <path d="M6.5 9.5l3-3M5 11a3 3 0 010-4.2l1.6-1.6a3 3 0 014.2 4.2M11 5a3 3 0 010 4.2L9.4 10.8a3 3 0 01-4.2-4.2" />
          </svg>
          <span>Link Drive</span>
        </button>
      </nav>

      ${DRIVE_MODAL_HTML}

      <script>
        const HAS_GOOGLE = ${Boolean(opts.googleUser)};
        const form = document.getElementById("create-form");
        const input = document.getElementById("drive-input");
        const errEl = document.getElementById("err");
        const btn = document.getElementById("submit-btn");
        const pickBtn = document.getElementById("pick-drive-btn");
        const headerSearchBtn = document.getElementById("header-search-btn");
        const focusLinkBtn = document.getElementById("focus-link-btn");
        const mnavPick = document.getElementById("mnav-pick");
        const mnavLink = document.getElementById("mnav-link");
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
        const spotTitle = document.getElementById("spotlight-title");
        const spotDesc = document.getElementById("spotlight-desc");
        const spotMeta = document.getElementById("spotlight-meta");
        const spotBg = document.getElementById("spotlight-bg");
        const roomsListEl = document.getElementById("rooms-list");
        const roomsStatusEl = document.getElementById("rooms-status");
        const roomsCountEl = document.getElementById("rooms-count");
        const refreshRoomsBtn = document.getElementById("refresh-rooms-btn");
        const focusRoomsBtn = document.getElementById("focus-rooms-btn");
        const quickRefreshBtn = document.getElementById("quick-refresh-btn");
        const roomsSection = document.getElementById("rooms-section");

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
          const metaStr = [fmtDuration(v.videoMediaMetadata?.durationMillis), fmtBytes(v.size)].filter(Boolean).join(" | ") || v.mimeType;
          input.value = v.id;
          selName.textContent = v.name;
          selMeta.textContent = metaStr;
          spotTitle.textContent = v.name;
          spotDesc.textContent = "Film siap dibuatkan room privat. Klik Buat Room Privat lalu bagikan link undangannya.";
          spotMeta.textContent = metaStr;
          spotMeta.style.display = "inline-flex";
          if (v.thumbnailLink) {
            selThumb.src = v.thumbnailLink;
            selThumb.style.display = "block";
            spotBg.src = v.thumbnailLink;
            spotBg.style.display = "block";
            spotBg.style.opacity = "0.42";
          } else {
            selThumb.style.display = "none";
            spotBg.style.display = "none";
            spotBg.style.opacity = "0";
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
            badge.className = "drive-dur mono";
            badge.textContent = dur;
            thumb.appendChild(badge);
          }

          const info = document.createElement("div");
          info.className = "drive-info";
          const title = document.createElement("div");
          title.className = "drive-title";
          title.textContent = v.name;
          const meta = document.createElement("div");
          meta.className = "muted mono";
          meta.style.fontSize = "11px";
          meta.textContent = fmtBytes(v.size) || "VIDEO";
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
          driveStatus.textContent = "Memuat video dari Google Drive...";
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
              ? driveGrid.children.length + " film tersedia"
              : "Tidak ada video yang cocok di Google Drive Anda.";
          } catch (err) {
            if (!append) driveGrid.textContent = "";
            driveStatus.textContent = "Gagal memuat daftar film: " + err.message;
          }
        }

        function openDrivePicker() {
          if (!HAS_GOOGLE) {
            if (window.__woShowLoader) window.__woShowLoader("Menghubungkan Google Drive...");
            location.href = "/auth/google?next=picker";
            return;
          }
          document.body.classList.add("modal-lock");
          modal.classList.add("is-open");
          closeModalBtn.focus();
          if (!driveGrid.children.length) loadDriveVideos(false);
        }

        function focusLinkInput() {
          input.scrollIntoView({ behavior: "smooth", block: "center" });
          input.focus();
        }

        pickBtn.addEventListener("click", openDrivePicker);
        if (headerSearchBtn) headerSearchBtn.addEventListener("click", openDrivePicker);
        if (mnavPick) mnavPick.addEventListener("click", openDrivePicker);
        focusLinkBtn.addEventListener("click", focusLinkInput);
        if (focusRoomsBtn && roomsSection) {
          focusRoomsBtn.addEventListener("click", () => roomsSection.scrollIntoView({ behavior: "smooth", block: "start" }));
        }
        if (quickRefreshBtn) quickRefreshBtn.addEventListener("click", () => loadActiveRooms());
        if (mnavLink) mnavLink.addEventListener("click", focusLinkInput);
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

        async function loadActiveRooms() {
          try {
            const res = await fetch("/api/rooms");
            if (!res.ok) throw new Error("Gagal memuat daftar room.");
            const data = await res.json();
            const rooms = Array.isArray(data.rooms) ? data.rooms : [];
            roomsCountEl.textContent = rooms.length + " AKTIF";
            roomsListEl.textContent = "";
            if (!rooms.length) {
              roomsStatusEl.textContent = "Belum ada room yang sedang berjalan. Pilih film di atas untuk membuat room baru.";
              return;
            }
            roomsStatusEl.textContent = "Pilih room aktif untuk langsung menonton bersama:";
            for (const r of rooms) {
              const row = document.createElement("div");
              row.className = "room-card";
              const info = document.createElement("div");
              info.style.cssText = "min-width:0; flex:1 1 180px;";
              const top = document.createElement("div");
              top.style.cssText = "display:flex; align-items:center; gap:8px; flex-wrap:wrap;";
              const badge = document.createElement("span");
              badge.className = r.playing ? "tag tag-crimson mono" : "tag mono";
              badge.textContent = r.playing ? "LIVE" : "JEDA";
              const meta = document.createElement("span");
              meta.className = "muted mono";
              meta.style.fontSize = "12px";
              meta.textContent = "Host: " + r.creatorName + " | " + r.viewerCount + " penonton";
              top.append(badge, meta);
              const title = document.createElement("div");
              title.style.cssText = "font-weight:700; font-size:15px; margin-top:6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;";
              title.textContent = r.fileName;
              info.append(top, title);

              const join = document.createElement("a");
              join.className = "btn btn-primary";
              join.href = r.roomUrl;
              join.textContent = "Gabung";
              join.addEventListener("click", () => {
                if (window.__woShowLoader) window.__woShowLoader("Masuk ke room...");
              });
              row.append(info, join);
              roomsListEl.appendChild(row);
            }
          } catch (err) {
            roomsStatusEl.textContent = err.message;
          }
        }

        refreshRoomsBtn.addEventListener("click", loadActiveRooms);
        loadActiveRooms();
        setInterval(loadActiveRooms, 5000);

        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          errEl.style.display = "none";
          btn.disabled = true;
          btn.textContent = "Memeriksa Drive...";
          try {
            const res = await fetch("/api/rooms", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ driveInput: input.value }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Gagal membuat room.");
            if (window.__woShowLoader) window.__woShowLoader("Menyiapkan room privat...");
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
    .login-shell {
      max-width: 430px;
      margin: clamp(18px, 6vh, 52px) auto 0;
      display: grid;
      gap: 20px;
      animation: stageIn 500ms var(--ease) both;
    }
    .login-hero {
      position: relative;
      display: grid;
      justify-items: center;
      text-align: center;
      gap: 8px;
    }
    .login-logo-aura {
      position: absolute;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      width: 140px;
      height: 140px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(217, 22, 50, 0.34) 0%, rgba(217, 22, 50, 0) 72%);
      filter: blur(12px);
      pointer-events: none;
    }
    .login-logo-badge {
      position: relative;
      width: 98px;
      height: 66px;
      display: grid;
      place-items: center;
    }
    .login-logo-badge img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      filter: drop-shadow(0 12px 28px rgba(0, 0, 0, 0.58));
      display: block;
    }
    .login-title {
      margin-top: 6px;
      font-size: clamp(26px, 5vw, 34px);
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .login-sub { margin: 0; max-width: 34ch; font-size: 14px; }
    .login-glass-card {
      border-radius: 24px;
      padding: 22px;
    }
    .pass-wrap { position: relative; display: flex; align-items: center; }
    .pass-toggle {
      position: absolute;
      right: 2px;
      min-height: 44px;
      min-width: 56px;
      padding: 0 12px;
      border: 0;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.08);
      color: var(--text);
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
    }
    .pass-toggle:hover { background: rgba(255, 255, 255, 0.16); }
    .dash-stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; max-width: 920px; margin: 0 auto; min-width: 0; }
    .wallet-hero {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      min-width: 0;
      animation: stageIn 440ms var(--ease) both;
    }
    .spotlight-card {
      position: relative;
      overflow: hidden;
      border-radius: 24px 24px 0 0;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-bottom: 0;
      background: linear-gradient(145deg, #6B0E20 0%, #3C0915 48%, #1A080E 100%);
      padding: 22px 22px 26px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
    }
    .spotlight-bg {
      display: none;
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0;
      transition: opacity 360ms var(--ease);
      pointer-events: none;
    }
    .spotlight-scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(18, 6, 10, 0.2) 0%, rgba(15, 7, 11, 0.78) 92%);
      pointer-events: none;
    }
    .spotlight-body { position: relative; z-index: 1; }
    .quick-dock {
      position: relative;
      z-index: 2;
      margin-top: -12px;
      border-radius: 22px;
      padding: 16px 12px;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
    }
    .quick-action {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      gap: 8px;
      min-height: 44px;
      padding: 4px 2px;
      border: 0;
      background: transparent;
      color: var(--text);
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
    }
    .quick-circle {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #FFFFFF;
      transition: transform 220ms var(--spring), background-color 220ms var(--ease), border-color 220ms var(--ease);
    }
    .quick-circle.is-primary {
      background: linear-gradient(145deg, #FF2E4D 0%, var(--primary) 75%);
      border-color: rgba(255, 255, 255, 0.24);
      box-shadow: 0 8px 22px rgba(217, 22, 50, 0.48);
    }
    .quick-action:hover .quick-circle { transform: translateY(-2px); border-color: rgba(255, 255, 255, 0.34); }
    .quick-action:active .quick-circle { transform: scale(0.94); }
    .rooms-panel { border-radius: 24px; }
    .rooms-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; min-width: 0; }
    .room-card {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding: 13px 14px;
      border-radius: 16px;
      background: var(--surface-low);
      border: 1px solid var(--border);
      transition: border-color 220ms var(--ease);
    }
    .room-card:hover { border-color: rgba(255, 255, 255, 0.18); }
    ${MODAL_CSS}
    .selected-preview {
      display: none;
      align-items: center;
      gap: 12px;
      min-width: 0;
      width: 100%;
      max-width: 100%;
      overflow: hidden;
      padding: 10px;
      border-radius: 14px;
      border: 1px solid rgba(217, 22, 50, 0.55);
      background: rgba(217, 22, 50, 0.14);
      animation: stageIn 280ms var(--ease) both;
    }
    .selected-preview img {
      width: clamp(72px, 22vw, 92px);
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-radius: 8px;
      background: var(--surface-high);
      flex-shrink: 0;
    }
    .mobile-nav {
      position: fixed;
      left: 14px;
      right: 14px;
      bottom: max(12px, env(safe-area-inset-bottom));
      z-index: 30;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      padding: 6px 8px;
      border-radius: 999px;
    }
    .mobile-nav-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      min-height: 44px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--muted);
      text-decoration: none;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
    }
    .mobile-nav-item.is-active { color: #FFFFFF; background: rgba(217, 22, 50, 0.22); }
    ${opts.appUser ? `@media (max-width: 759px) { body { padding-bottom: calc(96px + env(safe-area-inset-bottom)); } }` : ""}
    @media (min-width: 760px) {
      .spotlight-card { padding: 28px 28px 34px; }
      .quick-dock { padding: 18px 28px; }
      .mobile-nav { display: none; }
    }
  `;

  return `<!doctype html>
<html lang="id">
<head>
  ${pwaHead("Watch-Out | Nonton Bareng Google Drive")}
  <style>${BASE_CSS}${homeCss}</style>
</head>
<body id="top">
  ${APP_LOADER_HTML}
  ${headerShell(headerRight)}
  <main class="wrap">${content}</main>
  <script>
    ${SW_REGISTER_SCRIPT}
    ${APP_LOADER_SCRIPT}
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
    <section class="card" style="max-width:520px; margin:40px auto 0; text-align:center; animation: stageIn 400ms var(--ease) both;">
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
  fileId: string;
  fileName: string;
  inviteKey: string | null;
  inviteUrl: string | null;
  isCreator: boolean;
  hasGoogle?: boolean;
  defaultName?: string | null;
  streamUrl?: string | null;
  useVideoProxy?: boolean;
}): string {
  const cfg = safeJson({
    roomId: opts.roomId,
    fileId: opts.fileId,
    inviteKey: opts.inviteKey,
    inviteUrl: opts.inviteUrl,
    isCreator: opts.isCreator,
    hasGoogle: Boolean(opts.hasGoogle),
    defaultName: opts.defaultName ?? null,
    useVideoProxy: Boolean(opts.useVideoProxy),
    streamUrl: opts.streamUrl ?? null,
  });

  const localSrc = `/api/rooms/${encodeURIComponent(opts.roomId)}/video` +
    (opts.inviteKey ? `?key=${encodeURIComponent(opts.inviteKey)}` : "");
  const videoSrc = opts.streamUrl || localSrc;

  const headerRight = `
    ${opts.inviteUrl ? `<button id="copy-btn" class="btn btn-primary" type="button">Salin Link</button>` : ""}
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
    .room-main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0; animation: fadeIn 360ms var(--ease); }
    body.fs-lock .room-main { animation: none; }
    .room-rail {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 14px;
      min-width: 0;
      animation: stageIn 460ms var(--ease) 70ms backwards;
    }
    .rail-tabs {
      display: flex;
      gap: 16px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 4px;
    }
    .rail-tab {
      min-height: 44px;
      padding: 8px 4px;
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: var(--muted);
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      transition: color 200ms var(--ease), border-color 200ms var(--ease);
    }
    .rail-tab[aria-selected="true"] {
      color: var(--text);
      border-bottom-color: var(--primary);
    }
    @media (max-width: 1079px) {
      .rail-panel[hidden] { display: none; }
    }
    @media (min-width: 1080px) {
      .room-layout { grid-template-columns: minmax(0, 1fr) 360px; }
      .rail-tabs { display: none; }
      .rail-panel[hidden] { display: block; }
    }
    .player-shell {
      position: relative;
      background: #000000;
      border-radius: 16px;
      border: 1px solid #3A1D26;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
    }
    video {
      width: 100%;
      aspect-ratio: 16 / 9;
      max-height: 72dvh;
      display: block;
      background: #000000;
      border-radius: 15px;
    }
    .player-shell.is-fs video {
      border-radius: 0;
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
      background: var(--primary);
      border-color: var(--primary);
    }
    .fs-clock {
      pointer-events: none;
      padding: 6px 10px;
      border-radius: 999px;
      background: rgba(12, 12, 16, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.24);
      color: #F4F4F6;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .sync-clock {
      margin-top: 6px;
      font-size: 13px;
      color: var(--tertiary);
      font-variant-numeric: tabular-nums;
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
      border-radius: 16px;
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
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-right: 4px;
    }
    .fs-chat-drawer .chat-meta { color: #E5E7EB; }
    .fs-chat-drawer .chat-sender { color: #FECACA; }
    .fs-chat-drawer .chat-sender.me { color: #FECDD3; }
    .autoplay-gate {
      position: absolute;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(9, 9, 13, 0.84);
    }
    .viewer-list { list-style: none; padding: 0; margin: 12px 0 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
    .viewer-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--surface-low);
      border: 1px solid var(--border);
      font-size: 14px;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--tertiary);
      display: inline-block;
      flex-shrink: 0;
    }
    .chat-list {
      height: 270px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 12px 0;
      padding: 10px;
      border-radius: 14px;
      background: var(--surface-low);
      border: 1px solid var(--border);
    }
    .chat-msg {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-width: 84%;
      min-width: 110px;
      font-size: 14px;
      word-break: break-word;
      padding: 8px 11px;
      border-radius: 14px;
      background: var(--surface-high);
      border: 1px solid rgba(255, 255, 255, 0.08);
      transition: outline-color 220ms var(--ease);
    }
    .chat-msg.is-other {
      align-self: flex-start;
      border-bottom-left-radius: 4px;
    }
    .chat-msg.is-me {
      align-self: flex-end;
      border-bottom-right-radius: 4px;
      background: linear-gradient(145deg, #7A1024 0%, #520B18 100%);
      border-color: rgba(244, 63, 94, 0.42);
      color: #FFFFFF;
    }
    .fs-chat-drawer .chat-msg.is-other {
      background: rgba(24, 24, 34, 0.84);
    }
    .fs-chat-drawer .chat-msg.is-me {
      background: rgba(159, 18, 57, 0.82);
    }
    .chat-msg.is-live { animation: msgIn 240ms var(--ease) both; }
    .chat-msg.is-flash { outline: 2px solid #FB7185; outline-offset: 1px; }
    .chat-msg.is-system {
      align-self: center;
      max-width: 94%;
      min-width: 0;
      flex-direction: row;
      background: rgba(110, 231, 183, 0.1);
      border: 1px solid rgba(110, 231, 183, 0.28);
      border-radius: 999px;
      justify-content: center;
      align-items: center;
      gap: 8px;
      padding: 5px 12px;
      font-size: 12px;
      color: var(--tertiary);
    }
    .fs-chat-drawer .chat-msg.is-system {
      background: rgba(6, 78, 59, 0.62);
      color: #BBF7D0;
    }
    .chat-meta {
      font-size: 11px;
      color: var(--muted);
      display: flex;
      gap: 8px;
      align-items: center;
      justify-content: space-between;
    }
    .chat-meta-left { display: flex; gap: 6px; align-items: baseline; min-width: 0; }
    .chat-sender { font-weight: 700; color: var(--rose); }
    .chat-sender.me { color: #FECDD3; }
    .chat-reply-btn {
      border: 0;
      background: rgba(255, 255, 255, 0.08);
      color: #F4F4F6;
      border-radius: 999px;
      padding: 2px 8px;
      min-height: 26px;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      flex-shrink: 0;
    }
    .chat-reply-btn:hover { background: rgba(255, 255, 255, 0.18); }
    .chat-quote {
      width: 100%;
      text-align: left;
      padding: 5px 8px;
      border: 0;
      border-left: 3px solid #FB7185;
      border-radius: 6px;
      background: rgba(0, 0, 0, 0.28);
      color: #E5E7EB;
      font-family: inherit;
      font-size: 12px;
      display: grid;
      gap: 1px;
    }
    .chat-quote strong { font-size: 11px; color: #FECDD3; }
    .chat-quote span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chat-reply-bar {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 10px;
      margin-bottom: 8px;
      border-radius: 10px;
      border-left: 3px solid var(--primary);
      background: rgba(255, 255, 255, 0.07);
      font-size: 12px;
    }
    .chat-reply-bar-text { min-width: 0; display: grid; gap: 1px; }
    .chat-reply-bar-text strong { color: #FECDD3; font-size: 11px; }
    .chat-reply-bar-text span { color: #E5E7EB; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chat-reply-cancel {
      min-width: 44px;
      min-height: 44px;
      padding: 0 10px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: #F4F4F6;
      font-size: 16px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .chat-reply-cancel:hover { background: rgba(255, 255, 255, 0.12); }
    .queue-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--surface-low);
      border: 1px solid var(--border);
    }
    .queue-btn { min-height: 44px; min-width: 44px; padding: 8px 14px; font-size: 12px; }
    ${MODAL_CSS}
    .modal-card-sm { max-width: 420px; height: auto; min-height: 0; }
  `;

  return `<!doctype html>
<html lang="id">
<head>
  ${pwaHead(`${opts.fileName} | Watch-Out`)}
  <style>${BASE_CSS}${roomCss}</style>
</head>
<body>
  ${APP_LOADER_HTML}
  ${headerShell(headerRight)}
  <main class="wrap">
    <div class="room-head">
      <div style="min-width:0;">
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <span class="tag tag-crimson mono">ROOM PRIVAT</span>
          <span id="viewer-pill" class="tag tag-mint mono">0 PENONTON</span>
        </div>
        <h1 id="room-title" style="margin-top:8px; font-size: clamp(20px, 3vw, 28px); overflow-wrap:anywhere;">${escHtml(opts.fileName)}</h1>
      </div>
    </div>

    <div class="room-layout">
      <div class="room-main">
        <div id="player-shell" class="player-shell">
          <video id="player" controls playsinline webkit-playsinline preload="auto" src="${escHtml(videoSrc)}"></video>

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
            <span id="fs-clock" class="fs-clock mono" aria-label="Waktu film realtime">00:00</span>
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
            <div id="fs-chat-reply-bar" class="chat-reply-bar" aria-live="polite">
              <div class="chat-reply-bar-text">
                <strong id="fs-reply-sender"></strong>
                <span id="fs-reply-text"></span>
              </div>
              <button id="fs-reply-cancel" class="chat-reply-cancel" type="button" aria-label="Batal balas chat">×</button>
            </div>
            <form id="fs-chat-form" style="display:flex; gap:8px;">
              <label class="sr-only" for="fs-chat-input">Balas chat</label>
              <input id="fs-chat-input" class="input" type="text" enterkeyhint="send" maxlength="500" placeholder="Balas chat..." autocomplete="off" style="background: rgba(9, 9, 13, 0.78); flex: 1 1 auto;" />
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
              <h2 id="sync-heading" class="mono" style="font-size:12px; color:var(--muted); font-weight:600;">STATUS SINKRONISASI</h2>
              <div id="sync-status" style="font-weight:600; margin-top:4px;" aria-live="polite">Menghubungkan ke room...</div>
              <div id="video-clock" class="sync-clock mono">00:00</div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button id="next-btn" class="btn btn-primary" type="button" disabled aria-label="Putar film berikutnya di queue">
                <span>Next</span>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M3 2.5v11l7-5.5-7-5.5zM11 2.5h2v11h-2z" />
                </svg>
              </button>
              <button id="resync-btn" class="btn" type="button">Sinkronkan Ulang</button>
            </div>
          </div>
          <p class="muted" style="margin:12px 0 0;">
            Saat salah satu penonton menekan pause, play, atau menggeser durasi, pemutar semua penonton lain ikut tersinkron.
          </p>
        </section>
      </div>

      <aside class="room-rail" aria-label="Chat, queue, dan daftar penonton">
        <div class="rail-tabs" role="tablist">
          <button id="tab-chat" class="rail-tab" type="button" role="tab" aria-selected="true" aria-controls="panel-chat">Chat Room</button>
          <button id="tab-queue" class="rail-tab" type="button" role="tab" aria-selected="false" aria-controls="panel-queue">Queue (<span id="queue-tab-count">0</span>)</button>
          <button id="tab-viewers" class="rail-tab" type="button" role="tab" aria-selected="false" aria-controls="panel-viewers">Penonton (<span id="viewer-tab-count">0</span>)</button>
        </div>

        <section id="panel-chat" class="card rail-panel" role="tabpanel" aria-labelledby="chat-heading">
          <h2 id="chat-heading" style="font-size:16px;">Chat Room</h2>
          <div id="chat-list" class="chat-list">
            <div id="chat-empty" class="muted">Belum ada pesan. Mulai obrolan di sini.</div>
          </div>
          <div id="chat-reply-bar" class="chat-reply-bar" aria-live="polite">
            <div class="chat-reply-bar-text">
              <strong id="chat-reply-sender"></strong>
              <span id="chat-reply-text"></span>
            </div>
            <button id="chat-reply-cancel" class="chat-reply-cancel" type="button" aria-label="Batal balas chat">×</button>
          </div>
          <form id="chat-form" style="display:flex; gap:8px;">
            <label class="sr-only" for="chat-input">Tulis pesan chat</label>
            <input id="chat-input" class="input" type="text" enterkeyhint="send" maxlength="500" placeholder="Tulis pesan..." autocomplete="off" style="flex:1 1 auto;" />
            <button class="btn btn-primary" type="submit">Kirim</button>
          </form>
        </section>

        <section id="panel-queue" class="card rail-panel" role="tabpanel" aria-labelledby="queue-heading" hidden>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <h2 id="queue-heading" style="font-size:16px;">Queue Film</h2>
            <div style="display:flex; align-items:center; gap:8px;">
              <span id="queue-count" class="tag mono">0 antrean</span>
              ${opts.hasGoogle ? `<button id="queue-pick-btn" class="btn btn-primary queue-btn" type="button" style="min-height:44px;">+ Pilih Drive</button>` : ""}
            </div>
          </div>
          <form id="queue-form" style="display:flex; gap:8px; margin-top:12px;">
            <label class="sr-only" for="queue-input">Link atau ID film Google Drive</label>
            <input id="queue-input" class="input" type="text" enterkeyhint="done" placeholder="Tempel link / ID film Drive..." style="flex:1 1 auto;" />
            <button id="queue-add-btn" class="btn" type="submit">Tambah</button>
          </form>
          <div id="queue-err" class="error-box" role="alert" style="display:none; margin-top:10px;"></div>
          <div id="queue-empty" class="muted" style="margin-top:12px;">Belum ada film di antrean.</div>
          <ul id="queue-list" class="viewer-list"></ul>
        </section>

        <section id="panel-viewers" class="card rail-panel" role="tabpanel" aria-labelledby="viewers-heading" hidden>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <h2 id="viewers-heading" style="font-size:16px;">Penonton</h2>
            <span id="viewer-count" class="tag mono">0 online</span>
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <label class="sr-only" for="name-input">Nama tampilan Anda</label>
            <input id="name-input" class="input" type="text" enterkeyhint="done" maxlength="24" placeholder="Nama Anda" style="flex:1 1 auto;" />
            <button id="name-btn" class="btn" type="button">Ubah</button>
          </div>
          <ul id="viewer-list" class="viewer-list"></ul>
        </section>
      </aside>
    </div>
  </main>
  ${DRIVE_MODAL_HTML}
  <div id="name-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="name-modal-title">
    <div class="modal-card modal-card-sm">
      <div>
        <span class="tag tag-crimson mono">MASUK ROOM</span>
        <h2 id="name-modal-title" style="font-size:18px; margin-top:8px;">Masukkan Nama Anda</h2>
        <p class="muted" style="margin:6px 0 0; font-size:13px;">Nama ini tampil di kolom chat dan daftar penonton room.</p>
      </div>
      <form id="guest-name-form" style="display:grid; gap:10px;">
        <label class="sr-only" for="guest-name-input">Nama tampilan</label>
        <input id="guest-name-input" class="input" type="text" maxlength="24" enterkeyhint="go" placeholder="Masukkan nama Anda..." autocomplete="nickname" required />
        <div id="guest-name-err" class="error-box" role="alert" style="display:none;"></div>
        <button class="btn btn-primary" type="submit" style="min-height:44px; width:100%;">Masuk ke Room</button>
      </form>
    </div>
  </div>

  <script>
    ${SW_REGISTER_SCRIPT}
    ${APP_LOADER_SCRIPT}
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
    const videoClockEl = document.getElementById("video-clock");
    const fsClockEl = document.getElementById("fs-clock");
    const viewerCountEl = document.getElementById("viewer-count");
    const viewerPillEl = document.getElementById("viewer-pill");
    const viewerTabCountEl = document.getElementById("viewer-tab-count");
    const viewerListEl = document.getElementById("viewer-list");
    const roomTitleEl = document.getElementById("room-title");
    const tabChat = document.getElementById("tab-chat");
    const tabQueue = document.getElementById("tab-queue");
    const tabViewers = document.getElementById("tab-viewers");
    const panelChat = document.getElementById("panel-chat");
    const panelQueue = document.getElementById("panel-queue");
    const panelViewers = document.getElementById("panel-viewers");
    const nextBtn = document.getElementById("next-btn");
    const queueCountEl = document.getElementById("queue-count");
    const queueTabCountEl = document.getElementById("queue-tab-count");
    const queueListEl = document.getElementById("queue-list");
    const queueEmptyEl = document.getElementById("queue-empty");
    const queueForm = document.getElementById("queue-form");
    const queueInput = document.getElementById("queue-input");
    const queueAddBtn = document.getElementById("queue-add-btn");
    const queueErrEl = document.getElementById("queue-err");
    const queuePickBtn = document.getElementById("queue-pick-btn");
    const driveModal = document.getElementById("drive-modal");
    const closeModalBtn = document.getElementById("close-modal-btn");
    const driveSearchForm = document.getElementById("drive-search-form");
    const driveSearchInput = document.getElementById("drive-search-input");
    const driveStatus = document.getElementById("drive-status");
    const driveGrid = document.getElementById("drive-grid");
    const driveMoreBtn = document.getElementById("drive-more-btn");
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
    const chatReplyBar = document.getElementById("chat-reply-bar");
    const chatReplySender = document.getElementById("chat-reply-sender");
    const chatReplyText = document.getElementById("chat-reply-text");
    const chatReplyCancel = document.getElementById("chat-reply-cancel");
    const fsChatReplyBar = document.getElementById("fs-chat-reply-bar");
    const fsReplySender = document.getElementById("fs-reply-sender");
    const fsReplyText = document.getElementById("fs-reply-text");
    const fsReplyCancel = document.getElementById("fs-reply-cancel");
    const nameModal = document.getElementById("name-modal");
    const guestNameForm = document.getElementById("guest-name-form");
    const guestNameInput = document.getElementById("guest-name-input");
    const guestNameErr = document.getElementById("guest-name-err");

    const savedName = localStorage.getItem("watchout_name") || "";
    const initialName = CFG.defaultName || savedName;
    if (initialName) nameInput.value = initialName;

    let ws = null;
    let myClientId = null;
    const myClientIds = new Set();
    let replyTarget = null;
    let hasInitialized = false;
    let isApplyingRemote = false;
    let applyTimer = null;
    let remoteSeekTarget = null;
    let remoteSeekTimer = null;
    let forceNextStateSync = false;
    let isBuffering = false;
    let roomClosed = false;
    let pendingState = null;
    let lastPlayback = null;
    let statusPrefix = "";
    let fsFallback = false;
    let fsUnread = 0;
    let activeFileId = CFG.fileId;
    let activeFileToken = null;
    let lastProxyRetryAt = 0;
    let roomQueue = [];
    let driveNextPage = null;
    let driveQuery = "";
    const STORAGE_KEY = "watchout_room_" + CFG.roomId;
    const localMessages = [];
    const renderedMsgIds = new Set();

    function saveLocalState() {
      try {
        const cur = Number.isFinite(video.currentTime) && video.currentTime > 0
          ? video.currentTime
          : (lastPlayback ? lastPlayback.time : 0);
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
          myClientIds: Array.from(myClientIds).slice(-20),
          messages: localMessages.slice(-100),
          playback: {
            playing: !video.paused,
            time: cur,
            updatedAt: lastPlayback ? lastPlayback.updatedAt : Date.now(),
            actor: lastPlayback ? lastPlayback.actor : (nameInput.value.trim() || "Penonton"),
          },
        }));
      } catch {}
    }

    function selectRailTab(which) {
      tabChat.setAttribute("aria-selected", String(which === "chat"));
      tabQueue.setAttribute("aria-selected", String(which === "queue"));
      tabViewers.setAttribute("aria-selected", String(which === "viewers"));
      panelChat.hidden = which !== "chat";
      panelQueue.hidden = which !== "queue";
      panelViewers.hidden = which !== "viewers";
    }
    tabChat.addEventListener("click", () => selectRailTab("chat"));
    tabQueue.addEventListener("click", () => selectRailTab("queue"));
    tabViewers.addEventListener("click", () => selectRailTab("viewers"));

    function fmtTime(sec) {
      const s = Math.max(0, Math.floor(sec || 0));
      const m = Math.floor(s / 60);
      const r = s % 60;
      const h = Math.floor(m / 60);
      const mm = String(m % 60).padStart(2, "0");
      const ss = String(r).padStart(2, "0");
      return h > 0 ? h + ":" + mm + ":" + ss : mm + ":" + ss;
    }

    function updateVideoClock() {
      const cur = Number.isFinite(video.currentTime) ? Math.max(0, video.currentTime) : 0;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      if (dur > 0) {
        const rem = Math.max(0, dur - cur);
        videoClockEl.textContent = fmtTime(cur) + " / " + fmtTime(dur) + "  (-" + fmtTime(rem) + ")";
        fsClockEl.textContent = fmtTime(cur) + " / -" + fmtTime(rem);
      } else {
        videoClockEl.textContent = fmtTime(cur);
        fsClockEl.textContent = fmtTime(cur);
      }
      if (statusPrefix) {
        statusEl.textContent = isBuffering
          ? "Memuat buffer video (" + fmtTime(cur) + ")..."
          : statusPrefix + " (" + fmtTime(cur) + ")";
      }
    }

    function markRemoteApplying(ms = 1200) {
      isApplyingRemote = true;
      clearTimeout(applyTimer);
      applyTimer = setTimeout(() => { isApplyingRemote = false; }, ms);
    }

    function applyRemoteSeek(targetTime) {
      remoteSeekTarget = targetTime;
      clearTimeout(remoteSeekTimer);
      remoteSeekTimer = setTimeout(() => { remoteSeekTarget = null; }, 4500);
      markRemoteApplying(1200);
      video.currentTime = targetTime;
    }

    async function applyPlayback(playing, targetTime, actor, label, livePrefix) {
      pendingState = { playing, targetTime, actor };
      lastPlayback = { playing, time: targetTime, updatedAt: Date.now(), actor };
      markRemoteApplying(1200);
      if (video.readyState >= 1 && Number.isFinite(targetTime) && Math.abs(video.currentTime - targetTime) > 0.6) {
        applyRemoteSeek(targetTime);
      }
      if (playing) {
        try {
          if (video.paused) await video.play();
          isBuffering = false;
          gateEl.style.display = "none";
          statusPrefix = livePrefix || ("Diputar oleh " + actor);
          statusEl.textContent = (label || statusPrefix) + " (" + fmtTime(targetTime) + ")";
        } catch {
          statusPrefix = "";
          gateEl.style.display = "flex";
          statusEl.textContent = "Ketuk tombol di pemutar untuk ikut memutar";
        }
      } else {
        if (!video.paused) video.pause();
        isBuffering = false;
        statusPrefix = "";
        gateEl.style.display = "none";
        statusEl.textContent = label || ("Dijeda oleh " + actor + " pada " + fmtTime(targetTime));
      }
      updateVideoClock();
      saveLocalState();
    }

    function sendSync(action) {
      if (isApplyingRemote || !ws || ws.readyState !== WebSocket.OPEN) return;
      if (video.error || video.readyState === 0) return;
      const myName = nameInput.value.trim() || "Anda";
      lastPlayback = {
        playing: action === "play" ? true : action === "pause" ? false : !video.paused,
        time: video.currentTime,
        updatedAt: Date.now(),
        actor: myName,
      };
      saveLocalState();
      ws.send(JSON.stringify({ type: "sync", action, time: video.currentTime }));
    }

    video.addEventListener("error", async () => {
      statusPrefix = "";
      let detail = "Video gagal dimuat.";
      try {
        const res = await fetch(video.currentSrc, { headers: { Range: "bytes=0-1" } });
        if (CFG.useVideoProxy && (res.status === 401 || res.status === 403) && Date.now() - lastProxyRetryAt > 15000) {
          lastProxyRetryAt = Date.now();
          const resumeAt = Number.isFinite(video.currentTime) ? video.currentTime : 0;
          const wasPlaying = !video.paused || Boolean(lastPlayback && lastPlayback.playing);
          try {
            const freshUrl = await resolveStreamUrl(activeFileToken, true);
            if (freshUrl && freshUrl !== video.currentSrc) {
              pendingState = {
                playing: wasPlaying,
                targetTime: resumeAt,
                actor: lastPlayback ? lastPlayback.actor : "Penonton",
              };
              markRemoteApplying(1200);
              video.src = freshUrl;
              video.load();
              return;
            }
          } catch {}
        }
        if (!res.ok && res.status !== 206) {
          const msg = await res.text().catch(() => "");
          detail = "Video gagal dimuat (HTTP " + res.status + (msg ? ": " + msg : "") + ")";
        }
      } catch {}
      statusEl.textContent = detail;
    });
    video.addEventListener("loadedmetadata", () => {
      updateVideoClock();
      if (!pendingState) return;
      if (Number.isFinite(pendingState.targetTime) && Math.abs(video.currentTime - pendingState.targetTime) > 0.6) {
        applyRemoteSeek(pendingState.targetTime);
      }
      if (pendingState.playing && video.paused) {
        markRemoteApplying(1200);
        video.play().then(() => {
          gateEl.style.display = "none";
          updateVideoClock();
        }).catch(() => {
          gateEl.style.display = "flex";
        });
      }
    });
    for (const evt of ["durationchange", "timeupdate", "seeking", "seeked", "play", "pause", "ended"]) {
      video.addEventListener(evt, updateVideoClock);
    }
    video.addEventListener("waiting", () => {
      if (!video.paused) {
        isBuffering = true;
        updateVideoClock();
      }
    });
    video.addEventListener("canplay", () => {
      if (isBuffering) {
        isBuffering = false;
        updateVideoClock();
      }
    });
    video.addEventListener("playing", () => {
      isBuffering = false;
      updateVideoClock();
      setTimeout(() => {
        if (!video.paused && video.readyState >= 2 && video.videoWidth === 0) {
          statusEl.textContent =
            "Audio berjalan tetapi gambar tidak muncul: codec video (misalnya HEVC/H.265 atau MKV) tidak didukung browser di HP ini. Gunakan file MP4 H.264 atau coba browser lain.";
        }
      }, 1200);
    });
    video.addEventListener("play", () => sendSync("play"));
    video.addEventListener("pause", () => {
      isBuffering = false;
      if (video.seeking) return;
      sendSync("pause");
    });
    video.addEventListener("seeked", () => {
      isBuffering = false;
      if (remoteSeekTarget !== null && Math.abs(video.currentTime - remoteSeekTarget) < 3.0) {
        remoteSeekTarget = null;
        clearTimeout(remoteSeekTimer);
        return;
      }
      remoteSeekTarget = null;
      clearTimeout(remoteSeekTimer);
      sendSync("seek");
    });
    video.addEventListener("ended", () => {
      if (roomQueue.length && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "next", currentFileId: activeFileId }));
      }
    });

    nextBtn.addEventListener("click", () => {
      if (!roomQueue.length || !ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: "next", currentFileId: activeFileId }));
    });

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
      forceNextStateSync = true;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "heartbeat" }));
      } else if (!ws || ws.readyState === WebSocket.CLOSED) {
        connect();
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
      if (driveModal && driveModal.classList.contains("is-open")) {
        e.preventDefault();
        closeDriveModal();
        return;
      }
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

    function setReplyTarget(m) {
      if (!m || m.kind === "system") return;
      replyTarget = { id: m.id, sender: m.sender, text: m.text.slice(0, 120) };
      chatReplySender.textContent = "Membalas " + replyTarget.sender;
      chatReplyText.textContent = replyTarget.text;
      fsReplySender.textContent = "Membalas " + replyTarget.sender;
      fsReplyText.textContent = replyTarget.text;
      chatReplyBar.style.display = "flex";
      fsChatReplyBar.style.display = "flex";
      if (playerShell.classList.contains("is-fs") && fsChatDrawer.classList.contains("is-open")) {
        fsChatInput.focus();
      } else {
        chatInput.focus();
      }
    }

    function clearReplyTarget() {
      replyTarget = null;
      chatReplyBar.style.display = "none";
      fsChatReplyBar.style.display = "none";
    }

    chatReplyCancel.addEventListener("click", clearReplyTarget);
    fsReplyCancel.addEventListener("click", clearReplyTarget);

    function sendChatFrom(field) {
      const text = field.value.trim();
      if (!text || !ws || ws.readyState !== WebSocket.OPEN) return;
      const payload = { type: "chat", text };
      if (replyTarget) payload.replyTo = replyTarget;
      ws.send(JSON.stringify(payload));
      field.value = "";
      clearReplyTarget();
    }

    function wireChatForm(formEl, field) {
      formEl.addEventListener("submit", (e) => {
        e.preventDefault();
        sendChatFrom(field);
        field.blur();
      });
      field.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && replyTarget) {
          e.preventDefault();
          clearReplyTarget();
          return;
        }
        if ((e.key === "Enter" || e.keyCode === 13) && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          sendChatFrom(field);
          field.blur();
        }
      });
    }

    wireChatForm(chatForm, chatInput);
    wireChatForm(fsChatForm, fsChatInput);

    function focusQuotedMsg(listEl, msgId) {
      for (const el of listEl.querySelectorAll(".chat-msg")) {
        if (el.dataset.msgId === msgId) {
          el.scrollIntoView({ behavior: "smooth", block: "nearest" });
          el.classList.add("is-flash");
          setTimeout(() => el.classList.remove("is-flash"), 900);
          break;
        }
      }
    }

    function appendChatTo(listEl, emptyEl, m, animate) {
      if (emptyEl) emptyEl.style.display = "none";
      const wrap = document.createElement("div");
      if (m.id) wrap.dataset.msgId = m.id;
      if (m.kind === "system") {
        wrap.className = animate ? "chat-msg is-system is-live" : "chat-msg is-system";
        const body = document.createElement("span");
        body.textContent = m.text;
        const time = document.createElement("span");
        time.className = "mono";
        time.style.fontSize = "11px";
        time.textContent = new Date(m.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        wrap.append(body, time);
      } else {
        const isMe = m.senderId === myClientId || myClientIds.has(m.senderId);
        wrap.className = "chat-msg " + (isMe ? "is-me" : "is-other") + (animate ? " is-live" : "");
        const meta = document.createElement("div");
        meta.className = "chat-meta";
        const metaLeft = document.createElement("div");
        metaLeft.className = "chat-meta-left";
        const sender = document.createElement("span");
        sender.className = "chat-sender" + (isMe ? " me" : "");
        sender.textContent = isMe ? "Anda" : m.sender;
        const time = document.createElement("span");
        time.className = "mono";
        time.textContent = new Date(m.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        metaLeft.append(sender, time);

        const replyBtn = document.createElement("button");
        replyBtn.type = "button";
        replyBtn.className = "chat-reply-btn";
        replyBtn.textContent = "Balas";
        replyBtn.setAttribute("aria-label", "Balas pesan dari " + m.sender);
        replyBtn.addEventListener("click", () => setReplyTarget(m));
        meta.append(metaLeft, replyBtn);
        wrap.append(meta);

        if (m.replyTo && m.replyTo.text) {
          const quoteBtn = document.createElement("button");
          quoteBtn.type = "button";
          quoteBtn.className = "chat-quote";
          const qSender = document.createElement("strong");
          qSender.textContent = m.replyTo.sender || "Penonton";
          const qText = document.createElement("span");
          qText.textContent = m.replyTo.text;
          quoteBtn.append(qSender, qText);
          quoteBtn.addEventListener("click", () => {
            if (m.replyTo && m.replyTo.id) focusQuotedMsg(listEl, m.replyTo.id);
          });
          wrap.append(quoteBtn);
        }

        const body = document.createElement("div");
        body.textContent = m.text;
        wrap.append(body);
      }
      listEl.appendChild(wrap);
      listEl.scrollTop = listEl.scrollHeight;
    }

    function appendChat(m, isLive = true) {
      if (!m || !m.id || renderedMsgIds.has(m.id)) return;
      renderedMsgIds.add(m.id);
      localMessages.push(m);
      if (localMessages.length > 100) localMessages.shift();
      appendChatTo(chatListEl, chatEmptyEl, m, isLive);
      appendChatTo(fsChatListEl, fsChatEmptyEl, m, isLive);
      if (isLive && m.kind !== "system" && playerShell.classList.contains("is-fs") && !fsChatDrawer.classList.contains("is-open") && m.senderId !== myClientId) {
        fsUnread++;
        updateFsChatLabel();
      }
      if (isLive) saveLocalState();
    }

    if (copyBtn && CFG.inviteUrl) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(CFG.inviteUrl);
          copyBtn.textContent = "Tersalin!";
          setTimeout(() => { copyBtn.textContent = "Salin Link"; }, 1800);
        } catch {
          prompt("Salin link room privat ini:", CFG.inviteUrl);
        }
      });
    }

    if (closeRoomBtn) {
      closeRoomBtn.addEventListener("click", async () => {
        if (!confirm("Tutup room ini untuk semua penonton?")) return;
        const q = CFG.inviteKey ? "?key=" + encodeURIComponent(CFG.inviteKey) : "";
        await fetch("/api/rooms/" + encodeURIComponent(CFG.roomId) + q, { method: "DELETE" });
        location.href = "/";
      });
    }

    function renderViewers(viewers) {
      viewerCountEl.textContent = viewers.length + " online";
      viewerPillEl.textContent = viewers.length + " PENONTON";
      viewerTabCountEl.textContent = String(viewers.length);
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
          host.className = "tag tag-crimson mono";
          host.textContent = "HOST";
          li.appendChild(host);
        }
        viewerListEl.appendChild(li);
      }
    }

    function streamUrlFor(fileToken) {
      const params = new URLSearchParams();
      if (CFG.inviteKey) params.set("key", CFG.inviteKey);
      if (fileToken) params.set("ft", fileToken);
      const q = params.toString();
      return "/api/rooms/" + encodeURIComponent(CFG.roomId) + "/video" + (q ? "?" + q : "");
    }

    async function resolveStreamUrl(fileToken, refresh) {
      if (!CFG.useVideoProxy) return streamUrlFor(fileToken);
      const params = new URLSearchParams();
      if (CFG.inviteKey) params.set("key", CFG.inviteKey);
      if (fileToken) params.set("ft", fileToken);
      if (refresh) params.set("refresh", "1");
      const q = params.toString();
      const res = await fetch("/api/rooms/" + encodeURIComponent(CFG.roomId) + "/stream-url" + (q ? "?" + q : ""));
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      return (data && data.url) || streamUrlFor(fileToken);
    }

    function renderQueue(queue) {
      roomQueue = Array.isArray(queue) ? queue : [];
      queueCountEl.textContent = roomQueue.length + " antrean";
      queueTabCountEl.textContent = String(roomQueue.length);
      nextBtn.disabled = roomQueue.length === 0;
      queueEmptyEl.style.display = roomQueue.length ? "none" : "block";
      queueListEl.textContent = "";
      roomQueue.forEach((item, idx) => {
        const li = document.createElement("li");
        li.className = "queue-item";
        const info = document.createElement("div");
        info.style.cssText = "min-width:0; flex:1;";
        const title = document.createElement("div");
        title.style.cssText = "font-size:13px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;";
        title.textContent = (idx + 1) + ". " + item.name;
        const meta = document.createElement("div");
        meta.className = "muted mono";
        meta.style.fontSize = "11px";
        meta.textContent = item.addedBy ? "Ditambahkan " + item.addedBy : "Antrean";
        info.append(title, meta);

        const actions = document.createElement("div");
        actions.style.cssText = "display:flex; gap:6px; flex-shrink:0;";
        const playNow = document.createElement("button");
        playNow.type = "button";
        playNow.className = "btn btn-primary queue-btn";
        playNow.textContent = "Putar";
        playNow.addEventListener("click", () => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "next", queueId: item.queueId }));
          }
        });
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn queue-btn";
        delBtn.textContent = "Hapus";
        delBtn.addEventListener("click", () => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "queue_remove", queueId: item.queueId }));
          }
        });
        actions.append(playNow, delBtn);
        li.append(info, actions);
        queueListEl.appendChild(li);
      });
    }

    async function addMovieToQueue(driveInputVal) {
      queueErrEl.style.display = "none";
      queueAddBtn.disabled = true;
      queueAddBtn.textContent = "Menambah...";
      try {
        const q = CFG.inviteKey ? "?key=" + encodeURIComponent(CFG.inviteKey) : "";
        const res = await fetch("/api/rooms/" + encodeURIComponent(CFG.roomId) + "/queue" + q, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            driveInput: driveInputVal,
            actorName: nameInput.value.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal menambah ke queue.");
        queueInput.value = "";
        renderQueue(data.queue);
      } catch (err) {
        queueErrEl.textContent = err.message;
        queueErrEl.style.display = "block";
      } finally {
        queueAddBtn.disabled = false;
        queueAddBtn.textContent = "Tambah";
      }
    }

    queueForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = queueInput.value.trim();
      if (!val) return;
      queueInput.blur();
      addMovieToQueue(val);
    });

    function closeDriveModal() {
      driveModal.classList.remove("is-open");
      document.body.classList.remove("modal-lock");
      if (queuePickBtn) queuePickBtn.focus();
    }

    function fmtDriveBytes(bytesStr) {
      const b = Number(bytesStr);
      if (!Number.isFinite(b) || b <= 0) return "";
      if (b >= 1e9) return (b / 1e9).toFixed(2) + " GB";
      return Math.round(b / 1e6) + " MB";
    }

    function fmtDriveDur(msStr) {
      const s = Math.floor(Number(msStr) / 1000);
      if (!Number.isFinite(s) || s <= 0) return "";
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      return (h > 0 ? h + ":" : "") + String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
    }

    function renderDriveCard(v, idx) {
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
      const dur = fmtDriveDur(v.videoMediaMetadata?.durationMillis);
      if (dur) {
        const badge = document.createElement("span");
        badge.className = "drive-dur mono";
        badge.textContent = dur;
        thumb.appendChild(badge);
      }
      const info = document.createElement("div");
      info.className = "drive-info";
      const title = document.createElement("div");
      title.className = "drive-title";
      title.textContent = v.name;
      const meta = document.createElement("div");
      meta.className = "muted mono";
      meta.style.fontSize = "11px";
      meta.textContent = fmtDriveBytes(v.size) || "VIDEO";
      info.append(title, meta);
      card.append(thumb, info);
      card.addEventListener("click", () => {
        closeDriveModal();
        addMovieToQueue(v.id);
      });
      driveGrid.appendChild(card);
    }

    async function loadRoomDriveVideos(append = false) {
      if (!append) {
        driveNextPage = null;
        driveGrid.textContent = "";
        for (let i = 0; i < 6; i++) {
          const skel = document.createElement("div");
          skel.className = "drive-skeleton";
          driveGrid.appendChild(skel);
        }
      }
      driveStatus.textContent = "Memuat video dari Google Drive...";
      driveMoreBtn.style.display = "none";
      try {
        const params = new URLSearchParams();
        if (driveQuery) params.set("q", driveQuery);
        if (append && driveNextPage) params.set("pageToken", driveNextPage);
        const res = await fetch("/api/drive/videos?" + params.toString());
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memuat Drive.");
        if (!append) driveGrid.textContent = "";
        data.files.forEach((v, idx) => renderDriveCard(v, idx));
        driveNextPage = data.nextPageToken || null;
        driveMoreBtn.style.display = driveNextPage ? "inline-flex" : "none";
        driveStatus.textContent = driveGrid.children.length
          ? "Ketuk film untuk masuk ke queue:"
          : "Tidak ada video di Google Drive Anda.";
      } catch (err) {
        if (!append) driveGrid.textContent = "";
        driveStatus.textContent = "Gagal memuat daftar film: " + err.message;
      }
    }

    if (queuePickBtn) {
      queuePickBtn.addEventListener("click", () => {
        document.body.classList.add("modal-lock");
        driveModal.classList.add("is-open");
        closeModalBtn.focus();
        if (!driveGrid.children.length) loadRoomDriveVideos(false);
      });
    }
    closeModalBtn.addEventListener("click", closeDriveModal);
    driveModal.addEventListener("click", (e) => { if (e.target === driveModal) closeDriveModal(); });
    driveSearchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      driveQuery = driveSearchInput.value.trim();
      driveSearchInput.blur();
      loadRoomDriveVideos(false);
    });
    driveMoreBtn.addEventListener("click", () => loadRoomDriveVideos(true));

    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
      if (saved && Array.isArray(saved.myClientIds)) {
        for (const id of saved.myClientIds) {
          if (typeof id === "string") myClientIds.add(id);
        }
      }
      if (saved && Array.isArray(saved.messages)) {
        for (const m of saved.messages) appendChat(m, false);
      }
      if (saved && saved.playback && typeof saved.playback.time === "number") {
        lastPlayback = saved.playback;
      }
    } catch {}

    function connect() {
      if (roomClosed) return;
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({ roomId: CFG.roomId });
      if (CFG.inviteKey) params.set("key", CFG.inviteKey);
      if (nameInput.value.trim()) params.set("name", nameInput.value.trim());
      if (hasInitialized) params.set("reconnect", "1");

      const sock = new WebSocket(proto + "//" + location.host + "/ws?" + params.toString());
      ws = sock;

      function setSyncedStatus(playing, timeSec, actor) {
        if (playing) {
          statusPrefix = "Tersinkronisasi | Diputar oleh " + actor;
          statusEl.textContent = statusPrefix + " (" + fmtTime(timeSec) + ")";
        } else {
          statusPrefix = "";
          statusEl.textContent = "Tersinkronisasi | Dijeda pada " + fmtTime(timeSec);
        }
      }

      sock.addEventListener("message", (event) => {
        if (ws !== sock) return;
        const msg = JSON.parse(event.data);
        if (msg.type === "init") {
          myClientId = msg.clientId;
          if (myClientId) myClientIds.add(myClientId);
          if (msg.file) {
            const fileChanged = Boolean(msg.file.id && msg.file.id !== activeFileId);
            activeFileId = msg.file.id;
            activeFileToken = msg.fileToken || null;
            roomTitleEl.textContent = msg.file.name;
            document.title = msg.file.name + " | Watch-Out";
            if (fileChanged || !video.getAttribute("src")) {
              if (CFG.useVideoProxy) {
                const targetId = msg.file.id;
                resolveStreamUrl(msg.fileToken, false)
                  .then((nextSrc) => {
                    if (activeFileId !== targetId) return;
                    if (nextSrc && nextSrc !== video.getAttribute("src")) {
                      markRemoteApplying(1200);
                      video.src = nextSrc;
                      video.load();
                    }
                  })
                  .catch(() => {
                    if (activeFileId === targetId && !video.getAttribute("src")) {
                      video.src = streamUrlFor(msg.fileToken);
                    }
                  });
              } else {
                video.src = streamUrlFor(msg.fileToken);
              }
            } else if (!CFG.useVideoProxy && msg.fileToken && !video.getAttribute("src").includes("ft=")) {
              video.src = streamUrlFor(msg.fileToken);
            }
          }
          renderViewers(msg.viewers);
          renderQueue(msg.queue || []);
          for (const m of msg.messages) appendChat(m, false);

          const hasPriorLocal = hasInitialized || localMessages.length > 0 || Boolean(lastPlayback && lastPlayback.time > 0.5);
          const localTime = Number.isFinite(video.currentTime) && video.currentTime > 0
            ? video.currentTime
            : (lastPlayback ? lastPlayback.time : 0);
          const localPlaying = hasInitialized ? !video.paused : Boolean(lastPlayback && lastPlayback.playing);

          if (msg.coldRoom && hasPriorLocal && (localMessages.length > 0 || localTime > 0.5 || localPlaying)) {
            const actor = lastPlayback?.actor || nameInput.value.trim() || "Penonton";
            if (!hasInitialized && localTime > 0.5) {
              applyPlayback(
                localPlaying,
                localTime,
                actor,
                localPlaying ? "Tersinkronisasi | Diputar oleh " + actor : undefined,
                localPlaying ? "Tersinkronisasi | Diputar oleh " + actor : "",
              );
            } else {
              setSyncedStatus(localPlaying, localTime, actor);
              updateVideoClock();
              saveLocalState();
            }
            hasInitialized = true;
            sock.send(JSON.stringify({
              type: "state_restore",
              playback: {
                playing: localPlaying,
                time: localTime,
                updatedAt: Date.now(),
                actor,
              },
              messages: localMessages.slice(-100),
            }));
            return;
          }

          const wasInit = hasInitialized;
          hasInitialized = true;
          const drift = Number.isFinite(video.currentTime) ? Math.abs(video.currentTime - msg.playback.currentTime) : Infinity;
          if (!wasInit || drift > 2.5 || video.paused === msg.playback.playing) {
            applyPlayback(
              msg.playback.playing,
              msg.playback.currentTime,
              msg.playback.actor,
              msg.playback.playing
                ? "Tersinkronisasi | Diputar oleh " + msg.playback.actor
                : "Tersinkronisasi | Dijeda pada " + fmtTime(msg.playback.currentTime),
              msg.playback.playing ? "Tersinkronisasi | Diputar oleh " + msg.playback.actor : "",
            );
          } else {
            setSyncedStatus(msg.playback.playing, video.currentTime || msg.playback.currentTime, msg.playback.actor);
            updateVideoClock();
            saveLocalState();
          }
        } else if (msg.type === "presence") {
          renderViewers(msg.viewers);
        } else if (msg.type === "queue") {
          renderQueue(msg.queue);
        } else if (msg.type === "track") {
          activeFileId = msg.file.id;
          activeFileToken = msg.fileToken || null;
          roomTitleEl.textContent = msg.file.name;
          document.title = msg.file.name + " | Watch-Out";
          renderQueue(msg.queue);
          markRemoteApplying();
          const finishTrack = (src) => {
            if (activeFileId !== msg.file.id) return;
            video.src = src;
            video.load();
            applyPlayback(
              msg.playback.playing,
              msg.playback.currentTime || 0,
              msg.actor,
              "Memutar dari antrean: " + msg.file.name + " (" + msg.actor + ")",
              msg.playback.playing ? "Memutar dari antrean (" + msg.actor + ")" : "",
            );
          };
          if (CFG.useVideoProxy) {
            resolveStreamUrl(msg.fileToken, false)
              .then(finishTrack)
              .catch(() => finishTrack(streamUrlFor(msg.fileToken)));
          } else {
            finishTrack(streamUrlFor(msg.fileToken));
          }
        } else if (msg.type === "chat") {
          appendChat(msg.message);
        } else if (msg.type === "sync") {
          lastPlayback = { playing: msg.playing, time: msg.time, updatedAt: Date.now(), actor: msg.actor };
          if (msg.senderId === myClientId) {
            statusPrefix = msg.playing ? "Diputar oleh Anda" : "";
            statusEl.textContent = msg.playing
              ? "Diputar oleh Anda (" + fmtTime(msg.time) + ")"
              : "Dijeda oleh Anda pada " + fmtTime(msg.time);
            saveLocalState();
            return;
          }
          const label = msg.action === "pause"
            ? "Dijeda oleh " + msg.actor + " pada " + fmtTime(msg.time)
            : msg.action === "seek"
            ? msg.actor + " melompat ke " + fmtTime(msg.time)
            : "Diputar oleh " + msg.actor;
          const prefix = msg.playing ? ("Diputar oleh " + msg.actor) : "";
          applyPlayback(msg.playing, msg.time, msg.actor, label, prefix);
        } else if (msg.type === "state") {
          lastPlayback = { playing: msg.playing, time: msg.currentTime, updatedAt: Date.now(), actor: msg.actor };
          const shouldForce = forceNextStateSync;
          forceNextStateSync = false;
          const drift = Math.abs(video.currentTime - msg.currentTime);
          const stateMismatch = video.paused === msg.playing;
          const canAutoSeek = !video.seeking && (!msg.playing || video.readyState >= 3);
          const maxDrift = shouldForce ? 0.6 : 4.5;
          if (stateMismatch || (canAutoSeek && drift > maxDrift)) {
            applyPlayback(msg.playing, msg.currentTime, msg.actor);
          } else if (!statusPrefix && statusEl.textContent.startsWith("Koneksi terputus")) {
            setSyncedStatus(msg.playing, video.currentTime || msg.currentTime, msg.actor);
          }
        } else if (msg.type === "room_closed") {
          roomClosed = true;
          statusPrefix = "";
          try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
          video.pause();
          statusEl.textContent = "Room telah ditutup oleh pembuat room.";
          location.href = "/";
        }
      });

      sock.addEventListener("close", () => {
        if (roomClosed || ws !== sock) return;
        statusPrefix = "";
        saveLocalState();
        statusEl.textContent = "Koneksi terputus, menyambung ulang...";
        setTimeout(connect, 2000);
      });
    }

    // iOS Safari throttles timeupdate events during inline playback; poll at 250ms while playing so the countdown stays realtime.
    setInterval(() => {
      if (!video.paused && !video.ended) updateVideoClock();
    }, 250);

    setInterval(() => {
      saveLocalState();
      if (ws && ws.readyState === WebSocket.OPEN && !isApplyingRemote && !video.seeking) {
        ws.send(JSON.stringify({ type: "heartbeat" }));
      }
    }, 5000);

    if (!CFG.isCreator && !initialName) {
      document.body.classList.add("modal-lock");
      nameModal.classList.add("is-open");
      guestNameInput.focus();
      guestNameForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = guestNameInput.value.trim().slice(0, 24);
        if (!val) {
          guestNameErr.textContent = "Masukkan nama Anda terlebih dahulu.";
          guestNameErr.style.display = "block";
          guestNameInput.focus();
          return;
        }
        guestNameErr.style.display = "none";
        localStorage.setItem("watchout_name", val);
        nameInput.value = val;
        guestNameInput.blur();
        nameModal.classList.remove("is-open");
        document.body.classList.remove("modal-lock");
        connect();
      });
    } else {
      connect();
    }
  </script>
</body>
</html>`;
}
