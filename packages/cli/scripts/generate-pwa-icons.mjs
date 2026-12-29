#!/usr/bin/env node
/**
 * Generates the PWA icons (192, 512, maskable 512) with a tiny dependency-free
 * PNG encoder and embeds them as base64 in src/server/pwaAssets.ts so the Bun
 * single-file executable stays self-contained.
 *
 * Usage: node scripts/generate-pwa-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { Buffer } from 'node:buffer';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'assets', 'pwa');
const tsOut = join(here, '..', 'src', 'server', 'pwaAssets.ts');

function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })());
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function canvas(size) {
  const buf = Buffer.alloc(size * size * 4);
  return {
    size,
    buf,
    set(x, y, r, g, b, a = 255) {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      const i = (y * size + x) * 4;
      // Simple source-over alpha blend for antialiased shapes.
      const sa = a / 255;
      buf[i] = Math.round(buf[i] * (1 - sa) + r * sa);
      buf[i + 1] = Math.round(buf[i + 1] * (1 - sa) + g * sa);
      buf[i + 2] = Math.round(buf[i + 2] * (1 - sa) + b * sa);
      buf[i + 3] = Math.min(255, Math.round(buf[i + 3] + 255 * sa));
    },
  };
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function strokeSegment(c, x1, y1, x2, y2, width, color) {
  const minX = Math.floor(Math.min(x1, x2) - width - 2);
  const maxX = Math.ceil(Math.max(x1, x2) + width + 2);
  const minY = Math.floor(Math.min(y1, y2) - width - 2);
  const maxY = Math.ceil(Math.max(y1, y2) + width + 2);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const d = distToSegment(x + 0.5, y + 0.5, x1, y1, x2, y2);
      const a = Math.max(0, Math.min(1, width / 2 + 0.5 - d));
      if (a > 0) c.set(x, y, color[0], color[1], color[2], Math.round(a * 255));
    }
  }
}

function fillCircle(c, cx, cy, r, color) {
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y += 1) {
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const a = Math.max(0, Math.min(1, r + 0.5 - d));
      if (a > 0) c.set(x, y, color[0], color[1], color[2], Math.round(a * 255));
    }
  }
}

function drawIcon(size, { maskable = false } = {}) {
  const c = canvas(size);
  // Background: deep navy with a subtle vertical gradient (full bleed for maskable).
  for (let y = 0; y < size; y += 1) {
    const t = y / Math.max(1, size - 1);
    const r = Math.round(7 + t * 6);
    const g = Math.round(16 + t * 14);
    const b = Math.round(28 + t * 22);
    for (let x = 0; x < size; x += 1) c.set(x, y, r, g, b, 255);
  }
  // Content stays inside the maskable safe zone (80% central circle-ish → use 64% box).
  const scale = size * (maskable ? 0.56 : 0.66);
  const cx = size / 2;
  const cy = size / 2;
  const left = cx - scale / 2;
  const right = cx + scale / 2;
  const top = cy - scale * 0.42;
  const bottom = cy + scale * 0.42;
  const stroke = Math.max(6, Math.round(scale * 0.14));
  const teal = [45, 212, 191];
  const amber = [251, 191, 36];
  // Stylised "M" (Mugil) drawn as four strokes with round joins.
  strokeSegment(c, left, bottom, left, top, stroke, teal);
  strokeSegment(c, left, top, cx, cy + scale * 0.02, stroke, teal);
  strokeSegment(c, cx, cy + scale * 0.02, right, top, stroke, teal);
  strokeSegment(c, right, top, right, bottom, stroke, teal);
  // Amber accent dot (a prompt "cursor") in the lower right of the mark.
  fillCircle(c, right + scale * 0.0, bottom + scale * 0.14, Math.max(3, scale * 0.075), amber);
  // Thin baseline ("waterline") under the mark.
  strokeSegment(c, left - scale * 0.04, bottom + scale * 0.25, right + scale * 0.04, bottom + scale * 0.25, Math.max(3, stroke * 0.35), [45, 212, 191]);
  return encodePng(size, size, c.buf);
}

mkdirSync(outDir, { recursive: true });
const icons = {
  'icon-192.png': drawIcon(192),
  'icon-512.png': drawIcon(512),
  'icon-maskable-512.png': drawIcon(512, { maskable: true }),
};
for (const [name, buf] of Object.entries(icons)) {
  writeFileSync(join(outDir, name), buf);
  console.log(`wrote assets/pwa/${name} (${buf.length} bytes)`);
}

const ts = `// AUTO-GENERATED by scripts/generate-pwa-icons.mjs — do not edit by hand.\n// Embedded so the Bun single-file executable serves PWA icons with no external files.\n\nexport const PWA_ICONS = {\n  '192': '${icons['icon-192.png'].toString('base64')}',\n  '512': '${icons['icon-512.png'].toString('base64')}',\n  'maskable-512': '${icons['icon-maskable-512.png'].toString('base64')}',\n} as const;\n`;
writeFileSync(tsOut, ts);
console.log('wrote src/server/pwaAssets.ts');
