// Cabins in 3/4 view: a gabled roof seen from above and in front (lit back slope, ridge, shingled
// front slope, dark eave with overhang), then the front wall under the eave's shadow with corner
// posts, door, windows and a stone footing. One generator, styled per building type.
import { hash2, hex, put, rng, shade, sprite, type RGB, type Sprite } from "./pixels";
import { outline } from "./pixels";
import { ICE, SNOW } from "./winter";
import { OUTLINE, ROOF_BLUE, ROOF_RED, STONE, STONE_WALL, THATCH, WOOD } from "./ramps";

const T = 16;
const DARK = hex("#24180f");
const GLASS = [hex("#c98a3a"), hex("#f0c060"), hex("#fff0b0")];

interface Style {
  wall: RGB[];
  roof: RGB[];
  stone?: boolean;
  thatch?: boolean;
  chimney?: boolean;
  crates?: boolean;
  /** Colour of the little sign board over the door (trade buildings). */
  sign?: string;
}

const STYLES: Record<string, Style> = {
  "building.hut": { wall: WOOD, roof: THATCH, thatch: true },
  "building.storage": { wall: WOOD, roof: WOOD, crates: true },
  "building.granary": { wall: WOOD, roof: THATCH, thatch: true, sign: "#e3c75b" },
  "building.smithy": { wall: STONE_WALL, roof: ROOF_RED, stone: true, chimney: true, sign: "#cfd3d8" },
  "building.house": { wall: WOOD, roof: ROOF_RED, chimney: true },
  "building.stone_house": { wall: STONE_WALL, roof: ROOF_BLUE, stone: true, chimney: true },
  "building.coop": { wall: WOOD, roof: THATCH, thatch: true, sign: "#f3ead2" },
  "building.bakery": { wall: STONE_WALL, roof: ROOF_RED, stone: true, chimney: true, sign: "#d8a15a" },
  "building.smokehouse": { wall: WOOD, roof: WOOD, chimney: true, sign: "#9a7b6b" },
  "building.workshop": { wall: WOOD, roof: WOOD, crates: true, sign: "#b98b5e" },
  "building.study_hall": { wall: STONE_WALL, roof: ROOF_BLUE, stone: true, sign: "#8fb8ff" },
};

function slope_px(st: Style, x: number, y: number, cx: number, y0: number, r: () => number): number {
  const left = x < cx;
  const k = y - y0;
  let t = left ? 0.72 : 0.42; // light from the left: the left slope is lit
  if (st.thatch) t += (r() - 0.5) * 0.22 + (x % 2 === 0 ? 0.04 : 0);
  else {
    const row = Math.floor(k / 3);
    if (k % 3 === 0) t -= 0.18; // shadow under each shingle row
    else if ((x + row * 2) % 4 === 0) t -= 0.1; // staggered seams
  }
  if (Math.abs(x - cx) < 0.6) t = 0.95; // ridge
  return t;
}

/** Bargeboard ends darker than the slope they trim. */
function trim(t: number, x: number, W: number): number {
  return x === 1 || x === W - 2 ? t - 0.2 : t;
}

/**
 * Front-facing gable: two slopes meet at a ridge down the middle; below the apex the front gable
 * (a triangle of wall with an attic window) widens to the eave, trimmed with light barge boards.
 */
function roof(s: Sprite, st: Style, W: number, y0: number, y1: number, r: () => number, snow: boolean): void {
  const cx = (W - 1) / 2;
  const gh = Math.round((y1 - y0) * 0.6);
  const apex = y1 - gh;
  // One pixel in from each side so the outline can frame the roof.
  for (let y = y0; y <= y1; y++)
    for (let x = 1; x < W - 1; x++) {
      const half = y > apex ? ((y - apex) * (cx - 1.5)) / gh : -1;
      const d = Math.abs(x - cx);
      if (d < half - 1.2) {
        const t = (x % 3 === 0 ? 0.3 : 0.62) - (y - apex < 2 ? 0.2 : 0);
        put(s, x, y, shade(st.wall, t));
      } else if (d < half + 0.6) put(s, x, y, shade(WOOD, x < cx ? 0.95 : 0.7));
      else if (y === y1) put(s, x, y, shade(st.roof, 0.05));
      else {
        const t = trim(slope_px(st, x, y, cx, y0, r), x, W);
        // Snow keeps the slope's light and its shingle rows, faintly.
        const edge = x === 1 || x === W - 2;
        put(s, x, y, snow && !edge ? shade(SNOW, 0.1 + t * 0.75) : shade(st.roof, t));
      }
    }
  if (snow)
    for (let x = 1; x < W - 1; x++)
      if (Math.abs(x - cx) > cx - 4 && hash2(x, y1, 81) < 0.35) {
        put(s, x, y1 + 1, ICE[3]!);
        if (hash2(x, y1, 82) < 0.4) put(s, x, y1 + 2, ICE[1]!);
      }
  if (gh >= 8) {
    const wy = apex + Math.round(gh * 0.55);
    for (let y = wy; y < wy + 3; y++)
      for (let x = Math.round(cx) - 1; x <= Math.round(cx) + 1; x++)
        put(s, x, y, y === wy || x !== Math.round(cx) ? shade(WOOD, 0.15) : GLASS[1]!);
  }
  if (st.thatch) for (let x = 0; x < W; x++) if (r() < 0.3 && Math.abs(x - cx) > cx - 3) put(s, x, y1 + 1, shade(st.roof, 0.2));
}

function wall(s: Sprite, st: Style, W: number, y0: number, H: number): void {
  for (let y = y0; y < H; y++)
    for (let x = 2; x < W - 2; x++) {
      const k = y - y0;
      let t = st.stone
        ? k % 4 === 3 || (x + (k >> 2) * 3) % 6 === 0 ? 0.2 : 0.62
        : k % 3 === 2 ? 0.3 : 0.66;
      if (x <= 3 || x >= W - 4) t = x === 2 || x === W - 3 ? 0.25 : 0.45; // corner posts
      if (k < 2) t -= 0.3; // the eave's shadow
      put(s, x, y, shade(st.wall, t));
    }
  for (let x = 2; x < W - 2; x++) put(s, x, H - 1, shade(STONE, 0.35 + (x % 3 === 0 ? 0.2 : 0)));
}

function door(s: Sprite, x0: number, w: number, top: number, H: number): void {
  for (let y = top; y < H - 1; y++)
    for (let x = x0; x < x0 + w; x++) {
      const frame = x === x0 || x === x0 + w - 1 || y === top;
      put(s, x, y, frame ? shade(WOOD, 0.85) : x % 2 ? DARK : shade(WOOD, 0.08));
    }
  put(s, x0 + w - 2, top + Math.floor((H - top) / 2), hex("#e8c45a"));
}

function window_at(s: Sprite, x0: number, y0: number): void {
  for (let y = y0; y < y0 + 4; y++)
    for (let x = x0; x < x0 + 5; x++) {
      const frame = x === x0 || x === x0 + 4 || y === y0 || y === y0 + 3 || x === x0 + 2;
      put(s, x, y, frame ? shade(WOOD, 0.15) : GLASS[y === y0 + 1 && x < x0 + 2 ? 2 : 1]!);
    }
  for (let x = x0 - 1; x < x0 + 6; x++) put(s, x, y0 + 4, shade(WOOD, 0.8));
}

/** Where smoke leaves the chimney, in sprite pixels (top centre of the stack), or null. */
export function chimney_at(def_id: string, size: number): [number, number] | null {
  return STYLES[def_id]?.chimney ? [size * T - 6, 0] : null;
}

function extras(s: Sprite, st: Style, W: number, wy0: number, H: number, dx: number, snow: boolean): void {
  if (st.chimney)
    for (let y = 0; y < 7; y++)
      for (let x = W - 8; x < W - 4; x++)
        put(s, x, y, y === 0 && snow ? SNOW[5]! : shade(STONE, y === 0 ? 0.95 : x === W - 8 ? 0.7 : 0.45));
  if (st.sign)
    for (let y = wy0 + 2; y < wy0 + 5; y++)
      for (let x = dx - 1; x < dx + 4; x++) put(s, x + 1, y, y === wy0 + 2 ? shade(WOOD, 0.9) : hex(st.sign));
  if (st.crates)
    for (const cx of [3, W - 8])
      for (let y = H - 5; y < H; y++)
        for (let x = cx; x < cx + 5; x++)
          put(s, x, y, shade(WOOD, y === H - 5 ? 0.95 : x === cx || x === cx + 4 ? 0.3 : 0.6));
}

/** A cabin `size` tiles square in the style of `def_id`; `snow` for its winter look. */
export function cabin(def_id: string, size: number, snow = false): Sprite {
  const st = STYLES[def_id] ?? { wall: WOOD, roof: THATCH, thatch: true };
  const r = rng(def_id.length * 97 + size);
  const W = size * T;
  const wall_h = size === 1 ? 8 : 12;
  const H = size * T + (size === 1 ? 8 : 10);
  const s = sprite(W, H, 0, H - 1);
  const wy0 = H - wall_h;
  wall(s, st, W, wy0, H);
  roof(s, st, W, st.chimney ? 3 : 1, wy0 - 1, r, snow);
  const dw = size === 1 ? 4 : 6;
  const dx = Math.floor((W - dw) / 2);
  door(s, dx, dw, wy0 + (size === 1 ? 2 : 4), H);
  if (size > 1) for (const wx of [5, W - 10]) window_at(s, wx, wy0 + 4);
  extras(s, st, W, wy0, H, dx, snow);
  outline(s, OUTLINE, 220);
  return s;
}
