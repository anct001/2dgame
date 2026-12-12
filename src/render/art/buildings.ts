// Buildings that are not plain cabins (art/cabin.ts): wreck camp, tent, campfire and its flame,
// root cellar, watchtower, windmill, kiln, and crop plants. 3/4 view like the cabins; sprites stand
// on the footprint's bottom row and may rise above it.
import { blob, hex, lit, outline, put, rng, shade, sprite, type RGB, type Sprite } from "./pixels";
import { cabin } from "./cabin";
import { CANVAS, FIRE, OUTLINE, ROOF_BLUE, STONE, WOOD } from "./ramps";

const T = 16;
const DARK = hex("#1e1712");

function roof(s: Sprite, r: RGB[], x0: number, x1: number, y0: number, y1: number): void {
  const mid = Math.floor((y0 + y1) / 2);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) put(s, x, y, shade(r, y < mid ? 0.8 : y === mid ? 0.95 : 0.45));
}

export function tent(): Sprite {
  const s = sprite(T, T + 2, 0, T + 1);
  for (let y = 2; y < T + 2; y++) {
    const half = ((y - 2) / T) * 7.5;
    for (let x = Math.ceil(8 - half); x < 8 + half; x++) put(s, x, y, shade(CANVAS, x < 8 ? 0.8 : 0.4));
  }
  for (let y = T - 4; y < T + 2; y++) put(s, 8, y, DARK);
  outline(s, OUTLINE, 220);
  return s;
}

/** The ship's broken hull on the beach, a mast stump and a sail stretched as a shelter. */
export function wreck_camp(): Sprite {
  const W = 2 * T;
  const H = 2 * T + 8;
  const s = sprite(W, H, 0, H - 1);
  blob(16, H - 9, 15, 8, (x, y, nx, ny) => put(s, x, y, shade(WOOD, lit(nx, ny) * 0.8 + ((y % 3) === 0 ? -0.2 : 0.1))));
  blob(16, H - 12, 11, 5, (x, y) => put(s, x, y, WOOD[0]!));
  for (let y = 0; y < H - 12; y++) put(s, 9, y, shade(WOOD, 0.6));
  for (let y = 3; y < 16; y++) for (let x = 10; x < 10 + (16 - y); x++) put(s, x, y, shade(CANVAS, 0.85 - (x - 10) * 0.03));
  outline(s, OUTLINE, 220);
  return s;
}

/** Stones and logs; the flames are drawn on top, animated (`flame`). */
export function campfire(): Sprite {
  const s = sprite(T, 10, 0, 9);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    blob(8 + Math.cos(a) * 5.5, 5 + Math.sin(a) * 3.2, 1.6, 1.3, (x, y, nx, ny) => put(s, x, y, shade(STONE, lit(nx, ny) + 0.2)));
  }
  for (let x = 4; x < 12; x++) put(s, x, 6, shade(WOOD, 0.4));
  outline(s, OUTLINE, 160);
  return s;
}

export function flame(frame: number): Sprite {
  const r = rng(frame + 11);
  const s = sprite(9, 10, 4, 9);
  for (let y = 0; y < 10; y++) {
    const half = (y / 10) * 4 * (0.8 + r() * 0.4);
    for (let x = Math.ceil(4.5 - half); x < 4.5 + half; x++) {
      const core = 1 - Math.abs(x - 4.5) / (half + 0.01);
      put(s, x, y, shade(FIRE, core * 0.7 + (y / 10) * 0.4));
    }
  }
  return s;
}

/** Earth mound with a wooden door. */
export function root_cellar(): Sprite {
  const s = sprite(T, T, 0, T - 1);
  blob(8, 9, 7.5, 6, (x, y, nx, ny) => put(s, x, y, shade([hex("#3d5a24"), hex("#4f7030"), hex("#66883c")], lit(nx, ny))));
  for (let y = 9; y < T; y++) for (let x = 5; x < 11; x++) put(s, x, y, x === 5 || x === 10 ? WOOD[0]! : shade(WOOD, 0.5));
  outline(s, OUTLINE, 200);
  return s;
}

export function watchtower(): Sprite {
  const s = sprite(T, 34, 0, 33);
  for (const x of [3, 12]) for (let y = 10; y < 34; y++) put(s, x, y, shade(WOOD, x === 3 ? 0.7 : 0.35));
  for (let y = 14; y < 34; y += 6) for (let x = 3; x <= 12; x++) put(s, x, y, shade(WOOD, 0.5));
  roof(s, ROOF_BLUE, 1, 14, 0, 5);
  for (let y = 6; y < 11; y++) for (let x = 2; x < 14; x++) put(s, x, y, shade(WOOD, y === 6 ? 0.9 : 0.6));
  outline(s, OUTLINE, 220);
  return s;
}

export function windmill(frame: number, snow = false): Sprite {
  const s = cabin("building.hut", 1, snow);
  const out = sprite(T, 30, 0, 29);
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < T; x++) {
      const o = (y * T + x) * 4;
      if (s.data[o + 3]) put(out, x, y + 30 - s.h, [s.data[o]!, s.data[o + 1]!, s.data[o + 2]!], s.data[o + 3]);
    }
  const a0 = frame * (Math.PI / 4);
  for (let k = 0; k < 4; k++) {
    const a = a0 + (k * Math.PI) / 2;
    for (let d = 1; d < 9; d++) put(out, 8 + Math.cos(a) * d, 9 + Math.sin(a) * d, shade(CANVAS, 0.8));
  }
  return out;
}

export function kiln(): Sprite {
  const s = sprite(T, 14, 0, 13);
  blob(8, 8, 7, 6, (x, y, nx, ny) => put(s, x, y, shade(STONE, lit(nx, ny))));
  for (let y = 9; y < 14; y++) for (let x = 6; x < 10; x++) put(s, x, y, y > 10 ? FIRE[1]! : DARK);
  outline(s, OUTLINE, 200);
  return s;
}

const GREEN = [hex("#2f5e26"), hex("#4b8432"), hex("#72aa48")];
const GOLD = [hex("#8a6e24"), hex("#c49a36"), hex("#e8c45a")];

/** One crop plant (fields draw a grid of them); `stage` 0 sprout … 2 grown, 3 ripe. */
export function crop(crop_id: string, stage: number): Sprite {
  const s = sprite(5, 6, 2, 5);
  const grain = crop_id === "crop.wheat" || crop_id === "crop.barley";
  const h = 2 + stage;
  for (let y = 6 - h; y < 6; y++) {
    if (grain) {
      put(s, 1, y, shade(stage === 3 ? GOLD : GREEN, 0.4 + (6 - y) * 0.05));
      put(s, 3, y, shade(stage === 3 ? GOLD : GREEN, 0.7));
    } else {
      put(s, 2, y, shade(GREEN, 0.5));
      if (y > 6 - h) put(s, y % 2 ? 1 : 3, y, shade(GREEN, 0.8));
    }
  }
  if (stage === 3 && !grain) {
    const c = crop_id === "crop.turnip" ? hex("#c98ad8") : crop_id === "crop.beans" ? hex("#a8c050") : hex("#9ad07a");
    put(s, 2, 5, c);
    put(s, 1, 5, c);
  }
  return s;
}
