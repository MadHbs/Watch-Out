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
  <meta name="theme-color" content="#0A0A0D" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="apple-touch-icon" sizes="192x192" href="/apple-touch-icon.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Manrope:wght@500;600;700;800&display=swap" />
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.12.7/dist/gsap.min.js" defer></script>
  <title>${escHtml(title)}</title>`;
}

const SW_REGISTER_SCRIPT = `
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
`;

const APP_LOADER_HTML = `
  <div id="app-loader" class="app-loader is-hidden" style="display:none;" aria-live="polite" aria-label="Memuat Watch-Out">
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

    function hideLoader() {
      if (!loader) return;
      loader.classList.add("is-hidden");
      loader.style.display = "none";
    }

    window.__woHideLoader = hideLoader;
    window.__woShowLoader = function (msg) {
      if (!loader) return;
      if (loaderText && msg) loaderText.textContent = msg;
      loader.style.display = "grid";
      loader.classList.remove("is-hidden");
      if (window.gsap && !reduced) {
        window.gsap.fromTo(
          loader,
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.24, ease: "power2.out", overwrite: "auto" },
        );
        const stage = loader.querySelector(".loader-stage");
        if (stage) {
          window.gsap.fromTo(
            stage,
            { y: 12, scale: 0.96, autoAlpha: 0 },
            { y: 0, scale: 1, autoAlpha: 1, duration: 0.34, ease: "power3.out", overwrite: "auto" },
          );
        }
      }
    };

    window.addEventListener("pageshow", (e) => {
      if (e.persisted) hideLoader();
    });
  })();
`;

const BASE_CSS = `
  :root {
    --bg: #0A0A0D;
    --surface-low: #111116;
    --surface: #16161D;
    --surface-high: #20202A;
    --surface-btn: rgba(109, 109, 110, 0.36);
    --border: rgba(255, 255, 255, 0.09);
    --border-strong: rgba(255, 255, 255, 0.22);
    --text: #F5F5F7;
    --muted: #A6A8B6;
    --primary: #E50914;
    --primary-hover: #C11119;
    --primary-container: #5C0A14;
    --tertiary: #4ADE80;
    --rose: #FCA5A5;
    --radius-sm: 10px;
    --radius-md: 16px;
    --radius-lg: 22px;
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
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
  }
  body {
    margin: 0;
    min-height: 100dvh;
    background: var(--bg);
    color: var(--text);
    line-height: 1.5;
    font-size: 16px;
    overflow-x: clip;
    padding-bottom: max(28px, env(safe-area-inset-bottom));
  }
  *::-webkit-scrollbar { width: 7px; height: 7px; }
  *::-webkit-scrollbar-track { background: transparent; }
  *::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.2); border-radius: 999px; }
  *::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.34); }
  a[href], button:not(:disabled), [role="button"], label[for] { cursor: pointer; }
  button:disabled { cursor: not-allowed; opacity: 0.56; }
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
    background: linear-gradient(155deg, rgba(28, 22, 26, 0.78) 0%, rgba(14, 14, 19, 0.88) 100%);
    backdrop-filter: blur(22px) saturate(155%);
    -webkit-backdrop-filter: blur(22px) saturate(155%);
    border: 1px solid rgba(255, 255, 255, 0.13);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.18),
      0 22px 54px rgba(0, 0, 0, 0.62);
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
  .app-loader {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: grid;
    place-items: center;
    background: rgba(8, 8, 11, 0.92);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
    transition: opacity 280ms var(--ease), visibility 280ms var(--ease);
  }
  .app-loader.is-hidden {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }
  .loader-aura {
    position: absolute;
    top: 46%;
    left: 50%;
    width: 280px;
    height: 280px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(229, 9, 20, 0.34) 0%, rgba(92, 10, 20, 0.14) 50%, rgba(10, 10, 13, 0) 74%);
    filter: blur(14px);
    pointer-events: none;
    animation: loaderAura 2.6s var(--ease) infinite;
  }
  .loader-stage {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 14px;
  }
  .loader-lens {
    position: relative;
    overflow: hidden;
    width: 84px;
    height: 84px;
    border-radius: 22px;
    display: grid;
    place-items: center;
    background: linear-gradient(155deg, rgba(255, 255, 255, 0.14) 0%, rgba(24, 16, 20, 0.78) 100%);
  }
  .loader-lens img {
    width: 62px;
    height: 42px;
    object-fit: contain;
    filter: drop-shadow(0 6px 16px rgba(0, 0, 0, 0.55));
  }
  .loader-sheen {
    position: absolute;
    inset: 0;
    width: 55%;
    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.3) 50%, transparent 100%);
    animation: loaderSheen 1.5s var(--ease) infinite;
  }
  .loader-meta { display: grid; justify-items: center; gap: 2px; text-align: center; }
  .loader-brand { font-size: 17px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #FFFFFF; }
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
    background: linear-gradient(90deg, #FF5A65 0%, #E50914 55%, #8C0811 100%);
    animation: loaderFlow 1.25s var(--ease) infinite;
  }
  .app-header {
    position: sticky;
    top: 0;
    z-index: 35;
    padding-top: env(safe-area-inset-top);
    background: linear-gradient(180deg, rgba(10, 10, 13, 0.88) 0%, rgba(10, 10, 13, 0.52) 65%, rgba(10, 10, 13, 0) 100%);
    border-bottom: 1px solid transparent;
    transition: background-color 280ms var(--ease), border-color 280ms var(--ease), backdrop-filter 280ms var(--ease);
  }
  .app-header.is-scrolled {
    background: rgba(10, 10, 13, 0.92);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
    border-bottom-color: rgba(255, 255, 255, 0.08);
  }
  .header-inner {
    max-width: 1320px;
    margin: 0 auto;
    padding: 8px max(16px, env(safe-area-inset-right)) 8px max(16px, env(safe-area-inset-left));
    min-height: 58px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: nowrap;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    text-decoration: none;
    color: var(--text);
    font-weight: 800;
    font-size: clamp(14px, 3.6vw, 17px);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    min-height: 44px;
    flex-shrink: 0;
  }
  .brand-mark {
    width: 40px;
    height: 28px;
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
    filter: drop-shadow(0 2px 10px rgba(229, 9, 20, 0.35));
    display: block;
  }
  .brand:hover .brand-mark { transform: scale(1.07); }
  .header-capsule {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .avatar-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 8px;
    background: linear-gradient(135deg, #E50914 0%, #960812 100%);
    color: #FFFFFF;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.04em;
    box-shadow: 0 4px 12px rgba(229, 9, 20, 0.32);
  }
  .wrap {
    max-width: 1280px;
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
    border-radius: var(--radius-md);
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
    border-radius: var(--radius-sm);
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: var(--surface-btn);
    color: var(--text);
    font-family: inherit;
    font-size: 14px;
    font-weight: 700;
    text-decoration: none;
    white-space: nowrap;
    transition: background-color 200ms var(--ease), border-color 200ms var(--ease), transform 200ms var(--spring), color 200ms var(--ease);
  }
  .btn:hover:not(:disabled) { background: rgba(109, 109, 110, 0.56); border-color: rgba(255, 255, 255, 0.34); }
  .btn:active:not(:disabled) { transform: scale(0.97); }
  .btn-primary {
    background: var(--primary);
    border-color: rgba(255, 255, 255, 0.12);
    color: #FFFFFF;
    box-shadow: 0 8px 24px rgba(229, 9, 20, 0.34);
  }
  .btn-primary:hover:not(:disabled) {
    background: var(--primary-hover);
    border-color: rgba(255, 255, 255, 0.24);
  }
  .btn-white {
    background: #FFFFFF;
    border-color: #FFFFFF;
    color: #0A0A0D;
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.42);
  }
  .btn-white:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.86);
    border-color: rgba(255, 255, 255, 0.86);
    color: #0A0A0D;
  }
  .btn-ghost {
    background: transparent;
    border-color: rgba(255, 255, 255, 0.14);
    color: var(--text);
  }
  .btn-ghost:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
    border-color: rgba(255, 255, 255, 0.28);
  }
  .btn-icon {
    width: 44px;
    padding: 0;
    border-radius: var(--radius-sm);
  }
  .btn-danger {
    background: rgba(229, 9, 20, 0.18);
    border-color: #BE123C;
    color: #FECDD3;
  }
  .btn-danger:hover:not(:disabled) {
    background: rgba(229, 9, 20, 0.34);
    border-color: #FB7185;
  }
  .input {
    width: 100%;
    min-height: 46px;
    padding: 10px 14px;
    border-radius: var(--radius-sm);
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(15, 15, 21, 0.9);
    color: var(--text);
    font-family: inherit;
    font-size: 16px;
    transition: border-color 200ms var(--ease), box-shadow 200ms var(--ease), background-color 200ms var(--ease);
  }
  .input::placeholder { color: #8A8E9E; }
  .input:hover { border-color: rgba(255, 255, 255, 0.32); }
  .input:focus { border-color: var(--primary); background: rgba(20, 20, 28, 0.96); box-shadow: 0 0 0 3px rgba(229, 9, 20, 0.24); outline: none; }
  .muted { color: var(--muted); font-size: 14px; }
  .label { display: block; font-size: 13px; font-weight: 700; margin-bottom: 6px; color: #E2E4EC; }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: var(--text);
  }
  .tag-crimson {
    background: rgba(229, 9, 20, 0.22);
    border-color: rgba(229, 9, 20, 0.55);
    color: #FFD2D6;
  }
  .tag-mint {
    background: rgba(20, 83, 45, 0.52);
    border-color: rgba(74, 222, 128, 0.42);
    color: var(--tertiary);
  }
  .error-box {
    color: #FECACA;
    background: rgba(153, 27, 27, 0.34);
    border: 1px solid rgba(248, 113, 113, 0.52);
    border-radius: var(--radius-sm);
    padding: 10px 12px;
    font-size: 14px;
  }
  @media (min-width: 760px) {
    .wrap { padding: 26px max(28px, env(safe-area-inset-right)) 28px max(28px, env(safe-area-inset-left)); }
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
    background: rgba(4, 4, 7, 0.86);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    display: flex;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    align-items: center;
    justify-content: center;
    padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
    z-index: 60;
    transition: opacity 220ms var(--ease), visibility 220ms var(--ease);
  }
  .modal-backdrop.is-open { opacity: 1; visibility: visible; pointer-events: auto; }
  .modal-card {
    width: 100%;
    max-width: 920px;
    height: min(720px, 88dvh);
    min-height: 360px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    background: #14141B;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: var(--radius-md);
    padding: 18px;
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.8);
    transform: translateY(14px) scale(0.985);
    opacity: 0;
    transition: transform 260ms var(--ease), opacity 220ms var(--ease);
  }
  .modal-card > :not(.drive-grid) { flex-shrink: 0; }
  .modal-backdrop.is-open .modal-card { transform: translateY(0) scale(1); opacity: 1; }
  .drive-search-wrap {
    position: relative;
    flex: 1 1 200px;
    display: flex;
    align-items: center;
  }
  .drive-search-clear {
    position: absolute;
    right: 6px;
    min-width: 34px;
    min-height: 34px;
    border: 0;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.1);
    color: var(--text);
    font-size: 16px;
    font-weight: 700;
    display: none;
    align-items: center;
    justify-content: center;
  }
  .drive-search-clear:hover { background: rgba(255, 255, 255, 0.2); }
  .drive-grid {
    flex: 1 1 0%;
    min-height: 180px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-rows: max-content;
    align-content: start;
    gap: 12px;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding: 4px 2px;
  }
  @media (min-width: 680px) {
    .drive-grid { grid-template-columns: repeat(auto-fill, minmax(205px, 1fr)); gap: 14px; }
  }
  @keyframes skelSweep {
    from { transform: translateX(-100%); }
    to { transform: translateX(100%); }
  }
  .drive-skeleton {
    position: relative;
    overflow: hidden;
    min-height: 136px;
    aspect-ratio: 16 / 11;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background: var(--surface-low);
  }
  .drive-skeleton::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.07) 50%, transparent 100%);
    animation: skelSweep 1.15s var(--ease) infinite;
  }
  .drive-item {
    width: 100%;
    text-align: left;
    padding: 0;
    border-radius: var(--radius-sm);
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: #1A1A23;
    color: var(--text);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    transition: transform 220ms var(--ease), border-color 220ms var(--ease), box-shadow 220ms var(--ease);
  }
  .drive-item:hover {
    border-color: var(--primary);
    transform: translateY(-3px);
    box-shadow: 0 14px 28px rgba(0, 0, 0, 0.55);
  }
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
  .drive-item:hover .drive-thumb img { transform: scale(1.06); }
  .drive-dur {
    position: absolute;
    right: 6px;
    bottom: 6px;
    background: rgba(8, 8, 11, 0.88);
    color: #FFFFFF;
    padding: 2px 6px;
    border-radius: 5px;
    font-size: 11px;
    font-weight: 600;
  }
  .drive-info { padding: 10px 11px; min-width: 0; display: grid; gap: 3px; }
  .drive-title {
    font-size: 13px;
    font-weight: 700;
    line-height: 1.35;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .wo-select {
    appearance: none;
    -webkit-appearance: none;
    min-height: 40px;
    padding: 8px 34px 8px 13px;
    border-radius: var(--radius-sm);
    border: 1px solid rgba(255, 255, 255, 0.18);
    background-color: #181822;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 16 16' fill='none' stroke='%23E2E4EC' stroke-width='2'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 11px center;
    color: var(--text);
    font-family: inherit;
    font-size: 13.5px;
    font-weight: 700;
    cursor: pointer;
    max-width: 100%;
    transition: border-color 200ms var(--ease), background-color 200ms var(--ease), box-shadow 200ms var(--ease);
  }
  .wo-select:hover { border-color: rgba(255, 255, 255, 0.34); background-color: #20202D; }
  .wo-select:focus {
    outline: none;
    border-color: var(--primary);
    box-shadow: 0 0 0 3px rgba(229, 9, 20, 0.24);
  }
  .drive-series-bar {
    display: none;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .drive-series-bar .wo-select {
    flex: 1 1 150px;
    min-width: 0;
  }
`;

const DRIVE_MODAL_HTML = `
  <div id="drive-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="drive-modal-title">
    <div class="modal-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
        <div>
          <h2 id="drive-modal-title" style="font-size:19px; font-weight:800;">Katalog Film Drive</h2>
          <div id="drive-status" class="muted" style="font-size:13px;" aria-live="polite"></div>
        </div>
        <button id="close-modal-btn" class="btn btn-ghost" type="button">Tutup</button>
      </div>
      <form id="drive-search-form" style="display:flex; gap:8px; flex-wrap:wrap;">
        <label class="sr-only" for="drive-search-input">Cari judul film</label>
        <div class="drive-search-wrap">
          <input id="drive-search-input" class="input" type="search" enterkeyhint="search" placeholder="Cari judul film di Google Drive..." style="padding-right: 44px;" />
          <button id="drive-search-clear" class="drive-search-clear" type="button" aria-label="Hapus pencarian">×</button>
        </div>
        <button class="btn btn-primary" type="submit">Cari</button>
      </form>
      <div id="drive-series-bar" class="drive-series-bar">
        <label class="sr-only" for="drive-series-select">Pilih Series</label>
        <select id="drive-series-select" class="wo-select" aria-label="Pilih Series">
          <option value="">Semua Film (Bukan Series)</option>
        </select>
        <label class="sr-only" for="drive-season-select">Pilih Season</label>
        <select id="drive-season-select" class="wo-select" aria-label="Pilih Season" style="display:none;"></select>
      </div>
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
  sharedDriveMode?: boolean;
  driveLabel?: string;
  activeSource?: "admin" | "personal";
  personalGoogleUser?: { name: string } | null;
  canUsePersonalOAuth?: boolean;
  tmdbEnabled?: boolean;
}): string {
  const isShared = Boolean(opts.sharedDriveMode);
  const personalUser = opts.personalGoogleUser ?? (!isShared ? opts.googleUser : null);
  const activeSource: "admin" | "personal" = opts.activeSource ?? (isShared ? "admin" : "personal");
  const hasPersonal = Boolean(personalUser);
  const driveLabel = opts.driveLabel || opts.googleUser?.name || "watchoutadmin@gmail.com";
  const hasCatalog = Boolean(isShared || hasPersonal);
  const canUsePersonalOAuth = Boolean(opts.canUsePersonalOAuth);
  const initials = opts.appUser ? opts.appUser.slice(0, 2).toUpperCase() : "";
  const isDash = Boolean(opts.configured && opts.appUser);
  const headerRight = opts.appUser
    ? `<button id="header-search-btn" class="btn btn-icon btn-ghost" type="button" aria-label="${isShared ? "Cari film di katalog" : "Cari film di Google Drive"}" title="Cari film">
         <svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
           <circle cx="7" cy="7" r="4.5" />
           <path d="M10.5 10.5L14 14" />
         </svg>
       </button>
       <button id="install-app-btn" class="btn btn-ghost" type="button" style="display:none; padding:8px 12px; font-size:13px;">Pasang</button>
       <span class="avatar-badge" title="${escHtml(opts.appUser)}">${escHtml(initials)}</span>
       <form method="POST" action="/auth/logout" style="margin:0;">
         <button class="btn btn-ghost" type="submit" style="min-height:40px; padding:8px 12px; font-size:13px;">Keluar</button>
       </form>`
    : `<button id="install-app-btn" class="btn btn-ghost" type="button" style="display:none; min-height:40px;">Pasang</button>`;

  const content = !opts.configured
    ? `
      <section class="card" style="max-width: 580px; margin: 40px auto 0;">
        <span class="tag tag-crimson">Konfigurasi Diperlukan</span>
        <h1 style="margin-top: 12px; font-size: clamp(24px, 4vw, 32px);">Lengkapi Pengaturan Server</h1>
        <p class="muted" style="margin: 10px 0 0;">
          Setel <code>APP_USERS</code> bersama <code>GOOGLE_SERVICE_ACCOUNT_JSON</code> (Drive admin terpusat) atau <code>GOOGLE_CLIENT_ID</code> &amp; <code>GOOGLE_CLIENT_SECRET</code> di environment server, lalu jalankan ulang.
        </p>
      </section>`
    : !opts.appUser
    ? `
      <section class="login-shell">
        <div class="login-backdrop" aria-hidden="true"></div>
        <div class="login-hero">
          <div class="login-logo-badge js-login-stagger">
            <img src="/logo.png" alt="Logo Watch-Out" width="98" height="66" fetchpriority="high" />
          </div>
          <h1 class="login-title js-login-stagger">Masuk ke Watch-Out</h1>
          <p class="muted login-sub js-login-stagger">Nonton bareng film Google Drive dengan sinkronisasi privat dan chat realtime.</p>
        </div>

        <div class="login-glass-card liquid-glass js-login-card">
          <form id="login-form" style="display:grid; gap:15px;">
            <div class="js-login-field">
              <label class="label" for="username">Username</label>
              <input id="username" class="input" type="text" required autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" placeholder="Masukkan username" />
            </div>
            <div class="js-login-field">
              <label class="label" for="password">Password</label>
              <div class="pass-wrap">
                <input id="password" class="input" type="password" required autocomplete="current-password" enterkeyhint="done" placeholder="Masukkan password" style="padding-right: 78px;" />
                <button id="toggle-pass" class="pass-toggle" type="button" aria-label="Tampilkan password" aria-pressed="false">Lihat</button>
              </div>
            </div>
            <div id="login-err" class="error-box" role="alert" style="display:none;"></div>
            <button id="login-btn" class="btn btn-primary js-login-field" type="submit" style="width:100%; min-height:48px; margin-top:4px; font-size:15px;">Masuk</button>
          </form>
        </div>
      </section>
      <script>
        const loginForm = document.getElementById("login-form");
        const loginErr = document.getElementById("login-err");
        const loginBtn = document.getElementById("login-btn");
        const passInput = document.getElementById("password");
        const togglePass = document.getElementById("toggle-pass");

        window.addEventListener("DOMContentLoaded", () => {
          if (!window.gsap) return;
          const mm = window.gsap.matchMedia();
          mm.add({ reduceMotion: "(prefers-reduced-motion: reduce)" }, (ctx) => {
            if (ctx.conditions.reduceMotion) return;
            const tl = window.gsap.timeline({ defaults: { ease: "power3.out" } });
            tl.addLabel("intro", 0)
              .from(".js-login-stagger", { y: 18, autoAlpha: 0, duration: 0.52, stagger: 0.08, clearProps: "transform" }, "intro")
              .from(".js-login-card", { y: 24, scale: 0.985, autoAlpha: 0, duration: 0.56, clearProps: "transform" }, "intro+=0.14")
              .from(".js-login-field", { y: 12, autoAlpha: 0, duration: 0.4, stagger: 0.06, clearProps: "transform" }, "<0.12");
          });
        });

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
            if (window.gsap && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
              const card = document.querySelector(".js-login-card");
              if (card) {
                window.gsap.fromTo(card, { x: -7 }, { x: 0, duration: 0.42, ease: "elastic.out(1, 0.35)", overwrite: "auto" });
              }
            }
            loginBtn.disabled = false;
            loginBtn.textContent = "Masuk";
          }
        });
      </script>`
    : `
      <section id="spotlight" class="nf-billboard">
        <div class="nf-billboard-media" aria-hidden="true">
          <div class="nf-billboard-fallback"></div>
          <img id="spotlight-bg" class="spotlight-bg" width="1280" height="720" referrerpolicy="no-referrer" alt="" />
          <div class="nf-scrim-left"></div>
          <div class="nf-scrim-bottom"></div>
        </div>

        <div class="nf-billboard-inner">
          <div class="nf-hero-copy">
            <div class="nf-status-row js-hero-el">
              ${isShared
                ? `<div class="nf-source-switcher" role="group" aria-label="Pilih sumber katalog film">
                     <button id="source-admin-btn" type="button" class="nf-source-btn${activeSource === "admin" ? " is-active" : ""}" aria-pressed="${activeSource === "admin"}">
                       <span class="nf-dot is-connected" aria-hidden="true"></span>
                       <span>Katalog Admin</span>
                       <span class="nf-drive-account mono">${escHtml(driveLabel)}</span>
                     </button>
                     <button id="source-personal-btn" type="button" class="nf-source-btn${activeSource === "personal" ? " is-active" : ""}" aria-pressed="${activeSource === "personal"}" title="${hasPersonal ? `Google Drive: ${escHtml(personalUser!.name)}` : "Hubungkan Google Drive pribadi"}">
                       <span id="personal-drive-dot" class="nf-dot ${hasPersonal ? "is-connected" : "is-disconnected"}" aria-label="${hasPersonal ? "Tersambung" : "Tidak tersambung"}"></span>
                       <span>Source : Drive</span>
                       ${hasPersonal ? `<span id="personal-drive-name" class="nf-drive-account">${escHtml(personalUser!.name)}</span>` : `<span id="personal-drive-name" class="nf-drive-account" style="display:none;"></span>`}
                     </button>
                   </div>`
                : `<span class="nf-drive-pill ${hasCatalog ? "is-ready" : "is-missing"}">
                     <span class="nf-dot" aria-hidden="true"></span>
                     <span>${opts.googleUser ? `Google Drive: ${escHtml(opts.googleUser.name)}` : "Google Drive belum terhubung"}</span>
                   </span>`}
              <span id="spotlight-rating" class="nf-rating-pill mono" style="display:none;"></span>
              <span id="spotlight-genre" class="nf-meta-pill" style="display:none;"></span>
              <span id="spotlight-meta" class="nf-meta-pill mono" style="display:none;"></span>
            </div>

            <h1 id="spotlight-title" class="nf-hero-title js-hero-el">
              ${isShared && activeSource === "admin"
                ? "Katalog Film Watch-Out"
                : hasCatalog
                ? "Pilih Film untuk Nonton Bareng"
                : "Hubungkan Google Drive Anda"}
            </h1>
            <p id="spotlight-desc" class="nf-hero-desc js-hero-el">
              ${isShared && activeSource === "admin"
                ? "Langsung pilih film dari koleksi Drive admin tanpa login Google, lalu buat room privat dalam satu ketukan."
                : hasCatalog
                ? "Pilih judul dari koleksi Drive di bawah atau buka katalog lengkap, lalu buat room privat dalam satu ketukan."
                : "Hubungkan akun Google Drive untuk menjelajahi koleksi film Anda langsung dari beranda."}
            </p>

            <div class="quick-dock nf-hero-actions js-hero-el" role="toolbar" aria-label="Aksi utama Watch-Out">
              <button id="hero-create-btn" class="btn btn-white nf-cta-play" type="button" style="display:none;">
                <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M3.5 2.2v11.6L13.5 8 3.5 2.2z" />
                </svg>
                <span id="hero-create-label">Buat Room Privat</span>
              </button>

              <button id="pick-drive-btn" class="btn btn-primary nf-cta-browse" type="button">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M3.5 2.2v11.6L13.5 8 3.5 2.2z" />
                </svg>
                <span id="pick-drive-label">${isShared ? "Jelajahi Katalog" : opts.googleUser ? "Pilih Film Drive" : "Hubungkan Google Drive"}</span>
              </button>

              <button id="toggle-link-btn" class="btn nf-cta-secondary" type="button" aria-expanded="false" aria-controls="manual-link-panel">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="M6.5 9.5l3-3M5 11a3 3 0 010-4.2l1.6-1.6a3 3 0 014.2 4.2M11 5a3 3 0 010 4.2L9.4 10.8a3 3 0 01-4.2-4.2" />
                </svg>
                <span>Link Manual</span>
              </button>
            </div>

            <div id="hero-err" class="error-box" role="alert" style="display:none; margin-top:14px; max-width:520px;"></div>
          </div>
        </div>
      </section>

      <div class="nf-container">
        <section id="manual-link-panel" class="nf-manual-panel liquid-glass" hidden>
          <form id="create-form" style="display:grid; gap:10px; min-width:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <label class="label" for="drive-input" style="margin:0;">Tempel Link atau ID File Google Drive</label>
              <button id="close-manual-btn" class="btn btn-ghost" type="button" style="min-height:36px; padding:4px 10px; font-size:12px;">Tutup</button>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap; min-width:0;">
              <input
                id="drive-input"
                class="input"
                type="text"
                required
                enterkeyhint="go"
                placeholder="https://drive.google.com/file/d/.../view"
                style="flex: 1 1 240px; min-width: 0;"
              />
              <button id="submit-btn" class="btn btn-primary" type="submit">Buat Room Privat</button>
            </div>
            <div id="err" class="error-box" role="alert" style="display:none;"></div>
          </form>
        </section>

        <section id="rooms-section" class="nf-section js-section">
          <div class="nf-row-head">
            <div class="nf-row-title-wrap">
              <span class="nf-live-dot" aria-hidden="true"></span>
              <h2 class="nf-row-title">Room Sedang Berjalan</h2>
              <span id="rooms-count" class="nf-row-count mono">0 aktif</span>
            </div>
            <button id="refresh-rooms-btn" class="btn btn-icon btn-ghost" type="button" aria-label="Segarkan daftar room" title="Segarkan daftar room">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M13.5 8a5.5 5.5 0 11-1.4-3.7M13.5 2.5v3h-3" />
              </svg>
            </button>
          </div>
          <p id="rooms-status" class="nf-row-empty" aria-live="polite">Memuat room aktif...</p>
          <div id="rooms-list" class="nf-rooms-grid"></div>
        </section>

        ${hasCatalog
          ? `<section id="latest-section" class="nf-section js-section" style="display:none;">
              <div class="nf-row-head">
                <div class="nf-row-title-wrap">
                  <h2 class="nf-row-title">Film Terbaru</h2>
                  <span id="latest-count" class="nf-row-count mono"></span>
                </div>
                <div class="nf-strip-nav" aria-label="Navigasi geser Film Terbaru">
                  <button id="latest-prev-btn" class="nf-strip-btn" type="button" aria-label="Geser Film Terbaru ke kiri" disabled>
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M10 3.5L5.5 8 10 12.5" />
                    </svg>
                  </button>
                  <button id="latest-next-btn" class="nf-strip-btn" type="button" aria-label="Geser Film Terbaru ke kanan" disabled>
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M6 3.5L10.5 8 6 12.5" />
                    </svg>
                  </button>
                </div>
              </div>
              <div class="nf-latest-wrap">
                <div id="latest-rail" class="nf-latest-rail" role="list" aria-label="Daftar Film Terbaru"></div>
              </div>
            </section>

            <section id="series-section" class="nf-section js-section" style="display:none;">
              <div class="nf-row-head nf-catalog-head">
                <div class="nf-row-title-wrap">
                  <h2 class="nf-row-title">Series</h2>
                  <span id="series-count" class="nf-row-count mono"></span>
                </div>
                <div class="nf-catalog-controls">
                  <form id="series-quick-form" class="nf-quick-search" role="search">
                    <label class="sr-only" for="series-quick-search">Filter cepat judul series</label>
                    <svg class="nf-quick-search-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                      <circle cx="7" cy="7" r="4.5" />
                      <path d="M10.5 10.5L14 14" />
                    </svg>
                    <input id="series-quick-search" class="nf-quick-input" type="search" enterkeyhint="search" placeholder="Filter judul series..." autocomplete="off" />
                    <button id="series-quick-clear" class="nf-quick-clear" type="button" aria-label="Hapus filter series">×</button>
                  </form>
                </div>
              </div>
              <div id="series-grid" class="nf-rail" role="list" aria-label="Daftar Series"></div>
              <div id="series-empty" class="nf-row-empty" style="display:none;"></div>
            </section>

            <section id="catalog-section" class="nf-section js-section">
              <div class="nf-row-head nf-catalog-head">
                <div class="nf-row-title-wrap">
                  <h2 class="nf-row-title">Movies</h2>
                  <span id="catalog-count" class="nf-row-count mono"></span>
                </div>
                <div class="nf-catalog-controls">
                  <form id="catalog-quick-form" class="nf-quick-search" role="search">
                    <label class="sr-only" for="catalog-quick-search">Filter cepat judul movies</label>
                    <svg class="nf-quick-search-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                      <circle cx="7" cy="7" r="4.5" />
                      <path d="M10.5 10.5L14 14" />
                    </svg>
                    <input id="catalog-quick-search" class="nf-quick-input" type="search" enterkeyhint="search" placeholder="Filter judul movies..." autocomplete="off" />
                    <button id="catalog-quick-clear" class="nf-quick-clear" type="button" aria-label="Hapus filter">×</button>
                  </form>
                  <button id="catalog-refresh-btn" class="btn btn-icon btn-ghost" type="button" aria-label="Muat ulang katalog film" title="Muat ulang katalog">
                    <svg id="catalog-refresh-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                      <path d="M13.5 8a5.5 5.5 0 11-1.4-3.7M13.5 2.5v3h-3" />
                    </svg>
                  </button>
                  <button id="open-catalog-btn" class="btn btn-ghost" type="button" style="min-height:40px; padding:8px 14px; font-size:13px;">Cari Drive</button>
                </div>
              </div>
              <div id="catalog-rail" class="nf-rail" role="list" aria-label="Daftar Movies"></div>
              <div id="catalog-empty" class="nf-row-empty" style="display:none;"></div>
              <div id="catalog-more-wrap" class="nf-more-wrap" style="display:none;">
                <button id="catalog-more-btn" class="btn btn-ghost" type="button">Muat Lebih Banyak</button>
              </div>
              <div id="catalog-sentinel" aria-hidden="true" style="height:1px;"></div>
            </section>`
          : `<section class="nf-connect-banner js-section">
              <div>
                <h2 class="nf-row-title">Katalog Film Google Drive</h2>
                <p class="muted" style="margin:4px 0 0;">Hubungkan akun Google Drive untuk menampilkan daftar film langsung di sini dengan preview poster.</p>
              </div>
              <a class="btn btn-primary" href="/auth/google?next=picker">Hubungkan Drive</a>
            </section>`}
      </div>

      ${DRIVE_MODAL_HTML}

      <div id="movie-sheet-modal" class="modal-backdrop movie-sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="movie-sheet-title">
        <div class="movie-sheet-card">
          <div class="movie-sheet-stage">
            <span class="movie-sheet-handle" aria-hidden="true"></span>
            <img id="movie-sheet-bg" class="movie-sheet-bg" alt="" referrerpolicy="no-referrer" />
            <div id="movie-sheet-trailer-wrap" class="movie-sheet-trailer-wrap" aria-hidden="true"></div>
            <div class="movie-sheet-scrim" aria-hidden="true"></div>
            <button id="movie-sheet-mute-btn" class="movie-sheet-icon-btn movie-sheet-mute-btn" type="button" aria-label="Aktifkan suara trailer" aria-pressed="false" style="display:none;">
              <svg id="movie-sheet-vol-off" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
              <svg id="movie-sheet-vol-on" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:none;">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 010 7.07" />
                <path d="M19.07 4.93a10 10 0 010 14.14" />
              </svg>
            </button>
            <button id="movie-sheet-close-x" class="movie-sheet-icon-btn movie-sheet-close-x" type="button" aria-label="Tutup detail film">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
          <div class="movie-sheet-body">
            <div class="movie-sheet-hero-row">
              <div class="movie-sheet-poster-frame">
                <img id="movie-sheet-poster" class="movie-sheet-poster" width="240" height="360" alt="" referrerpolicy="no-referrer" />
                <div id="movie-sheet-poster-empty" class="movie-sheet-poster-empty" style="display:none;">POSTER</div>
              </div>
              <div class="movie-sheet-details">
                <h2 id="movie-sheet-title" class="movie-sheet-title">Film</h2>
                <div class="movie-sheet-meta-row">
                  <span id="movie-sheet-rating" class="movie-sheet-rating mono" style="display:none;">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                    <span id="movie-sheet-rating-val"></span>
                  </span>
                  <span id="movie-sheet-quality" class="movie-sheet-chip mono" style="display:none;"></span>
                  <span id="movie-sheet-genre" class="movie-sheet-chip" style="display:none;"></span>
                  <span id="movie-sheet-dur" class="movie-sheet-chip mono" style="display:none;"></span>
                </div>
                <p id="movie-sheet-overview" class="movie-sheet-overview"></p>
              </div>
            </div>
            <div id="movie-sheet-episodes-wrap" class="movie-sheet-episodes-wrap" style="display:none;">
              <div class="movie-sheet-ep-bar">
                <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                  <h3 class="movie-sheet-ep-heading">Episode</h3>
                  <span id="series-ep-count" class="muted mono" style="font-size:11.5px;"></span>
                </div>
                <label class="sr-only" for="series-season-select">Pilih Season</label>
                <select id="series-season-select" class="wo-select movie-sheet-season-select" aria-label="Pilih Season"></select>
              </div>
              <div id="series-episode-list" class="series-ep-list" role="listbox" aria-label="Daftar Episode"></div>
            </div>
            <div id="movie-sheet-err" class="error-box" role="alert" style="display:none;"></div>
            <div class="movie-sheet-actions">
              <button id="movie-sheet-create-btn" class="btn btn-primary movie-sheet-cta-primary" type="button">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M3.5 2.2v11.6L13.5 8 3.5 2.2z" />
                </svg>
                <span id="movie-sheet-create-label">Buat Room Privat</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <script>
        const HAS_GOOGLE = ${hasCatalog};
        const SHARED_DRIVE = ${isShared};
        const CAN_PERSONAL_OAUTH = ${canUsePersonalOAuth};
        const TMDB_ENABLED = ${Boolean(opts.tmdbEnabled)};
        const DRIVE_LABEL = ${safeJson(driveLabel)};
        let activeSource = ${safeJson(activeSource)};
        let personalConnected = ${hasPersonal};
        const sourceAdminBtn = document.getElementById("source-admin-btn");
        const sourcePersonalBtn = document.getElementById("source-personal-btn");
        const personalDriveDot = document.getElementById("personal-drive-dot");
        const personalDriveName = document.getElementById("personal-drive-name");

        function isUsingAdminSource() {
          return SHARED_DRIVE && activeSource === "admin";
        }

        function syncSourceButtonsUi() {
          if (sourceAdminBtn) {
            const onAdmin = activeSource === "admin";
            sourceAdminBtn.classList.toggle("is-active", onAdmin);
            sourceAdminBtn.setAttribute("aria-pressed", String(onAdmin));
          }
          if (sourcePersonalBtn) {
            const onPersonal = activeSource === "personal";
            sourcePersonalBtn.classList.toggle("is-active", onPersonal);
            sourcePersonalBtn.setAttribute("aria-pressed", String(onPersonal));
          }
          if (personalDriveDot) {
            personalDriveDot.classList.toggle("is-connected", personalConnected);
            personalDriveDot.classList.toggle("is-disconnected", !personalConnected);
            personalDriveDot.setAttribute("aria-label", personalConnected ? "Tersambung" : "Tidak tersambung");
          }
          if (personalDriveName && !personalConnected) {
            personalDriveName.style.display = "none";
          }
          const modalTitleEl = document.getElementById("drive-modal-title");
          if (modalTitleEl) {
            modalTitleEl.textContent = isUsingAdminSource() ? "Katalog Film Watch-Out" : "Google Drive Pribadi";
          }
          if (searchInput) {
            searchInput.placeholder = isUsingAdminSource()
              ? "Cari judul film di katalog admin..."
              : "Cari judul film di Google Drive Anda...";
          }
        }

        async function switchDriveSource(nextSource) {
          if (nextSource === "personal" && !personalConnected) {
            if (!CAN_PERSONAL_OAUTH) {
              heroErrEl.textContent = "Google OAuth belum dikonfigurasi di server.";
              heroErrEl.style.display = "block";
              return;
            }
            if (window.__woShowLoader) window.__woShowLoader("Menghubungkan Google Drive pribadi...");
            location.href = "/auth/google?next=personal";
            return;
          }
          if (nextSource === activeSource) return;
          activeSource = nextSource;
          syncSourceButtonsUi();
          heroErrEl.style.display = "none";

          const activeBtn = nextSource === "admin" ? sourceAdminBtn : sourcePersonalBtn;
          if (activeBtn && window.gsap && !reducedMotion) {
            window.gsap.fromTo(
              activeBtn,
              { scale: 0.96 },
              { scale: 1, duration: 0.28, ease: "back.out(1.8)", overwrite: "auto", clearProps: "transform" },
            );
          }

          try {
            const res = await fetch("/api/drive/source", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ source: nextSource }),
            });
            if (res.status === 401 && nextSource === "personal") {
              personalConnected = false;
              activeSource = "admin";
              syncSourceButtonsUi();
              if (CAN_PERSONAL_OAUTH) {
                if (window.__woShowLoader) window.__woShowLoader("Menghubungkan ulang Google Drive pribadi...");
                location.href = "/auth/google?next=personal";
              }
              return;
            }
          } catch {}

          selectedVideo = null;
          cachedInitialFiles = null;
          cachedInitialNextToken = null;
          catalogTotalCount = null;
          cachedSeriesList = [];
          seriesDetailCache.clear();
          if (catalogQuickInput) catalogQuickInput.value = "";
          if (catalogQuickClear) catalogQuickClear.style.display = "none";
          if (seriesQuickInput) seriesQuickInput.value = "";
          if (seriesQuickClear) seriesQuickClear.style.display = "none";
          if (seriesSection) seriesSection.style.display = "none";
          if (latestSection) latestSection.style.display = "none";
          if (spotTitle) spotTitle.textContent = isUsingAdminSource() ? "Katalog Film Watch-Out" : "Google Drive Pribadi";
          if (spotDesc) {
            spotDesc.textContent = isUsingAdminSource()
              ? "Langsung pilih film dari koleksi Drive admin tanpa login Google, lalu buat room privat dalam satu ketukan."
              : "Pilih judul dari koleksi Google Drive pribadi Anda di bawah, lalu buat room privat dalam satu ketukan.";
          }
          if (spotMeta) spotMeta.style.display = "none";
          if (spotRating) spotRating.style.display = "none";
          if (spotGenre) spotGenre.style.display = "none";
          if (heroCreateBtn) heroCreateBtn.style.display = "none";
          loadHomeLatest();
          loadHomeCatalog({ force: true });
          loadHomeSeries();
        }

        const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const headerEl = document.querySelector(".app-header");
        const form = document.getElementById("create-form");
        const input = document.getElementById("drive-input");
        const errEl = document.getElementById("err");
        const heroErrEl = document.getElementById("hero-err");
        const btn = document.getElementById("submit-btn");
        const heroCreateBtn = document.getElementById("hero-create-btn");
        const heroCreateLabel = document.getElementById("hero-create-label");
        const pickBtn = document.getElementById("pick-drive-btn");
        const pickBtnLabel = document.getElementById("pick-drive-label");
        const headerSearchBtn = document.getElementById("header-search-btn");
        const toggleLinkBtn = document.getElementById("toggle-link-btn");
        const manualPanel = document.getElementById("manual-link-panel");
        const closeManualBtn = document.getElementById("close-manual-btn");
        const modal = document.getElementById("drive-modal");
        const modalCard = modal.querySelector(".modal-card");
        const closeModalBtn = document.getElementById("close-modal-btn");
        const searchForm = document.getElementById("drive-search-form");
        const searchInput = document.getElementById("drive-search-input");
        const searchClearBtn = document.getElementById("drive-search-clear");
        const driveStatus = document.getElementById("drive-status");
        const driveGrid = document.getElementById("drive-grid");
        const moreBtn = document.getElementById("drive-more-btn");
        const spotTitle = document.getElementById("spotlight-title");
        const spotDesc = document.getElementById("spotlight-desc");
        const spotMeta = document.getElementById("spotlight-meta");
        const spotRating = document.getElementById("spotlight-rating");
        const spotGenre = document.getElementById("spotlight-genre");
        const spotBg = document.getElementById("spotlight-bg");
        const roomsListEl = document.getElementById("rooms-list");
        const roomsStatusEl = document.getElementById("rooms-status");
        const roomsCountEl = document.getElementById("rooms-count");
        const refreshRoomsBtn = document.getElementById("refresh-rooms-btn");
        const catalogRail = document.getElementById("catalog-rail");
        const catalogCountEl = document.getElementById("catalog-count");
        const catalogEmptyEl = document.getElementById("catalog-empty");
        const catalogQuickForm = document.getElementById("catalog-quick-form");
        const catalogQuickInput = document.getElementById("catalog-quick-search");
        const catalogQuickClear = document.getElementById("catalog-quick-clear");
        const catalogRefreshBtn = document.getElementById("catalog-refresh-btn");
        const catalogRefreshIcon = document.getElementById("catalog-refresh-icon");
        const catalogMoreWrap = document.getElementById("catalog-more-wrap");
        const catalogMoreBtn = document.getElementById("catalog-more-btn");
        const catalogSentinel = document.getElementById("catalog-sentinel");
        const openCatalogBtn = document.getElementById("open-catalog-btn");
        const latestSection = document.getElementById("latest-section");
        const latestCountEl = document.getElementById("latest-count");
        const latestRail = document.getElementById("latest-rail");
        const latestPrevBtn = document.getElementById("latest-prev-btn");
        const latestNextBtn = document.getElementById("latest-next-btn");
        const seriesSection = document.getElementById("series-section");
        const seriesCountEl = document.getElementById("series-count");
        const seriesGrid = document.getElementById("series-grid");
        const seriesEmptyEl = document.getElementById("series-empty");
        const seriesQuickForm = document.getElementById("series-quick-form");
        const seriesQuickInput = document.getElementById("series-quick-search");
        const seriesQuickClear = document.getElementById("series-quick-clear");
        const seriesSeasonSelect = document.getElementById("series-season-select");
        const seriesEpCount = document.getElementById("series-ep-count");
        const seriesEpList = document.getElementById("series-episode-list");
        const movieSheetModal = document.getElementById("movie-sheet-modal");
        const movieSheetCard = movieSheetModal ? movieSheetModal.querySelector(".movie-sheet-card") : null;
        const movieSheetStage = movieSheetModal ? movieSheetModal.querySelector(".movie-sheet-stage") : null;
        const movieSheetBg = document.getElementById("movie-sheet-bg");
        const movieSheetTrailerWrap = document.getElementById("movie-sheet-trailer-wrap");
        const movieSheetMuteBtn = document.getElementById("movie-sheet-mute-btn");
        const movieSheetVolOff = document.getElementById("movie-sheet-vol-off");
        const movieSheetVolOn = document.getElementById("movie-sheet-vol-on");
        const movieSheetCloseX = document.getElementById("movie-sheet-close-x");
        const movieSheetPoster = document.getElementById("movie-sheet-poster");
        const movieSheetPosterEmpty = document.getElementById("movie-sheet-poster-empty");
        const movieSheetTitle = document.getElementById("movie-sheet-title");
        const movieSheetRating = document.getElementById("movie-sheet-rating");
        const movieSheetRatingVal = document.getElementById("movie-sheet-rating-val");
        const movieSheetQuality = document.getElementById("movie-sheet-quality");
        const movieSheetGenre = document.getElementById("movie-sheet-genre");
        const movieSheetDur = document.getElementById("movie-sheet-dur");
        const movieSheetOverview = document.getElementById("movie-sheet-overview");
        const movieSheetEpisodesWrap = document.getElementById("movie-sheet-episodes-wrap");
        const movieSheetErr = document.getElementById("movie-sheet-err");
        const movieSheetCreateBtn = document.getElementById("movie-sheet-create-btn");
        const movieSheetCreateLabel = document.getElementById("movie-sheet-create-label");
        const trailerCache = new Map();
        let activeMovieSheetItem = null;
        let activeMovieSheetKind = "movie";
        let selectedSeriesEpisode = null;
        let movieSheetOpener = null;
        let movieSheetMuted = true;
        let movieSheetReqSeq = 0;
        const driveSeriesBar = document.getElementById("drive-series-bar");
        const driveSeriesSelect = document.getElementById("drive-series-select");
        const driveSeasonSelect = document.getElementById("drive-season-select");
        let isLoadingMoreHome = false;
        let cachedSeriesList = [];
        const seriesDetailCache = new Map();
        let activeSeriesItem = null;
        const TMDB_STORAGE_KEY = "wo_tmdb_cache_v2";
        const TMDB_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
        const tmdbMap = new Map();
        const tmdbPending = new Set();

        function detectQualityBadge(name) {
          const s = String(name || "");
          if (/blu-?ray|bdrip|brrip|remux/i.test(s)) return { text: "BLU-RAY", cls: "is-bluray" };
          if (/web-?dl|webrip/i.test(s)) return { text: "WEB-DL", cls: "is-webdl" };
          if (/2160p|\b4k\b|uhd/i.test(s)) return { text: "4K", cls: "is-4k" };
          if (/1080p|720p|hdrip|hdtv|\bhd\b/i.test(s)) return { text: "HD", cls: "is-hd" };
          return { text: "HD", cls: "is-hd" };
        }

        function formatCardTitle(meta, fallbackName) {
          const base = (meta && meta.title) || cleanTitle(fallbackName);
          const yr = meta && meta.year;
          if (yr && !base.includes(yr)) return base + " (" + yr + ")";
          return base;
        }

        (function loadTmdbStorage() {
          if (!TMDB_ENABLED) return;
          try {
            const raw = JSON.parse(localStorage.getItem(TMDB_STORAGE_KEY) || "null");
            if (!raw || typeof raw !== "object") return;
            const now = Date.now();
            for (const [k, entry] of Object.entries(raw)) {
              if (entry && entry.v && typeof entry.t === "number" && now - entry.t < TMDB_CACHE_TTL_MS) {
                tmdbMap.set(k, entry.v);
              }
            }
          } catch {}
        })();

        function saveTmdbStorage() {
          if (!TMDB_ENABLED) return;
          try {
            const out = {};
            const now = Date.now();
            let count = 0;
            for (const [k, v] of tmdbMap.entries()) {
              if (!v) continue;
              out[k] = { v, t: now };
              if (++count >= 250) break;
            }
            localStorage.setItem(TMDB_STORAGE_KEY, JSON.stringify(out));
          } catch {}
        }

        function isTmdbActive() {
          return TMDB_ENABLED && isUsingAdminSource();
        }

        function getTmdbMeta(id) {
          if (!isTmdbActive()) return null;
          return tmdbMap.get(id) || null;
        }

        function applyTmdbToHero(v, animateBg = false) {
          if (!v) return;
          const meta = getTmdbMeta(v.id);
          const metaStr = [fmtDuration(v.videoMediaMetadata?.durationMillis), fmtBytes(v.size)].filter(Boolean).join(" | ") || v.mimeType;
          const displayTitle = (meta && meta.title) || cleanTitle(v.name);

          spotTitle.textContent = displayTitle;
          spotTitle.title = v.name;
          spotDesc.textContent = (meta && meta.overview)
            ? meta.overview
            : "Siap ditonton bareng secara sinkron. Tekan Buat Room Privat lalu bagikan link undangannya.";
          spotMeta.textContent = metaStr;
          spotMeta.style.display = "inline-flex";

          if (spotRating) {
            if (meta && typeof meta.rating === "number" && meta.rating > 0) {
              spotRating.textContent = "★ " + meta.rating.toFixed(1);
              spotRating.style.display = "inline-flex";
            } else {
              spotRating.style.display = "none";
            }
          }
          if (spotGenre) {
            const gText = [meta && meta.year, meta && Array.isArray(meta.genres) ? meta.genres.slice(0, 2).join(", ") : ""].filter(Boolean).join(" | ");
            if (gText) {
              spotGenre.textContent = gText;
              spotGenre.style.display = "inline-flex";
            } else {
              spotGenre.style.display = "none";
            }
          }

          const preferredBg = (meta && (meta.backdropUrl || meta.posterUrl)) ||
            (v.thumbnailLink ? v.thumbnailLink.replace(/=s\\d+/, "=s1280") : "");
          if (preferredBg) {
            if (spotBg.src !== preferredBg) {
              spotBg.src = preferredBg;
              spotBg.onerror = () => {
                if (v.thumbnailLink && spotBg.src !== v.thumbnailLink) spotBg.src = v.thumbnailLink;
              };
              if (animateBg && window.gsap && !reducedMotion) {
                window.gsap.fromTo(spotBg, { scale: 1.04, opacity: 0.25 }, { scale: 1, opacity: 0.72, duration: 0.65, ease: "power2.out", overwrite: "auto" });
              }
            }
            spotBg.style.display = "block";
            spotBg.style.opacity = "0.72";
          } else {
            spotBg.style.display = "none";
            spotBg.style.opacity = "0";
          }
        }

        function applyTmdbToCardEl(card, meta, item, isSeriesCard) {
          if (!card || !meta) return;
          const media = card.querySelector(".nf-card-media");
          const imgUrl = meta.posterUrl || meta.cardImageUrl || meta.backdropUrl;
          if (media && imgUrl) {
            let img = media.querySelector("img");
            if (!img) {
              img = document.createElement("img");
              img.width = 300;
              img.height = 450;
              img.alt = formatCardTitle(meta, item.name);
              img.referrerPolicy = "no-referrer";
              img.loading = "lazy";
              const mono = media.querySelector(".nf-series-monogram");
              if (mono) mono.remove();
              media.classList.remove("is-empty", "is-poster-fallback");
              media.prepend(img);
            }
            if (img.src !== imgUrl) {
              img.src = imgUrl;
              img.style.objectPosition = "center top";
              if (window.gsap && !reducedMotion) {
                window.gsap.fromTo(img, { autoAlpha: 0.25 }, { autoAlpha: 1, duration: 0.36, ease: "power2.out", overwrite: "auto" });
              }
            }
          }

          const ratingEl = card.querySelector(".nf-rating-badge");
          if (ratingEl && typeof meta.rating === "number" && meta.rating > 0) {
            ratingEl.textContent = "★ " + meta.rating.toFixed(1);
            ratingEl.style.display = "inline-flex";
            if (window.gsap && !reducedMotion) {
              window.gsap.fromTo(ratingEl, { scale: 0.86, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.28, ease: "back.out(1.6)", overwrite: "auto", clearProps: "transform" });
            }
          }

          const titleEl = card.querySelector(".nf-card-title");
          if (titleEl) {
            titleEl.textContent = formatCardTitle(meta, item.name);
          }

          const overviewEl = card.querySelector(".nf-card-overview");
          if (overviewEl && meta.overview) {
            overviewEl.textContent = meta.overview;
            overviewEl.style.display = "-webkit-box";
            if (window.gsap && !reducedMotion) {
              window.gsap.fromTo(overviewEl, { y: 4, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.3, ease: "power2.out", overwrite: "auto", clearProps: "transform" });
            }
          }
        }

        async function hydrateTmdbItems(items, kind) {
          if (!isTmdbActive() || !Array.isArray(items) || !items.length) return;
          const itemById = new Map(items.map((it) => [it.id, it]));
          const toFetch = [];

          for (const it of items) {
            if (tmdbMap.has(it.id)) {
              const cached = tmdbMap.get(it.id);
              if (cached) {
                const escId = CSS.escape(it.id);
                const sel = kind === "tv"
                  ? '#series-grid .nf-series-card[data-tmdb-id="' + escId + '"]'
                  : '#latest-rail .nf-card[data-tmdb-id="' + escId + '"], #catalog-rail .nf-card[data-tmdb-id="' + escId + '"]';
                for (const el of document.querySelectorAll(sel)) {
                  applyTmdbToCardEl(el, cached, it, kind === "tv");
                }
              }
            } else if (!tmdbPending.has(it.id)) {
              tmdbPending.add(it.id);
              toFetch.push({ id: it.id, name: it.name, kind });
            }
          }

          if (selectedVideo && kind === "movie" && tmdbMap.has(selectedVideo.id)) {
            applyTmdbToHero(selectedVideo, false);
          }
          if (!toFetch.length) return;

          const batches = [];
          for (let i = 0; i < toFetch.length; i += 8) {
            batches.push(toFetch.slice(i, i + 8));
          }
          await Promise.all(
            batches.map(async (batch) => {
              try {
                const res = await fetch("/api/metadata/lookup", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ items: batch }),
                });
                if (!res.ok) return;
                const data = await res.json();
                const metaRec = data && data.metadata ? data.metadata : {};
                for (const b of batch) {
                  const meta = metaRec[b.id] ?? null;
                  tmdbMap.set(b.id, meta);
                  tmdbPending.delete(b.id);
                  if (!meta || !isTmdbActive()) continue;
                  const orig = itemById.get(b.id) || b;
                  const escId = CSS.escape(b.id);
                  const sel = kind === "tv"
                    ? '#series-grid .nf-series-card[data-tmdb-id="' + escId + '"]'
                    : '#latest-rail .nf-card[data-tmdb-id="' + escId + '"], #catalog-rail .nf-card[data-tmdb-id="' + escId + '"]';
                  for (const el of document.querySelectorAll(sel)) {
                    applyTmdbToCardEl(el, meta, orig, kind === "tv");
                  }
                  if (kind === "tv") {
                    if (activeMovieSheetItem && activeMovieSheetKind === "tv" && activeMovieSheetItem.id === b.id) {
                      applyMovieSheetContent(activeMovieSheetItem, "tv");
                    }
                  } else if (selectedVideo && selectedVideo.id === b.id) {
                    applyTmdbToHero(selectedVideo, true);
                  }
                }
                saveTmdbStorage();
              } catch {
                for (const b of batch) tmdbPending.delete(b.id);
              }
            }),
          );
        }

        if (sourceAdminBtn) sourceAdminBtn.addEventListener("click", () => switchDriveSource("admin"));
        if (sourcePersonalBtn) sourcePersonalBtn.addEventListener("click", () => switchDriveSource("personal"));
        syncSourceButtonsUi();

        let selectedVideo = null;
        let cachedInitialFiles = null;
        let cachedInitialNextToken = null;
        let catalogTotalCount = null;
        let nextPageToken = null;
        let activeQuery = "";
        let lastRoomsSig = "";
        let isCreatingRoom = false;

        function onScrollHeader() {
          if (!headerEl) return;
          headerEl.classList.toggle("is-scrolled", window.scrollY > 18);
        }
        window.addEventListener("scroll", onScrollHeader, { passive: true });
        onScrollHeader();

        function cleanTitle(name) {
          if (!name) return "Film Tanpa Judul";
          const withoutExt = String(name).replace(/\\.(mp4|mkv|mov|webm|avi|m4v)$/i, "");
          const spaced = withoutExt.replace(/[._]+/g, " ").replace(/\\s{2,}/g, " ").trim();
          return spaced || name;
        }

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

        function animateEntrance() {
          if (!window.gsap) return;
          const mm = window.gsap.matchMedia();
          mm.add({ reduceMotion: "(prefers-reduced-motion: reduce)" }, (ctx) => {
            if (ctx.conditions.reduceMotion) return;
            const tl = window.gsap.timeline({ defaults: { ease: "power3.out" } });
            tl.addLabel("hero", 0)
              .from(".js-hero-el", { y: 20, autoAlpha: 0, duration: 0.56, stagger: 0.08, clearProps: "transform" }, "hero")
              .from(".js-section", { y: 22, autoAlpha: 0, duration: 0.52, stagger: 0.1, clearProps: "transform" }, "hero+=0.2");
          });
        }
        window.addEventListener("DOMContentLoaded", animateEntrance);

        function animateHeroSwap() {
          if (!window.gsap || reducedMotion) return;
          const tl = window.gsap.timeline({ defaults: { ease: "power3.out", overwrite: "auto" } });
          if (spotBg && spotBg.style.display === "block") {
            tl.fromTo(spotBg, { scale: 1.07, opacity: 0.15 }, { scale: 1, opacity: 0.72, duration: 0.85, ease: "power2.out" }, 0);
          }
          tl.fromTo(
            [spotTitle, spotDesc, spotMeta],
            { y: 12, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.42, stagger: 0.05, clearProps: "transform" },
            0.04,
          );
        }

        function setManualPanelOpen(open) {
          if (!manualPanel) return;
          toggleLinkBtn.setAttribute("aria-expanded", String(open));
          if (open) {
            manualPanel.hidden = false;
            if (window.gsap && !reducedMotion) {
              window.gsap.fromTo(
                manualPanel,
                { y: -10, autoAlpha: 0 },
                { y: 0, autoAlpha: 1, duration: 0.34, ease: "power3.out", overwrite: "auto", clearProps: "transform" },
              );
            }
            setTimeout(() => {
              manualPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
              input.focus();
            }, 60);
          } else {
            if (window.gsap && !reducedMotion) {
              window.gsap.to(manualPanel, {
                y: -8,
                autoAlpha: 0,
                duration: 0.2,
                ease: "power2.in",
                overwrite: "auto",
                onComplete: () => { manualPanel.hidden = true; },
              });
            } else {
              manualPanel.hidden = true;
            }
          }
        }

        function highlightSelectedCard(fileId) {
          for (const container of [catalogRail, latestRail]) {
            if (!container) continue;
            for (const card of container.querySelectorAll(".nf-card")) {
              card.classList.toggle("is-selected", card.dataset.fileId === fileId);
            }
          }
        }

        function selectVideo(v, opts = {}) {
          selectedVideo = v;
          applyTmdbToHero(v, false);

          heroCreateBtn.style.display = "inline-flex";
          pickBtn.classList.remove("btn-primary");
          pickBtn.classList.add("nf-cta-secondary");
          pickBtnLabel.textContent = "Ganti Film";
          heroErrEl.style.display = "none";
          errEl.style.display = "none";
          highlightSelectedCard(v.id);

          if (!opts.silent) {
            animateHeroSwap();
            if (opts.fromShelf && window.scrollY > 120) {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
            if (!opts.fromShelf) {
              closeModal(false);
              heroCreateBtn.focus();
            }
          }
        }

        function openModalAnimated() {
          document.body.classList.add("modal-lock");
          modal.classList.add("is-open");
          if (window.gsap && !reducedMotion) {
            window.gsap.fromTo(modal, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.24, ease: "power2.out", overwrite: "auto" });
            window.gsap.fromTo(
              modalCard,
              { y: 20, scale: 0.97, autoAlpha: 0 },
              { y: 0, scale: 1, autoAlpha: 1, duration: 0.34, ease: "power3.out", overwrite: "auto" },
            );
          }
          closeModalBtn.focus();
        }

        function closeModal(restoreFocus = true) {
          if (!modal.classList.contains("is-open")) return;
          const finish = () => {
            modal.classList.remove("is-open");
            document.body.classList.remove("modal-lock");
            if (window.gsap) window.gsap.set([modal, modalCard], { clearProps: "all" });
            if (restoreFocus) pickBtn.focus();
          };
          if (window.gsap && !reducedMotion) {
            window.gsap.to(modalCard, { y: 12, scale: 0.98, autoAlpha: 0, duration: 0.18, ease: "power2.in", overwrite: "auto" });
            window.gsap.to(modal, { autoAlpha: 0, duration: 0.2, ease: "power2.in", overwrite: "auto", onComplete: finish });
          } else {
            finish();
          }
        }

        function showLoadingSkeletons() {
          driveGrid.textContent = "";
          for (let i = 0; i < 6; i++) {
            const skel = document.createElement("div");
            skel.className = "drive-skeleton";
            driveGrid.appendChild(skel);
          }
        }

        function renderVideoCard(v) {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "drive-item";

          const thumb = document.createElement("div");
          thumb.className = "drive-thumb";
          if (v.thumbnailLink) {
            const img = document.createElement("img");
            img.src = v.thumbnailLink;
            img.width = 320;
            img.height = 180;
            img.alt = cleanTitle(v.name);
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
          title.textContent = cleanTitle(v.name);
          title.title = v.name;
          const meta = document.createElement("div");
          meta.className = "muted mono";
          meta.style.fontSize = "11px";
          meta.textContent = fmtBytes(v.size) || "VIDEO";
          info.append(title, meta);

          card.append(thumb, info);
          card.addEventListener("click", () => selectVideo(v));
          driveGrid.appendChild(card);
          return card;
        }

        function animateCards(cards) {
          if (!cards.length || !window.gsap || reducedMotion) return;
          window.gsap.fromTo(
            cards,
            { y: 16, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.36, stagger: 0.032, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
          );
        }

        function spinIcon(el) {
          if (!el || !window.gsap || reducedMotion) return;
          window.gsap.fromTo(
            el,
            { rotation: 0 },
            { rotation: 360, duration: 0.56, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
          );
        }

        function setCatalogMessage(msg, withRetry = false) {
          if (!catalogEmptyEl) return;
          catalogEmptyEl.textContent = "";
          const span = document.createElement("span");
          span.textContent = msg;
          catalogEmptyEl.appendChild(span);
          if (withRetry) {
            const retryBtn = document.createElement("button");
            retryBtn.type = "button";
            retryBtn.className = "btn btn-ghost";
            retryBtn.style.cssText = "min-height:36px; padding:6px 12px; font-size:12px; margin-left:10px;";
            retryBtn.textContent = "Muat Ulang";
            retryBtn.addEventListener("click", () => {
              cachedInitialFiles = null;
              loadHomeCatalog();
            });
            catalogEmptyEl.appendChild(retryBtn);
          }
          catalogEmptyEl.style.display = "flex";
          catalogEmptyEl.style.alignItems = "center";
          catalogEmptyEl.style.justifyContent = "space-between";
          catalogEmptyEl.style.flexWrap = "wrap";
          catalogEmptyEl.style.gap = "8px";
        }

        function renderFilteredShelf(queryText) {
          if (!catalogRail || !Array.isArray(cachedInitialFiles)) return;
          const q = (queryText || "").trim().toLowerCase();
          const filtered = q
            ? cachedInitialFiles.filter((v) => cleanTitle(v.name).toLowerCase().includes(q) || String(v.name || "").toLowerCase().includes(q))
            : cachedInitialFiles;
          catalogRail.textContent = "";
          if (catalogCountEl) {
            const total = typeof catalogTotalCount === "number" ? catalogTotalCount : cachedInitialFiles.length;
            catalogCountEl.textContent = q
              ? filtered.length + " / " + total + " film"
              : total ? total + " film" : "";
          }
          if (!filtered.length) {
            setCatalogMessage(
              q
                ? 'Tidak ada judul cocok untuk "' + queryText.trim() + '". Tekan Enter untuk mencari di seluruh Drive.'
                : isUsingAdminSource()
                ? "Belum ada video di katalog Drive admin (" + DRIVE_LABEL + "). Pastikan folder film sudah dibagikan ke Service Account."
                : "Belum ada file video di Google Drive Anda. Unggah video ke Drive atau tempel link manual.",
              !q,
            );
            return;
          }
          if (catalogEmptyEl) catalogEmptyEl.style.display = "none";
          const cards = filtered.map((v) => {
            const card = renderShelfCard(v);
            if (selectedVideo && selectedVideo.id === v.id) card.classList.add("is-selected");
            catalogRail.appendChild(card);
            return card;
          });
          if (cards.length && window.gsap && !reducedMotion) {
            window.gsap.fromTo(
              cards,
              { y: 12, scale: 0.98, autoAlpha: 0 },
              { y: 0, scale: 1, autoAlpha: 1, duration: 0.32, stagger: 0.025, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
            );
          }
        }

        async function loadDriveVideos(append = false) {
          if (!append && !activeQuery && cachedInitialFiles && cachedInitialFiles.length) {
            driveGrid.textContent = "";
            const cards = cachedInitialFiles.map((v) => renderVideoCard(v));
            nextPageToken = cachedInitialNextToken;
            moreBtn.style.display = nextPageToken ? "inline-flex" : "none";
            const modalTotal = typeof catalogTotalCount === "number" ? catalogTotalCount : cards.length;
            driveStatus.textContent = modalTotal + " film tersedia";
            animateCards(cards);
            return;
          }
          if (!append) {
            nextPageToken = null;
            showLoadingSkeletons();
          }
          driveStatus.textContent = isUsingAdminSource() ? "Memuat katalog film..." : "Memuat video dari Google Drive...";
          moreBtn.style.display = "none";
          try {
            const params = new URLSearchParams({ source: activeSource });
            if (activeQuery) params.set("q", activeQuery);
            if (append && nextPageToken) params.set("pageToken", nextPageToken);
            const res = await fetch("/api/drive/videos?" + params.toString());
            if (res.status === 401 && !isUsingAdminSource()) {
              personalConnected = false;
              syncSourceButtonsUi();
              location.href = "/auth/google?next=" + (SHARED_DRIVE ? "personal" : "picker");
              return;
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Gagal memuat Drive.");
            if (!append) driveGrid.textContent = "";
            const added = (data.files || []).map((v) => renderVideoCard(v));
            nextPageToken = data.nextPageToken || null;
            if (!append && !activeQuery) {
              cachedInitialFiles = data.files || [];
              cachedInitialNextToken = nextPageToken;
              if (typeof data.totalCount === "number") catalogTotalCount = data.totalCount;
            }
            moreBtn.style.display = nextPageToken ? "inline-flex" : "none";
            const modalTotal = !activeQuery && typeof catalogTotalCount === "number"
              ? catalogTotalCount
              : typeof data.totalCount === "number"
              ? data.totalCount
              : driveGrid.children.length;
            driveStatus.textContent = driveGrid.children.length
              ? modalTotal + " film tersedia"
              : isUsingAdminSource()
              ? "Tidak ada video yang cocok di katalog " + DRIVE_LABEL + "."
              : "Tidak ada video yang cocok di Google Drive Anda.";
            animateCards(added);
          } catch (err) {
            if (!append) driveGrid.textContent = "";
            driveStatus.textContent = "Gagal memuat daftar film: " + err.message;
          }
        }

        function renderShelfCard(v, cardOpts = {}) {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "nf-card";
          card.setAttribute("role", "listitem");
          card.dataset.fileId = v.id;
          card.dataset.tmdbId = v.id;

          const tmdb = getTmdbMeta(v.id);
          const media = document.createElement("div");
          media.className = "nf-card-media";
          const imgSrc = (tmdb && (tmdb.posterUrl || tmdb.cardImageUrl || tmdb.backdropUrl)) || v.thumbnailLink;
          if (imgSrc) {
            const img = document.createElement("img");
            img.src = imgSrc;
            img.width = 300;
            img.height = 450;
            img.alt = formatCardTitle(tmdb, v.name);
            img.referrerPolicy = "no-referrer";
            img.loading = "lazy";
            img.onerror = () => {
              if (v.thumbnailLink && img.src !== v.thumbnailLink) img.src = v.thumbnailLink;
              else { img.remove(); media.classList.add("is-empty"); }
            };
            media.appendChild(img);
          } else {
            media.classList.add("is-empty");
          }

          const typePill = document.createElement("span");
          typePill.className = cardOpts.badgeClass ? "nf-type-pill mono " + cardOpts.badgeClass : "nf-type-pill mono";
          typePill.textContent = cardOpts.badgeText || "MOVIE";
          media.appendChild(typePill);

          const qual = detectQualityBadge(v.name);
          const qualPill = document.createElement("span");
          qualPill.className = "nf-quality-pill mono " + qual.cls;
          qualPill.textContent = qual.text;
          media.appendChild(qualPill);

          const ratingBadge = document.createElement("span");
          ratingBadge.className = "nf-rating-badge mono";
          if (tmdb && typeof tmdb.rating === "number" && tmdb.rating > 0) {
            ratingBadge.textContent = "★ " + tmdb.rating.toFixed(1);
            ratingBadge.style.display = "inline-flex";
          } else {
            ratingBadge.style.display = "none";
          }
          media.appendChild(ratingBadge);

          const durOrSize = fmtDuration(v.videoMediaMetadata?.durationMillis) || fmtBytes(v.size);
          if (durOrSize) {
            const durEl = document.createElement("span");
            durEl.className = "nf-dur-pill mono";
            durEl.textContent = durOrSize;
            media.appendChild(durEl);
          }

          const hoverPlay = document.createElement("span");
          hoverPlay.className = "nf-card-play";
          hoverPlay.setAttribute("aria-hidden", "true");
          hoverPlay.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2.5v11l9-5.5-9-5.5z" /></svg>';
          media.appendChild(hoverPlay);

          const body = document.createElement("div");
          body.className = "nf-card-body";
          const title = document.createElement("div");
          title.className = "nf-card-title";
          title.textContent = formatCardTitle(tmdb, v.name);
          title.title = v.name;
          const overview = document.createElement("div");
          overview.className = "nf-card-overview";
          if (tmdb && tmdb.overview) {
            overview.textContent = tmdb.overview;
            overview.style.display = "-webkit-box";
          } else {
            overview.style.display = "none";
          }
          body.append(title, overview);

          card.append(media, body);
          card.addEventListener("click", () => {
            selectVideo(v, { silent: true });
            openMovieSheet(v, card);
          });
          return card;
        }

        function sendTrailerCmd(func, args = []) {
          const iframe = movieSheetTrailerWrap ? movieSheetTrailerWrap.querySelector("iframe") : null;
          if (!iframe || !iframe.contentWindow) return;
          try {
            iframe.contentWindow.postMessage(
              JSON.stringify({ event: "command", func, args }),
              "*",
            );
          } catch {}
        }

        function setMovieSheetMuted(muted) {
          movieSheetMuted = muted;
          if (movieSheetVolOff) movieSheetVolOff.style.display = muted ? "block" : "none";
          if (movieSheetVolOn) movieSheetVolOn.style.display = muted ? "none" : "block";
          if (movieSheetMuteBtn) {
            movieSheetMuteBtn.setAttribute("aria-pressed", String(!muted));
            movieSheetMuteBtn.setAttribute("aria-label", muted ? "Aktifkan suara trailer" : "Bisukan trailer");
          }
          if (muted) {
            sendTrailerCmd("mute");
          } else {
            sendTrailerCmd("unMute");
            sendTrailerCmd("setVolume", [100]);
            sendTrailerCmd("playVideo");
          }
        }

        function clearMovieSheetTrailer() {
          if (movieSheetTrailerWrap) {
            movieSheetTrailerWrap.textContent = "";
            movieSheetTrailerWrap.classList.remove("is-ready");
          }
          if (movieSheetMuteBtn) movieSheetMuteBtn.style.display = "none";
        }

        function mountMovieSheetTrailer(youtubeKey, label) {
          if (!movieSheetTrailerWrap || !youtubeKey) return;
          clearMovieSheetTrailer();
          const iframe = document.createElement("iframe");
          const embedParams = new URLSearchParams({
            autoplay: "1",
            mute: "1",
            controls: "0",
            rel: "0",
            modestbranding: "1",
            playsinline: "1",
            loop: "1",
            playlist: youtubeKey,
            enablejsapi: "1",
            origin: location.origin,
            iv_load_policy: "3",
            disablekb: "1",
          });
          iframe.src = "https://www.youtube.com/embed/" + encodeURIComponent(youtubeKey) + "?" + embedParams.toString();
          iframe.title = label || "Official Trailer";
          iframe.className = "movie-sheet-trailer-iframe";
          iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
          iframe.referrerPolicy = "strict-origin-when-cross-origin";
          iframe.setAttribute("tabindex", "-1");
          iframe.addEventListener("load", () => {
            movieSheetTrailerWrap.classList.add("is-ready");
            try {
              iframe.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*");
            } catch {}
            sendTrailerCmd("mute");
            sendTrailerCmd("playVideo");
            setTimeout(() => {
              if (movieSheetTrailerWrap.contains(iframe)) sendTrailerCmd("playVideo");
            }, 350);
          });
          movieSheetTrailerWrap.appendChild(iframe);
          setMovieSheetMuted(true);
          if (movieSheetMuteBtn) movieSheetMuteBtn.style.display = "inline-flex";
        }

        function syncMovieSheetCreateState() {
          if (!movieSheetCreateBtn || !movieSheetCreateLabel) return;
          if (activeMovieSheetKind === "tv") {
            const ready = Boolean(selectedSeriesEpisode);
            movieSheetCreateBtn.disabled = !ready;
            movieSheetCreateLabel.textContent = ready ? "Buat Room Privat" : "Pilih Episode Dulu";
          } else {
            movieSheetCreateBtn.disabled = false;
            movieSheetCreateLabel.textContent = "Buat Room Privat";
          }
        }

        function applyMovieSheetContent(v, kind = "movie") {
          const meta = getTmdbMeta(v.id);
          const displayTitle = formatCardTitle(meta, v.name);
          if (movieSheetTitle) {
            movieSheetTitle.textContent = displayTitle;
            movieSheetTitle.title = v.name;
          }

          const posterSrc = (meta && (meta.posterUrl || meta.cardImageUrl)) || v.thumbnailLink || "";
          if (movieSheetPoster && movieSheetPosterEmpty) {
            if (posterSrc) {
              movieSheetPoster.src = posterSrc;
              movieSheetPoster.alt = displayTitle;
              movieSheetPoster.style.display = "block";
              movieSheetPosterEmpty.style.display = "none";
              movieSheetPoster.onerror = () => {
                if (v.thumbnailLink && movieSheetPoster.src !== v.thumbnailLink) {
                  movieSheetPoster.src = v.thumbnailLink;
                } else {
                  movieSheetPoster.style.display = "none";
                  movieSheetPosterEmpty.textContent = kind === "tv" ? cleanTitle(v.name).slice(0, 2).toUpperCase() : "POSTER";
                  movieSheetPosterEmpty.style.display = "grid";
                }
              };
            } else {
              movieSheetPoster.removeAttribute("src");
              movieSheetPoster.style.display = "none";
              movieSheetPosterEmpty.textContent = kind === "tv" ? cleanTitle(v.name).slice(0, 2).toUpperCase() : "POSTER";
              movieSheetPosterEmpty.style.display = "grid";
            }
          }

          const bgSrc = (meta && (meta.backdropUrl || meta.posterUrl)) ||
            (v.thumbnailLink ? v.thumbnailLink.replace(/=s\\d+/, "=s1280") : "");
          if (movieSheetBg) {
            if (bgSrc) {
              movieSheetBg.src = bgSrc;
              movieSheetBg.style.display = "block";
              movieSheetBg.onerror = () => { movieSheetBg.style.display = "none"; };
            } else {
              movieSheetBg.removeAttribute("src");
              movieSheetBg.style.display = "none";
            }
          }

          if (movieSheetRating && movieSheetRatingVal) {
            if (meta && typeof meta.rating === "number" && meta.rating > 0) {
              movieSheetRatingVal.textContent = meta.rating.toFixed(1);
              movieSheetRating.style.display = "inline-flex";
            } else {
              movieSheetRating.style.display = "none";
            }
          }

          if (movieSheetQuality) {
            if (kind === "tv") {
              movieSheetQuality.textContent = "SERIES";
            } else {
              const qual = detectQualityBadge(v.name);
              movieSheetQuality.textContent = qual.text;
            }
            movieSheetQuality.style.display = "inline-flex";
          }

          if (movieSheetGenre) {
            const gText = meta && Array.isArray(meta.genres) && meta.genres.length ? meta.genres.slice(0, 2).join(", ") : "";
            if (gText) {
              movieSheetGenre.textContent = gText;
              movieSheetGenre.style.display = "inline-flex";
            } else {
              movieSheetGenre.style.display = "none";
            }
          }

          if (movieSheetDur) {
            const durText = kind === "tv"
              ? (v._seasonCount ? v._seasonCount + " Season" : "")
              : (fmtDuration(v.videoMediaMetadata?.durationMillis) || fmtBytes(v.size));
            if (durText) {
              movieSheetDur.textContent = durText;
              movieSheetDur.style.display = "inline-flex";
            } else {
              movieSheetDur.style.display = "none";
            }
          }

          if (movieSheetOverview) {
            movieSheetOverview.textContent = (meta && meta.overview)
              ? meta.overview
              : kind === "tv"
              ? "Pilih season dan episode di bawah, lalu tekan Buat Room Privat untuk nonton bareng."
              : "Siap ditonton bareng secara sinkron. Tekan Buat Room Privat lalu bagikan link undangannya.";
          }
        }

        async function loadMovieSheetTrailer(v, kind, reqId) {
          if (!isTmdbActive()) return;
          let meta = getTmdbMeta(v.id);
          if (!meta) {
            try {
              const res = await fetch("/api/metadata/lookup", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ items: [{ id: v.id, name: v.name, kind }] }),
              });
              if (res.ok) {
                const data = await res.json();
                meta = data && data.metadata ? data.metadata[v.id] ?? null : null;
                tmdbMap.set(v.id, meta);
                if (meta) saveTmdbStorage();
              }
            } catch {}
          }
          if (reqId !== movieSheetReqSeq || !activeMovieSheetItem || activeMovieSheetItem.id !== v.id || !isTmdbActive()) return;
          if (meta) applyMovieSheetContent(v, kind);
          if (!meta || !meta.tmdbId) return;

          const tKey = kind + ":" + meta.tmdbId;
          let trailer = trailerCache.has(tKey) ? trailerCache.get(tKey) : undefined;
          if (trailer === undefined) {
            try {
              const res = await fetch("/api/metadata/trailer?tmdbId=" + encodeURIComponent(String(meta.tmdbId)) + "&kind=" + encodeURIComponent(kind));
              if (res.ok) {
                const data = await res.json();
                trailer = data && data.trailer ? data.trailer : null;
                trailerCache.set(tKey, trailer);
              }
            } catch {
              trailer = null;
            }
          }
          if (reqId !== movieSheetReqSeq || !activeMovieSheetItem || activeMovieSheetItem.id !== v.id || !isTmdbActive()) return;
          if (trailer && trailer.youtubeKey) {
            mountMovieSheetTrailer(trailer.youtubeKey, trailer.name);
          }
        }

        function openMovieSheet(v, openerEl, kind = "movie") {
          if (!movieSheetModal || !movieSheetCard) return;
          activeMovieSheetItem = v;
          activeMovieSheetKind = kind === "tv" ? "tv" : "movie";
          activeSeriesItem = activeMovieSheetKind === "tv" ? v : null;
          selectedSeriesEpisode = null;
          movieSheetOpener = openerEl || document.activeElement;
          const reqId = ++movieSheetReqSeq;

          clearMovieSheetTrailer();
          if (movieSheetErr) movieSheetErr.style.display = "none";
          if (movieSheetEpisodesWrap) {
            movieSheetEpisodesWrap.style.display = activeMovieSheetKind === "tv" ? "grid" : "none";
          }
          syncMovieSheetCreateState();

          applyMovieSheetContent(v, activeMovieSheetKind);
          document.body.classList.add("modal-lock");
          movieSheetModal.classList.add("is-open");
          movieSheetCard.scrollTop = 0;

          if (window.gsap && !reducedMotion) {
            const tl = window.gsap.timeline({ defaults: { overwrite: "auto" } });
            tl.fromTo(movieSheetModal, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.24, ease: "power2.out" }, 0)
              .fromTo(movieSheetCard, { y: 44, scale: 0.97, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.42, ease: "expo.out", clearProps: "transform" }, 0.02)
              .fromTo(".movie-sheet-poster-frame", { y: 14, scale: 0.94, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.38, ease: "power3.out", clearProps: "transform" }, 0.1);
          }

          if (activeMovieSheetKind === "tv") {
            if (seriesEpCount) seriesEpCount.textContent = "";
            if (seriesSeasonSelect) {
              seriesSeasonSelect.textContent = "";
              const loadingOpt = document.createElement("option");
              loadingOpt.textContent = "Memuat season...";
              seriesSeasonSelect.appendChild(loadingOpt);
              seriesSeasonSelect.disabled = true;
            }
            if (movieSheetCloseX) movieSheetCloseX.focus();
            loadSeriesEpisodesIntoModal(v, undefined);
          } else if (movieSheetCreateBtn) {
            movieSheetCreateBtn.focus();
          }
          loadMovieSheetTrailer(v, activeMovieSheetKind, reqId);
        }

        function closeMovieSheet(restoreFocus = true) {
          if (!movieSheetModal || !movieSheetModal.classList.contains("is-open")) return;
          movieSheetReqSeq++;
          clearMovieSheetTrailer();
          const prevOpener = movieSheetOpener;
          activeMovieSheetItem = null;
          activeSeriesItem = null;
          selectedSeriesEpisode = null;
          movieSheetOpener = null;

          const finish = () => {
            movieSheetModal.classList.remove("is-open");
            document.body.classList.remove("modal-lock");
            if (window.gsap) window.gsap.set([movieSheetModal, movieSheetCard], { clearProps: "all" });
            if (restoreFocus && prevOpener && typeof prevOpener.focus === "function") {
              prevOpener.focus();
            }
          };
          if (window.gsap && !reducedMotion && movieSheetCard) {
            window.gsap.to(movieSheetCard, { y: 28, scale: 0.98, autoAlpha: 0, duration: 0.18, ease: "power2.in", overwrite: "auto" });
            window.gsap.to(movieSheetModal, { autoAlpha: 0, duration: 0.2, ease: "power2.in", overwrite: "auto", onComplete: finish });
          } else {
            finish();
          }
        }

        if (movieSheetCloseX) movieSheetCloseX.addEventListener("click", () => closeMovieSheet(true));
        if (movieSheetMuteBtn) movieSheetMuteBtn.addEventListener("click", () => setMovieSheetMuted(!movieSheetMuted));
        if (movieSheetStage) {
          movieSheetStage.addEventListener("click", (e) => {
            if (e.target.closest("button")) return;
            if (movieSheetTrailerWrap && movieSheetTrailerWrap.querySelector("iframe")) {
              setMovieSheetMuted(!movieSheetMuted);
            }
          });
        }
        if (movieSheetModal) {
          movieSheetModal.addEventListener("click", (e) => {
            if (e.target === movieSheetModal) closeMovieSheet(true);
          });
          movieSheetModal.addEventListener("keydown", (e) => {
            if (e.key !== "Tab" || !movieSheetModal.classList.contains("is-open")) return;
            const focusables = Array.from(
              movieSheetCard.querySelectorAll('button:not([disabled]):not([style*="display:none"]):not([style*="display: none"]), a[href], input, select:not([disabled]), [tabindex]:not([tabindex="-1"])'),
            ).filter((el) => el.offsetParent !== null);
            if (!focusables.length) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          });
        }
        if (movieSheetCreateBtn) {
          movieSheetCreateBtn.addEventListener("click", () => {
            if (!activeMovieSheetItem) return;
            const targetId = activeMovieSheetKind === "tv"
              ? (selectedSeriesEpisode ? selectedSeriesEpisode.id : "")
              : activeMovieSheetItem.id;
            if (!targetId) return;
            createPrivateRoom(
              targetId,
              movieSheetCreateBtn,
              movieSheetCreateLabel,
              "Buat Room Privat",
              movieSheetErr,
            );
          });
        }

        function maybeLoadMoreIfVisible() {
          if (!catalogSentinel || !cachedInitialNextToken || isLoadingMoreHome) return;
          const hasFilter = Boolean(catalogQuickInput && catalogQuickInput.value.trim());
          if (hasFilter) return;
          if (catalogSentinel.getBoundingClientRect().top <= window.innerHeight + 260) {
            loadHomeCatalog({ append: true });
          }
        }

        function syncHomeMoreButton() {
          if (!catalogMoreWrap || !catalogMoreBtn) return;
          const hasFilter = Boolean(catalogQuickInput && catalogQuickInput.value.trim());
          const show = Boolean(cachedInitialNextToken && !hasFilter);
          catalogMoreWrap.style.display = show ? "flex" : "none";
          catalogMoreBtn.disabled = isLoadingMoreHome;
          catalogMoreBtn.textContent = isLoadingMoreHome ? "Memuat film..." : "Muat Lebih Banyak";
          if (show && !isLoadingMoreHome) requestAnimationFrame(maybeLoadMoreIfVisible);
        }

        async function loadHomeCatalog(opts = {}) {
          const force = Boolean(opts === true || opts.force);
          const append = Boolean(typeof opts === "object" && opts.append);
          if (!HAS_GOOGLE || !catalogRail) return;
          if (append) {
            if (!cachedInitialNextToken || isLoadingMoreHome) return;
            isLoadingMoreHome = true;
            syncHomeMoreButton();
          } else {
            if (force) {
              cachedInitialFiles = null;
              cachedInitialNextToken = null;
              catalogTotalCount = null;
              spinIcon(catalogRefreshIcon);
            }
            if (catalogMoreWrap) catalogMoreWrap.style.display = "none";
            catalogRail.textContent = "";
            for (let i = 0; i < 6; i++) {
              const sk = document.createElement("div");
              sk.className = "nf-card-skeleton";
              catalogRail.appendChild(sk);
            }
          }
          try {
            const params = new URLSearchParams({ scope: "movies", source: activeSource });
            if (append && cachedInitialNextToken) params.set("pageToken", cachedInitialNextToken);
            const res = await fetch("/api/drive/videos?" + params.toString());
            if (res.status === 401 && !isUsingAdminSource()) {
              personalConnected = false;
              syncSourceButtonsUi();
              if (!append) {
                catalogRail.textContent = "";
                setCatalogMessage("Sesi Google Drive pribadi kedaluwarsa. Klik Source : Drive untuk menghubungkan ulang.", false);
              }
              return;
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Gagal memuat katalog.");
            const incoming = Array.isArray(data.files) ? data.files : [];
            cachedInitialNextToken = data.nextPageToken || null;

            if (append) {
              const existingIds = new Set((cachedInitialFiles || []).map((f) => f.id));
              const fresh = incoming.filter((f) => !existingIds.has(f.id));
              cachedInitialFiles = (cachedInitialFiles || []).concat(fresh);
              if (typeof catalogTotalCount !== "number" || (!cachedInitialNextToken && cachedInitialFiles.length !== catalogTotalCount)) {
                catalogTotalCount = cachedInitialFiles.length;
              }
              if (catalogCountEl) catalogCountEl.textContent = catalogTotalCount ? catalogTotalCount + " film" : "";
              const addedCards = fresh.map((v) => {
                const card = renderShelfCard(v);
                catalogRail.appendChild(card);
                return card;
              });
              animateCards(addedCards);
              hydrateTmdbItems(fresh, "movie");
              return;
            }

            cachedInitialFiles = incoming;
            catalogTotalCount = typeof data.totalCount === "number" ? data.totalCount : incoming.length;
            catalogRail.textContent = "";
            if (catalogCountEl) catalogCountEl.textContent = catalogTotalCount ? catalogTotalCount + " film" : "";
            if (!incoming.length) {
              setCatalogMessage(
                isUsingAdminSource()
                  ? "Belum ada video di katalog Drive admin (" + DRIVE_LABEL + "). Pastikan folder film sudah dibagikan ke Service Account."
                  : "Belum ada file video di Google Drive Anda. Unggah video ke Drive atau tempel link manual.",
                true,
              );
              return;
            }
            if (catalogEmptyEl) catalogEmptyEl.style.display = "none";
            const activeQuick = catalogQuickInput ? catalogQuickInput.value : "";
            if (activeQuick.trim()) {
              renderFilteredShelf(activeQuick);
              hydrateTmdbItems(incoming, "movie");
              return;
            }
            const cards = incoming.map((v) => {
              const card = renderShelfCard(v);
              catalogRail.appendChild(card);
              return card;
            });
            if (!selectedVideo && incoming.length > 0) {
              selectVideo(incoming[0], { silent: true });
              if (window.gsap && !reducedMotion && spotBg.style.display === "block") {
                window.gsap.fromTo(spotBg, { scale: 1.06, opacity: 0 }, { scale: 1, opacity: 0.72, duration: 0.9, ease: "power2.out" });
              }
            }
            animateCards(cards);
            hydrateTmdbItems(incoming, "movie");
          } catch (err) {
            if (!append) {
              catalogRail.textContent = "";
              setCatalogMessage("Gagal memuat katalog Drive: " + err.message, true);
            }
          } finally {
            isLoadingMoreHome = false;
            syncHomeMoreButton();
          }
        }

        function openDrivePicker(initialQuery = "") {
          if (!HAS_GOOGLE && !SHARED_DRIVE) {
            if (window.__woShowLoader) window.__woShowLoader("Menghubungkan Google Drive...");
            location.href = "/auth/google?next=picker";
            return;
          }
          if (typeof initialQuery === "string" && initialQuery.trim()) {
            activeQuery = initialQuery.trim();
            searchInput.value = activeQuery;
            syncClearSearchBtn();
          }
          openModalAnimated();
          loadDriveVideos(false);
        }

        function syncClearSearchBtn() {
          if (!searchClearBtn) return;
          searchClearBtn.style.display = searchInput.value.trim() ? "inline-flex" : "none";
        }

        pickBtn.addEventListener("click", () => openDrivePicker(""));
        if (headerSearchBtn) headerSearchBtn.addEventListener("click", () => openDrivePicker(""));
        if (openCatalogBtn) openCatalogBtn.addEventListener("click", () => openDrivePicker(""));
        if (catalogRefreshBtn) {
          catalogRefreshBtn.addEventListener("click", () => {
            seriesDetailCache.clear();
            loadHomeLatest();
            loadHomeCatalog(true);
            loadHomeSeries();
          });
        }

        function syncLatestNavButtons() {
          if (!latestRail || !latestPrevBtn || !latestNextBtn) return;
          const maxScroll = Math.max(0, latestRail.scrollWidth - latestRail.clientWidth - 2);
          latestPrevBtn.disabled = latestRail.scrollLeft <= 2;
          latestNextBtn.disabled = latestRail.scrollLeft >= maxScroll;
        }

        if (latestRail) {
          latestRail.addEventListener("scroll", syncLatestNavButtons, { passive: true });
          window.addEventListener("resize", syncLatestNavButtons, { passive: true });
        }
        if (latestPrevBtn && latestRail) {
          latestPrevBtn.addEventListener("click", () => {
            const step = Math.max(240, Math.round(latestRail.clientWidth * 0.72));
            latestRail.scrollBy({ left: -step, behavior: "smooth" });
          });
        }
        if (latestNextBtn && latestRail) {
          latestNextBtn.addEventListener("click", () => {
            const step = Math.max(240, Math.round(latestRail.clientWidth * 0.72));
            latestRail.scrollBy({ left: step, behavior: "smooth" });
          });
        }

        let latestReqSeq = 0;
        async function loadHomeLatest() {
          if (!HAS_GOOGLE || !latestSection || !latestRail) return;
          const reqId = ++latestReqSeq;
          try {
            const params = new URLSearchParams({
              scope: "movies",
              sort: "created",
              limit: "10",
              source: activeSource,
            });
            const res = await fetch("/api/drive/videos?" + params.toString());
            if (!res.ok || reqId !== latestReqSeq) return;
            const data = await res.json();
            if (reqId !== latestReqSeq) return;
            const items = Array.isArray(data.files) ? data.files.slice(0, 10) : [];
            latestRail.textContent = "";
            if (!items.length) {
              latestSection.style.display = "none";
              return;
            }
            latestSection.style.display = "grid";
            if (latestCountEl) latestCountEl.textContent = items.length + " terbaru";
            const cards = items.map((v) => {
              const card = renderShelfCard(v, { badgeText: "BARU", badgeClass: "is-new" });
              if (selectedVideo && selectedVideo.id === v.id) card.classList.add("is-selected");
              latestRail.appendChild(card);
              return card;
            });
            latestRail.scrollLeft = 0;
            requestAnimationFrame(syncLatestNavButtons);
            if (cards.length && window.gsap && !reducedMotion) {
              window.gsap.fromTo(
                cards,
                { x: 20, autoAlpha: 0 },
                { x: 0, autoAlpha: 1, duration: 0.38, stagger: 0.04, ease: "power3.out", overwrite: "auto", clearProps: "transform" },
              );
            }
            hydrateTmdbItems(items, "movie");
          } catch {
            if (reqId === latestReqSeq) latestSection.style.display = "none";
          }
        }
        if (catalogQuickInput) {
          catalogQuickInput.addEventListener("input", () => {
            if (catalogQuickClear) {
              catalogQuickClear.style.display = catalogQuickInput.value.trim() ? "inline-flex" : "none";
            }
            renderFilteredShelf(catalogQuickInput.value);
            syncHomeMoreButton();
          });
        }
        if (catalogQuickClear && catalogQuickInput) {
          catalogQuickClear.addEventListener("click", () => {
            catalogQuickInput.value = "";
            catalogQuickClear.style.display = "none";
            renderFilteredShelf("");
            syncHomeMoreButton();
            catalogQuickInput.focus();
          });
        }
        if (catalogQuickForm && catalogQuickInput) {
          catalogQuickForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const q = catalogQuickInput.value.trim();
            if (q) openDrivePicker(q);
          });
        }
        if (catalogMoreBtn) {
          catalogMoreBtn.addEventListener("click", () => loadHomeCatalog({ append: true }));
        }
        if (catalogSentinel && "IntersectionObserver" in window) {
          const io = new IntersectionObserver(
            (entries) => {
              const visible = entries.some((e) => e.isIntersecting);
              const hasFilter = Boolean(catalogQuickInput && catalogQuickInput.value.trim());
              if (visible && cachedInitialNextToken && !isLoadingMoreHome && !hasFilter) {
                loadHomeCatalog({ append: true });
              }
            },
            { rootMargin: "260px 0px" },
          );
          io.observe(catalogSentinel);
        }
        toggleLinkBtn.addEventListener("click", () => setManualPanelOpen(manualPanel.hidden));
        if (closeManualBtn) closeManualBtn.addEventListener("click", () => setManualPanelOpen(false));

        closeModalBtn.addEventListener("click", () => closeModal(true));
        modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(true); });
        document.addEventListener("keydown", (e) => {
          if (e.key === "Escape") {
            if (movieSheetModal && movieSheetModal.classList.contains("is-open")) closeMovieSheet(true);
            else if (modal.classList.contains("is-open")) closeModal(true);
          }
        });

        function selectSeriesEpisode(ep, clickedRow) {
          selectedSeriesEpisode = ep;
          if (movieSheetErr) movieSheetErr.style.display = "none";
          if (seriesEpList) {
            for (const row of seriesEpList.querySelectorAll(".series-ep-row")) {
              const active = row === clickedRow;
              row.classList.toggle("is-selected", active);
              row.setAttribute("aria-selected", String(active));
            }
          }
          syncMovieSheetCreateState();
          if (movieSheetCreateBtn && window.gsap && !reducedMotion) {
            window.gsap.fromTo(
              movieSheetCreateBtn,
              { scale: 0.97 },
              { scale: 1, duration: 0.28, ease: "back.out(1.8)", overwrite: "auto", clearProps: "transform" },
            );
          }
        }

        function renderSeriesEpisodes(episodes) {
          if (!seriesEpList) return;
          seriesEpList.textContent = "";
          selectedSeriesEpisode = null;
          syncMovieSheetCreateState();
          if (seriesEpCount) seriesEpCount.textContent = episodes.length + " episode";
          if (!episodes.length) {
            const empty = document.createElement("div");
            empty.className = "nf-row-empty";
            empty.textContent = "Belum ada file video episode di season ini.";
            seriesEpList.appendChild(empty);
            return;
          }
          const rows = [];
          episodes.forEach((ep, idx) => {
            const row = document.createElement("button");
            row.type = "button";
            row.className = "series-ep-row";
            row.setAttribute("role", "option");
            row.setAttribute("aria-selected", "false");

            const num = document.createElement("span");
            num.className = "series-ep-num mono";
            num.textContent = String(idx + 1).padStart(2, "0");

            const thumb = document.createElement("div");
            thumb.className = "series-ep-thumb";
            if (ep.thumbnailLink) {
              const img = document.createElement("img");
              img.src = ep.thumbnailLink;
              img.width = 160;
              img.height = 90;
              img.alt = cleanTitle(ep.name);
              img.referrerPolicy = "no-referrer";
              img.loading = "lazy";
              img.onerror = () => { img.remove(); thumb.classList.add("is-empty"); };
              thumb.appendChild(img);
            } else {
              thumb.classList.add("is-empty");
            }
            const dur = fmtDuration(ep.videoMediaMetadata?.durationMillis);
            if (dur && ep.thumbnailLink) {
              const badge = document.createElement("span");
              badge.className = "drive-dur mono";
              badge.textContent = dur;
              thumb.appendChild(badge);
            }

            const info = document.createElement("div");
            info.className = "series-ep-info";
            const title = document.createElement("div");
            title.className = "series-ep-title";
            title.textContent = cleanTitle(ep.name);
            title.title = ep.name;
            const meta = document.createElement("div");
            meta.className = "muted mono";
            meta.style.fontSize = "11px";
            meta.textContent = [dur, fmtBytes(ep.size)].filter(Boolean).join(" | ") || "VIDEO";
            info.append(title, meta);

            const check = document.createElement("span");
            check.className = "series-ep-check";
            check.setAttribute("aria-hidden", "true");
            check.innerHTML = '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5l3 3 6-6.5" /></svg>';

            row.addEventListener("click", () => selectSeriesEpisode(ep, row));

            row.append(num, thumb, info, check);
            seriesEpList.appendChild(row);
            rows.push(row);
          });
          if (rows.length && window.gsap && !reducedMotion) {
            window.gsap.fromTo(
              rows,
              { y: 10, autoAlpha: 0 },
              { y: 0, autoAlpha: 1, duration: 0.28, stagger: 0.025, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
            );
          }
        }

        async function fetchSeriesSeason(seriesId, seasonId) {
          const cacheKey = activeSource + "::" + seriesId + "::" + (seasonId || "__first__");
          if (seriesDetailCache.has(cacheKey)) return seriesDetailCache.get(cacheKey);
          const params = new URLSearchParams({ source: activeSource });
          if (seasonId) params.set("seasonId", seasonId);
          const res = await fetch("/api/drive/series/" + encodeURIComponent(seriesId) + "?" + params.toString());
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Gagal memuat episode series.");
          seriesDetailCache.set(cacheKey, data);
          if (data.activeSeasonId) seriesDetailCache.set(activeSource + "::" + seriesId + "::" + data.activeSeasonId, data);
          return data;
        }

        async function loadSeriesEpisodesIntoModal(series, seasonId) {
          if (!seriesEpList) return;
          if (movieSheetErr) movieSheetErr.style.display = "none";
          selectedSeriesEpisode = null;
          syncMovieSheetCreateState();
          seriesEpList.textContent = "";
          for (let i = 0; i < 3; i++) {
            const sk = document.createElement("div");
            sk.className = "series-ep-skeleton";
            seriesEpList.appendChild(sk);
          }
          try {
            const data = await fetchSeriesSeason(series.id, seasonId);
            if (!activeMovieSheetItem || activeMovieSheetKind !== "tv" || activeMovieSheetItem.id !== series.id) return;
            const seasons = Array.isArray(data.seasons) ? data.seasons : [];
            series._seasonCount = seasons.length;
            if (seriesSeasonSelect) {
              seriesSeasonSelect.textContent = "";
              for (const s of seasons) {
                const opt = document.createElement("option");
                opt.value = s.id;
                opt.textContent = s.name;
                if (s.id === data.activeSeasonId) opt.selected = true;
                seriesSeasonSelect.appendChild(opt);
              }
              seriesSeasonSelect.disabled = seasons.length <= 1;
            }
            const eps = Array.isArray(data.episodes) ? data.episodes : [];
            if (!series.thumbnailLink && eps[0]?.thumbnailLink) {
              series.thumbnailLink = eps[0].thumbnailLink;
            }
            applyMovieSheetContent(series, "tv");
            renderSeriesEpisodes(eps);
          } catch (err) {
            seriesEpList.textContent = "";
            if (movieSheetErr) {
              movieSheetErr.textContent = err.message;
              movieSheetErr.style.display = "block";
            }
          }
        }

        function renderSeriesCard(s) {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "nf-card nf-series-card";
          card.setAttribute("role", "listitem");
          card.dataset.tmdbId = s.id;

          const tmdb = getTmdbMeta(s.id);
          const media = document.createElement("div");
          media.className = "nf-card-media nf-series-media";
          const imgSrc = (tmdb && (tmdb.posterUrl || tmdb.cardImageUrl || tmdb.backdropUrl)) || s.thumbnailLink;
          if (imgSrc) {
            const img = document.createElement("img");
            img.src = imgSrc;
            img.width = 300;
            img.height = 450;
            img.alt = formatCardTitle(tmdb, s.name);
            img.referrerPolicy = "no-referrer";
            img.loading = "lazy";
            img.onerror = () => { img.remove(); media.classList.add("is-poster-fallback"); };
            media.appendChild(img);
          } else {
            media.classList.add("is-poster-fallback");
            const mono = document.createElement("span");
            mono.className = "nf-series-monogram";
            mono.setAttribute("aria-hidden", "true");
            mono.textContent = cleanTitle(s.name).slice(0, 2).toUpperCase();
            media.appendChild(mono);
          }

          const badge = document.createElement("span");
          badge.className = "nf-type-pill is-series mono";
          badge.textContent = "SERIES";
          media.appendChild(badge);

          const qual = detectQualityBadge(s.name);
          const qualPill = document.createElement("span");
          qualPill.className = "nf-quality-pill mono " + qual.cls;
          qualPill.textContent = qual.text;
          media.appendChild(qualPill);

          const ratingBadge = document.createElement("span");
          ratingBadge.className = "nf-rating-badge mono";
          if (tmdb && typeof tmdb.rating === "number" && tmdb.rating > 0) {
            ratingBadge.textContent = "★ " + tmdb.rating.toFixed(1);
            ratingBadge.style.display = "inline-flex";
          } else {
            ratingBadge.style.display = "none";
          }
          media.appendChild(ratingBadge);

          const hoverPlay = document.createElement("span");
          hoverPlay.className = "nf-card-play";
          hoverPlay.setAttribute("aria-hidden", "true");
          hoverPlay.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2.5v11l9-5.5-9-5.5z" /></svg>';
          media.appendChild(hoverPlay);

          const body = document.createElement("div");
          body.className = "nf-card-body";
          const title = document.createElement("div");
          title.className = "nf-card-title";
          title.textContent = formatCardTitle(tmdb, s.name);
          title.title = s.name;
          const overview = document.createElement("div");
          overview.className = "nf-card-overview";
          if (tmdb && tmdb.overview) {
            overview.textContent = tmdb.overview;
            overview.style.display = "-webkit-box";
          } else {
            overview.style.display = "none";
          }
          body.append(title, overview);

          card.append(media, body);
          card.addEventListener("click", () => openMovieSheet(s, card, "tv"));
          return card;
        }

        function renderFilteredSeries(queryText) {
          if (!seriesGrid) return;
          const q = (queryText || "").trim().toLowerCase();
          const filtered = q
            ? cachedSeriesList.filter((s) => {
                const meta = getTmdbMeta(s.id);
                const haystack = [cleanTitle(s.name), s.name, meta && meta.title].filter(Boolean).join(" ").toLowerCase();
                return haystack.includes(q);
              })
            : cachedSeriesList;
          seriesGrid.textContent = "";
          if (seriesCountEl) {
            seriesCountEl.textContent = q
              ? filtered.length + " / " + cachedSeriesList.length + " series"
              : cachedSeriesList.length + " series";
          }
          if (!filtered.length) {
            if (seriesEmptyEl) {
              seriesEmptyEl.textContent = 'Tidak ada series cocok untuk "' + queryText.trim() + '".';
              seriesEmptyEl.style.display = "block";
            }
            return;
          }
          if (seriesEmptyEl) seriesEmptyEl.style.display = "none";
          const cards = filtered.map((s) => {
            const c = renderSeriesCard(s);
            seriesGrid.appendChild(c);
            return c;
          });
          if (cards.length && window.gsap && !reducedMotion) {
            window.gsap.fromTo(
              cards,
              { y: 12, scale: 0.98, autoAlpha: 0 },
              { y: 0, scale: 1, autoAlpha: 1, duration: 0.32, stagger: 0.025, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
            );
          }
        }

        function populateSeriesDropdowns(seriesList) {
          cachedSeriesList = Array.isArray(seriesList) ? seriesList : [];
          if (seriesSection && seriesGrid) {
            if (!cachedSeriesList.length) {
              seriesSection.style.display = "none";
            } else {
              seriesSection.style.display = "grid";
              const activeSeriesQuery = seriesQuickInput ? seriesQuickInput.value : "";
              renderFilteredSeries(activeSeriesQuery);
            }
          }

          if (driveSeriesBar && driveSeriesSelect) {
            if (!cachedSeriesList.length) {
              driveSeriesBar.style.display = "none";
            } else {
              driveSeriesSelect.textContent = "";
              const allOpt = document.createElement("option");
              allOpt.value = "";
              allOpt.textContent = "Semua Film (Bukan Series)";
              driveSeriesSelect.appendChild(allOpt);
              for (const s of cachedSeriesList) {
                const opt = document.createElement("option");
                opt.value = s.id;
                opt.textContent = "Series: " + cleanTitle(s.name);
                driveSeriesSelect.appendChild(opt);
              }
              driveSeriesBar.style.display = "flex";
            }
          }
        }

        async function loadHomeSeries() {
          if (!HAS_GOOGLE) return;
          try {
            const res = await fetch("/api/drive/series?source=" + encodeURIComponent(activeSource));
            if (!res.ok) return;
            const data = await res.json();
            populateSeriesDropdowns(data.series || []);
            hydrateTmdbItems(data.series || [], "tv");
          } catch {
            // Series section stays hidden if Drive has no folders or fails quietly.
          }
        }

        if (seriesQuickInput) {
          seriesQuickInput.addEventListener("input", () => {
            if (seriesQuickClear) {
              seriesQuickClear.style.display = seriesQuickInput.value.trim() ? "inline-flex" : "none";
            }
            renderFilteredSeries(seriesQuickInput.value);
          });
        }
        if (seriesQuickClear && seriesQuickInput) {
          seriesQuickClear.addEventListener("click", () => {
            seriesQuickInput.value = "";
            seriesQuickClear.style.display = "none";
            renderFilteredSeries("");
            seriesQuickInput.focus();
          });
        }
        if (seriesQuickForm) {
          seriesQuickForm.addEventListener("submit", (e) => {
            e.preventDefault();
            if (seriesQuickInput) seriesQuickInput.blur();
          });
        }
        if (seriesSeasonSelect) {
          seriesSeasonSelect.addEventListener("change", () => {
            if (activeMovieSheetItem && activeMovieSheetKind === "tv" && seriesSeasonSelect.value) {
              loadSeriesEpisodesIntoModal(activeMovieSheetItem, seriesSeasonSelect.value);
            }
          });
        }
        if (driveSeriesSelect && driveSeasonSelect) {
          const loadDriveModalSeries = async (seriesId, seasonId) => {
            if (!seriesId) {
              driveSeasonSelect.style.display = "none";
              loadDriveVideos(false);
              return;
            }
            showLoadingSkeletons();
            moreBtn.style.display = "none";
            driveStatus.textContent = "Memuat episode series...";
            try {
              const data = await fetchSeriesSeason(seriesId, seasonId);
              const seasons = Array.isArray(data.seasons) ? data.seasons : [];
              driveSeasonSelect.textContent = "";
              for (const s of seasons) {
                const opt = document.createElement("option");
                opt.value = s.id;
                opt.textContent = s.name;
                if (s.id === data.activeSeasonId) opt.selected = true;
                driveSeasonSelect.appendChild(opt);
              }
              driveSeasonSelect.style.display = seasons.length ? "block" : "none";
              driveGrid.textContent = "";
              const eps = (data.episodes || []).map((ep) => renderVideoCard(ep));
              driveStatus.textContent = eps.length ? eps.length + " episode tersedia" : "Belum ada episode di season ini.";
              animateCards(eps);
            } catch (err) {
              driveGrid.textContent = "";
              driveStatus.textContent = "Gagal memuat series: " + err.message;
            }
          };
          driveSeriesSelect.addEventListener("change", () => loadDriveModalSeries(driveSeriesSelect.value, undefined));
          driveSeasonSelect.addEventListener("change", () => loadDriveModalSeries(driveSeriesSelect.value, driveSeasonSelect.value));
        }
        searchInput.addEventListener("input", syncClearSearchBtn);
        if (searchClearBtn) {
          searchClearBtn.addEventListener("click", () => {
            searchInput.value = "";
            syncClearSearchBtn();
            if (activeQuery) {
              activeQuery = "";
              loadDriveVideos(false);
            }
            searchInput.focus();
          });
        }
        searchForm.addEventListener("submit", (e) => {
          e.preventDefault();
          activeQuery = searchInput.value.trim();
          syncClearSearchBtn();
          loadDriveVideos(false);
        });
        moreBtn.addEventListener("click", () => loadDriveVideos(true));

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
            roomsCountEl.textContent = rooms.length + " aktif";
            const sig = rooms.map((r) => [r.id, r.fileName, r.viewerCount, r.playing].join(":")).join("|");
            if (sig === lastRoomsSig && roomsListEl.children.length === rooms.length) {
              if (!rooms.length) {
                roomsStatusEl.textContent = "Belum ada room aktif saat ini.";
                roomsStatusEl.style.display = "block";
              }
              return;
            }
            lastRoomsSig = sig;
            roomsListEl.textContent = "";
            if (!rooms.length) {
              roomsStatusEl.textContent = "Belum ada room aktif saat ini.";
              roomsStatusEl.style.display = "block";
              return;
            }
            roomsStatusEl.style.display = "none";
            const cards = [];
            for (const r of rooms) {
              const row = document.createElement("div");
              row.className = "nf-room-card";
              const info = document.createElement("div");
              info.style.cssText = "min-width:0; flex:1 1 0%; overflow:hidden;";
              const top = document.createElement("div");
              top.style.cssText = "display:flex; align-items:center; gap:8px; flex-wrap:wrap;";
              const badge = document.createElement("span");
              badge.className = r.playing ? "tag tag-crimson mono" : "tag mono";
              badge.textContent = r.playing ? "LIVE" : "JEDA";
              const meta = document.createElement("span");
              meta.className = "muted mono";
              meta.style.fontSize = "12px";
              meta.textContent = r.creatorName + " | " + r.viewerCount + " penonton";
              top.append(badge, meta);

              const title = document.createElement("div");
              title.className = "nf-room-title";
              title.textContent = cleanTitle(r.fileName);
              title.title = r.fileName;
              info.append(top, title);

              const join = document.createElement("a");
              join.className = "btn btn-primary";
              join.style.cssText = "min-height:40px; flex-shrink:0;";
              join.href = r.roomUrl;
              join.textContent = "Gabung";
              join.addEventListener("click", () => {
                if (window.__woShowLoader) window.__woShowLoader("Masuk ke room...");
              });
              row.append(info, join);
              roomsListEl.appendChild(row);
              cards.push(row);
            }
            animateCards(cards);
          } catch (err) {
            roomsStatusEl.textContent = err.message;
            roomsStatusEl.style.display = "block";
          }
        }

        async function createPrivateRoom(driveValue, triggerBtn, labelEl, defaultLabel, errorBox) {
          if (isCreatingRoom) return;
          isCreatingRoom = true;
          errorBox.style.display = "none";
          triggerBtn.disabled = true;
          if (labelEl) labelEl.textContent = "Menyiapkan room...";
          else triggerBtn.textContent = "Menyiapkan room...";
          try {
            const res = await fetch("/api/rooms", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ driveInput: driveValue, source: activeSource }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Gagal membuat room.");
            if (window.__woShowLoader) window.__woShowLoader("Menyiapkan room privat...");
            location.href = data.roomUrl;
          } catch (err) {
            errorBox.textContent = err.message;
            errorBox.style.display = "block";
            triggerBtn.disabled = false;
            if (labelEl) labelEl.textContent = defaultLabel;
            else triggerBtn.textContent = defaultLabel;
            isCreatingRoom = false;
          }
        }

        heroCreateBtn.addEventListener("click", () => {
          if (!selectedVideo) {
            openDrivePicker();
            return;
          }
          createPrivateRoom(selectedVideo.id, heroCreateBtn, heroCreateLabel, "Buat Room Privat", heroErrEl);
        });

        form.addEventListener("submit", (e) => {
          e.preventDefault();
          const val = input.value.trim();
          if (!val) return;
          createPrivateRoom(val, btn, null, "Buat Room Privat", errEl);
        });

        refreshRoomsBtn.addEventListener("click", () => {
          spinIcon(refreshRoomsBtn.querySelector("svg"));
          lastRoomsSig = "";
          loadActiveRooms();
        });

        loadActiveRooms();
        loadHomeLatest();
        loadHomeCatalog();
        loadHomeSeries();
        setInterval(loadActiveRooms, 5000);
      </script>`;

  const homeCss = `
    .login-shell {
      position: relative;
      max-width: 430px;
      margin: clamp(22px, 8vh, 68px) auto 0;
      display: grid;
      gap: 22px;
    }
    .login-backdrop {
      position: fixed;
      inset: 0;
      z-index: -1;
      background:
        radial-gradient(ellipse 80% 420px at 50% -60px, rgba(229, 9, 20, 0.34) 0%, rgba(92, 10, 20, 0.16) 44%, rgba(10, 10, 13, 0) 76%),
        var(--bg);
      pointer-events: none;
    }
    .login-hero {
      position: relative;
      display: grid;
      justify-items: center;
      text-align: center;
      gap: 8px;
    }
    .login-logo-badge {
      width: 98px;
      height: 66px;
      display: grid;
      place-items: center;
    }
    .login-logo-badge img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      filter: drop-shadow(0 12px 28px rgba(229, 9, 20, 0.32));
      display: block;
    }
    .login-title {
      margin-top: 4px;
      font-size: clamp(26px, 5vw, 34px);
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .login-sub { margin: 0; max-width: 34ch; font-size: 14px; }
    .login-glass-card {
      border-radius: var(--radius-lg);
      padding: 24px;
    }
    .pass-wrap { position: relative; display: flex; align-items: center; }
    .pass-toggle {
      position: absolute;
      right: 3px;
      min-height: 40px;
      min-width: 56px;
      padding: 0 12px;
      border: 0;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.08);
      color: var(--text);
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
    }
    .pass-toggle:hover { background: rgba(255, 255, 255, 0.16); }

    /* Netflix-style Dashboard */
    .nf-main { padding-bottom: 36px; }
    .nf-billboard {
      position: relative;
      margin-top: -66px;
      min-height: clamp(360px, 52vh, 520px);
      display: flex;
      align-items: flex-end;
      overflow: hidden;
      background: #0A0A0D;
    }
    .nf-billboard-media {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
    }
    .nf-billboard-fallback {
      position: absolute;
      inset: 0;
      background:
        radial-gradient(ellipse 75% 75% at 72% 24%, rgba(229, 9, 20, 0.28) 0%, rgba(88, 10, 18, 0.14) 46%, rgba(10, 10, 13, 0) 78%),
        linear-gradient(135deg, #161015 0%, #0A0A0D 62%);
    }
    .spotlight-bg {
      display: none;
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center 28%;
      opacity: 0;
      will-change: transform, opacity;
      pointer-events: none;
    }
    .nf-scrim-left {
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, rgba(10, 10, 13, 0.96) 0%, rgba(10, 10, 13, 0.78) 44%, rgba(10, 10, 13, 0.2) 100%);
    }
    .nf-scrim-bottom {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(10, 10, 13, 0.45) 0%, rgba(10, 10, 13, 0.08) 42%, rgba(10, 10, 13, 0.85) 84%, #0A0A0D 100%);
    }
    .nf-billboard-inner {
      position: relative;
      z-index: 2;
      width: 100%;
      max-width: 1320px;
      margin: 0 auto;
      padding: 104px max(16px, env(safe-area-inset-right)) 32px max(16px, env(safe-area-inset-left));
    }
    .nf-hero-copy {
      max-width: 660px;
      display: grid;
      gap: 12px;
    }
    .nf-status-row {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .nf-drive-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 700;
      color: #E6E7EE;
      letter-spacing: 0.02em;
      flex-wrap: wrap;
    }
    .nf-source-switcher {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      max-width: 100%;
    }
    .nf-source-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-height: 36px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(16, 16, 22, 0.72);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: #D2D5E0;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.02em;
      max-width: 100%;
      transition: background-color 200ms var(--ease), border-color 200ms var(--ease), color 200ms var(--ease), box-shadow 200ms var(--ease), transform 180ms var(--spring);
    }
    .nf-source-btn:hover {
      background: rgba(28, 28, 38, 0.88);
      border-color: rgba(255, 255, 255, 0.3);
      color: #FFFFFF;
    }
    .nf-source-btn:active { transform: scale(0.97); }
    .nf-source-btn.is-active {
      background: linear-gradient(145deg, rgba(229, 9, 20, 0.24) 0%, rgba(28, 20, 25, 0.92) 100%);
      border-color: rgba(229, 9, 20, 0.72);
      color: #FFFFFF;
      box-shadow: 0 6px 20px rgba(229, 9, 20, 0.22);
    }
    .nf-dot.is-connected {
      background: #4ADE80;
      box-shadow: 0 0 10px rgba(74, 222, 128, 0.82);
    }
    .nf-dot.is-disconnected {
      background: #EF4444;
      box-shadow: 0 0 10px rgba(239, 68, 68, 0.85);
    }
    @media (max-width: 480px) {
      .nf-source-btn .nf-drive-account { display: none; }
    }
    .nf-drive-pill.is-shared {
      padding: 4px 10px 4px 9px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.13);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
    }
    .nf-drive-account {
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      padding-left: 6px;
      border-left: 1px solid rgba(255, 255, 255, 0.16);
    }
    .nf-catalog-head {
      flex-wrap: wrap;
    }
    .nf-catalog-controls {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      max-width: 100%;
    }
    .nf-series-media.is-poster-fallback {
      background:
        radial-gradient(circle at 75% 22%, rgba(229, 9, 20, 0.34) 0%, rgba(92, 10, 20, 0.16) 46%, rgba(18, 18, 25, 0) 74%),
        linear-gradient(140deg, #251319 0%, #14141D 70%);
      display: grid;
      place-items: center;
    }
    .nf-series-monogram {
      font-size: 32px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: rgba(255, 255, 255, 0.24);
      user-select: none;
    }
    .nf-rating-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 5px;
      background: rgba(251, 191, 36, 0.16);
      border: 1px solid rgba(251, 191, 36, 0.42);
      color: #FDE68A;
      font-size: 12px;
      font-weight: 700;
    }
    .nf-rating-badge {
      position: absolute;
      left: 8px;
      bottom: 8px;
      z-index: 3;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 7px;
      background: rgba(8, 8, 13, 0.84);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #FACC15;
      font-size: 11.5px;
      font-weight: 800;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.55);
    }
    .nf-type-pill {
      position: absolute;
      left: 8px;
      top: 8px;
      z-index: 3;
      padding: 3px 8px;
      border-radius: 6px;
      background: rgba(10, 10, 16, 0.8);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #F5F5F7;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.06em;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
    }
    .nf-type-pill.is-series {
      background: rgba(229, 9, 20, 0.86);
      border-color: rgba(255, 160, 168, 0.35);
      color: #FFFFFF;
    }
    .nf-quality-pill {
      position: absolute;
      right: 8px;
      top: 8px;
      z-index: 3;
      padding: 3px 8px;
      border-radius: 6px;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.05em;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
    }
    .nf-quality-pill.is-bluray {
      background: rgba(29, 78, 216, 0.78);
      border: 1px solid rgba(96, 165, 250, 0.55);
      color: #EFF6FF;
    }
    .nf-quality-pill.is-webdl {
      background: rgba(21, 128, 61, 0.8);
      border: 1px solid rgba(74, 222, 128, 0.55);
      color: #F0FDF4;
    }
    .nf-quality-pill.is-4k {
      background: rgba(180, 83, 9, 0.84);
      border: 1px solid rgba(251, 191, 36, 0.55);
      color: #FFFBEB;
    }
    .nf-quality-pill.is-hd {
      background: rgba(14, 116, 144, 0.78);
      border: 1px solid rgba(56, 189, 248, 0.5);
      color: #ECFEFF;
    }
    .nf-dur-pill {
      position: absolute;
      right: 8px;
      bottom: 8px;
      z-index: 3;
      padding: 3px 7px;
      border-radius: 6px;
      background: rgba(8, 8, 13, 0.82);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #E2E4EC;
      font-size: 10.5px;
      font-weight: 700;
    }
    .nf-card-overview {
      margin-top: 2px;
      font-size: 11.5px;
      line-height: 1.38;
      color: var(--muted);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .nf-hero-desc {
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .movie-sheet-episodes-wrap {
      display: grid;
      gap: 10px;
      padding-top: 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.09);
      min-width: 0;
    }
    .movie-sheet-ep-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .movie-sheet-ep-heading {
      margin: 0;
      font-size: 14px;
      font-weight: 800;
      color: #FFFFFF;
    }
    .movie-sheet-season-select {
      min-height: 36px;
      padding: 6px 32px 6px 12px;
      font-size: 12.5px;
    }
    .series-ep-list {
      max-height: 210px;
      overflow-y: auto;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
      align-content: start;
      padding-right: 2px;
    }
    .series-ep-row {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      text-align: left;
      font-family: inherit;
      color: var(--text);
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: #1A1A23;
      cursor: pointer;
      min-width: 0;
      transition: transform 180ms var(--ease), border-color 180ms var(--ease), background-color 180ms var(--ease), box-shadow 180ms var(--ease);
    }
    .series-ep-row:hover {
      border-color: rgba(255, 255, 255, 0.24);
      background: #22222E;
    }
    .series-ep-row.is-selected {
      border-color: rgba(229, 9, 20, 0.85);
      background: linear-gradient(135deg, rgba(229, 9, 20, 0.18) 0%, #1F1820 100%);
      box-shadow: 0 6px 18px rgba(229, 9, 20, 0.18);
    }
    .series-ep-num {
      font-size: 12px;
      font-weight: 700;
      color: var(--muted);
      width: 22px;
      text-align: center;
      flex-shrink: 0;
    }
    .series-ep-row.is-selected .series-ep-num { color: #FFFFFF; }
    .series-ep-thumb {
      position: relative;
      width: 76px;
      aspect-ratio: 16 / 9;
      border-radius: 7px;
      overflow: hidden;
      flex-shrink: 0;
      background: var(--surface-high);
    }
    .series-ep-thumb.is-empty::after {
      content: "EP";
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      font-size: 10px;
      font-weight: 700;
      color: var(--muted);
    }
    .series-ep-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .series-ep-info {
      flex: 1 1 0%;
      min-width: 0;
      display: grid;
      gap: 2px;
    }
    .series-ep-title {
      font-size: 13px;
      font-weight: 700;
      line-height: 1.3;
      color: #FFFFFF;
      display: -webkit-box;
      -webkit-line-clamp: 1;
      -webkit-box-orient: vertical;
      overflow: hidden;
      overflow-wrap: anywhere;
    }
    .series-ep-check {
      width: 22px;
      height: 22px;
      border-radius: 999px;
      border: 1.5px solid rgba(255, 255, 255, 0.24);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      color: transparent;
      transition: background-color 180ms var(--ease), border-color 180ms var(--ease), color 180ms var(--ease), transform 180ms var(--spring);
    }
    .series-ep-row.is-selected .series-ep-check {
      background: var(--primary);
      border-color: var(--primary);
      color: #FFFFFF;
      transform: scale(1.06);
    }
    .series-ep-skeleton {
      height: 58px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface-low);
      position: relative;
      overflow: hidden;
    }
    .series-ep-skeleton::after {
      content: "";
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.06) 50%, transparent 100%);
      animation: skelSweep 1.2s var(--ease) infinite;
    }
    @media (max-width: 440px) {
      .series-ep-num { display: none; }
      .series-ep-thumb { width: 68px; }
    }
    .nf-quick-search {
      position: relative;
      display: inline-flex;
      align-items: center;
      flex: 1 1 160px;
      min-width: 140px;
      max-width: 240px;
    }
    .nf-quick-search-icon {
      position: absolute;
      left: 11px;
      color: var(--muted);
      pointer-events: none;
    }
    .nf-quick-input {
      width: 100%;
      min-height: 40px;
      padding: 7px 32px 7px 32px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(20, 20, 28, 0.85);
      color: var(--text);
      font-family: inherit;
      font-size: 13.5px;
      transition: border-color 200ms var(--ease), background-color 200ms var(--ease), box-shadow 200ms var(--ease);
    }
    .nf-quick-input::placeholder { color: #8A8E9E; }
    .nf-quick-input:hover { border-color: rgba(255, 255, 255, 0.28); }
    .nf-quick-input:focus {
      outline: none;
      border-color: var(--primary);
      background: rgba(24, 24, 34, 0.96);
      box-shadow: 0 0 0 3px rgba(229, 9, 20, 0.22);
    }
    .nf-quick-clear {
      position: absolute;
      right: 5px;
      width: 28px;
      height: 28px;
      border: 0;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.1);
      color: var(--text);
      font-size: 15px;
      font-weight: 700;
      display: none;
      align-items: center;
      justify-content: center;
    }
    .nf-quick-clear:hover { background: rgba(255, 255, 255, 0.22); }
    .nf-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--tertiary);
      box-shadow: 0 0 10px rgba(74, 222, 128, 0.65);
    }
    .nf-drive-pill.is-missing .nf-dot {
      background: var(--primary);
      box-shadow: 0 0 10px rgba(229, 9, 20, 0.75);
    }
    .nf-meta-pill {
      font-size: 12px;
      color: #D2D5E0;
      padding: 2px 8px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.1);
    }
    .nf-hero-title {
      font-size: clamp(26px, 5.4vw, 46px);
      font-weight: 800;
      line-height: 1.08;
      letter-spacing: -0.025em;
      color: #FFFFFF;
      text-shadow: 0 6px 28px rgba(0, 0, 0, 0.65);
    }
    .nf-hero-desc {
      margin: 0;
      font-size: clamp(14px, 2.2vw, 16px);
      color: #D7D9E3;
      max-width: 52ch;
      line-height: 1.5;
    }
    .nf-hero-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 6px;
    }
    .nf-cta-play {
      padding: 12px 24px;
      font-size: 15px;
      min-height: 48px;
    }
    .nf-cta-browse {
      padding: 12px 20px;
      font-size: 15px;
      min-height: 48px;
    }
    .nf-cta-secondary {
      background: rgba(109, 109, 110, 0.52);
      border-color: rgba(255, 255, 255, 0.16);
      color: #FFFFFF;
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      min-height: 48px;
    }
    .nf-cta-secondary:hover:not(:disabled) {
      background: rgba(109, 109, 110, 0.72);
      border-color: rgba(255, 255, 255, 0.34);
    }

    .nf-container {
      width: 100%;
      max-width: 1320px;
      margin: 0 auto;
      padding: 8px max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 28px;
      min-width: 0;
    }
    .nf-manual-panel {
      border-radius: var(--radius-md);
      padding: 16px;
      min-width: 0;
      will-change: transform, opacity;
    }
    .nf-section {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      min-width: 0;
      max-width: 100%;
    }
    .nf-row-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .nf-row-title-wrap {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
      flex-wrap: wrap;
    }
    @keyframes livePulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.35); opacity: 0.55; }
    }
    .nf-live-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--primary);
      animation: livePulse 2s var(--ease) infinite;
      flex-shrink: 0;
    }
    .nf-row-title {
      font-size: clamp(16px, 2.6vw, 21px);
      font-weight: 800;
      letter-spacing: -0.015em;
      color: #FFFFFF;
    }
    .nf-row-count {
      font-size: 12px;
      color: var(--muted);
    }
    .nf-row-empty {
      margin: 0;
      padding: 12px 14px;
      border-radius: var(--radius-sm);
      background: rgba(255, 255, 255, 0.03);
      border: 1px dashed rgba(255, 255, 255, 0.1);
      color: var(--muted);
      font-size: 13px;
    }
    .nf-rooms-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      min-width: 0;
      max-width: 100%;
    }
    @media (min-width: 680px) {
      .nf-rooms-grid {
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      }
    }
    .nf-room-card {
      width: 100%;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 14px;
      border-radius: var(--radius-md);
      background: linear-gradient(150deg, #171720 0%, #111118 100%);
      border: 1px solid rgba(255, 255, 255, 0.09);
      transition: transform 220ms var(--ease), border-color 220ms var(--ease), box-shadow 220ms var(--ease);
    }
    .nf-room-card:hover {
      transform: translateY(-2px);
      border-color: rgba(229, 9, 20, 0.55);
      box-shadow: 0 12px 26px rgba(0, 0, 0, 0.45);
    }
    .nf-room-title {
      font-weight: 700;
      font-size: 14.5px;
      line-height: 1.35;
      margin-top: 6px;
      color: #FFFFFF;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      overflow-wrap: anywhere;
    }

    /* Horizontal Cinema Strip: Film Terbaru */
    .nf-strip-nav {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .nf-strip-btn {
      width: 36px;
      height: 36px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.06);
      color: #FFFFFF;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      transition: background-color 180ms var(--ease), border-color 180ms var(--ease), opacity 180ms var(--ease), transform 160ms var(--spring);
    }
    .nf-strip-btn:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.14);
      border-color: rgba(255, 255, 255, 0.34);
    }
    .nf-strip-btn:active:not(:disabled) { transform: scale(0.94); }
    .nf-strip-btn:disabled {
      opacity: 0.3;
      cursor: default;
    }
    .nf-latest-wrap {
      position: relative;
      min-width: 0;
      max-width: 100%;
    }
    .nf-latest-rail {
      display: flex;
      gap: 14px;
      overflow-x: auto;
      overflow-y: visible;
      scroll-snap-type: x proximity;
      scroll-behavior: smooth;
      padding: 6px 2px 12px;
      scrollbar-width: none;
      -webkit-overflow-scrolling: touch;
      min-width: 0;
    }
    .nf-latest-rail::-webkit-scrollbar { display: none; }
    .nf-latest-rail .nf-card {
      flex: 0 0 clamp(142px, 39vw, 178px);
      width: clamp(142px, 39vw, 178px);
      scroll-snap-align: start;
    }
    .nf-type-pill.is-new {
      background: rgba(229, 9, 20, 0.92);
      border-color: rgba(255, 255, 255, 0.24);
      color: #FFFFFF;
    }

    /* Vertical Responsive 2:3 Cinema Poster Grid */
    .nf-rail {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px 12px;
      padding: 6px 0 10px;
      min-width: 0;
      max-width: 100%;
    }
    .nf-more-wrap {
      display: flex;
      justify-content: center;
      padding-top: 6px;
    }
    .nf-card {
      position: relative;
      width: 100%;
      min-width: 0;
      padding: 0;
      text-align: left;
      border: 0;
      background: transparent;
      color: var(--text);
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: transform 240ms var(--ease);
    }
    .nf-card:hover {
      transform: translateY(-5px);
      z-index: 2;
    }
    .nf-card:active { transform: scale(0.98); }
    .nf-card-media {
      position: relative;
      width: 100%;
      aspect-ratio: 2 / 3;
      border-radius: 14px;
      border: 1px solid rgba(255, 255, 255, 0.11);
      background: linear-gradient(145deg, #1E1E2A 0%, #12121A 100%);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52);
      overflow: hidden;
      transition: border-color 240ms var(--ease), box-shadow 240ms var(--ease);
    }
    .nf-card-media::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 1;
      background: linear-gradient(180deg, rgba(6, 6, 10, 0.28) 0%, rgba(6, 6, 10, 0) 26%, rgba(6, 6, 10, 0) 62%, rgba(6, 6, 10, 0.88) 100%);
      pointer-events: none;
    }
    .nf-card:hover .nf-card-media {
      border-color: rgba(255, 255, 255, 0.36);
      box-shadow: 0 20px 42px rgba(0, 0, 0, 0.72);
    }
    .nf-card.is-selected .nf-card-media {
      border-color: var(--primary);
      box-shadow: 0 0 0 2px var(--primary), 0 18px 36px rgba(229, 9, 20, 0.32);
    }
    .nf-card-media.is-empty::after {
      content: "POSTER";
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: var(--muted);
    }
    .nf-card-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center top;
      display: block;
      transition: transform 380ms var(--ease);
    }
    .nf-card:hover .nf-card-media img { transform: scale(1.05); }
    .nf-card-play {
      position: absolute;
      inset: 0;
      z-index: 2;
      display: grid;
      place-items: center;
      background: rgba(8, 8, 12, 0.32);
      color: #FFFFFF;
      opacity: 0;
      transition: opacity 220ms var(--ease);
    }
    .nf-card-play svg {
      width: 44px;
      height: 44px;
      padding: 12px;
      border-radius: 50%;
      background: rgba(229, 9, 20, 0.92);
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.62);
    }
    .nf-card:hover .nf-card-play, .nf-card.is-selected .nf-card-play { opacity: 1; }
    .nf-card-body {
      padding: 0 2px;
      display: grid;
      gap: 3px;
      min-width: 0;
    }
    .nf-card-title {
      font-size: 13.5px;
      font-weight: 700;
      line-height: 1.3;
      color: #F5F5F7;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .nf-card-meta {
      font-size: 11px;
      color: var(--muted);
    }
    .nf-card-skeleton {
      aspect-ratio: 2 / 3;
      border-radius: 14px;
      background: #14141B;
      border: 1px solid rgba(255, 255, 255, 0.06);
      position: relative;
      overflow: hidden;
    }
    .nf-card-skeleton::after {
      content: "";
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.06) 50%, transparent 100%);
      animation: skelSweep 1.2s var(--ease) infinite;
    }
    .nf-connect-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      padding: 20px;
      border-radius: var(--radius-md);
      background: linear-gradient(135deg, rgba(229, 9, 20, 0.14) 0%, #14141B 68%);
      border: 1px solid rgba(229, 9, 20, 0.34);
    }

    ${MODAL_CSS}

    /* Movie Detail Bottom-Sheet Popup with Autoplay Trailer Backdrop */
    .movie-sheet-backdrop {
      align-items: flex-end;
      justify-content: center;
      padding: 12px 10px max(12px, env(safe-area-inset-bottom));
      background: rgba(5, 5, 8, 0.78);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
    }
    @media (min-width: 640px) {
      .movie-sheet-backdrop {
        align-items: center;
        padding: 24px;
      }
    }
    .movie-sheet-card {
      position: relative;
      width: 100%;
      max-width: 520px;
      max-height: min(92dvh, 740px);
      overflow-y: auto;
      overscroll-behavior: contain;
      border-radius: 28px;
      background: #121218;
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 32px 84px rgba(0, 0, 0, 0.82);
      display: flex;
      flex-direction: column;
    }
    .movie-sheet-stage {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      min-height: 196px;
      max-height: 274px;
      flex-shrink: 0;
      overflow: hidden;
      background: #0B0B10;
    }
    .movie-sheet-handle {
      position: absolute;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 6;
      width: 38px;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.42);
      pointer-events: none;
    }
    .movie-sheet-bg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center 22%;
      transform: scale(1.03);
      filter: brightness(0.86);
      z-index: 0;
      pointer-events: none;
    }
    .movie-sheet-trailer-wrap {
      position: absolute;
      inset: 0;
      z-index: 1;
      overflow: hidden;
      opacity: 0;
      transition: opacity 480ms var(--ease);
      pointer-events: none;
    }
    .movie-sheet-trailer-wrap.is-ready {
      opacity: 1;
    }
    .movie-sheet-trailer-iframe {
      position: absolute;
      top: 50%;
      left: 50%;
      width: 152%;
      height: 152%;
      border: 0;
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .movie-sheet-scrim {
      position: absolute;
      inset: 0;
      z-index: 2;
      background: linear-gradient(180deg, rgba(10, 10, 14, 0.42) 0%, rgba(18, 18, 24, 0) 28%, rgba(18, 18, 24, 0.16) 56%, rgba(18, 18, 24, 0.88) 86%, #121218 100%);
      pointer-events: none;
    }
    .movie-sheet-icon-btn {
      position: absolute;
      z-index: 6;
      width: 40px;
      height: 40px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(12, 12, 18, 0.64);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: #FFFFFF;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      transition: background-color 180ms var(--ease), border-color 180ms var(--ease), transform 160ms var(--spring);
    }
    .movie-sheet-icon-btn:hover {
      background: rgba(26, 26, 36, 0.9);
      border-color: rgba(255, 255, 255, 0.36);
    }
    .movie-sheet-icon-btn:active { transform: scale(0.94); }
    .movie-sheet-close-x {
      top: 12px;
      right: 12px;
    }
    .movie-sheet-mute-btn {
      top: 12px;
      left: 12px;
    }
    .movie-sheet-body {
      position: relative;
      z-index: 4;
      margin-top: -12px;
      padding: 0 20px 22px;
      display: grid;
      gap: 16px;
      text-align: left;
    }
    .movie-sheet-hero-row {
      display: grid;
      grid-template-columns: clamp(96px, 26vw, 122px) minmax(0, 1fr);
      gap: 16px;
      align-items: start;
    }
    .movie-sheet-poster-frame {
      position: relative;
      width: 100%;
      aspect-ratio: 2 / 3;
      border-radius: 14px;
      overflow: hidden;
      background: #1B1B24;
      border: 1.5px solid rgba(255, 255, 255, 0.22);
      box-shadow: 0 18px 38px rgba(0, 0, 0, 0.78);
    }
    .movie-sheet-poster {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center top;
      display: block;
    }
    .movie-sheet-poster-empty {
      width: 100%;
      height: 100%;
      display: grid;
      place-items: center;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: var(--muted);
    }
    .movie-sheet-details {
      padding-top: 0;
      display: grid;
      gap: 8px;
      min-width: 0;
    }
    .movie-sheet-title {
      margin: 0;
      font-size: clamp(18px, 4.4vw, 22px);
      font-weight: 800;
      line-height: 1.22;
      letter-spacing: -0.02em;
      color: #FFFFFF;
      text-wrap: balance;
    }
    .movie-sheet-meta-row {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 6px;
      flex-wrap: wrap;
    }
    .movie-sheet-rating {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(245, 197, 24, 0.16);
      border: 1px solid rgba(245, 197, 24, 0.42);
      color: #F5C518;
      font-size: 11.5px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .movie-sheet-chip {
      display: inline-flex;
      align-items: center;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: #D8DBE6;
      font-size: 11.5px;
      font-weight: 600;
    }
    .movie-sheet-overview {
      margin: 2px 0 0;
      font-size: 13px;
      line-height: 1.52;
      color: #C4C8D4;
      display: -webkit-box;
      -webkit-line-clamp: 4;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .movie-sheet-actions {
      width: 100%;
      display: grid;
      gap: 10px;
      margin-top: 2px;
    }
    .movie-sheet-cta-primary {
      width: 100%;
      min-height: 50px;
      border-radius: 999px;
      font-size: 15px;
      font-weight: 700;
      box-shadow: 0 12px 28px rgba(229, 9, 20, 0.34);
    }
    .movie-sheet-cta-primary:disabled {
      background: rgba(255, 255, 255, 0.09);
      color: rgba(255, 255, 255, 0.45);
      box-shadow: none;
      cursor: not-allowed;
      opacity: 1;
    }

    @media (min-width: 520px) {
      .nf-rail { grid-template-columns: repeat(auto-fill, minmax(154px, 1fr)); gap: 16px 14px; }
    }
    @media (min-width: 760px) {
      .nf-billboard-inner { padding: 120px max(28px, env(safe-area-inset-right)) 40px max(28px, env(safe-area-inset-left)); }
      .nf-container { padding: 12px max(28px, env(safe-area-inset-right)) 0 max(28px, env(safe-area-inset-left)); gap: 34px; }
      .nf-rail { grid-template-columns: repeat(auto-fill, minmax(172px, 1fr)); gap: 20px 16px; }
    }
    @media (min-width: 1080px) {
      .nf-rail { grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap: 22px 18px; }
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
  <main class="${isDash ? "nf-main" : "wrap"}">${content}</main>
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
  sharedDriveMode?: boolean;
  driveLabel?: string;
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
    sharedDriveMode: Boolean(opts.sharedDriveMode),
    driveLabel: opts.driveLabel ?? null,
    defaultName: opts.defaultName ?? null,
    useVideoProxy: Boolean(opts.useVideoProxy),
    streamUrl: opts.streamUrl ?? null,
  });

  const localSrc = `/api/rooms/${encodeURIComponent(opts.roomId)}/video` +
    (opts.inviteKey ? `?key=${encodeURIComponent(opts.inviteKey)}` : "");
  const videoSrc = opts.streamUrl || localSrc;

  const headerRight = `
    ${opts.inviteUrl
      ? `<button id="copy-btn" class="btn btn-primary room-hdr-btn" type="button" aria-label="Salin link undangan room">
           <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
             <path d="M6.5 9.5l3-3M5 11a3 3 0 010-4.2l1.6-1.6a3 3 0 014.2 4.2M11 5a3 3 0 010 4.2L9.4 10.8a3 3 0 01-4.2-4.2" />
           </svg>
           <span id="copy-btn-label" class="room-hdr-label">Salin Link</span>
         </button>`
      : ""}
    ${opts.isCreator
      ? `<button id="close-room-btn" class="btn btn-danger room-hdr-btn" type="button" aria-label="Tutup room untuk semua penonton">
           <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
             <path d="M4 4l8 8M12 4l-8 8" />
           </svg>
           <span class="room-hdr-label">Tutup Room</span>
         </button>`
      : ""}
  `;

  const roomCss = `
    body.room-cinema {
      background: #050507;
      padding-bottom: max(18px, env(safe-area-inset-bottom));
    }
    body.room-cinema .app-header {
      background: rgba(5, 5, 7, 0.92);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    }
    body.room-cinema .header-inner {
      min-height: 52px;
      padding-top: 6px;
      padding-bottom: 6px;
    }
    .room-hdr-btn {
      min-height: 38px;
      padding: 7px 12px;
      font-size: 13px;
    }
    @media (max-width: 440px) {
      body.room-cinema .brand span:last-child { display: none; }
      .room-hdr-btn { padding: 7px 10px; font-size: 12px; }
    }
    .room-wrap {
      max-width: 1380px;
      margin: 0 auto;
      padding: 0 max(14px, env(safe-area-inset-right)) 20px max(14px, env(safe-area-inset-left));
    }
    .room-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      align-items: start;
    }
    .room-main {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 10px;
      min-width: 0;
    }
    .room-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 10px 0 2px;
      min-width: 0;
    }
    .room-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .room-title {
      font-size: clamp(16px, 2.5vw, 22px);
      font-weight: 800;
      letter-spacing: -0.015em;
      color: #FFFFFF;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .room-viewer-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.1);
      color: #D9DCE6;
      font-size: 11px;
      font-weight: 700;
      flex-shrink: 0;
      white-space: nowrap;
    }
    .room-viewer-chip::before {
      content: "";
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--tertiary);
      box-shadow: 0 0 8px rgba(74, 222, 128, 0.65);
    }

    /* Sticky cinema stage on mobile portrait so video stays visible while chatting */
    .player-stage {
      display: grid;
      gap: 8px;
      min-width: 0;
    }
    .player-shell {
      position: relative;
      background: #000000;
      border-radius: var(--radius-md);
      border: 1px solid rgba(255, 255, 255, 0.09);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.78);
      overflow: hidden;
    }
    video {
      width: 100%;
      aspect-ratio: 16 / 9;
      max-height: 74dvh;
      display: block;
      background: #000000;
      border-radius: 15px;
    }
    @media (max-width: 1079px) {
      .room-head { order: 2; padding: 2px 0 0; }
      .player-stage {
        order: 1;
        position: sticky;
        top: calc(52px + env(safe-area-inset-top));
        z-index: 24;
        margin-inline: calc(max(14px, env(safe-area-inset-left)) * -1);
        padding: 0 0 8px;
        background: #050507;
      }
      .player-shell {
        border-radius: 0;
        border-left: 0;
        border-right: 0;
        border-top: 0;
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.72);
      }
      .player-shell video { border-radius: 0; max-height: 44dvh; }
      .sync-bar {
        margin-inline: max(12px, env(safe-area-inset-left));
      }
    }
    .player-shell.is-fs video {
      border-radius: 0;
    }
    video::-webkit-media-controls-fullscreen-button { display: none; }

    .fs-enter-btn {
      position: absolute;
      top: 12px;
      right: 12px;
      z-index: 5;
      min-height: 38px;
      padding: 6px 12px;
      font-size: 12px;
      border-radius: 999px;
      background: rgba(10, 10, 14, 0.74);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.22);
      color: #FFFFFF;
      will-change: transform, opacity;
    }
    .fs-enter-btn:hover:not(:disabled) {
      background: rgba(24, 24, 34, 0.92);
      border-color: rgba(255, 255, 255, 0.55);
    }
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
      padding: 12px max(16px, env(safe-area-inset-bottom)) 24px max(16px, env(safe-area-inset-top));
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
      top: 0;
      left: 0;
      right: 0;
      padding: max(12px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 28px max(14px, env(safe-area-inset-left));
      background: linear-gradient(180deg, rgba(5, 5, 8, 0.82) 0%, rgba(5, 5, 8, 0.36) 62%, rgba(5, 5, 8, 0) 100%);
      z-index: 6;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      pointer-events: none;
      will-change: transform, opacity;
    }
    .player-shell.is-fs .fs-bar { display: flex; }
    .fs-bar-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .fs-title {
      font-size: 13px;
      font-weight: 700;
      color: rgba(255, 255, 255, 0.9);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 34vw;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.75);
    }
    @media (max-width: 560px) { .fs-title { display: none; } }
    .fs-ctrl-btn {
      pointer-events: auto;
      min-height: 40px;
      padding: 7px 13px;
      border-radius: 999px;
      background: rgba(12, 12, 18, 0.72);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.22);
      color: #FFFFFF;
      font-size: 13px;
    }
    .fs-ctrl-btn:hover:not(:disabled) { background: rgba(26, 26, 36, 0.92); border-color: #FFFFFF; }
    .fs-ctrl-btn[aria-expanded="true"] {
      background: var(--primary);
      border-color: var(--primary);
    }
    .fs-clock {
      pointer-events: none;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(10, 10, 15, 0.72);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #F5F5F7;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    /* Compact 1-Row Cinema Sync Bar */
    .sync-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      border-radius: var(--radius-md);
      background: #111117;
      border: 1px solid rgba(255, 255, 255, 0.08);
      min-width: 0;
    }
    .sync-bar-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1 1 auto;
    }
    @keyframes dotPulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.38); opacity: 0.45; }
    }
    .sync-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #FBBF24;
      box-shadow: 0 0 10px rgba(251, 191, 36, 0.65);
      flex-shrink: 0;
      animation: dotPulse 1.6s var(--ease) infinite;
    }
    .sync-dot.is-synced {
      background: var(--tertiary);
      box-shadow: 0 0 10px rgba(74, 222, 128, 0.65);
      animation: none;
    }
    .sync-dot.is-paused {
      background: #94A3B8;
      box-shadow: none;
      animation: none;
    }
    .sync-dot.is-buffering {
      background: #FBBF24;
      box-shadow: 0 0 10px rgba(251, 191, 36, 0.7);
      animation: dotPulse 1.3s var(--ease) infinite;
    }
    .sync-dot.is-error {
      background: var(--primary);
      box-shadow: 0 0 12px rgba(229, 9, 20, 0.8);
      animation: dotPulse 1.1s var(--ease) infinite;
    }
    .sync-info {
      min-width: 0;
      display: grid;
      gap: 1px;
    }
    .sync-status-text {
      font-size: 13px;
      font-weight: 700;
      color: #F5F5F7;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sync-clock {
      font-size: 12px;
      color: var(--tertiary);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sync-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .sync-btn {
      min-height: 38px;
      padding: 6px 12px;
      font-size: 13px;
    }
    @media (max-width: 480px) {
      .sync-bar { padding: 8px 11px; gap: 8px; }
      .sync-status-text { font-size: 12px; }
      .sync-clock { font-size: 11px; }
      .sync-btn-label { display: none; }
      .sync-btn-icon-only { width: 38px; padding: 0; }
    }

    /* Unified Right Rail (Chat / Queue / Penonton Tabs) */
    .room-rail {
      display: flex;
      flex-direction: column;
      min-width: 0;
      border-radius: var(--radius-md);
      background: #111117;
      border: 1px solid rgba(255, 255, 255, 0.08);
      overflow: hidden;
    }
    .rail-tabs {
      position: relative;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(255, 255, 255, 0.02);
    }
    .rail-tab {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 46px;
      padding: 10px 6px;
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: var(--muted);
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
      transition: color 200ms var(--ease), border-color 200ms var(--ease), background-color 200ms var(--ease);
    }
    .rail-tab:hover { color: #FFFFFF; background: rgba(255, 255, 255, 0.03); }
    .rail-tab[aria-selected="true"] {
      color: #FFFFFF;
      border-bottom-color: var(--primary);
      background: rgba(229, 9, 20, 0.07);
    }
    .tab-badge {
      display: none;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      background: var(--primary);
      color: #FFFFFF;
      font-size: 10px;
      font-weight: 800;
      line-height: 1;
    }
    .tab-badge.is-visible { display: inline-flex; }
    .tab-count {
      font-size: 11px;
      color: var(--muted);
      font-weight: 600;
    }
    .rail-tab[aria-selected="true"] .tab-count { color: #FECDD3; }
    .rail-panel {
      background: transparent;
      border: 0;
      border-radius: 0;
      padding: 14px;
      min-width: 0;
    }
    .rail-panel[hidden] { display: none; }

    @media (min-width: 1080px) {
      .room-wrap { padding: 14px max(24px, env(safe-area-inset-right)) 28px max(24px, env(safe-area-inset-left)); }
      .room-layout { grid-template-columns: minmax(0, 1fr) 372px; gap: 18px; }
      .room-rail {
        position: sticky;
        top: calc(64px + env(safe-area-inset-top));
        max-height: calc(100dvh - 84px);
      }
      .chat-list { height: clamp(380px, calc(100dvh - 208px), 560px); }
    }

    .fs-chat-drawer {
      display: none;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      position: absolute;
      top: calc(max(12px, env(safe-area-inset-top)) + 52px);
      right: max(12px, env(safe-area-inset-right));
      width: min(350px, calc(100vw - 24px - env(safe-area-inset-left) - env(safe-area-inset-right)));
      max-height: calc(100dvh - max(12px, env(safe-area-inset-top)) - max(12px, env(safe-area-inset-bottom)) - 128px);
      z-index: 7;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      border-radius: var(--radius-md);
      background: rgba(12, 12, 18, 0.78);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.2);
      color: #FFFFFF;
      will-change: transform, opacity;
    }
    .player-shell.is-fs .fs-chat-drawer { display: flex; }
    .player-shell.is-fs .fs-chat-drawer.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }
    .fs-chat-stage {
      position: relative;
      flex: 1 1 auto;
      min-height: 96px;
      display: flex;
      flex-direction: column;
      min-width: 0;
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
    .chat-stage {
      position: relative;
      margin: 0 0 10px;
    }
    .chat-jump-btn {
      position: absolute;
      left: 50%;
      bottom: 10px;
      transform: translateX(-50%);
      z-index: 4;
      display: none;
      align-items: center;
      gap: 6px;
      min-height: 34px;
      padding: 6px 14px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(229, 9, 20, 0.94);
      color: #FFFFFF;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55);
      will-change: transform, opacity;
    }
    .chat-jump-btn:hover { background: var(--primary-hover); }
    .chat-jump-btn.is-visible { display: inline-flex; }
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
      background: rgba(5, 5, 8, 0.84);
      backdrop-filter: blur(6px);
      z-index: 8;
    }
    .viewer-list { list-style: none; padding: 0; margin: 12px 0 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
    .viewer-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 12px;
      border-radius: var(--radius-sm);
      background: #171720;
      border: 1px solid rgba(255, 255, 255, 0.07);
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
      height: clamp(230px, 34dvh, 360px);
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0;
      padding: 10px;
      border-radius: var(--radius-sm);
      background: #0A0A0F;
      border: 1px solid rgba(255, 255, 255, 0.07);
    }
    @media (min-width: 1080px) {
      .chat-list { height: clamp(420px, calc(100dvh - 235px), 600px); }
    }
    .chat-msg {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-width: 85%;
      min-width: 110px;
      font-size: 14px;
      word-break: break-word;
      padding: 8px 11px;
      border-radius: 14px;
      background: #1B1B24;
      border: 1px solid rgba(255, 255, 255, 0.07);
      transition: outline-color 220ms var(--ease);
    }
    .chat-msg.is-other {
      align-self: flex-start;
      border-bottom-left-radius: 4px;
    }
    .chat-msg.is-me {
      align-self: flex-end;
      border-bottom-right-radius: 4px;
      background: linear-gradient(145deg, #8B0D1C 0%, #590914 100%);
      border-color: rgba(229, 9, 20, 0.45);
      color: #FFFFFF;
    }
    .fs-chat-drawer .chat-msg.is-other {
      background: rgba(24, 24, 34, 0.86);
    }
    .fs-chat-drawer .chat-msg.is-me {
      background: rgba(168, 12, 30, 0.84);
    }
    .chat-msg.is-live { animation: msgIn 220ms var(--ease) both; }
    .chat-msg.is-flash { outline: 2px solid #FB7185; outline-offset: 1px; }
    .chat-msg.is-system {
      align-self: center;
      max-width: 94%;
      min-width: 0;
      flex-direction: row;
      background: rgba(74, 222, 128, 0.1);
      border: 1px solid rgba(74, 222, 128, 0.24);
      border-radius: 999px;
      justify-content: center;
      align-items: center;
      gap: 8px;
      padding: 4px 12px;
      font-size: 12px;
      color: var(--tertiary);
    }
    .fs-chat-drawer .chat-msg.is-system {
      background: rgba(6, 78, 59, 0.65);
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
      background: rgba(255, 255, 255, 0.09);
      color: #F4F4F6;
      border-radius: 999px;
      padding: 3px 10px;
      min-height: 30px;
      font-family: inherit;
      font-size: 11px;
      font-weight: 700;
      flex-shrink: 0;
      transition: background-color 180ms var(--ease), opacity 180ms var(--ease);
    }
    .chat-reply-btn:hover { background: rgba(255, 255, 255, 0.2); }
    @media (hover: hover) and (pointer: fine) {
      .chat-reply-btn { opacity: 0.45; }
      .chat-msg:hover .chat-reply-btn,
      .chat-msg:focus-within .chat-reply-btn { opacity: 1; }
    }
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
      border-radius: var(--radius-sm);
      border-left: 3px solid var(--primary);
      background: rgba(255, 255, 255, 0.07);
      font-size: 12px;
    }
    .chat-reply-bar-text { min-width: 0; display: grid; gap: 1px; }
    .chat-reply-bar-text strong { color: #FECDD3; font-size: 11px; }
    .chat-reply-bar-text span { color: #E5E7EB; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chat-reply-cancel {
      min-width: 40px;
      min-height: 40px;
      padding: 0 10px;
      border: 0;
      border-radius: 8px;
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
      padding: 9px 10px;
      border-radius: var(--radius-sm);
      background: #171720;
      border: 1px solid rgba(255, 255, 255, 0.07);
    }
    .queue-btn { min-height: 38px; min-width: 40px; padding: 6px 12px; font-size: 12px; }
    ${MODAL_CSS}
    .modal-card-sm { max-width: 420px; height: auto; min-height: 0; }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 4px;
      flex-wrap: wrap;
    }
    .wo-toast-stack {
      position: fixed;
      left: 50%;
      bottom: max(18px, env(safe-area-inset-bottom));
      transform: translateX(-50%);
      z-index: 160;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      pointer-events: none;
      width: min(360px, calc(100vw - 28px));
    }
    .wo-toast {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      max-width: 100%;
      padding: 10px 16px;
      border-radius: 999px;
      background: rgba(18, 18, 25, 0.94);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65);
      will-change: transform, opacity;
    }
    .wo-toast-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--tertiary);
      flex-shrink: 0;
    }
    .wo-toast.is-warn .wo-toast-dot { background: #FBBF24; }
    .wo-toast.is-error .wo-toast-dot { background: var(--primary); }
  `;

  return `<!doctype html>
<html lang="id">
<head>
  ${pwaHead(`${opts.fileName} | Watch-Out`)}
  <style>${BASE_CSS}${roomCss}</style>
</head>
<body class="room-cinema">
  ${APP_LOADER_HTML}
  ${headerShell(headerRight)}
  <main class="room-wrap">
    <div class="room-layout">
      <div class="room-main">
        <div class="room-head js-room-el">
          <div class="room-title-wrap">
            <h1 id="room-title" class="room-title" title="${escHtml(opts.fileName)}">${escHtml(opts.fileName)}</h1>
          </div>
          <span id="viewer-pill" class="room-viewer-chip mono">0 penonton</span>
        </div>

        <div class="player-stage js-room-el">
          <div id="player-shell" class="player-shell">
            <video id="player" controls playsinline webkit-playsinline preload="auto" src="${escHtml(videoSrc)}"></video>

            <button id="fs-enter-btn" class="btn fs-enter-btn" type="button" aria-label="Masuk mode layar penuh">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />
              </svg>
              <span>Layar Penuh</span>
            </button>

            <div id="fs-bar" class="fs-bar">
              <div class="fs-bar-left">
                <button id="fs-back-btn" class="btn fs-ctrl-btn" type="button" aria-label="Keluar dari mode layar penuh">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                    <path d="M10 3L5 8l5 5" />
                  </svg>
                  <span>Kembali</span>
                </button>
                <span id="fs-title" class="fs-title">${escHtml(opts.fileName)}</span>
              </div>
              <span id="fs-clock" class="fs-clock mono" aria-label="Waktu film realtime">00:00</span>
              <button id="fs-chat-btn" class="btn fs-ctrl-btn" type="button" aria-expanded="false" aria-controls="fs-chat-drawer">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="M2.5 3.5h11v7.5H6l-3.5 2.5V3.5z" />
                </svg>
                <span id="fs-chat-label">Chat</span>
              </button>
            </div>

            <section id="fs-chat-drawer" class="fs-chat-drawer" aria-label="Window chat layar penuh">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <strong style="font-size:14px;">Chat Room</strong>
                <button id="fs-chat-close" class="btn fs-ctrl-btn" type="button" style="min-height:34px; padding:4px 10px; font-size:12px;" aria-label="Tutup window chat">Tutup</button>
              </div>
              <div class="fs-chat-stage">
                <div id="fs-chat-list" class="fs-chat-list">
                  <div id="fs-chat-empty" style="color:#D1D5DB; font-size:13px;">Belum ada pesan.</div>
                </div>
                <button id="fs-chat-jump-btn" class="chat-jump-btn" type="button" aria-label="Lompat ke pesan terbaru">Pesan baru &#8595;</button>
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
                <input id="fs-chat-input" class="input" type="text" enterkeyhint="send" maxlength="500" placeholder="Balas chat..." autocomplete="off" style="background: rgba(9, 9, 13, 0.82); flex: 1 1 auto; min-height:42px;" />
                <button class="btn btn-primary" type="submit" style="min-height:42px; padding:8px 14px;">Kirim</button>
              </form>
            </section>

            <div id="autoplay-gate" class="autoplay-gate">
              <button id="unlock-btn" class="btn btn-white" type="button" style="padding:12px 22px; font-size:15px;">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M3.5 2.2v11.6L13.5 8 3.5 2.2z" />
                </svg>
                <span>Ketuk untuk Gabung & Sinkronkan</span>
              </button>
            </div>
          </div>

          <section class="sync-bar" aria-label="Status sinkronisasi dan kontrol antrean">
            <div class="sync-bar-left">
              <span id="sync-dot" class="sync-dot is-buffering" aria-hidden="true"></span>
              <div class="sync-info">
                <div id="sync-status" class="sync-status-text" aria-live="polite">Menghubungkan ke room...</div>
                <div id="video-clock" class="sync-clock mono">00:00</div>
              </div>
            </div>
            <div class="sync-actions">
              <button id="next-btn" class="btn btn-primary sync-btn" type="button" disabled aria-label="Putar film berikutnya di queue" title="Putar film berikutnya">
                <span>Next</span>
                <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M3 2.5v11l7-5.5-7-5.5zM11 2.5h2v11h-2z" />
                </svg>
              </button>
              <button id="resync-btn" class="btn btn-ghost sync-btn sync-btn-icon-only" type="button" aria-label="Sinkronkan ulang pemutar" title="Sinkronkan ulang">
                <svg id="resync-icon" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="M13.5 8a5.5 5.5 0 11-1.4-3.7M13.5 2.5v3h-3" />
                </svg>
                <span class="sync-btn-label">Sinkron</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      <aside class="room-rail js-room-el" aria-label="Chat, queue, dan daftar penonton">
        <div class="rail-tabs" role="tablist">
          <button id="tab-chat" class="rail-tab" type="button" role="tab" aria-selected="true" aria-controls="panel-chat">
            <span>Chat</span>
            <span id="chat-tab-badge" class="tab-badge mono" aria-live="polite">0</span>
          </button>
          <button id="tab-queue" class="rail-tab" type="button" role="tab" aria-selected="false" aria-controls="panel-queue">
            <span>Queue</span>
            <span id="queue-tab-count" class="tab-count mono">0</span>
          </button>
          <button id="tab-viewers" class="rail-tab" type="button" role="tab" aria-selected="false" aria-controls="panel-viewers">
            <span>Penonton</span>
            <span id="viewer-tab-count" class="tab-count mono">0</span>
          </button>
        </div>

        <section id="panel-chat" class="rail-panel" role="tabpanel" aria-labelledby="tab-chat">
          <h2 class="sr-only">Chat Room</h2>
          <div class="chat-stage">
            <div id="chat-list" class="chat-list">
              <div id="chat-empty" class="muted" style="font-size:13px;">Belum ada pesan. Mulai obrolan di sini.</div>
            </div>
            <button id="chat-jump-btn" class="chat-jump-btn" type="button" aria-label="Lompat ke pesan terbaru">Pesan baru &#8595;</button>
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
            <input id="chat-input" class="input" type="text" enterkeyhint="send" maxlength="500" placeholder="Tulis pesan..." autocomplete="off" style="flex:1 1 auto; min-height:44px;" />
            <button class="btn btn-primary" type="submit" style="min-height:44px; padding:8px 16px;">Kirim</button>
          </form>
        </section>

        <section id="panel-queue" class="rail-panel" role="tabpanel" aria-labelledby="tab-queue" hidden>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:8px;">
              <h2 id="queue-heading" style="font-size:15px; font-weight:800;">Queue Film</h2>
              <span id="queue-count" class="muted mono" style="font-size:12px;">0 antrean</span>
            </div>
            ${opts.hasGoogle ? `<button id="queue-pick-btn" class="btn btn-primary queue-btn" type="button">+ Pilih Drive</button>` : ""}
          </div>
          <form id="queue-form" style="display:flex; gap:8px; margin-top:10px;">
            <label class="sr-only" for="queue-input">Link atau ID film Google Drive</label>
            <input id="queue-input" class="input" type="text" enterkeyhint="done" placeholder="Tempel link / ID film Drive..." style="flex:1 1 auto; min-height:42px;" />
            <button id="queue-add-btn" class="btn" type="submit" style="min-height:42px; padding:8px 14px;">Tambah</button>
          </form>
          <div id="queue-err" class="error-box" role="alert" style="display:none; margin-top:10px;"></div>
          <div id="queue-empty" class="muted" style="margin-top:12px; font-size:13px;">Belum ada film di antrean.</div>
          <ul id="queue-list" class="viewer-list"></ul>
        </section>

        <section id="panel-viewers" class="rail-panel" role="tabpanel" aria-labelledby="tab-viewers" hidden>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <h2 id="viewers-heading" style="font-size:15px; font-weight:800;">Penonton</h2>
            <span id="viewer-count" class="muted mono" style="font-size:12px;">0 online</span>
          </div>
          <form id="name-form" style="display:flex; gap:8px; margin-top:10px;">
            <label class="sr-only" for="name-input">Nama tampilan Anda</label>
            <input id="name-input" class="input" type="text" enterkeyhint="done" maxlength="24" placeholder="Nama Anda" style="flex:1 1 auto; min-height:42px;" />
            <button id="name-btn" class="btn" type="submit" style="min-height:42px; padding:8px 14px;">Ubah</button>
          </form>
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
        <h2 id="name-modal-title" style="font-size:18px; font-weight:800; margin-top:8px;">Masukkan Nama Anda</h2>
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

  <div id="close-room-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="close-room-title">
    <div class="modal-card modal-card-sm">
      <div>
        <span class="tag tag-crimson mono">KONFIRMASI</span>
        <h2 id="close-room-title" style="font-size:18px; font-weight:800; margin-top:8px;">Tutup Room Ini?</h2>
        <p class="muted" style="margin:6px 0 0; font-size:13px;">Semua penonton akan keluar dari room dan link undangan tidak lagi aktif.</p>
      </div>
      <div class="modal-actions">
        <button id="cancel-close-room-btn" class="btn btn-ghost" type="button">Batal</button>
        <button id="confirm-close-room-btn" class="btn btn-primary" type="button">Ya, Tutup Room</button>
      </div>
    </div>
  </div>
  <div id="copy-fallback-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="copy-fallback-title">
    <div class="modal-card modal-card-sm">
      <div>
        <span class="tag mono">LINK UNDANGAN</span>
        <h2 id="copy-fallback-title" style="font-size:18px; font-weight:800; margin-top:8px;">Salin Link Room Privat</h2>
        <p class="muted" style="margin:6px 0 0; font-size:13px;">Salin tautan di bawah ini lalu bagikan ke teman yang ingin ikut menonton.</p>
      </div>
      <label class="sr-only" for="copy-fallback-input">Link undangan room</label>
      <input id="copy-fallback-input" class="input mono" type="text" readonly style="font-size:13px;" />
      <div class="modal-actions">
        <button id="copy-fallback-close-btn" class="btn btn-primary" type="button">Selesai</button>
      </div>
    </div>
  </div>
  <div id="wo-toast-stack" class="wo-toast-stack" aria-live="polite" aria-atomic="true"></div>

  <script>
    ${SW_REGISTER_SCRIPT}
    ${APP_LOADER_SCRIPT}
    const CFG = ${cfg};
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const playerShell = document.getElementById("player-shell");
    const video = document.getElementById("player");
    const fsEnterBtn = document.getElementById("fs-enter-btn");
    const fsBar = document.getElementById("fs-bar");
    const fsBackBtn = document.getElementById("fs-back-btn");
    const fsTitleEl = document.getElementById("fs-title");
    const fsChatBtn = document.getElementById("fs-chat-btn");
    const fsChatLabel = document.getElementById("fs-chat-label");
    const fsChatDrawer = document.getElementById("fs-chat-drawer");
    const fsChatClose = document.getElementById("fs-chat-close");
    const fsChatListEl = document.getElementById("fs-chat-list");
    const fsChatEmptyEl = document.getElementById("fs-chat-empty");
    const fsChatForm = document.getElementById("fs-chat-form");
    const fsChatInput = document.getElementById("fs-chat-input");
    const statusEl = document.getElementById("sync-status");
    const syncDotEl = document.getElementById("sync-dot");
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
    const chatTabBadgeEl = document.getElementById("chat-tab-badge");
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
    const driveModalCard = driveModal ? driveModal.querySelector(".modal-card") : null;
    const closeModalBtn = document.getElementById("close-modal-btn");
    const driveSearchForm = document.getElementById("drive-search-form");
    const driveSearchInput = document.getElementById("drive-search-input");
    const driveSearchClear = document.getElementById("drive-search-clear");
    const driveStatus = document.getElementById("drive-status");
    const driveGrid = document.getElementById("drive-grid");
    const driveMoreBtn = document.getElementById("drive-more-btn");
    const driveSeriesBar = document.getElementById("drive-series-bar");
    const driveSeriesSelect = document.getElementById("drive-series-select");
    const driveSeasonSelect = document.getElementById("drive-season-select");
    let roomSeriesLoaded = false;
    const roomSeriesCache = new Map();
    const gateEl = document.getElementById("autoplay-gate");
    const unlockBtn = document.getElementById("unlock-btn");
    const copyBtn = document.getElementById("copy-btn");
    const copyBtnLabel = document.getElementById("copy-btn-label");
    const closeRoomBtn = document.getElementById("close-room-btn");
    const resyncBtn = document.getElementById("resync-btn");
    const resyncIcon = document.getElementById("resync-icon");
    const nameForm = document.getElementById("name-form");
    const nameInput = document.getElementById("name-input");
    const nameBtn = document.getElementById("name-btn");
    const chatListEl = document.getElementById("chat-list");
    const chatEmptyEl = document.getElementById("chat-empty");
    const chatJumpBtn = document.getElementById("chat-jump-btn");
    const fsChatJumpBtn = document.getElementById("fs-chat-jump-btn");
    const closeRoomModal = document.getElementById("close-room-modal");
    const cancelCloseRoomBtn = document.getElementById("cancel-close-room-btn");
    const confirmCloseRoomBtn = document.getElementById("confirm-close-room-btn");
    const copyFallbackModal = document.getElementById("copy-fallback-modal");
    const copyFallbackInput = document.getElementById("copy-fallback-input");
    const copyFallbackCloseBtn = document.getElementById("copy-fallback-close-btn");
    const toastStackEl = document.getElementById("wo-toast-stack");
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
    let tabUnread = 0;
    let activeRailTab = "chat";
    let overlayHideTimer = null;
    let overlayHidden = false;
    let activeFileId = CFG.fileId;
    let activeFileToken = null;
    let lastProxyRetryAt = 0;
    let roomQueue = [];
    let driveNextPage = null;
    let driveQuery = "";
    const STORAGE_KEY = "watchout_room_" + CFG.roomId;
    const localMessages = [];
    const renderedMsgIds = new Set();

    function cleanTitle(name) {
      if (!name) return "Film Tanpa Judul";
      const withoutExt = String(name).replace(/\\.(mp4|mkv|mov|webm|avi|m4v)$/i, "");
      const spaced = withoutExt.replace(/[._]+/g, " ").replace(/\\s{2,}/g, " ").trim();
      return spaced || name;
    }

    function setRoomDisplayTitle(rawName, animate) {
      const display = cleanTitle(rawName);
      roomTitleEl.textContent = display;
      roomTitleEl.title = rawName;
      if (fsTitleEl) fsTitleEl.textContent = display;
      document.title = rawName + " | Watch-Out";
      if (animate && window.gsap && !reducedMotion) {
        window.gsap.fromTo(
          roomTitleEl,
          { y: 8, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.36, ease: "power3.out", overwrite: "auto", clearProps: "transform" },
        );
      }
    }
    setRoomDisplayTitle(roomTitleEl.textContent, false);

    function setSyncDot(state) {
      if (!syncDotEl) return;
      syncDotEl.className = "sync-dot is-" + state;
    }

    window.addEventListener("DOMContentLoaded", () => {
      if (!window.gsap) return;
      const mm = window.gsap.matchMedia();
      mm.add({ reduceMotion: "(prefers-reduced-motion: reduce)" }, (ctx) => {
        if (ctx.conditions.reduceMotion) return;
        const tl = window.gsap.timeline({ defaults: { ease: "power3.out" } });
        tl.from(".js-room-el", { y: 14, autoAlpha: 0, duration: 0.45, stagger: 0.08, clearProps: "transform" });
      });
    });

    function showPlayerOverlays(scheduleHide) {
      clearTimeout(overlayHideTimer);
      const isFs = playerShell.classList.contains("is-fs");
      const target = isFs ? fsBar : fsEnterBtn;
      if (overlayHidden || target) {
        overlayHidden = false;
        if (window.gsap && !reducedMotion) {
          if (isFs && fsBar) {
            window.gsap.to(fsBar, { y: 0, autoAlpha: 1, duration: 0.22, ease: "power2.out", overwrite: "auto" });
          } else if (fsEnterBtn) {
            window.gsap.to(fsEnterBtn, { y: 0, autoAlpha: 1, duration: 0.22, ease: "power2.out", overwrite: "auto" });
          }
        } else {
          if (fsBar) { fsBar.style.opacity = "1"; fsBar.style.visibility = "visible"; }
          if (fsEnterBtn) { fsEnterBtn.style.opacity = "1"; fsEnterBtn.style.visibility = "visible"; }
        }
      }
      if (scheduleHide && !video.paused && !video.ended && !fsChatDrawer.classList.contains("is-open")) {
        overlayHideTimer = setTimeout(hidePlayerOverlays, 2800);
      }
    }

    function hidePlayerOverlays() {
      if (video.paused || video.ended || fsChatDrawer.classList.contains("is-open")) return;
      overlayHidden = true;
      const isFs = playerShell.classList.contains("is-fs");
      if (window.gsap && !reducedMotion) {
        if (isFs && fsBar) {
          window.gsap.to(fsBar, { y: -12, autoAlpha: 0, duration: 0.32, ease: "power2.out", overwrite: "auto" });
        } else if (fsEnterBtn) {
          window.gsap.to(fsEnterBtn, { y: -6, autoAlpha: 0, duration: 0.32, ease: "power2.out", overwrite: "auto" });
        }
      } else {
        if (isFs && fsBar) { fsBar.style.opacity = "0"; fsBar.style.visibility = "hidden"; }
        if (!isFs && fsEnterBtn) { fsEnterBtn.style.opacity = "0"; fsEnterBtn.style.visibility = "hidden"; }
      }
    }

    for (const evt of ["pointermove", "pointerdown", "touchstart"]) {
      playerShell.addEventListener(evt, () => showPlayerOverlays(true), { passive: true });
    }
    fsEnterBtn.addEventListener("focus", () => showPlayerOverlays(false));
    fsBackBtn.addEventListener("focus", () => showPlayerOverlays(false));
    fsChatBtn.addEventListener("focus", () => showPlayerOverlays(false));

    function updateTabUnreadBadge() {
      if (!chatTabBadgeEl) return;
      if (tabUnread > 0 && activeRailTab !== "chat") {
        chatTabBadgeEl.textContent = tabUnread > 99 ? "99+" : String(tabUnread);
        chatTabBadgeEl.classList.add("is-visible");
        if (window.gsap && !reducedMotion) {
          window.gsap.fromTo(chatTabBadgeEl, { scale: 0.65 }, { scale: 1, duration: 0.32, ease: "back.out(2.2)", overwrite: "auto" });
        }
      } else {
        chatTabBadgeEl.classList.remove("is-visible");
      }
    }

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
      if (activeRailTab === which) return;
      activeRailTab = which;
      tabChat.setAttribute("aria-selected", String(which === "chat"));
      tabQueue.setAttribute("aria-selected", String(which === "queue"));
      tabViewers.setAttribute("aria-selected", String(which === "viewers"));
      panelChat.hidden = which !== "chat";
      panelQueue.hidden = which !== "queue";
      panelViewers.hidden = which !== "viewers";
      const activePanel = which === "chat" ? panelChat : which === "queue" ? panelQueue : panelViewers;
      if (which === "chat") {
        tabUnread = 0;
        updateTabUnreadBadge();
        chatListEl.scrollTop = chatListEl.scrollHeight;
      }
      if (window.gsap && !reducedMotion && activePanel) {
        window.gsap.fromTo(
          activePanel,
          { y: 10, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.26, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
        );
      }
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
        if (isBuffering) {
          setSyncDot("buffering");
          statusEl.textContent = "Memuat buffer video (" + fmtTime(cur) + ")...";
        } else {
          setSyncDot("synced");
          statusEl.textContent = statusPrefix + " (" + fmtTime(cur) + ")";
        }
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
          setSyncDot("synced");
          showPlayerOverlays(true);
        } catch {
          statusPrefix = "";
          gateEl.style.display = "flex";
          statusEl.textContent = "Ketuk tombol di pemutar untuk ikut memutar";
          setSyncDot("paused");
        }
      } else {
        if (!video.paused) video.pause();
        isBuffering = false;
        statusPrefix = "";
        gateEl.style.display = "none";
        statusEl.textContent = label || ("Dijeda oleh " + actor + " pada " + fmtTime(targetTime));
        setSyncDot("paused");
        showPlayerOverlays(false);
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
      setSyncDot("error");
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
          setSyncDot("synced");
          updateVideoClock();
        }).catch(() => {
          gateEl.style.display = "flex";
          setSyncDot("paused");
        });
      }
    });
    for (const evt of ["durationchange", "timeupdate", "seeking", "seeked", "play", "pause", "ended"]) {
      video.addEventListener(evt, updateVideoClock);
    }
    video.addEventListener("waiting", () => {
      if (!video.paused) {
        isBuffering = true;
        setSyncDot("buffering");
        updateVideoClock();
      }
    });
    video.addEventListener("canplay", () => {
      if (isBuffering) {
        isBuffering = false;
        if (!video.paused) setSyncDot("synced");
        updateVideoClock();
      }
    });
    video.addEventListener("playing", () => {
      isBuffering = false;
      setSyncDot("synced");
      showPlayerOverlays(true);
      updateVideoClock();
      setTimeout(() => {
        if (!video.paused && video.readyState >= 2 && video.videoWidth === 0) {
          setSyncDot("error");
          statusEl.textContent =
            "Audio berjalan tetapi gambar tidak muncul: codec video (misalnya HEVC/H.265 atau MKV) tidak didukung browser di HP ini. Gunakan file MP4 H.264 atau coba browser lain.";
        }
      }, 1200);
    });
    video.addEventListener("play", () => {
      setSyncDot("synced");
      showPlayerOverlays(true);
      sendSync("play");
    });
    video.addEventListener("pause", () => {
      isBuffering = false;
      setSyncDot("paused");
      showPlayerOverlays(false);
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
      showPlayerOverlays(false);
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

    function showToast(message, kind = "ok") {
      if (!toastStackEl || !message) return;
      const toast = document.createElement("div");
      toast.className = "wo-toast" + (kind === "error" ? " is-error" : kind === "warn" ? " is-warn" : "");
      const dot = document.createElement("span");
      dot.className = "wo-toast-dot";
      dot.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      text.textContent = message;
      toast.append(dot, text);
      toastStackEl.appendChild(toast);
      if (toastStackEl.children.length > 3) {
        toastStackEl.firstElementChild.remove();
      }
      if (window.gsap && !reducedMotion) {
        window.gsap.fromTo(
          toast,
          { y: 16, scale: 0.95, autoAlpha: 0 },
          { y: 0, scale: 1, autoAlpha: 1, duration: 0.28, ease: "power3.out", overwrite: "auto" },
        );
      }
      setTimeout(() => {
        if (!toast.isConnected) return;
        if (window.gsap && !reducedMotion) {
          window.gsap.to(toast, {
            y: -8,
            autoAlpha: 0,
            duration: 0.22,
            ease: "power2.in",
            onComplete: () => toast.remove(),
          });
        } else {
          toast.remove();
        }
      }, 2400);
    }

    function openSimpleModal(backdropEl, focusEl) {
      if (!backdropEl) return;
      const cardEl = backdropEl.querySelector(".modal-card");
      document.body.classList.add("modal-lock");
      backdropEl.classList.add("is-open");
      if (window.gsap && !reducedMotion && cardEl) {
        window.gsap.fromTo(backdropEl, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, ease: "power2.out", overwrite: "auto" });
        window.gsap.fromTo(
          cardEl,
          { y: 16, scale: 0.96, autoAlpha: 0 },
          { y: 0, scale: 1, autoAlpha: 1, duration: 0.3, ease: "power3.out", overwrite: "auto" },
        );
      }
      if (focusEl) focusEl.focus();
    }

    function closeSimpleModal(backdropEl, returnFocusEl) {
      if (!backdropEl || !backdropEl.classList.contains("is-open")) return;
      const cardEl = backdropEl.querySelector(".modal-card");
      const finish = () => {
        backdropEl.classList.remove("is-open");
        if (!document.querySelector(".modal-backdrop.is-open")) {
          document.body.classList.remove("modal-lock");
        }
        if (window.gsap) window.gsap.set([backdropEl, cardEl], { clearProps: "all" });
        if (returnFocusEl) returnFocusEl.focus();
      };
      if (window.gsap && !reducedMotion && cardEl) {
        window.gsap.to(cardEl, { y: 10, scale: 0.97, autoAlpha: 0, duration: 0.16, ease: "power2.in", overwrite: "auto" });
        window.gsap.to(backdropEl, { autoAlpha: 0, duration: 0.18, ease: "power2.in", overwrite: "auto", onComplete: finish });
      } else {
        finish();
      }
    }

    function isNearBottom(listEl) {
      if (!listEl) return true;
      return listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight <= 68;
    }

    function setJumpBtnVisible(jumpBtn, visible) {
      if (!jumpBtn) return;
      const wasVisible = jumpBtn.classList.contains("is-visible");
      if (visible && !wasVisible) {
        jumpBtn.classList.add("is-visible");
        if (window.gsap && !reducedMotion) {
          window.gsap.fromTo(
            jumpBtn,
            { y: 10, scale: 0.9, autoAlpha: 0 },
            { y: 0, scale: 1, autoAlpha: 1, duration: 0.28, ease: "back.out(1.8)", overwrite: "auto" },
          );
        }
      } else if (!visible && wasVisible) {
        if (window.gsap && !reducedMotion) {
          window.gsap.to(jumpBtn, {
            y: 8,
            autoAlpha: 0,
            duration: 0.16,
            ease: "power2.in",
            overwrite: "auto",
            onComplete: () => {
              jumpBtn.classList.remove("is-visible");
              window.gsap.set(jumpBtn, { clearProps: "transform,opacity,visibility" });
            },
          });
        } else {
          jumpBtn.classList.remove("is-visible");
        }
      }
    }

    function scrollChatToBottom(listEl, jumpBtn, smooth) {
      if (!listEl) return;
      if (smooth && typeof listEl.scrollTo === "function") {
        listEl.scrollTo({ top: listEl.scrollHeight, behavior: "smooth" });
      } else {
        listEl.scrollTop = listEl.scrollHeight;
      }
      setJumpBtnVisible(jumpBtn, false);
    }

    chatListEl.addEventListener("scroll", () => {
      if (isNearBottom(chatListEl)) setJumpBtnVisible(chatJumpBtn, false);
    }, { passive: true });
    fsChatListEl.addEventListener("scroll", () => {
      if (isNearBottom(fsChatListEl)) setJumpBtnVisible(fsChatJumpBtn, false);
    }, { passive: true });
    if (chatJumpBtn) {
      chatJumpBtn.addEventListener("click", () => scrollChatToBottom(chatListEl, chatJumpBtn, true));
    }
    if (fsChatJumpBtn) {
      fsChatJumpBtn.addEventListener("click", () => scrollChatToBottom(fsChatListEl, fsChatJumpBtn, true));
    }

    resyncBtn.addEventListener("click", () => {
      if (window.gsap && !reducedMotion && resyncIcon) {
        window.gsap.to(resyncIcon, { rotation: "+=360", duration: 0.52, ease: "power2.inOut", overwrite: "auto" });
      }
      forceNextStateSync = true;
      setSyncDot("buffering");
      showToast("Menyinkronkan pemutar...", "warn");
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "heartbeat" }));
      } else if (!ws || ws.readyState === WebSocket.CLOSED) {
        connect();
      }
    });

    function saveDisplayName() {
      const val = nameInput.value.trim().slice(0, 24);
      if (!val) {
        showToast("Nama tampilan tidak boleh kosong.", "error");
        nameInput.focus();
        return;
      }
      localStorage.setItem("watchout_name", val);
      nameInput.value = val;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "rename", name: val }));
      }
      nameBtn.textContent = "Tersimpan!";
      showToast("Nama diubah menjadi " + val);
      setTimeout(() => { nameBtn.textContent = "Ubah"; }, 1600);
    }

    if (nameForm) {
      nameForm.addEventListener("submit", (e) => {
        e.preventDefault();
        nameInput.blur();
        saveDisplayName();
      });
    } else {
      nameBtn.addEventListener("click", saveDisplayName);
    }

    function isNativeFs() {
      return document.fullscreenElement === playerShell || document.webkitFullscreenElement === playerShell;
    }

    function updateFsChatLabel() {
      const open = fsChatDrawer.classList.contains("is-open");
      fsChatBtn.setAttribute("aria-expanded", String(open));
      fsChatLabel.textContent = !open && fsUnread > 0 ? "Chat (" + fsUnread + ")" : "Chat";
    }

    function setFsChatOpen(open) {
      if (open) {
        fsChatDrawer.classList.add("is-open");
        fsUnread = 0;
        fsChatListEl.scrollTop = fsChatListEl.scrollHeight;
        showPlayerOverlays(false);
        if (window.gsap && !reducedMotion) {
          window.gsap.fromTo(
            fsChatDrawer,
            { x: 20, scale: 0.97, autoAlpha: 0 },
            { x: 0, scale: 1, autoAlpha: 1, duration: 0.3, ease: "power3.out", overwrite: "auto" },
          );
        }
      } else {
        const finishClose = () => {
          fsChatDrawer.classList.remove("is-open");
          if (window.gsap) window.gsap.set(fsChatDrawer, { clearProps: "transform,opacity,visibility" });
          showPlayerOverlays(true);
        };
        if (window.gsap && !reducedMotion && fsChatDrawer.classList.contains("is-open")) {
          window.gsap.to(fsChatDrawer, {
            x: 16,
            scale: 0.98,
            autoAlpha: 0,
            duration: 0.2,
            ease: "power2.in",
            overwrite: "auto",
            onComplete: finishClose,
          });
        } else {
          finishClose();
        }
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
      showPlayerOverlays(true);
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
      if (closeRoomModal && closeRoomModal.classList.contains("is-open")) {
        e.preventDefault();
        closeSimpleModal(closeRoomModal, closeRoomBtn);
        return;
      }
      if (copyFallbackModal && copyFallbackModal.classList.contains("is-open")) {
        e.preventDefault();
        closeSimpleModal(copyFallbackModal, copyBtn);
        return;
      }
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
      if (window.gsap && !reducedMotion) {
        const activeBar = playerShell.classList.contains("is-fs") && fsChatDrawer.classList.contains("is-open")
          ? fsChatReplyBar
          : chatReplyBar;
        window.gsap.fromTo(
          activeBar,
          { y: 6, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.22, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
        );
      }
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

    function appendChatTo(listEl, emptyEl, jumpBtn, m, animate) {
      const wasNearBottom = !animate || isNearBottom(listEl);
      const isMe = m.kind !== "system" && (m.senderId === myClientId || myClientIds.has(m.senderId));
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
      if (animate && window.gsap && !reducedMotion) {
        window.gsap.fromTo(
          wrap,
          { y: 10, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.26, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
        );
      }
      if (wasNearBottom || isMe) {
        listEl.scrollTop = listEl.scrollHeight;
        setJumpBtnVisible(jumpBtn, false);
      } else if (m.kind !== "system") {
        setJumpBtnVisible(jumpBtn, true);
      }
    }

    function appendChat(m, isLive = true) {
      if (!m || !m.id || renderedMsgIds.has(m.id)) return;
      renderedMsgIds.add(m.id);
      localMessages.push(m);
      if (localMessages.length > 100) localMessages.shift();
      appendChatTo(chatListEl, chatEmptyEl, chatJumpBtn, m, isLive);
      appendChatTo(fsChatListEl, fsChatEmptyEl, fsChatJumpBtn, m, isLive);
      const isFromOther = isLive && m.kind !== "system" && m.senderId !== myClientId && !myClientIds.has(m.senderId);
      if (isFromOther) {
        if (playerShell.classList.contains("is-fs") && !fsChatDrawer.classList.contains("is-open")) {
          fsUnread++;
          updateFsChatLabel();
        }
        if (activeRailTab !== "chat") {
          tabUnread++;
          updateTabUnreadBadge();
        }
      }
      if (isLive) saveLocalState();
    }

    if (copyBtn && CFG.inviteUrl) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(CFG.inviteUrl);
          if (copyBtnLabel) copyBtnLabel.textContent = "Tersalin!";
          else copyBtn.textContent = "Tersalin!";
          showToast("Link undangan disalin!");
          setTimeout(() => {
            if (copyBtnLabel) copyBtnLabel.textContent = "Salin Link";
            else copyBtn.textContent = "Salin Link";
          }, 1800);
        } catch {
          if (copyFallbackInput && copyFallbackModal) {
            copyFallbackInput.value = CFG.inviteUrl;
            openSimpleModal(copyFallbackModal, copyFallbackInput);
            copyFallbackInput.select();
          }
        }
      });
    }

    if (copyFallbackCloseBtn) {
      copyFallbackCloseBtn.addEventListener("click", () => closeSimpleModal(copyFallbackModal, copyBtn));
    }
    if (copyFallbackModal) {
      copyFallbackModal.addEventListener("click", (e) => {
        if (e.target === copyFallbackModal) closeSimpleModal(copyFallbackModal, copyBtn);
      });
    }

    if (closeRoomBtn) {
      closeRoomBtn.addEventListener("click", () => {
        openSimpleModal(closeRoomModal, cancelCloseRoomBtn);
      });
    }
    if (cancelCloseRoomBtn) {
      cancelCloseRoomBtn.addEventListener("click", () => closeSimpleModal(closeRoomModal, closeRoomBtn));
    }
    if (closeRoomModal) {
      closeRoomModal.addEventListener("click", (e) => {
        if (e.target === closeRoomModal) closeSimpleModal(closeRoomModal, closeRoomBtn);
      });
    }
    if (confirmCloseRoomBtn) {
      confirmCloseRoomBtn.addEventListener("click", async () => {
        confirmCloseRoomBtn.disabled = true;
        confirmCloseRoomBtn.textContent = "Menutup...";
        try {
          const q = CFG.inviteKey ? "?key=" + encodeURIComponent(CFG.inviteKey) : "";
          const res = await fetch("/api/rooms/" + encodeURIComponent(CFG.roomId) + q, { method: "DELETE" });
          if (!res.ok) throw new Error("Gagal menutup room.");
          if (window.__woShowLoader) window.__woShowLoader("Menutup room...");
          location.href = "/";
        } catch (err) {
          confirmCloseRoomBtn.disabled = false;
          confirmCloseRoomBtn.textContent = "Ya, Tutup Room";
          closeSimpleModal(closeRoomModal, closeRoomBtn);
          showToast(err.message || "Gagal menutup room.", "error");
        }
      });
    }

    function renderViewers(viewers) {
      viewerCountEl.textContent = viewers.length + " online";
      viewerPillEl.textContent = viewers.length + " penonton";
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
        title.style.cssText = "font-size:13px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;";
        title.textContent = (idx + 1) + ". " + cleanTitle(item.name);
        title.title = item.name;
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
        delBtn.className = "btn btn-ghost queue-btn";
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
        showToast("Film ditambahkan ke antrean");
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

    function openDriveModal() {
      document.body.classList.add("modal-lock");
      driveModal.classList.add("is-open");
      if (window.gsap && !reducedMotion && driveModalCard) {
        window.gsap.fromTo(driveModal, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: "power2.out", overwrite: "auto" });
        window.gsap.fromTo(
          driveModalCard,
          { y: 18, scale: 0.97, autoAlpha: 0 },
          { y: 0, scale: 1, autoAlpha: 1, duration: 0.32, ease: "power3.out", overwrite: "auto" },
        );
      }
      closeModalBtn.focus();
      if (!driveGrid.children.length) loadRoomDriveVideos(false);
      if (!roomSeriesLoaded && driveSeriesBar && driveSeriesSelect) {
        roomSeriesLoaded = true;
        fetch("/api/drive/series")
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            const list = Array.isArray(data?.series) ? data.series : [];
            if (!list.length) return;
            driveSeriesSelect.textContent = "";
            const allOpt = document.createElement("option");
            allOpt.value = "";
            allOpt.textContent = "Semua Film (Bukan Series)";
            driveSeriesSelect.appendChild(allOpt);
            for (const s of list) {
              const opt = document.createElement("option");
              opt.value = s.id;
              opt.textContent = "Series: " + cleanTitle(s.name);
              driveSeriesSelect.appendChild(opt);
            }
            driveSeriesBar.style.display = "flex";
          })
          .catch(() => {});
      }
    }

    function closeDriveModal() {
      if (!driveModal.classList.contains("is-open")) return;
      const finish = () => {
        driveModal.classList.remove("is-open");
        document.body.classList.remove("modal-lock");
        if (window.gsap) window.gsap.set([driveModal, driveModalCard], { clearProps: "all" });
        if (queuePickBtn) queuePickBtn.focus();
      };
      if (window.gsap && !reducedMotion && driveModalCard) {
        window.gsap.to(driveModalCard, { y: 12, scale: 0.98, autoAlpha: 0, duration: 0.18, ease: "power2.in", overwrite: "auto" });
        window.gsap.to(driveModal, { autoAlpha: 0, duration: 0.2, ease: "power2.in", overwrite: "auto", onComplete: finish });
      } else {
        finish();
      }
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

    function renderDriveCard(v) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "drive-item";
      const thumb = document.createElement("div");
      thumb.className = "drive-thumb";
      if (v.thumbnailLink) {
        const img = document.createElement("img");
        img.src = v.thumbnailLink;
        img.width = 320;
        img.height = 180;
        img.alt = cleanTitle(v.name);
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
      title.textContent = cleanTitle(v.name);
      title.title = v.name;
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
      return card;
    }

    if (CFG.sharedDriveMode) {
      const roomDriveTitle = document.getElementById("drive-modal-title");
      if (roomDriveTitle) roomDriveTitle.textContent = "Katalog Film Watch-Out";
      if (driveSearchInput) driveSearchInput.placeholder = "Cari judul film di katalog...";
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
      driveStatus.textContent = CFG.sharedDriveMode ? "Memuat katalog film..." : "Memuat video dari Google Drive...";
      driveMoreBtn.style.display = "none";
      try {
        const params = new URLSearchParams();
        if (driveQuery) params.set("q", driveQuery);
        if (append && driveNextPage) params.set("pageToken", driveNextPage);
        const res = await fetch("/api/drive/videos?" + params.toString());
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memuat Drive.");
        if (!append) driveGrid.textContent = "";
        const added = (data.files || []).map((v) => renderDriveCard(v));
        driveNextPage = data.nextPageToken || null;
        driveMoreBtn.style.display = driveNextPage ? "inline-flex" : "none";
        driveStatus.textContent = driveGrid.children.length
          ? "Ketuk film untuk masuk ke queue:"
          : CFG.sharedDriveMode
          ? "Belum ada video di katalog film admin."
          : "Tidak ada video di Google Drive Anda.";
        if (added.length && window.gsap && !reducedMotion) {
          window.gsap.fromTo(
            added,
            { y: 14, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.34, stagger: 0.03, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
          );
        }
      } catch (err) {
        if (!append) driveGrid.textContent = "";
        driveStatus.textContent = "Gagal memuat daftar film: " + err.message;
      }
    }

    function syncRoomClearSearch() {
      if (!driveSearchClear) return;
      driveSearchClear.style.display = driveSearchInput.value.trim() ? "inline-flex" : "none";
    }

    if (queuePickBtn) queuePickBtn.addEventListener("click", openDriveModal);
    closeModalBtn.addEventListener("click", closeDriveModal);
    driveModal.addEventListener("click", (e) => { if (e.target === driveModal) closeDriveModal(); });
    driveSearchInput.addEventListener("input", syncRoomClearSearch);
    if (driveSearchClear) {
      driveSearchClear.addEventListener("click", () => {
        driveSearchInput.value = "";
        syncRoomClearSearch();
        if (driveQuery) {
          driveQuery = "";
          loadRoomDriveVideos(false);
        }
        driveSearchInput.focus();
      });
    }
    driveSearchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      driveQuery = driveSearchInput.value.trim();
      syncRoomClearSearch();
      driveSearchInput.blur();
      loadRoomDriveVideos(false);
    });
    driveMoreBtn.addEventListener("click", () => loadRoomDriveVideos(true));
    if (driveSeriesSelect && driveSeasonSelect) {
      const loadRoomSeries = async (seriesId, seasonId) => {
        if (!seriesId) {
          driveSeasonSelect.style.display = "none";
          loadRoomDriveVideos(false);
          return;
        }
        driveGrid.textContent = "";
        for (let i = 0; i < 6; i++) {
          const skel = document.createElement("div");
          skel.className = "drive-skeleton";
          driveGrid.appendChild(skel);
        }
        driveMoreBtn.style.display = "none";
        driveStatus.textContent = "Memuat episode series...";
        try {
          const key = seriesId + "::" + (seasonId || "__first__");
          let data = roomSeriesCache.get(key);
          if (!data) {
            const q = seasonId ? "?seasonId=" + encodeURIComponent(seasonId) : "";
            const res = await fetch("/api/drive/series/" + encodeURIComponent(seriesId) + q);
            data = await res.json();
            if (!res.ok) throw new Error(data.error || "Gagal memuat series.");
            roomSeriesCache.set(key, data);
            if (data.activeSeasonId) roomSeriesCache.set(seriesId + "::" + data.activeSeasonId, data);
          }
          const seasons = Array.isArray(data.seasons) ? data.seasons : [];
          driveSeasonSelect.textContent = "";
          for (const s of seasons) {
            const opt = document.createElement("option");
            opt.value = s.id;
            opt.textContent = s.name;
            if (s.id === data.activeSeasonId) opt.selected = true;
            driveSeasonSelect.appendChild(opt);
          }
          driveSeasonSelect.style.display = seasons.length ? "block" : "none";
          driveGrid.textContent = "";
          const added = (data.episodes || []).map((ep) => renderDriveCard(ep));
          driveStatus.textContent = added.length
            ? "Ketuk episode untuk masuk ke queue:"
            : "Belum ada episode di season ini.";
          if (added.length && window.gsap && !reducedMotion) {
            window.gsap.fromTo(
              added,
              { y: 14, autoAlpha: 0 },
              { y: 0, autoAlpha: 1, duration: 0.34, stagger: 0.03, ease: "power2.out", overwrite: "auto", clearProps: "transform" },
            );
          }
        } catch (err) {
          driveGrid.textContent = "";
          driveStatus.textContent = "Gagal memuat series: " + err.message;
        }
      };
      driveSeriesSelect.addEventListener("change", () => loadRoomSeries(driveSeriesSelect.value, undefined));
      driveSeasonSelect.addEventListener("change", () => loadRoomSeries(driveSeriesSelect.value, driveSeasonSelect.value));
    }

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
      setSyncDot("buffering");
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({ roomId: CFG.roomId });
      if (CFG.inviteKey) params.set("key", CFG.inviteKey);
      if (nameInput.value.trim()) params.set("name", nameInput.value.trim());
      if (hasInitialized) params.set("reconnect", "1");

      const sock = new WebSocket(proto + "//" + location.host + "/ws?" + params.toString());
      ws = sock;

      function setSyncedStatus(playing, timeSec, actor) {
        if (playing) {
          statusPrefix = "Tersinkron | Diputar " + actor;
          statusEl.textContent = statusPrefix + " (" + fmtTime(timeSec) + ")";
          setSyncDot("synced");
        } else {
          statusPrefix = "";
          statusEl.textContent = "Tersinkron | Dijeda pada " + fmtTime(timeSec);
          setSyncDot("paused");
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
            setRoomDisplayTitle(msg.file.name, fileChanged);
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
                localPlaying ? "Tersinkron | Diputar " + actor : undefined,
                localPlaying ? "Tersinkron | Diputar " + actor : "",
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
                ? "Tersinkron | Diputar " + msg.playback.actor
                : "Tersinkron | Dijeda pada " + fmtTime(msg.playback.currentTime),
              msg.playback.playing ? "Tersinkron | Diputar " + msg.playback.actor : "",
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
          setRoomDisplayTitle(msg.file.name, true);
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
              "Memutar dari antrean: " + cleanTitle(msg.file.name) + " (" + msg.actor + ")",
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
            setSyncDot(msg.playing ? "synced" : "paused");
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
          } else {
            setSyncDot(msg.playing ? "synced" : "paused");
          }
        } else if (msg.type === "room_closed") {
          roomClosed = true;
          statusPrefix = "";
          setSyncDot("error");
          try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
          video.pause();
          statusEl.textContent = "Room telah ditutup oleh pembuat room.";
          location.href = "/";
        }
      });

      sock.addEventListener("close", () => {
        if (roomClosed || ws !== sock) return;
        statusPrefix = "";
        setSyncDot("error");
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
      openSimpleModal(nameModal, guestNameInput);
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
        closeSimpleModal(nameModal, null);
        connect();
      });
    } else {
      connect();
    }
  </script>
</body>
</html>`;
}
