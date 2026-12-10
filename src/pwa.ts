const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

const iconCache = new Map<number, Uint8Array>();

/** Renders a crimson-to-black PNG app icon with a centered white play mark. */
export async function renderAppIconPng(size: number): Promise<Uint8Array> {
  const cached = iconCache.get(size);
  if (cached) return cached;

  const stride = 1 + size * 4;
  const raw = new Uint8Array(stride * size);
  const cx = size * 0.52;
  const cy = size * 0.5;
  const r = size * 0.24;

  // Triangle vertices for centered play symbol inside the dark crimson badge.
  const ax = cx - r * 0.72, ay = cy - r * 0.88;
  const bx = cx - r * 0.72, by = cy + r * 0.88;
  const px = cx + r * 0.96, py = cy;

  const sign = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) =>
    (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);

  for (let y = 0; y < size; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // PNG filter type: None
    const ny = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const nx = x / (size - 1);
      const t = Math.min(1, Math.max(0, (nx * 0.5 + ny * 0.5)));
      // Deep obsidian (#070709) to crimson spotlight (#B20710) diagonal gradient.
      let red = Math.round(178 * (1 - t) + 10 * t);
      let green = Math.round(7 * (1 - t) + 10 * t);
      let blue = Math.round(16 * (1 - t) + 14 * t);

      const d1 = sign(x, y, ax, ay, bx, by);
      const d2 = sign(x, y, bx, by, px, py);
      const d3 = sign(x, y, px, py, ax, ay);
      const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
      const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(hasNeg && hasPos)) {
        red = 255;
        green = 255;
        blue = 255;
      }

      const idx = rowStart + 1 + x * 4;
      raw[idx] = red;
      raw[idx + 1] = green;
      raw[idx + 2] = blue;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, size);
  ihdrView.setUint32(4, size);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA

  const cs = new CompressionStream("deflate");
  const writer = cs.writable.getWriter();
  writer.write(raw);
  writer.close();
  const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());

  const c1 = pngChunk("IHDR", ihdr);
  const c2 = pngChunk("IDAT", compressed);
  const c3 = pngChunk("IEND", new Uint8Array(0));
  const png = new Uint8Array(PNG_SIGNATURE.length + c1.length + c2.length + c3.length);
  let offset = 0;
  for (const part of [PNG_SIGNATURE, c1, c2, c3]) {
    png.set(part, offset);
    offset += part.length;
  }

  iconCache.set(size, png);
  return png;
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
