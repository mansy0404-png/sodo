import { WATER, hexToRgb } from "./palette";

/**
 * The pond around the fish: dark water, shallow edges, pebbles, lily pads,
 * reeds, drifting motes and little caustic glints. Everything is generated
 * from one seed so the place feels familiar every visit.
 */

export interface Mote {
  x: number;
  y: number;
  phase: number;
  speed: number;
  size: number;
}

export interface Glint {
  x: number;
  y: number;
  phase: number;
  speed: number;
}

export interface Lily {
  x: number;
  y: number;
  r: number;
  phase: number;
  sprite: HTMLCanvasElement;
}

export interface Reed {
  x: number;
  y: number;
  height: number;
  lean: number;
  phase: number;
  color: string;
  width: number;
  cattail: boolean;
  leaves: Array<{ at: number; dir: number; len: number }>;
}

export interface Environment {
  w: number;
  h: number;
  staticLayer: HTMLCanvasElement;
  lilies: Lily[];
  reeds: Reed[];
  motes: Mote[];
  glints: Glint[];
}

type Rand = () => number;

function mulberry32(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const makeCanvas = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
};

const randRange = (rand: Rand, a: number, b: number) => a + rand() * (b - a);
const pick = <T,>(rand: Rand, items: T[]): T =>
  items[Math.min(items.length - 1, Math.floor(rand() * items.length))];

function pixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: (nx: number, ny: number, d: number) => string | null,
) {
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d > 1.08) continue;
      const c = color(nx, ny, d);
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawStone(
  ctx: CanvasRenderingContext2D,
  rand: Rand,
  x: number,
  y: number,
  rx: number,
  ry: number,
) {
  const base = pick(rand, WATER.stone);
  const dark = "#111f22";
  const light = WATER.stoneLight;
  const speck = rand() < 0.55;
  const speckColor = rand() < 0.7 ? light : "#3b5a58";

  pixelEllipse(ctx, x, y, rx, ry, (_nx, _ny, d) => (d <= 1 ? dark : null));
  pixelEllipse(ctx, x - 0.3, y - 0.3, rx - 1.1, ry - 1.1, (nx, ny, d) => {
    if (d > 0.99) return base;
    if (nx + ny < -0.72) return light;
    if (nx + ny > 0.66) return "#1a2b2e";
    if (speck && (Math.round((nx + 1) * 17) + Math.round((ny + 1) * 13)) % 9 === 0) {
      return speckColor;
    }
    return base;
  });

  // A breath of moss on some stones.
  if (rand() < 0.35) {
    const mx = Math.round(x + randRange(rand, -2, 2));
    const my = Math.round(y + randRange(rand, -2, 1));
    ctx.fillStyle = rand() < 0.5 ? "#3d6f55" : "#2b5a45";
    ctx.fillRect(mx, my, 1, 1);
    ctx.fillRect(mx + 1, my, 1, 1);
  }
}

function drawSandPatch(
  ctx: CanvasRenderingContext2D,
  rand: Rand,
  x: number,
  y: number,
  rx: number,
  ry: number,
) {
  pixelEllipse(ctx, x, y, rx, ry, (nx, ny, d) => {
    if (d > 1) return null;
    const grain = rand();
    if (grain < 0.08) return WATER.sandLight;
    if (grain < 0.16) return "#2f3c31";
    if (nx + ny < -0.4) return "#4a513f";
    return WATER.sand;
  });
}

function buildStatic(w: number, h: number, rand: Rand): HTMLCanvasElement {
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext("2d")!;

  const water = ctx.createLinearGradient(0, 0, w * 0.2, h);
  water.addColorStop(0, WATER.baseTop);
  water.addColorStop(0.52, "#0a3038");
  water.addColorStop(1, WATER.baseBottom);
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, w, h);

  // Deep, soft light pools.
  for (const [px, py, pr, alpha] of [
    [w * 0.52, h * 0.34, Math.min(w, h) * 0.62, 0.2],
    [w * 0.15, h * 0.68, Math.min(w, h) * 0.42, 0.11],
    [w * 0.88, h * 0.16, Math.min(w, h) * 0.36, 0.08],
    [w * 0.7, h * 0.82, Math.min(w, h) * 0.3, 0.06],
  ]) {
    const rad = ctx.createRadialGradient(px, py, 0, px, py, pr);
    rad.addColorStop(0, `rgba(104, 232, 198, ${alpha})`);
    rad.addColorStop(0.5, `rgba(62, 174, 156, ${alpha * 0.4})`);
    rad.addColorStop(1, "rgba(20, 95, 95, 0)");
    ctx.fillStyle = rad;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  const k = Math.max(0.78, Math.min(1.5, Math.min(w, h) / 220));
  const anchors: Array<[number, number]> = [
    [0.04, 0.08],
    [0.2, 0.025],
    [0.8, 0.03],
    [0.965, 0.18],
    [0.025, 0.5],
    [0.98, 0.58],
    [0.06, 0.9],
    [0.3, 0.98],
    [0.74, 0.975],
    [0.965, 0.87],
  ];

  for (const [ax, ay] of anchors) {
    const cx = ax * w;
    const cy = ay * h;
    const cluster = rand() < 0.44 ? 3 : 2;
    drawSandPatch(
      ctx,
      rand,
      cx,
      cy,
      randRange(rand, 12, 22) * k,
      randRange(rand, 8, 15) * k,
    );
    for (let i = 0; i < cluster; i++) {
      const ox = randRange(rand, -8, 8) * k;
      const oy = randRange(rand, -6, 6) * k;
      const rx = randRange(rand, 4.5, 9.5) * k;
      const ry = rx * randRange(rand, 0.55, 0.95);
      drawStone(ctx, rand, cx + ox, cy + oy, rx, ry);
    }
  }

  // A few small underwater pebbles, softened into the deep.
  for (let i = 0; i < 5; i++) {
    const x = randRange(rand, w * 0.12, w * 0.88);
    const y = randRange(rand, h * 0.12, h * 0.88);
    drawStone(
      ctx,
      rand,
      x,
      y,
      randRange(rand, 2.4, 4.2),
      randRange(rand, 1.7, 3.2),
    );
    ctx.fillStyle = "rgba(3, 18, 22, 0.35)";
    ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 1, 1);
  }

  // Fine silt and suspended light.
  for (let i = 0; i < 140; i++) {
    const x = Math.round(randRange(rand, 0, w));
    const y = Math.round(randRange(rand, 0, h));
    const light = rand() < 0.55;
    ctx.fillStyle = light
      ? "rgba(160, 240, 218, 0.085)"
      : "rgba(0, 12, 14, 0.16)";
    ctx.fillRect(x, y, 1, 1);
  }

  // Vignette, baked into the water layer.
  const cx = w * 0.5;
  const cy = h * 0.43;
  const inner = Math.min(w, h) * 0.25;
  const outer = Math.max(w, h) * 0.78;
  const vig = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
  vig.addColorStop(0, "rgba(1, 7, 9, 0)");
  vig.addColorStop(0.58, "rgba(1, 7, 9, 0.07)");
  vig.addColorStop(1, "rgba(1, 7, 9, 0.44)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  return canvas;
}

function makeLily(
  rand: Rand,
  r: number,
  colorIndex: number,
  notchAngle: number,
  flower: boolean,
): HTMLCanvasElement {
  const size = Math.ceil(r * 2 + 8);
  const c = makeCanvas(size, size);
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;
  const base = WATER.pad[colorIndex % WATER.pad.length];
  const rim = WATER.padRim;
  const vein = WATER.padVein;
  const notchWidth = 0.52;
  const veins = 7;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      let ang = Math.atan2(dy, dx);
      let diff = Math.abs(ang - notchAngle) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < notchWidth && d > r * 0.24) continue;

      const grain = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const noise = grain - Math.floor(grain);

      let color = base;
      if (d > r - 1.15) {
        color = noise < 0.35 ? WATER.pad[(colorIndex + 2) % WATER.pad.length] : rim;
      } else {
        for (let v = 0; v < veins; v++) {
          const va = notchAngle + 0.55 + (v / (veins - 1)) * (Math.PI * 2 - 1.1);
          let vd = Math.abs(ang - va) % (Math.PI * 2);
          if (vd > Math.PI) vd = Math.PI * 2 - vd;
          if (vd < 0.028 && d > 2.1) {
            color = vein;
            break;
          }
        }
        if (noise < 0.075) color = WATER.pad[(colorIndex + 1) % WATER.pad.length];
        if (noise > 0.965) color = rim;
      }
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // A little water bead on the pad.
  if (rand() < 0.5) {
    const bx = Math.round(cx + randRange(rand, -r * 0.45, r * 0.45));
    const by = Math.round(cy + randRange(rand, -r * 0.45, r * 0.45));
    ctx.fillStyle = "rgba(140, 235, 209, 0.5)";
    ctx.fillRect(bx, by, 1, 1);
  }

  if (flower) {
    const fx = Math.round(cx + randRange(rand, -2, 2));
    const fy = Math.round(cy + randRange(rand, -2, 2));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.round(fx + Math.cos(a) * 2.1);
      const py = Math.round(fy + Math.sin(a) * 2.1);
      ctx.fillStyle = i % 2 === 0 ? WATER.lotus[0] : WATER.lotus[1];
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.fillStyle = WATER.lotus[2];
    ctx.fillRect(fx, fy, 1, 1);
    ctx.fillStyle = "#ffd36f";
    ctx.fillRect(fx + 1, fy, 1, 1);
  }

  return c;
}

function buildLilies(w: number, h: number, rand: Rand): Lily[] {
  const anchors: Array<[number, number, number]> = [
    [0.1, 0.11, 10],
    [0.88, 0.08, 12],
    [0.94, 0.33, 8],
    [0.06, 0.42, 9],
    [0.13, 0.79, 12],
    [0.86, 0.82, 10],
    [0.57, 0.035, 7],
    [0.33, 0.95, 8],
    [0.72, 0.13, 6],
  ];
  const k = Math.max(0.8, Math.min(1.45, Math.min(w, h) / 220));
  const lilies: Lily[] = [];
  const placed: Array<[number, number, number]> = [];

  for (let i = 0; i < anchors.length; i++) {
    const [ax, ay, baseR] = anchors[i];
    const r = baseR * k * randRange(rand, 0.82, 1.22);
    const x = ax * w + randRange(rand, -0.025, 0.025) * w;
    const y = ay * h + randRange(rand, -0.02, 0.02) * h;
    if (
      placed.some(
        ([px, py, pr]) => Math.hypot(px - x, py - y) < (pr + r) * 0.78,
      )
    ) {
      continue;
    }
    placed.push([x, y, r]);
    lilies.push({
      x: Math.round(x),
      y: Math.round(y),
      r,
      phase: rand() * Math.PI * 2,
      sprite: makeLily(
        rand,
        Math.max(4, Math.round(r)),
        Math.floor(rand() * WATER.pad.length),
        rand() * Math.PI * 2,
        rand() < 0.27 && r > 7,
      ),
    });
  }

  return lilies;
}

function buildReeds(w: number, h: number, rand: Rand): Reed[] {
  const clusters: Array<[number, number, number]> = [
    [0.015 * w, 0.78 * h, 1],
    [0.985 * w, 0.5 * h, -1],
    [0.06 * w, 0.97 * h, 1],
    [0.92 * w, 0.94 * h, -1],
  ];
  const k = Math.max(0.75, Math.min(1.4, Math.min(w, h) / 220));
  const reeds: Reed[] = [];

  for (const [cx, cy, dir] of clusters) {
    const count = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < count; i++) {
      const height = randRange(rand, 19, 44) * k;
      const lean = randRange(rand, 6, 18) * k * dir;
      const blade: Reed = {
        x: cx + randRange(rand, -5, 5),
        y: cy + randRange(rand, -8, 8),
        height,
        lean,
        phase: rand() * Math.PI * 2,
        color: pick(rand, WATER.reed),
        width: rand() < 0.25 ? 2 : 1,
        cattail: rand() < 0.22 && height > 30,
        leaves: [],
      };
      const leafCount = 1 + Math.floor(rand() * 2);
      for (let l = 0; l < leafCount; l++) {
        blade.leaves.push({
          at: randRange(rand, 0.3, 0.7),
          dir: rand() < 0.5 ? -1 : 1,
          len: randRange(rand, 3, 7) * k,
        });
      }
      reeds.push(blade);
    }
  }
  return reeds;
}

function buildMotes(w: number, h: number, rand: Rand): Mote[] {
  return Array.from({ length: 38 }, () => ({
    x: rand() * w,
    y: rand() * h,
    phase: rand() * Math.PI * 2,
    speed: randRange(rand, 0.12, 0.5),
    size: rand() < 0.26 ? 2 : 1,
  }));
}

function buildGlints(w: number, h: number, rand: Rand): Glint[] {
  return Array.from({ length: 30 }, () => ({
    x: Math.round(rand() * w),
    y: Math.round(rand() * h),
    phase: rand() * Math.PI * 2,
    speed: randRange(rand, 0.25, 0.8),
  }));
}

export function createEnvironment(w: number, h: number): Environment {
  const rand = mulberry32(0x50d0f15);
  return {
    w,
    h,
    staticLayer: buildStatic(w, h, rand),
    lilies: buildLilies(w, h, rand),
    reeds: buildReeds(w, h, rand),
    motes: buildMotes(w, h, rand),
    glints: buildGlints(w, h, rand),
  };
}

/** Slow light ribbons, brighter while the pond is listening. */
function drawCaustics(
  ctx: CanvasRenderingContext2D,
  env: Environment,
  t: number,
  energy: number,
) {
  const w = env.w;
  const step = Math.max(2, Math.round(w / 220));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let b = 0; b < 3; b++) {
    const yBase = env.h * (0.16 + b * 0.29) + Math.sin(t * 0.12 + b * 1.4) * env.h * 0.02;
    const glow = 0.5 + energy * 1.6;
    for (let x = 0; x < w; x += step) {
      const y =
        yBase +
        Math.sin(x * 0.045 + t * 0.55 + b * 1.7) * (4.5 + b) +
        Math.sin(x * 0.11 - t * 0.33 + b) * 2.2;
      const shimmer = 0.5 + 0.5 * Math.sin(x * 0.035 + t * 0.6 + b * 2.1);
      const a = 0.022 * glow * (0.35 + shimmer * 0.9);
      ctx.fillStyle = `rgba(150, 252, 224, ${a.toFixed(4)})`;
      ctx.fillRect(x, Math.round(y), step, 2);
    }
  }
  ctx.restore();
}

export function drawEnvironmentBack(
  ctx: CanvasRenderingContext2D,
  env: Environment,
  t: number,
  energy = 0,
) {
  ctx.drawImage(env.staticLayer, 0, 0);
  drawCaustics(ctx, env, t, energy);
  for (const mote of env.motes) {
    const x = mote.x + Math.sin(t * mote.speed + mote.phase) * 6;
    const y = mote.y + Math.cos(t * mote.speed * 0.7 + mote.phase) * 4;
    const a = 0.07 + 0.15 * (0.5 + 0.5 * Math.sin(t * 0.7 + mote.phase));
    ctx.fillStyle = `rgba(169, 247, 221, ${a.toFixed(3)})`;
    ctx.fillRect(Math.round(x), Math.round(y), mote.size, mote.size);
  }
}

export function drawGlints(
  ctx: CanvasRenderingContext2D,
  env: Environment,
  t: number,
) {
  for (const g of env.glints) {
    const wave = Math.sin(t * g.speed + g.phase);
    if (wave <= 0.1) continue;
    const a = 0.05 + 0.26 * wave * wave;
    ctx.fillStyle = `rgba(195, 255, 233, ${a.toFixed(3)})`;
    ctx.fillRect(g.x, g.y, 1, 1);
    if (wave > 0.6) {
      ctx.fillRect(g.x - 1, g.y, 1, 1);
      ctx.fillRect(g.x + 1, g.y, 1, 1);
      ctx.fillRect(g.x, g.y - 1, 1, 1);
      ctx.fillRect(g.x, g.y + 1, 1, 1);
    }
  }
}

export function drawLilies(
  ctx: CanvasRenderingContext2D,
  env: Environment,
  t: number,
  calm: boolean,
) {
  for (const lily of env.lilies) {
    const bob = calm ? 0 : Math.round(Math.sin(t * 0.45 + lily.phase));
    ctx.drawImage(lily.sprite, lily.x - lily.sprite.width / 2, lily.y - lily.sprite.height / 2 + bob);
  }
}

export function drawReeds(
  ctx: CanvasRenderingContext2D,
  env: Environment,
  t: number,
  calm: boolean,
) {
  for (const reed of env.reeds) {
    const sway = calm ? 0 : Math.sin(t * 0.55 + reed.phase) * 1.6;
    const steps = Math.max(2, Math.ceil(reed.height));
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const x = reed.x + reed.lean * k + sway * k * k;
      const y = reed.y - reed.height * k;
      ctx.fillStyle = reed.color;
      ctx.fillRect(Math.round(x), Math.round(y), k < 0.18 ? reed.width + 1 : reed.width, 1);

      if (k > 0.25 && k < 0.9) {
        for (const leaf of reed.leaves) {
          if (Math.abs(k - leaf.at) < 0.02) {
            ctx.fillStyle = WATER.reed[(reed.color === WATER.reed[0] ? 1 : 2)];
            const lx = Math.round(x + leaf.dir * leaf.len);
            ctx.fillRect(lx, Math.round(y), 1, 1);
            ctx.fillRect(Math.round(x + leaf.dir * (leaf.len * 0.6)), Math.round(y + 1), 1, 1);
          }
        }
      }
    }

    if (reed.cattail) {
      const k = 1;
      const x = Math.round(reed.x + reed.lean * k + sway);
      const y = Math.round(reed.y - reed.height * k);
      ctx.fillStyle = "#6e4b2c";
      ctx.fillRect(x, y - 4, 2, 4);
      ctx.fillStyle = "#8a623c";
      ctx.fillRect(x, y - 4, 1, 1);
    }
  }
}

export function drawSurfaceRipple(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  color: [number, number, number],
) {
  if (radius < 1) return;
  const [r, g, b] = color;
  const count = Math.max(18, Math.ceil(radius * 6));
  ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    if (radius > 6 && i % 3 === 0) continue;
    const px = Math.round(x + Math.cos(a) * radius);
    const py = Math.round(y + Math.sin(a) * radius * 0.82);
    ctx.fillRect(px, py, 1, 1);
  }
}

export function rgbaStyle(hex: string, alpha: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
