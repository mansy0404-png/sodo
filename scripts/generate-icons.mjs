import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

/**
 * Sodo app icons — one glowing koi in a dark pond, drawn on a 32px grid
 * and upscaled with nearest-neighbour so the pixels stay honest.
 */

const ART = 32;
const COLORS = {
  bgTop: [6, 34, 40],
  bgBottom: [3, 16, 21],
  ripple: [70, 180, 168],
  glow: [255, 122, 60],
  outline: [57, 18, 8],
  body: [255, 122, 60],
  bodyShade: [214, 84, 30],
  belly: [255, 154, 102],
  accent: [255, 236, 219],
  fin: [255, 176, 125],
  finEdge: [138, 52, 20],
  eye: [23, 10, 6],
  glint: [201, 255, 242],
  sparkle: [174, 247, 220],
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(0xf157);

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

function ellipse(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

function circle(x, y, cx, cy, r) {
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function tri(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

function inBody(x, y) {
  return (
    ellipse(x, y, 16.2, 16.4, 8.3, 4.7) ||
    circle(x, y, 23.2, 16.4, 4.35) ||
    (x >= 24.5 && x <= 27 && ellipse(x, y, 26, 16.4, 1.7, 2.5))
  );
}

function inPeduncle(x, y) {
  return ellipse(x, y, 9.2, 16.4, 3.1, 2.25);
}

function inTail(x, y) {
  return (
    tri(x, y, 2.4, 9.4, 9.4, 14.3, 5.6, 16.4) ||
    tri(x, y, 2.4, 23.4, 9.4, 18.5, 5.6, 16.4) ||
    ellipse(x, y, 6.8, 16.4, 2.1, 1.7)
  );
}

function inPectoral(x, y) {
  return (
    tri(x, y, 20.4, 12.0, 16.8, 7.2, 22.8, 10.8) ||
    tri(x, y, 20.4, 20.8, 16.8, 25.6, 22.8, 22.0)
  );
}

function inFish(x, y) {
  return inBody(x, y) || inPeduncle(x, y) || inTail(x, y) || inPectoral(x, y);
}

function nearFish(x, y, d = 1.15) {
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    if (inFish(x + Math.cos(ang) * d, y + Math.sin(ang) * d)) return true;
  }
  return false;
}

function inAccent(x, y) {
  return (
    circle(x, y, 22.7, 15.2, 2.15) ||
    circle(x, y, 15.1, 18.0, 2.55) ||
    circle(x, y, 11.4, 14.5, 1.25) ||
    circle(x, y, 18.9, 14.2, 0.9)
  );
}

function shadePixel(x, y, scale) {
  // Returns RGBA [r,g,b,a] for a point in content space, before eyes.
  if (!inFish(x, y)) return null;
  const fin = inPectoral(x, y) || inTail(x, y) || inPeduncle(x, y);
  if (fin) {
    const edge = !inFish(x, y);
    return edge ? [...COLORS.finEdge, 255] : [...COLORS.fin, 255];
  }
  if (inAccent(x, y)) return [...COLORS.accent, 255];
  if (y > 19.4) return [...COLORS.bodyShade, 255];
  if (y < 13.2) return [...COLORS.belly, 255];
  return [...COLORS.body, 255];
}

function blend(buf, idx, rgb, a) {
  if (a <= 0) return;
  const sa = a;
  const da = buf[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  for (let c = 0; c < 3; c++) {
    buf[idx + c] = Math.round(
      (rgb[c] * sa + buf[idx + c] * da * (1 - sa)) / outA,
    );
  }
  buf[idx + 3] = Math.round(outA * 255);
}

function renderArt(scale) {
  const buf = new Uint8Array(ART * ART * 4);
  const cx = 16;
  const cy = 16.2;

  for (let y = 0; y < ART; y++) {
    for (let x = 0; x < ART; x++) {
      const idx = (y * ART + x) * 4;

      // Deep pond gradient with a soft centre light.
      const g = y / (ART - 1);
      const base = [
        Math.round(COLORS.bgTop[0] * (1 - g) + COLORS.bgBottom[0] * g),
        Math.round(COLORS.bgTop[1] * (1 - g) + COLORS.bgBottom[1] * g),
        Math.round(COLORS.bgTop[2] * (1 - g) + COLORS.bgBottom[2] * g),
      ];
      const dc = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const centre = smooth(1 - dc / 22) * 0.18;
      buf[idx] = Math.min(255, base[0] + centre * 28);
      buf[idx + 1] = Math.min(255, base[1] + centre * 80);
      buf[idx + 2] = Math.min(255, base[2] + centre * 70);
      buf[idx + 3] = 255;

      // Ripples around the fish.
      for (const [r, a] of [
        [8.5, 0.2],
        [12.2, 0.12],
        [15.5, 0.07],
      ]) {
        const wobble = Math.sin(Math.atan2(y + 0.5 - cy, x + 0.5 - cx) * 3) * 0.25;
        if (Math.abs(dc - r - wobble) < 0.52) {
          blend(buf, idx, COLORS.ripple, a);
        }
      }

      // Warm aura.
      const aura = Math.max(0, 1 - dc / 15) ** 2;
      blend(buf, idx, COLORS.glow, aura * 0.12);

      // Map into scaled content space.
      const sx = cx + (x + 0.5 - cx) / scale;
      const sy = cy + (y + 0.5 - cy) / scale;

      const solid = inFish(sx, sy);
      if (solid) {
        const px = shadePixel(sx, sy, scale);
        if (px) blend(buf, idx, px, 1);
      } else if (nearFish(sx, sy, 1.12)) {
        blend(buf, idx, COLORS.outline, 0.95);
      }

      // Eyes on the head, looking out.
      const eye = (ex, ey) => circle(sx, sy, ex, ey, 0.82);
      if (eye(24.5, 13.3) || eye(24.5, 19.5)) {
        blend(buf, idx, COLORS.eye, 1);
      } else if (circle(sx, sy, 24.05, 12.9, 0.36)) {
        blend(buf, idx, COLORS.glint, 0.85);
      }

      // Mouth dimple.
      if (sx > 26.5 && sx < 27.4 && Math.abs(sy - 16.4) < 0.9) {
        blend(buf, idx, COLORS.outline, 0.75);
      }

      // A couple of clean sparkles on the water.
      const sparkles = [
        [7.5, 8.5, 0.9],
        [25.5, 7.2, 0.65],
        [20.5, 25.5, 0.55],
      ];
      for (const [sxp, syp, a] of sparkles) {
        const d = Math.hypot(x + 0.5 - sxp, y + 0.5 - syp);
        if (d < 0.55 || (Math.abs(x + 0.5 - sxp) < 0.45 && d < 1.3) || (Math.abs(y + 0.5 - syp) < 0.45 && d < 1.3)) {
          blend(buf, idx, COLORS.sparkle, a);
        }
      }
    }
  }
  return buf;
}

/* ------------------------------ PNG writer ----------------------------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function pngFromArt(art, size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    const sy = Math.floor((y / size) * ART);
    for (let x = 0; x < size; x++) {
      const sx = Math.floor((x / size) * ART);
      const si = (sy * ART + sx) * 4;
      const di = row + 1 + x * 4;
      raw[di] = art[si];
      raw[di + 1] = art[si + 1];
      raw[di + 2] = art[si + 2];
      raw[di + 3] = art[si + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../public/icons");
mkdirSync(outDir, { recursive: true });

const normal = renderArt(0.9);
const maskable = renderArt(0.62);

for (const [name, size] of [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
]) {
  writeFileSync(resolve(outDir, name), pngFromArt(normal, size));
}
writeFileSync(resolve(outDir, "maskable-512.png"), pngFromArt(maskable, 512));
writeFileSync(resolve(outDir, "maskable-192.png"), pngFromArt(maskable, 192));
writeFileSync(resolve(here, "../public/favicon.png"), pngFromArt(normal, 32));

console.log("icons: 192, 512, maskable 192/512, favicon");
