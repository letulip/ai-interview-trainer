// Иконки PWA без зависимостей: рисуем фигуры с подвыборкой 4×4 (сглаживание) и кодируем PNG вручную (zlib из Node).
// Рисунок – облачко реплики со звуковой волной: ответы вслух. Запуск: npm run icons. Результат – public/icons/.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const ACCENT = [0x25, 0x5d, 0x8f];
const WHITE = [0xff, 0xff, 0xff];

// --- PNG ---

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // бит на канал
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0; // фильтр None
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- фигуры в долях стороны (0..1) ---

function roundedRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  return outside + Math.min(Math.max(qx, qy), 0) - r <= 0;
}

function inTriangle(x, y, [ax, ay], [bx, by], [cx, cy]) {
  const s = (p1x, p1y, p2x, p2y, p3x, p3y) => (p1x - p3x) * (p2y - p3y) - (p2x - p3x) * (p1y - p3y);
  const d1 = s(x, y, ax, ay, bx, by);
  const d2 = s(x, y, bx, by, cx, cy);
  const d3 = s(x, y, cx, cy, ax, ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

const BARS = [0.1, 0.2, 0.28, 0.17, 0.11];

/** Цвет точки рисунка или null (прозрачно). (x, y) – доли стороны, scale – масштаб рисунка вокруг центра. */
function sample(x, y, { background, scale }) {
  if (!background(x, y)) return null;
  const gx = 0.5 + (x - 0.5) / scale;
  const gy = 0.5 + (y - 0.5) / scale;
  const bubble =
    roundedRect(gx, gy, 0.5, 0.45, 0.31, 0.23, 0.12) || inTriangle(gx, gy, [0.3, 0.6], [0.45, 0.6], [0.27, 0.81]);
  if (!bubble) return ACCENT;
  for (let i = 0; i < BARS.length; i += 1) {
    const cx = 0.5 + (i - 2) * 0.085;
    if (roundedRect(gx, gy, cx, 0.45, 0.0225, BARS[i] / 2, 0.0225)) return ACCENT;
  }
  return WHITE;
}

function render(size, options) {
  const out = Buffer.alloc(size * size * 4);
  const N = 4;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < N; sy += 1) {
        for (let sx = 0; sx < N; sx += 1) {
          const c = sample((px + (sx + 0.5) / N) / size, (py + (sy + 0.5) / N) / size, options);
          if (!c) continue;
          r += c[0];
          g += c[1];
          b += c[2];
          a += 1;
        }
      }
      const i = (py * size + px) * 4;
      if (a) {
        out[i] = Math.round(r / a);
        out[i + 1] = Math.round(g / a);
        out[i + 2] = Math.round(b / a);
      }
      out[i + 3] = Math.round((255 * a) / (N * N));
    }
  }
  return png(size, out);
}

// Обычная иконка – скруглённый квадрат; маскируемая и для iOS – фон во весь квадрат, рисунок в безопасной зоне.
const rounded = { background: (x, y) => roundedRect(x, y, 0.5, 0.5, 0.5, 0.5, 0.22), scale: 1 };
const fullBleed = (scale) => ({ background: () => true, scale });

const ICONS = [
  ['favicon-32.png', 32, rounded],
  ['icon-192.png', 192, rounded],
  ['icon-512.png', 512, rounded],
  ['icon-maskable-512.png', 512, fullBleed(0.78)],
  ['apple-touch-icon.png', 180, fullBleed(0.9)],
];

mkdirSync(OUT, { recursive: true });
for (const [name, size, options] of ICONS) {
  writeFileSync(join(OUT, name), render(size, options));
  console.log(`public/icons/${name} – ${size}×${size}`);
}
