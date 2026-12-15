import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Sodo demo loop — a small original aquarium song, synthesized in plain JS.
 * 80 BPM, 8 bars, 24 seconds, seamlessly looped, mono 32 kHz.
 *
 * Mirrors the tone of the app: warm pads, a soft sub, glassy plucks,
 * brushed hats and the occasional water-drop chirp.
 */

const SR = 32000;
const BPM = 80;
const SPB = 60 / BPM; // 0.75 s per beat
const BAR = SPB * 4; // 3 s
const BARS = 8;
const DURATION = BAR * BARS; // 24 s
const N = Math.round(DURATION * SR);
const mix = new Float64Array(N);

const rng = mulberry32(0x50d0f15);
const TAU = Math.PI * 2;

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

const chords = [
  { name: "Am9", root: 55.0, pad: [220.0, 261.63, 329.63, 392.0, 493.88] },
  { name: "Fmaj7", root: 43.65, pad: [174.61, 220.0, 261.63, 329.63] },
  { name: "Cmaj7", root: 65.41, pad: [261.63, 329.63, 392.0, 493.88] },
  { name: "G6", root: 49.0, pad: [196.0, 246.94, 293.66, 329.63] },
];

const pluckPatterns = [
  [440.0, 523.25, 659.25, 587.33, 392.0, 523.25, 659.25, 440.0],
  [349.23, 440.0, 523.25, 698.46, 523.25, 440.0, 349.23, 523.25],
  [392.0, 523.25, 659.25, 783.99, 659.25, 523.25, 392.0, 493.88],
  [392.0, 493.88, 587.33, 659.25, 587.33, 493.88, 392.0, 293.66],
];
const pluckSteps = [0, 3, 4, 7, 8, 11, 12, 15];

/** Add samples, folding the tail around so the 24 s loop is seamless. */
function addVoice(startSec, durationSec, sample, amp) {
  const start = Math.round(startSec * SR);
  const len = Math.round(durationSec * SR);
  for (let k = 0; k < len; k++) {
    const idx = start + k;
    const v = sample(k / SR, durationSec);
    if (v === 0) continue;
    mix[((idx % N) + N) % N] += v * amp;
  }
}

function tri(phase) {
  return (2 / Math.PI) * Math.asin(Math.sin(phase));
}

function softAttackRelease(t, dur, attack = 0.02, release = 0.08) {
  const a = Math.min(1, t / attack);
  const r = Math.min(1, (dur - t) / release);
  return Math.max(0, Math.min(a, r));
}

/* ------------------------------- pads --------------------------------- */

chords.forEach((chord, ci) => {
  const chordStart = ci * 2 * BAR;
  chord.pad.forEach((freq, ni) => {
    const detune = (rng() - 0.5) * 0.6;
    const amp = 0.028 * (ni === 0 ? 1.15 : 1);
    addVoice(chordStart, 6.8, (t, dur) => {
      const env = softAttackRelease(t, dur, 1.3, 1.6) * (0.9 + 0.1 * Math.sin(TAU * 0.09 * t + ni));
      const trem = 1 + 0.06 * Math.sin(TAU * 0.13 * t + detune);
      return (
        env *
        trem *
        (Math.sin(TAU * freq * t + detune) +
          0.28 * Math.sin(TAU * (freq * 2.003) * t) +
          0.12 * tri(TAU * (freq * 0.998) * t))
      );
    }, amp);
  });

  /* ------------------------------- sub bass ----------------------------- */

  [0, 2].forEach((beatInBar) => {
    const t0 = chordStart + beatInBar * SPB;
    addVoice(t0, 1.2, (t, dur) => {
      const env = Math.exp(-t * 3.4) * softAttackRelease(t, dur, 0.006, 0.12);
      const drop = 1 + 0.42 * Math.exp(-t * 28);
      return (
        env *
        (Math.sin(TAU * chord.root * drop * t) +
          0.34 * Math.sin(TAU * chord.root * 2 * drop * t) +
          0.12 * tri(TAU * chord.root * 3 * t))
      );
    }, 0.24);
  });

  /* ------------------------------- plucks ------------------------------- */

  pluckSteps.forEach((step, i) => {
    const t0 = chordStart + step * (SPB / 2);
    const freq = pluckPatterns[ci][i];
    const vel = 0.8 + rng() * 0.35;
    const voice = (t, dur) => {
      const env = Math.exp(-t * 10.5) * softAttackRelease(t, dur, 0.004, 0.06);
      return env * (tri(TAU * freq * t) + 0.34 * Math.sin(TAU * freq * 2 * t));
    };
    addVoice(t0, 0.9, voice, 0.105 * vel);
    /* dotted-eighth echo, folded into the loop */
    addVoice(t0 + SPB * 0.5, 1.0, voice, 0.032 * vel);
    addVoice(t0 + SPB * 1.5, 0.9, voice, 0.014 * vel);
  });

  /* ------------------------------- hats --------------------------------- */

  for (let eighth = 0; eighth < 16; eighth++) {
    const t0 = chordStart + eighth * (SPB / 2) + (eighth % 2 === 0 ? 0 : 0);
    const accent = eighth % 4 === 2 ? 1.2 : 0.75;
    addVoice(t0, 0.09, (t, dur) => {
      const env = Math.exp(-t * 70) * softAttackRelease(t, dur, 0.002, 0.02);
      const n1 = rng() * 2 - 1;
      const n2 = rng() * 2 - 1;
      return env * (n1 - n2 * 0.85);
    }, 0.0185 * accent);
  }
});

/* --------------------------- water-drop chirps -------------------------- */

[
  [2.2, 560, 1050],
  [5.35, 480, 900],
  [9.9, 620, 1180],
  [14.25, 470, 860],
  [18.7, 600, 1120],
  [22.35, 520, 980],
].forEach(([t0, f0, f1], i) => {
  addVoice(t0, 0.5, (t, dur) => {
    const env = Math.exp(-t * 16) * softAttackRelease(t, dur, 0.005, 0.08);
    const glide = f0 + (f1 - f0) * (1 - Math.exp(-t * 24));
    return env * Math.sin(TAU * glide * t) * (0.7 + 0.3 * Math.sin(TAU * 7 * t));
  }, 0.05 + i * 0.0015);
});

/* ------------------------------ master chain ---------------------------- */

// Gentle one-pole low-pass, then soft saturation and normalization.
let lp = 0;
const cutoff = 1 - Math.exp((-TAU * 11000) / SR);
for (let i = 0; i < N; i++) {
  lp += (mix[i] - lp) * cutoff;
  mix[i] = Math.tanh(lp * 1.25);
}

let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(mix[i]));
const gain = peak > 0 ? 0.88 / peak : 1;
let sumSq = 0;
for (let i = 0; i < N; i++) {
  mix[i] *= gain;
  sumSq += mix[i] * mix[i];
}
const rms = Math.sqrt(sumSq / N);

// A hair of edge shaping for clean loop seams (no clicks).
const edge = Math.round(SR * 0.005);
for (let i = 0; i < edge; i++) {
  const w = i / edge;
  mix[i] *= w;
  mix[N - 1 - i] *= w;
}

/* -------------------------------- wav ---------------------------------- */

const dataSize = N * 2;
const buffer = Buffer.alloc(44 + dataSize);
buffer.write("RIFF", 0);
buffer.writeUInt32LE(36 + dataSize, 4);
buffer.write("WAVE", 8);
buffer.write("fmt ", 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20); // PCM
buffer.writeUInt16LE(1, 22); // mono
buffer.writeUInt32LE(SR, 24);
buffer.writeUInt32LE(SR * 2, 28);
buffer.writeUInt16LE(2, 32);
buffer.writeUInt16LE(16, 34);
buffer.write("data", 36);
buffer.writeUInt32LE(dataSize, 40);
for (let i = 0; i < N; i++) {
  const s = Math.max(-1, Math.min(1, mix[i]));
  buffer.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
}

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../public/audio");
mkdirSync(outDir, { recursive: true });
const outFile = resolve(outDir, "demo.wav");
writeFileSync(outFile, buffer);

console.log(
  `demo.wav · ${DURATION}s · ${(buffer.length / 1024 / 1024).toFixed(2)} MB · peak ${peak.toFixed(2)} · rms ${(rms * 100).toFixed(1)}%`,
);
