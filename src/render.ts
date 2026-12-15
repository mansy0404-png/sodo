import type { AudioSignals } from "./audio";
import type { Environment } from "./environment";
import {
  drawEnvironmentBack,
  drawGlints,
  drawLilies,
  drawReeds,
  drawSurfaceRipple,
} from "./environment";
import type { PondSim } from "./fish";
import { DIRS, FRAME, TAILS } from "./sprites";

export interface ViewSize {
  w: number;
  h: number;
  scale: number;
}

export function fitCanvas(
  canvas: HTMLCanvasElement,
  stage: HTMLElement,
): ViewSize {
  const cssW = Math.max(1, stage.clientWidth);
  const cssH = Math.max(1, stage.clientHeight);
  const short = Math.min(cssW, cssH);
  const scale = Math.max(2, Math.min(4, Math.round(short / 300)));
  const w = Math.max(1, Math.floor(cssW / scale));
  const h = Math.max(1, Math.floor(cssH / scale));
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${w * scale}px`;
  canvas.style.height = `${h * scale}px`;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.imageSmoothingEnabled = false;
  return { w, h, scale };
}

function dirIndex(angle: number) {
  const step = (Math.PI * 2) / DIRS;
  return ((Math.round(angle / step) % DIRS) + DIRS) % DIRS;
}

export function renderPond(
  ctx: CanvasRenderingContext2D,
  env: Environment,
  pond: PondSim,
  signals: AudioSignals,
  time: number,
  calm: boolean,
) {
  const w = env.w;
  const h = env.h;
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  const level = signals.level;
  const pulse = pond.pulse;
  const glow = calm ? 0.55 : 1;

  drawEnvironmentBack(ctx, env, time, level);

  // Fish shadows and their warm auras, back to front.
  const sorted = pond.sortedFish;
  for (const fish of sorted) {
    ctx.globalAlpha = 0.42;
    ctx.drawImage(
      fish.art.shadow,
      Math.round(fish.x) - 17 + 3,
      Math.round(fish.y) - 10 + 4,
      34,
      20,
    );

    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(
      0.7,
      (0.16 + level * 0.34 + signals.treble * 0.12 + pulse * 0.16) * glow,
    );
    ctx.drawImage(
      fish.art.glow,
      Math.round(fish.x) - FRAME / 2,
      Math.round(fish.y) - FRAME / 2,
      FRAME,
      FRAME,
    );
    ctx.globalCompositeOperation = "source-over";
  }

  // Koi.
  for (const fish of sorted) {
    const dir = dirIndex(fish.angle);
    const tail = Math.floor(fish.tail) % TAILS;
    ctx.globalAlpha = 1;
    ctx.drawImage(
      fish.art.atlas,
      dir * FRAME,
      tail * FRAME,
      FRAME,
      FRAME,
      Math.round(fish.x) - FRAME / 2,
      Math.round(fish.y) - FRAME / 2,
      FRAME,
      FRAME,
    );
  }

  // Ripples sit above the fish but below anything floating.
  for (const ripple of pond.ripples) {
    const k = ripple.age / ripple.life;
    const radius = Math.max(1, ripple.maxR * Math.sin(Math.min(1, k) * Math.PI * 0.5));
    const alpha = ripple.alpha * (1 - k) * (1 - k);
    if (alpha < 0.012) continue;
    drawSurfaceRipple(ctx, ripple.x, ripple.y, radius, alpha * glow, [174, 247, 220]);
  }

  const breath = calm ? 0.004 : Math.min(0.04, 0.014 + level * 0.02 + pulse * 0.018);
  if (breath > 0.001) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(125, 240, 209, ${breath.toFixed(4)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  drawLilies(ctx, env, time, calm);
  drawReeds(ctx, env, time, calm);
  drawGlints(ctx, env, time);

  // Beat sparkles on the surface.
  for (const p of pond.sparkles) {
    const k = p.age / p.life;
    const a = (1 - k) * (1 - k) * (calm ? 0.55 : 0.9);
    if (a <= 0.01) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    ctx.fillRect(x, y, p.size, p.size);
    if (p.size > 1) {
      ctx.fillRect(x - 2, y, 1, 1);
      ctx.fillRect(x + 3, y, 1, 1);
      ctx.fillRect(x, y - 2, 1, 1);
      ctx.fillRect(x, y + 3, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  void h;
}
