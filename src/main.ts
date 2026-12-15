import "@fontsource/silkscreen/400.css";
import "@fontsource/silkscreen/700.css";
import "./style.css";

import { AudioEngine } from "./audio";
import { isAndroidApp } from "./android-audio";
import { createEnvironment, type Environment } from "./environment";
import { PondSim } from "./fish";
import { fitCanvas, renderPond } from "./render";
import { PALETTES } from "./palette";
import { buildAllFishArt } from "./sprites";
import {
  Ui,
  loadPreferences,
} from "./ui";
import { registerSW } from "virtual:pwa-register";

const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;

const audio = new AudioEngine();
const ui = new Ui(audio);
const prefs = loadPreferences();
ui.applyPreferences(prefs);

let calm = prefs.calm || prefersReducedMotion;
if (prefersReducedMotion) ui.toast("calm motion on · your device prefers it");

const canvas = document.getElementById("pond") as HTMLCanvasElement;
const ctx = canvas.getContext("2d", { alpha: false });
if (!ctx) throw new Error("Canvas 2D is not available");

const arts = buildAllFishArt(PALETTES);
let view = fitCanvas(canvas, ui.stage);
let env: Environment = createEnvironment(view.w, view.h);
let pond = new PondSim(view.w, view.h, arts);

ui.shapeBtn.addEventListener("click", () => {
  if (!pond.formation) {
    ui.toast("play a song, then the school will gather");
    return;
  }
  pond.cycleShape();
  const label = pond.shapeLabel;
  ui.toast(label ? `the school becomes a ${label}` : "the school shifts");
});

if (import.meta.env.DEV) {
  (window as unknown as { sodo: unknown }).sodo = { pond, audio, ui };
}

// Fish react to taps and clicks on the water.
function localPoint(event: PointerEvent) {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * view.w;
  const y = ((event.clientY - rect.top) / rect.height) * view.h;
  return { x, y };
}

canvas.addEventListener("pointerdown", (event) => {
  const { x, y } = localPoint(event);
  pond.tap(x, y);
  audio.warm();
});

let resizeQueued = false;
function resize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    const prevW = view.w;
    const prevH = view.h;
    view = fitCanvas(canvas, ui.stage);
    if (view.w !== prevW || view.h !== prevH) {
      env = createEnvironment(view.w, view.h);
      pond.resize(view.w, view.h);
    }
  });
}

window.addEventListener("resize", resize);
window.addEventListener("orientationchange", resize);
if ("ResizeObserver" in window) {
  new ResizeObserver(resize).observe(ui.stage);
}

let last = performance.now();
let elapsed = 0;
let raf = 0;

function frame(now: number) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  elapsed += dt;

  audio.update(dt);
  pond.update(dt, audio.signals, calm);
  renderPond(ctx!, env, pond, audio.signals, elapsed, calm);
  ui.sync(pond.shapeLabel);

  raf = requestAnimationFrame(frame);
}

function start() {
  if (raf) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

function stop() {
  if (!raf) return;
  cancelAnimationFrame(raf);
  raf = 0;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stop();
  } else {
    last = performance.now();
    audio.wake();
    start();
  }
});

// Keyboard shortcuts, kept out of the way of dialogs and controls.
window.addEventListener("keydown", (event) => {
  const target = event.target as HTMLElement | null;
  const typing =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement;
  const inDialog = Boolean(
    ui.musicDialog.open || ui.settingsDialog.open,
  );
  if (typing) return;

  if (event.code === "Space") {
    if (inDialog) return;
    event.preventDefault();
    void audio.toggle();
  } else if (event.key.toLowerCase() === "m") {
    if (ui.musicDialog.open) ui.musicDialog.close();
    else ui.musicDialog.showModal();
  } else if (event.key.toLowerCase() === "s") {
    if (ui.settingsDialog.open) ui.settingsDialog.close();
    else ui.settingsDialog.showModal();
  }
});

// First visit opens with the music sheet, once the pond has rendered.
const FIRST_RUN_KEY = "sodo:visited";
let firstRun = false;
try {
  firstRun = localStorage.getItem(FIRST_RUN_KEY) !== "1";
  localStorage.setItem(FIRST_RUN_KEY, "1");
} catch {
  /* storage may be unavailable */
}

ui.hideBoot();
start();

window.setTimeout(() => {
  if (firstRun && !ui.musicDialog.open) ui.musicDialog.showModal();
}, 900);

audio.onError = (message) => ui.toast(message);
audio.onStateChange = () => ui.sync();

// Keep the installed web app fresh without interrupting the pond. The Android
// build loads bundled assets, so a service worker would only risk stale files.
if (!isAndroidApp) registerSW({ immediate: true });
