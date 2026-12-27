import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = path.resolve(process.cwd(), 'public', 'icons');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  }
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;
  const pad = size * 0.04;
  const cx = size * 0.5;
  const cy = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;

      // Signed distance to rounded rect
      const rx = Math.max(Math.abs(px - cx) - (size * 0.5 - pad - radius), 0);
      const ry = Math.max(Math.abs(py - cy) - (size * 0.5 - pad - radius), 0);
      const sdf = Math.hypot(rx, ry) - radius;

      const bgAlpha = Math.max(0, Math.min(1, 0.5 - sdf));
      if (bgAlpha <= 0) continue;

      // Deep indigo-teal gradient
      const t = (px + py) / (size * 2);
      let r = Math.round(14 * (1 - t) + 15 * t);
      let g = Math.round(116 * (1 - t) + 158 * t);
      let b = Math.round(144 * (1 - t) + 122 * t);
      let a = bgAlpha;

      // Outer clock ring
      const dCenter = Math.hypot(px - cx, py - cy);
      const ringR = size * 0.31;
      const ringW = Math.max(1.1, size * 0.068);
      const ringDist = Math.abs(dCenter - ringR) - ringW * 0.5;
      const ringAlpha = Math.max(0, Math.min(1, 0.5 - ringDist));

      // Clock hands (12 o'clock + 4 o'clock -> crisp urgent look)
      const handW = Math.max(1.0, size * 0.065);
      const dHand1 = distToSegment(px, py, cx, cy, cx, cy - size * 0.19) - handW * 0.5;
      const dHand2 = distToSegment(px, py, cx, cy, cx + size * 0.14, cy + size * 0.09) - handW * 0.5;
      const handAlpha = Math.max(
        0,
        Math.min(1, 0.5 - Math.min(dHand1, dHand2))
      );

      // Small accent coral dot at top-right (deadline alert indicator)
      const dotX = size * 0.77;
      const dotY = size * 0.23;
      const dotR = size * 0.11;
      const dotDist = Math.hypot(px - dotX, py - dotY) - dotR;
      const dotAlpha = Math.max(0, Math.min(1, 0.5 - dotDist));

      const fgAlpha = Math.max(ringAlpha, handAlpha);
      if (fgAlpha > 0) {
        r = Math.round(r * (1 - fgAlpha) + 255 * fgAlpha);
        g = Math.round(g * (1 - fgAlpha) + 255 * fgAlpha);
        b = Math.round(b * (1 - fgAlpha) + 255 * fgAlpha);
      }

      if (dotAlpha > 0) {
        r = Math.round(r * (1 - dotAlpha) + 244 * dotAlpha);
        g = Math.round(g * (1 - dotAlpha) + 63 * dotAlpha);
        b = Math.round(b * (1 - dotAlpha) + 94 * dotAlpha);
      }

      const idx = (y * size + x) * 4;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = Math.round(a * 255);
    }
  }
  return encodePng(size, size, buf);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const filePath = path.join(OUT_DIR, `icon${size}.png`);
  fs.writeFileSync(filePath, png);
  console.log(`Generated ${path.relative(process.cwd(), filePath)} (${png.length} bytes)`);
}
