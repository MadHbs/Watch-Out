import { ICON_192_PNG, ICON_512_PNG, LOGO_128_PNG } from "./logo_assets.ts";

export const APP_LOGO_PNG: Uint8Array = LOGO_128_PNG;

/** Returns PNG bytes for the requested PWA icon size using the Watch-Out W logo. */
export function renderAppIconPng(size: number): Promise<Uint8Array> {
  return Promise.resolve(size >= 512 ? ICON_512_PNG : ICON_192_PNG);
}

export const WEB_MANIFEST = JSON.stringify({
  name: "Watch-Out",
  short_name: "Watch-Out",
  description: "Nonton bareng Google Drive dengan sinkronisasi privat",
  start_url: "/",
  scope: "/",
  display: "standalone",
  display_override: ["standalone", "fullscreen"],
  background_color: "#070709",
  theme_color: "#070709",
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
  ],
});

// Minimal pass-through worker so Android Chrome enables standalone WebAPK install without stale private HTML.
export const SERVICE_WORKER_JS = `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
`;
