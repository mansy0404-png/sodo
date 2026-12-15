import { hexToRgb, type FishPalette } from "./palette";

/**
 * Top-down koi sprites, drawn a pixel at a time, then rotated into a small
 * 16-direction atlas. Four tail phases give the swish; a 48px cell leaves
 * room for the fins at any angle.
 */

export const BASE_W = 36;
export const BASE_H = 24;
export const FRAME = 48;
export const DIRS = 16;
export const TAILS = 4;

const TAIL_BENDS = [0, 1.5, 0, -1.5];
const FIN_FLUTTER = [0, 0.8, 0, -0.8];

export interface FishArt {
  atlas: HTMLCanvasElement;
  glow: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
}

type RGB = [number, number, number];

const makeCanvas = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

function ellipse(x: number, y: number, cx: number, cy: number, rx: number, ry: number) {
  const dx = (x + 0.5 - cx) / rx;
  const dy = (y + 0.5 - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

function circle(x: number, y: number, cx: number, cy: number, r: number) {
  return (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r;
}

function tri(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
) {
  const x = px + 0.5;
  const y = py + 0.5;
  const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
  const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
  const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function inBody(x: number, y: number) {
  return (
    ellipse(x, y, 20.0, 12.0, 9.3, 5.0) ||
    circle(x, y, 27.2, 12.0, 4.35) ||
    ellipse(x, y, 30.6, 12.0, 1.8, 2.3)
  );
}

function inPeduncle(x: number, y: number) {
  return ellipse(x, y, 11.7, 12.0, 3.3, 2.4);
}

function inTail(x: number, y: number, phase: number) {
  const off = TAIL_BENDS[phase] * 1.8;
  const notch = 12.0 + TAIL_BENDS[phase] * 0.9;
  return (
    tri(x, y, 2.8, 6.2 + off, 11.1, 10.1 + off * 0.18, 6.7, notch) ||
    tri(x, y, 2.8, 17.8 + off, 11.1, 13.9 + off * 0.18, 6.7, notch) ||
    ellipse(x, y, 7.1, 12.1, 2.1, 1.9)
  );
}

function inPectoral(x: number, y: number, phase: number) {
  const fl = FIN_FLUTTER[phase];
  return (
    tri(x, y, 24.2, 8.0, 20.0, 2.4 + fl, 28.6, 6.9) ||
    tri(x, y, 24.2, 16.0, 20.0, 21.6 - fl, 28.6, 17.1)
  );
}

function inFish(x: number, y: number, phase: number) {
  return (
    inBody(x, y) ||
    inPeduncle(x, y) ||
    inTail(x, y, phase) ||
    inPectoral(x, y, phase)
  );
}

function nearFish(x: number, y: number, phase: number, d: number) {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (inFish(x + Math.cos(a) * d, y + Math.sin(a) * d, phase)) return true;
  }
  return false;
}

function segmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function inPattern(p: FishPalette, x: number, y: number) {
  for (const b of p.blobs) {
    if (Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) <= b.r) return true;
  }
  for (const s of p.stripes) {
    if (segmentDist(x + 0.5, y + 0.5, s.x1, s.y1, s.x2, s.y2) <= s.w) return true;
  }
  return false;
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function renderBase(palette: FishPalette, phase: number): HTMLCanvasElement {
  const canvas = makeCanvas(BASE_W, BASE_H);
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(BASE_W, BASE_H);
  const data = image.data;

  const colors = {
    body: hexToRgb(palette.body),
    shade: hexToRgb(palette.bodyShade),
    belly: hexToRgb(palette.belly),
    accent: hexToRgb(palette.accent),
    fin: hexToRgb(palette.fin),
    finShade: hexToRgb(palette.finShade),
    outline: hexToRgb(palette.outline),
    eye: hexToRgb(palette.eye),
    glint: hexToRgb(palette.glint),
  };

  const put = (x: number, y: number, color: RGB, alpha = 255) => {
    if (x < 0 || y < 0 || x >= BASE_W || y >= BASE_H) return;
    const i = (y * BASE_W + x) * 4;
    data[i] = color[0];
    data[i + 1] = color[1];
    data[i + 2] = color[2];
    data[i + 3] = alpha;
  };

  for (let y = 0; y < BASE_H; y++) {
    for (let x = 0; x < BASE_W; x++) {
      const solid = inFish(x, y, phase);
      const tail = inTail(x, y, phase);
      const fin = inPectoral(x, y, phase);

      if (!solid && nearFish(x, y, phase, 1.0)) {
        put(x, y, colors.outline);
        continue;
      }
      if (!solid) continue;

      if (tail || fin) {
        const finRay = (x + y) % 5 === 0 || (x * 3 + y) % 11 === 0;
        put(x, y, finRay ? colors.finShade : colors.fin);
        continue;
      }

      if (inPeduncle(x, y)) {
        const edge = !inPeduncle(x, y - 1) || !inPeduncle(x, y + 1);
        put(x, y, edge ? colors.shade : colors.body);
        continue;
      }

      let color = colors.body;
      if (inPattern(palette, x, y)) {
        color = colors.accent;
      } else if (y < 9.4) {
        color = colors.belly;
      } else if (y > 15.6) {
        color = colors.shade;
      } else if ((x * 7 + y * 13) % 23 === 0) {
        color = colors.belly;
      } else if ((x * 5 + y * 11) % 31 === 0) {
        color = colors.shade;
      }

      // A crisp top rim, so the koi separates from the dark water.
      if (!inFish(x, y - 1, phase)) {
        color = mix(color, colors.glint, 0.42);
      } else if (!inFish(x, y + 1, phase)) {
        color = mix(color, colors.outline, 0.4);
      }

      put(x, y, color);
    }
  }

  // Eyes and the little mouth at the front.
  const eyes: Array<[number, number]> = [
    [29.2, 9.6],
    [29.2, 14.4],
  ];
  for (const [ex, ey] of eyes) {
    const px = Math.round(ex);
    const py = Math.round(ey);
    put(px, py, colors.eye);
    put(px - 1, py + (py < 12 ? 1 : -1), colors.eye);
    put(px, py + (py < 12 ? -1 : 1), colors.glint, 190);
  }
  put(31, 12, colors.outline);

  ctx.putImageData(image, 0, 0);
  return canvas;
}

function makeGlow(palette: FishPalette): HTMLCanvasElement {
  const size = FRAME;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext("2d")!;
  const [r, g, b] = hexToRgb(palette.glow);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.5)`);
  grad.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, 0.16)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function makeShadow(): HTMLCanvasElement {
  const canvas = makeCanvas(34, 20);
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(17, 10, 1, 17, 10, 16);
  grad.addColorStop(0, "rgba(0, 7, 9, 0.6)");
  grad.addColorStop(0.55, "rgba(0, 7, 9, 0.28)");
  grad.addColorStop(1, "rgba(0, 7, 9, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 34, 20);
  return canvas;
}

export function buildFishArt(palette: FishPalette): FishArt {
  const atlas = makeCanvas(DIRS * FRAME, TAILS * FRAME);
  const ctx = atlas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  for (let phase = 0; phase < TAILS; phase++) {
    const base = renderBase(palette, phase);
    for (let dir = 0; dir < DIRS; dir++) {
      const angle = (dir / DIRS) * Math.PI * 2;
      ctx.save();
      ctx.translate(dir * FRAME + FRAME / 2, phase * FRAME + FRAME / 2);
      ctx.rotate(angle);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(base, -BASE_W / 2, -BASE_H / 2);
      ctx.restore();
    }
  }

  // Kill soft rotated edges: every pixel is either there or it isn't.
  const bitmap = ctx.getImageData(0, 0, atlas.width, atlas.height);
  const d = bitmap.data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 120) {
      d[i - 3] = 0;
      d[i - 2] = 0;
      d[i - 1] = 0;
      d[i] = 0;
    } else {
      d[i] = 255;
    }
  }
  ctx.putImageData(bitmap, 0, 0);

  return {
    atlas,
    glow: makeGlow(palette),
    shadow: makeShadow(),
  };
}

export function buildAllFishArt(palettes: FishPalette[]): FishArt[] {
  return palettes.map(buildFishArt);
}
