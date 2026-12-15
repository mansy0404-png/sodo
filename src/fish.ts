import type { AudioSignals } from "./audio";
import type { FishArt } from "./sprites";
import type { FishPalette } from "./palette";
import { PALETTES } from "./palette";

export interface Fish {
  palette: FishPalette;
  art: FishArt;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  wander: number;
  seed: number;
  slot: number;
  tail: number;
  speed: number;
}

export interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
  maxR: number;
  alpha: number;
}

export interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}

export type ShapeKind = "ring" | "orbit" | "spiral" | "eight" | "wave" | "vee";

const SHAPES: ShapeKind[] = ["ring", "orbit", "spiral", "eight", "wave", "vee"];

export const SHAPE_NAMES: Record<ShapeKind, string> = {
  ring: "circle",
  orbit: "double ring",
  spiral: "spiral",
  eight: "figure eight",
  wave: "wave",
  vee: "wedge",
};

interface Target {
  x: number;
  y: number;
  angle: number;
}

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function lerpAngle(a: number, b: number, t: number) {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}

function randRange(a: number, b: number) {
  return a + Math.random() * (b - a);
}

export class PondSim {
  fishes: Fish[] = [];
  ripples: Ripple[] = [];
  sparkles: Sparkle[] = [];
  w = 1;
  h = 1;
  time = 0;
  formation = false;
  formationMix = 0;
  energy = 0;
  pulse = 0;
  shape: ShapeKind = "ring";
  private shapeIndex = SHAPES.length - 1;
  private shapeAge = 0;
  private shapeDrive = 0;
  private shapeDeadline = 18;
  private shapeRotation = 0;
  private silence = 0;
  private prevOnset = 0;
  private idleRipple = 3;
  private margin = 18;
  private targets: Target[] = [];
  private needsSlots = false;

  constructor(w: number, h: number, arts: FishArt[]) {
    this.w = w;
    this.h = h;
    this.margin = Math.max(16, Math.min(28, Math.min(w, h) * 0.08));
    this.build(w, h, arts);
  }

  private build(w: number, h: number, arts: FishArt[]) {
    const starts: Array<[number, number]> = [
      [0.34, 0.36],
      [0.62, 0.43],
      [0.43, 0.58],
      [0.75, 0.56],
      [0.24, 0.69],
      [0.55, 0.76],
      [0.81, 0.32],
    ];
    this.fishes = arts.map((art, i) => {
      const palette = PALETTES[i];
      const [sx, sy] = starts[i] ?? [0.5, 0.5];
      return {
        palette,
        art,
        x: sx * w + randRange(-8, 8),
        y: sy * h + randRange(-8, 8),
        vx: randRange(-4, 4),
        vy: randRange(-4, 4),
        angle: randRange(0, TAU),
        wander: randRange(0, TAU),
        seed: i * 9.71 + Math.random() * 4,
        slot: i,
        tail: Math.random() * 4,
        speed: randRange(10, 15) * palette.speed,
      };
    });
  }

  resize(w: number, h: number) {
    const sx = w / this.w;
    const sy = h / this.h;
    this.w = w;
    this.h = h;
    this.margin = Math.max(16, Math.min(28, Math.min(w, h) * 0.08));
    for (const fish of this.fishes) {
      fish.x = clamp(fish.x * sx, this.margin, w - this.margin);
      fish.y = clamp(fish.y * sy, this.margin, h - this.margin);
    }
  }

  get shapeLabel(): string | null {
    return this.formation ? SHAPE_NAMES[this.shape] : null;
  }

  private assignSlots() {
    const sorted = [...this.fishes].sort((a, b) => a.x - b.x);
    sorted.forEach((fish, index) => {
      fish.slot = index;
    });
  }

  /** Pair each fish with the closest target, so shape changes don't cross. */
  private assignNearest() {
    const used = new Set<number>();
    const ranked = this.fishes
      .map((fish) => {
        let nearest = Number.POSITIVE_INFINITY;
        for (const target of this.targets) {
          const d = Math.hypot(target.x - fish.x, target.y - fish.y);
          if (d < nearest) nearest = d;
        }
        return { fish, nearest };
      })
      .sort((a, b) => a.nearest - b.nearest);

    for (const { fish } of ranked) {
      let best = 0;
      let bestD = Number.POSITIVE_INFINITY;
      for (let i = 0; i < this.targets.length; i++) {
        if (used.has(i)) continue;
        const target = this.targets[i]!;
        const d = Math.hypot(target.x - fish.x, target.y - fish.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      fish.slot = best;
      used.add(best);
    }
  }

  private scatter() {
    for (const fish of this.fishes) {
      const a = Math.atan2(fish.y - this.h / 2, fish.x - this.w / 2) + randRange(-0.6, 0.6);
      fish.vx += Math.cos(a) * randRange(5, 11);
      fish.vy += Math.sin(a) * randRange(5, 11);
    }
  }

  tap(x: number, y: number) {
    const maxR = clamp(Math.min(this.w, this.h) * 0.11, 10, 34);
    this.addRipple(x, y, maxR, 1.15, 0.34);
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * TAU;
      const s = randRange(3, 9);
      this.sparkles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        age: 0,
        life: randRange(0.5, 1.1),
        size: Math.random() < 0.4 ? 2 : 1,
        color: "#aef7dc",
      });
    }
    for (const fish of this.fishes) {
      const dx = fish.x - x;
      const dy = fish.y - y;
      const d = Math.hypot(dx, dy);
      if (d > 0.1 && d < 70) {
        const force = (1 - d / 70) * 24;
        fish.vx += (dx / d) * force;
        fish.vy += (dy / d) * force;
      }
    }
  }

  private addRipple(x: number, y: number, maxR: number, life: number, alpha: number) {
    if (this.ripples.length > 22) this.ripples.shift();
    this.ripples.push({ x, y, age: 0, life, maxR, alpha });
  }

  private nextShape(announce: boolean) {
    this.shapeIndex = (this.shapeIndex + 1) % SHAPES.length;
    this.shape = SHAPES[this.shapeIndex];
    this.shapeAge = 0;
    this.shapeDrive = 0;
    this.shapeDeadline = 18;
    this.shapeRotation = randRange(0, TAU);
    this.needsSlots = true;
    if (announce) {
      const r = Math.min(this.w, this.h) * 0.16;
      this.addRipple(this.w / 2, this.h / 2, r, 1.3, 0.14);
    }
  }

  /** Ask the school for the next shape, while it is listening. */
  cycleShape() {
    if (!this.formation) return false;
    this.nextShape(true);
    return true;
  }

  /** Debug/testing helper: jump straight into a shape. */
  setShape(kind: ShapeKind) {
    this.shape = kind;
    this.shapeIndex = Math.max(0, SHAPES.indexOf(kind));
    this.shapeAge = 0;
    this.shapeDrive = 0;
    this.shapeDeadline = 40;
    this.shapeRotation = randRange(0, TAU);
  }

  /** Work out where each slot of the current shape sits. */
  private computeTargets(s: AudioSignals, calm: boolean) {
    const n = this.fishes.length;
    const margin = this.margin;
    const cx = this.w / 2 + Math.sin(this.time * 0.09) * this.w * 0.025;
    const cy = this.h * 0.5 + Math.sin(this.time * 0.11) * this.h * 0.018;
    const q = calm ? 0.55 : 1;
    const bass = s.bass * q;
    const level = s.level * q;
    const mid = s.mid;
    const targets: Target[] = [];
    const minDim = Math.min(this.w, this.h);
    const edge = margin + 6;

    const push = (x: number, y: number, angle: number) => {
      targets.push({
        x: clamp(x, edge, this.w - edge),
        y: clamp(y, edge, this.h - edge),
        angle,
      });
    };

    switch (this.shape) {
      case "ring": {
        const spin = this.shapeRotation + this.time * (0.34 + mid * 0.55 + bass * 0.15);
        const radius =
          minDim * (0.175 + bass * 0.15 + level * 0.045 + this.pulse * 0.012);
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + spin + (i / n) * TAU;
          const wave = 1 + Math.sin(this.time * 1.3 + i * 0.9) * (0.012 + level * 0.025);
          push(cx + Math.cos(a) * radius * wave, cy + Math.sin(a) * radius * wave, a + Math.PI / 2);
        }
        break;
      }
      case "wave": {
        const span = this.w - margin * 2;
        const amp = (4 + level * 18 + bass * 14) * Math.min(1, this.h / 240);
        const phase = this.time * (1.1 + bass * 2.2) + this.shapeRotation;
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0.5 : i / (n - 1);
          const x = margin + t * span;
          const y = cy + Math.sin(x * 0.048 + phase) * amp;
          const nx = x + 10;
          const ny = cy + Math.sin(nx * 0.048 + phase) * amp;
          push(x, y, Math.atan2(ny - y, 10));
        }
        break;
      }
      case "orbit": {
        const outer = Math.max(1, n - 3);
        const inner = n - outer;
        const spinOuter = this.shapeRotation + this.time * (0.3 + mid * 0.45 + bass * 0.12);
        const spinInner =
          -this.shapeRotation * 0.7 - this.time * (0.55 + s.treble * 0.4 + mid * 0.2);
        const rOuter =
          minDim * (0.18 + bass * 0.13 + level * 0.04 + this.pulse * 0.012);
        const rInner = minDim * (0.075 + bass * 0.06 + level * 0.06 + this.pulse * 0.008);
        for (let i = 0; i < n; i++) {
          if (i < outer) {
            const a = spinOuter + (i / outer) * TAU;
            push(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter, a + Math.PI / 2);
          } else {
            const a = spinInner + ((i - outer) / Math.max(1, inner)) * TAU;
            push(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner, a - Math.PI / 2);
          }
        }
        break;
      }
      case "spiral": {
        const spin = this.shapeRotation + this.time * (0.16 + mid * 0.32 + s.treble * 0.12);
        const turns = 1.15;
        const rMax = minDim * (0.2 + bass * 0.13 + level * 0.05);
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0 : i / (n - 1);
          const a = spin + t * turns * TAU;
          const r = (0.3 + 0.7 * t) * rMax;
          push(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.08, a + Math.PI / 2);
        }
        break;
      }
      case "eight": {
        const spin = this.shapeRotation + this.time * (0.2 + mid * 0.4 + bass * 0.1);
        const rx = this.w * (0.13 + bass * 0.11 + level * 0.04);
        const ry =
          Math.min(this.h * 0.18, this.w * 0.36) * (0.85 + level * 0.3);
        for (let i = 0; i < n; i++) {
          const t = spin + (i / n) * TAU;
          const x = cx + Math.sin(t * 2) * rx;
          const y = cy + Math.cos(t) * ry;
          const dx = Math.cos(t * 2) * 2 * rx;
          const dy = -Math.sin(t) * ry;
          push(x, y, Math.atan2(dy, dx));
        }
        break;
      }
      case "vee": {
        const grow = 0.82 + level * 0.5;
        const sepX = Math.min(26, this.w * 0.135) * grow;
        const sepY = Math.min(21, this.h * 0.046) * grow;
        const top = cy - ((n - 1) * sepY) / 2;
        const flutter = Math.sin(this.time * 0.8) * (1.5 + level * 3);
        for (let i = 0; i < n; i++) {
          if (i === 0) {
            push(cx + flutter, top, -Math.PI / 2);
            continue;
          }
          const rank = Math.ceil(i / 2);
          const side = i % 2 === 1 ? -1 : 1;
          const y = top + rank * sepY;
          const x = cx + side * rank * sepX + flutter;
          const spread = 0.22 + bass * 0.2;
          push(x, y, -Math.PI / 2 + side * spread);
        }
        break;
      }
    }

    this.targets = targets;
  }

  update(dt: number, signals: AudioSignals, calm: boolean) {
    this.time += dt;
    const s = signals;
    this.energy += (s.level - this.energy) * Math.min(1, dt * 6);
    this.pulse *= Math.exp(-dt * 4.6);

    // When does the pond start / stop listening?
    if (!s.playing) {
      this.silence += dt;
    } else if (s.level > 0.032) {
      this.silence = 0;
    } else {
      this.silence += dt;
    }

    const want =
      s.playing &&
      (s.level > 0.05 || (this.formation && s.level > 0.014)) &&
      this.silence < 1.5;

    if (want && !this.formation) {
      this.formation = true;
      this.assignSlots();
      this.nextShape(true);
    } else if (!want && this.formation) {
      this.formation = false;
      this.scatter();
    }
    this.formationMix +=
      ((this.formation ? 1 : 0) - this.formationMix) * Math.min(1, dt * 2.8);

    // The school changes shape with the weight of the song. Loud passages
    // fill the shape meter quickly; quiet ones let a shape linger.
    if (this.formation) {
      this.shapeAge += dt;
      if (this.shapeAge > 3) {
        const drive = 0.18 + this.energy * 1.15 + s.bass * 0.5;
        this.shapeDrive += drive * dt;
      }
      if (this.shapeDrive > 6.8 || this.shapeAge > this.shapeDeadline) {
        this.nextShape(true);
      }
    }

    // A new beat: rings, sparks, a little shiver through the shape.
    const beat = s.onset > 0.65 && s.onset - this.prevOnset > 0.25;
    this.prevOnset = s.onset;
    if (beat && this.formationMix > 0.35) {
      this.pulse = 1;
      const picks = 1 + (Math.random() < 0.45 ? 1 : 0);
      for (let i = 0; i < picks; i++) {
        const fish = this.fishes[Math.floor(Math.random() * this.fishes.length)];
        if (!fish) continue;
        this.addRipple(
          fish.x,
          fish.y,
          clamp(10 + this.energy * 18, 9, 26),
          0.8,
          0.22,
        );
        for (let k = 0; k < 3; k++) {
          const a = Math.random() * TAU;
          const sp = randRange(2, 6);
          this.sparkles.push({
            x: fish.x,
            y: fish.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 3,
            age: 0,
            life: randRange(0.45, 0.95),
            size: Math.random() < 0.5 ? 2 : 1,
            color: fish.palette.glow,
          });
        }
      }
    }

    // The pond makes its own small rings now and then.
    if (!calm) {
      this.idleRipple -= dt;
      if (this.idleRipple <= 0) {
        this.idleRipple = randRange(4.5, 8);
        this.addRipple(
          randRange(this.margin, this.w - this.margin),
          randRange(this.margin, this.h - this.margin),
          randRange(8, 18),
          1.6,
          0.1,
        );
      }
    }

    const n = this.fishes.length;
    const margin = this.margin;
    const mix = this.formationMix;
    this.computeTargets(s, calm);
    if (this.needsSlots && this.targets.length === n) {
      this.assignNearest();
      this.needsSlots = false;
    }

    let cx = 0;
    let cy = 0;
    for (const fish of this.fishes) {
      cx += fish.x;
      cy += fish.y;
    }
    cx /= n;
    cy /= n;

    for (const fish of this.fishes) {
      const target = this.targets[fish.slot] ?? this.targets[0];
      if (!target) continue;
      const slotX = target.x;
      const slotY = target.y;

      // Idle drift: wander, gather loosely, keep a little personal space.
      fish.wander += Math.sin(this.time * 0.33 + fish.seed * 1.7) * 0.42 * dt;
      let ix = Math.cos(fish.wander);
      let iy = Math.sin(fish.wander);
      ix += (cx - fish.x) * 0.0018;
      iy += (cy - fish.y) * 0.0018;

      for (const other of this.fishes) {
        if (other === fish) continue;
        const dx = fish.x - other.x;
        const dy = fish.y - other.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < 19 * 19) {
          const d = Math.sqrt(d2);
          ix += (dx / d) * (1 - d / 19) * 0.9;
          iy += (dy / d) * (1 - d / 19) * 0.9;
        }
      }

      if (fish.x < margin + 18) ix += (margin + 18 - fish.x) * 0.05;
      if (fish.x > this.w - margin - 18) ix -= (fish.x - (this.w - margin - 18)) * 0.05;
      if (fish.y < margin + 12) iy += (margin + 12 - fish.y) * 0.05;
      if (fish.y > this.h - margin - 12) iy -= (fish.y - (this.h - margin - 12)) * 0.05;

      const ilen = Math.hypot(ix, iy) || 1;
      const idleSpeed =
        fish.speed * (0.85 + 0.3 * Math.sin(this.time * 0.4 + fish.seed));
      const idleVx = (ix / ilen) * idleSpeed;
      const idleVy = (iy / ilen) * idleSpeed;

      // The shape is a spring, not a waypoint race.
      const dto = Math.hypot(slotX - fish.x, slotY - fish.y);
      const spring = 6.4 + this.energy * 3.2;
      const damp = 2.45;
      const formVx = (slotX - fish.x) * spring - fish.vx * damp;
      const formVy = (slotY - fish.y) * spring - fish.vy * damp;

      const idleAx = (idleVx - fish.vx) * 2.0 * (1 - mix);
      const idleAy = (idleVy - fish.vy) * 2.0 * (1 - mix);
      fish.vx += (idleAx + formVx * mix) * dt;
      fish.vy += (idleAy + formVy * mix) * dt;

      const maxSpeed = 22 + this.energy * 72;
      const sp = Math.hypot(fish.vx, fish.vy);
      if (sp > maxSpeed) {
        fish.vx = (fish.vx / sp) * maxSpeed;
        fish.vy = (fish.vy / sp) * maxSpeed;
      }

      fish.x += fish.vx * dt;
      fish.y += fish.vy * dt;

      if (fish.x < margin) {
        fish.x = margin;
        fish.vx = Math.abs(fish.vx) * 0.25;
      } else if (fish.x > this.w - margin) {
        fish.x = this.w - margin;
        fish.vx = -Math.abs(fish.vx) * 0.25;
      }
      if (fish.y < margin) {
        fish.y = margin;
        fish.vy = Math.abs(fish.vy) * 0.25;
      } else if (fish.y > this.h - margin) {
        fish.y = this.h - margin;
        fish.vy = -Math.abs(fish.vy) * 0.25;
      }

      const facing =
        mix < 0.3 || dto > 26 ? Math.atan2(fish.vy, fish.vx) : target.angle;
      fish.angle = lerpAngle(fish.angle, facing, 1 - Math.exp(-dt * 7));

      const tailRate =
        (mix > 0.5
          ? 4.4 + this.energy * 10 + s.bass * 5 + (calm ? 0 : s.treble * 2)
          : 2.7 + Math.hypot(fish.vx, fish.vy) * 0.08) +
        this.pulse * 2.5;
      fish.tail = (fish.tail + dt * tailRate) % 4;
    }

    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < r.life);
    for (const p of this.sparkles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 5.5 * dt;
      p.vx *= 0.985;
    }
    this.sparkles = this.sparkles.filter((p) => p.age < p.life);
  }

  get sortedFish() {
    return [...this.fishes].sort((a, b) => a.y - b.y);
  }
}
