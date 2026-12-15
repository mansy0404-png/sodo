export type Blob = { x: number; y: number; r: number };
export type Stripe = { x1: number; y1: number; x2: number; y2: number; w: number };

export interface FishPalette {
  id: string;
  name: string;
  body: string;
  bodyShade: string;
  belly: string;
  accent: string;
  fin: string;
  finShade: string;
  outline: string;
  eye: string;
  glint: string;
  glow: string;
  blobs: Blob[];
  stripes: Stripe[];
  speed: number;
  wander: number;
  curiosity: number;
}

/**
 * Seven koi, seven moods. Each one keeps its identity through pattern as
 * well as colour, so the pond still reads if the hues get close.
 */
export const PALETTES: FishPalette[] = [
  {
    id: "ember",
    name: "ember",
    body: "#ff7a3c",
    bodyShade: "#d4531b",
    belly: "#ffb083",
    accent: "#ffe9d7",
    fin: "#ffc19a",
    finShade: "#b44615",
    outline: "#321208",
    eye: "#1b0b05",
    glint: "#d6fff2",
    glow: "#ff7a3c",
    blobs: [
      { x: 28.2, y: 11.1, r: 2.3 },
      { x: 20.2, y: 13.2, r: 2.9 },
      { x: 14.3, y: 10.6, r: 1.4 },
    ],
    stripes: [],
    speed: 1.05,
    wander: 1,
    curiosity: 1.2,
  },
  {
    id: "pearl",
    name: "pearl",
    body: "#eef2e6",
    bodyShade: "#bcc6bd",
    belly: "#ffffff",
    accent: "#ff5f78",
    fin: "#fff2e9",
    finShade: "#b9a69e",
    outline: "#282420",
    eye: "#191513",
    glint: "#ffd6dc",
    glow: "#ffd7df",
    blobs: [
      { x: 28.3, y: 13.2, r: 2.0 },
      { x: 21.2, y: 10.4, r: 2.2 },
      { x: 16.6, y: 13.7, r: 1.2 },
    ],
    stripes: [],
    speed: 0.9,
    wander: 0.8,
    curiosity: 1.6,
  },
  {
    id: "onyx",
    name: "onyx",
    body: "#333b51",
    bodyShade: "#1f2433",
    belly: "#59647d",
    accent: "#ffd15c",
    fin: "#68738e",
    finShade: "#171b26",
    outline: "#070b12",
    eye: "#05070b",
    glint: "#ffe9a8",
    glow: "#ffc247",
    blobs: [{ x: 27.6, y: 9.4, r: 1.7 }],
    stripes: [{ x1: 12.8, y1: 12, x2: 25.2, y2: 12, w: 1.4 }],
    speed: 1.2,
    wander: 1.3,
    curiosity: 0.55,
  },
  {
    id: "lagoon",
    name: "lagoon",
    body: "#2ed8c3",
    bodyShade: "#139a90",
    belly: "#9af8e8",
    accent: "#e4fff9",
    fin: "#7af3e1",
    finShade: "#0c6c65",
    outline: "#042a2a",
    eye: "#031c1b",
    glint: "#dcfffb",
    glow: "#2ed8c3",
    blobs: [
      { x: 27.2, y: 9.9, r: 1.7 },
      { x: 18.8, y: 13.8, r: 2.1 },
    ],
    stripes: [{ x1: 12.2, y1: 13.2, x2: 22.2, y2: 13.2, w: 1.0 }],
    speed: 1,
    wander: 0.95,
    curiosity: 1.4,
  },
  {
    id: "orchid",
    name: "orchid",
    body: "#c07bff",
    bodyShade: "#8a45d8",
    belly: "#e5c1ff",
    accent: "#ffd8f3",
    fin: "#dcacff",
    finShade: "#5d2294",
    outline: "#1c092b",
    eye: "#150722",
    glint: "#ffe2ff",
    glow: "#c07bff",
    blobs: [
      { x: 27.7, y: 10.6, r: 2.2 },
      { x: 19.2, y: 13.5, r: 2.0 },
      { x: 15.1, y: 10.3, r: 1.1 },
    ],
    stripes: [],
    speed: 0.85,
    wander: 0.7,
    curiosity: 1.1,
  },
  {
    id: "solar",
    name: "solar",
    body: "#ffcf3f",
    bodyShade: "#d39a10",
    belly: "#ffe89a",
    accent: "#fff8d2",
    fin: "#ffdf79",
    finShade: "#996700",
    outline: "#2a1c03",
    eye: "#201502",
    glint: "#fff6ce",
    glow: "#ffcf3f",
    blobs: [
      { x: 21.2, y: 13.3, r: 1.7 },
      { x: 27.8, y: 13.8, r: 1.4 },
    ],
    stripes: [{ x1: 12.3, y1: 11.8, x2: 25.2, y2: 11.8, w: 1.2 }],
    speed: 1.15,
    wander: 1.1,
    curiosity: 1.3,
  },
  {
    id: "glacier",
    name: "glacier",
    body: "#85d8ff",
    bodyShade: "#419fd8",
    belly: "#d7f6ff",
    accent: "#ffffff",
    fin: "#b9ecff",
    finShade: "#21698f",
    outline: "#052433",
    eye: "#041a26",
    glint: "#f0ffff",
    glow: "#61c9ff",
    blobs: [
      { x: 28.0, y: 10.6, r: 2.0 },
      { x: 20.7, y: 14.0, r: 1.7 },
      { x: 16.1, y: 10.7, r: 1.3 },
      { x: 23.4, y: 9.2, r: 1.1 },
    ],
    stripes: [],
    speed: 0.95,
    wander: 0.85,
    curiosity: 1.5,
  },
];

export const WATER = {
  ink: "#041014",
  deep: "#062027",
  baseTop: "#0d3a43",
  baseBottom: "#06232a",
  shallow: "#145055",
  teal: "#176264",
  mint: "#7df0d1",
  ripple: "#c3ffe9",
  stone: ["#2f4a4c", "#3c5d5b", "#243b3f"],
  stoneLight: "#5c817b",
  sand: "#4d5847",
  sandLight: "#868d69",
  pad: ["#217955", "#2c9164", "#3aab76", "#4bc486"],
  padRim: "#6fe3a1",
  padVein: "#175f43",
  lotus: ["#ff9ab4", "#ffcbd8", "#fff0f5"],
  reed: ["#237056", "#2f9268", "#43ad80"],
  mote: "#a9f7dd",
};

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const v = Number.parseInt(n, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
