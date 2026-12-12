// Small things on the ground: boulders, ore, driftwood, wreck debris, game animals, crabs, fish,
// cave mouths. All small enough to sit inside one 16-px tile.
import { blob, hex, lit, outline, put, rng, shade, sprite, type RGB, type Sprite } from "./pixels";
import { CANVAS, CLIFF, ORE, OUTLINE, SEA_DEEP, STONE, WOOD } from "./ramps";

const MOSS = [hex("#3f5e26"), hex("#5a7d30")];

/** An irregular boulder: lumpy outline, lit top, dark underside, a crack, moss or ore veins. */
export function boulder(seed: number, ore = false): Sprite {
  const r = rng(seed);
  const s = sprite(14, 11, 7, 10);
  const lumps = [r(), r(), r(), r(), r(), r()];
  const rx = 5 + r() * 1.5;
  for (let y = 0; y < 11; y++)
    for (let x = 0; x < 14; x++) {
      const nx = (x + 0.5 - 7) / rx;
      const ny = (y + 0.5 - 6.5) / 4.6;
      const a = Math.atan2(ny, nx);
      const k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * 6) % 6;
      const rad = 0.82 + (lumps[k] ?? 0) * 0.25;
      if (nx * nx + ny * ny > rad * rad || y > 9) continue;
      let t = lit(nx, ny) + 0.05 + (r() - 0.5) * 0.12;
      if (y >= 8) t -= 0.25;
      put(s, x, y, shade(STONE, t));
    }
  const cx = 4 + Math.floor(r() * 6);
  for (let k = 0; k < 3; k++) put(s, cx + (k % 2), 4 + k, STONE[0]!);
  for (let k = 0; k < 6; k++) {
    const x = 2 + Math.floor(r() * 10);
    const y = 2 + Math.floor(r() * (ore ? 6 : 2));
    if (!s.data[(y * 14 + x) * 4 + 3]) continue;
    put(s, x, y, ore ? ORE[1 + Math.floor(r() * 2)]! : MOSS[Math.floor(r() * 2)]!);
  }
  outline(s, OUTLINE, 200);
  return s;
}

export function driftwood(seed: number): Sprite {
  const r = rng(seed);
  const s = sprite(15, 7, 7, 6);
  const tilt = (r() - 0.5) * 0.4;
  for (let x = 1; x < 14; x++) {
    const y = 3 + Math.round((x - 7) * tilt);
    put(s, x, y, shade(WOOD, 0.75));
    put(s, x, y + 1, shade(WOOD, 0.35));
  }
  put(s, 2, 2 + Math.round(-5 * tilt), shade(WOOD, 0.6));
  outline(s, OUTLINE, 180);
  return s;
}

/** Wreck debris: broken planks, a barrel, a scrap of sail. */
export function debris(seed: number): Sprite {
  const r = rng(seed);
  const s = sprite(15, 11, 7, 10);
  for (let k = 0; k < 3; k++) {
    const y = 4 + k * 2 + Math.floor(r() * 2);
    const x0 = Math.floor(r() * 4);
    for (let x = x0; x < x0 + 8 + Math.floor(r() * 4); x++) put(s, x, y, shade(WOOD, 0.3 + r() * 0.5));
  }
  blob(11, 6, 2.6, 3.4, (x, y, nx, ny) => put(s, x, y, shade(WOOD, lit(nx, ny) + (y % 3 === 0 ? -0.3 : 0))));
  for (let y = 1; y < 4; y++) for (let x = 2; x < 6; x++) put(s, x + (y % 2), y, shade(CANVAS, 0.7));
  outline(s, OUTLINE, 200);
  return s;
}

const BROWN = [hex("#5a3a22"), hex("#7e5530"), hex("#a5743f")];

/** A deer, standing side on. */
export function deer(seed: number): Sprite {
  const r = rng(seed);
  const s = sprite(13, 12, 6, 11);
  blob(6, 6.5, 4.5, 2.4, (x, y, nx, ny) => put(s, x, y, shade(BROWN, lit(nx, ny) + 0.1)));
  for (const lx of [3, 4, 8, 9]) for (let y = 8; y < 12; y++) put(s, lx, y, BROWN[0]!);
  blob(10.5, 3.5, 1.6, 1.6, (x, y) => put(s, x, y, BROWN[1]!));
  if (r() < 0.6) for (const [x, y] of [[10, 0], [11, 1], [12, 0], [9, 1]] as const) put(s, x, y, BROWN[0]!);
  put(s, 2, 5, hex("#e8dcc0"));
  outline(s, OUTLINE, 200);
  return s;
}

function critter(c: readonly RGB[], w: number, h: number, ears: boolean): Sprite {
  const s = sprite(w, h, Math.floor(w / 2), h - 1);
  blob(w / 2, h - 2.5, w / 2 - 1, h / 2 - 1, (x, y, nx, ny) => put(s, x, y, shade(c, lit(nx, ny) + 0.15)));
  if (ears) {
    put(s, w - 3, 0, c[1]!);
    put(s, w - 2, 1, c[1]!);
  }
  outline(s, OUTLINE, 200);
  return s;
}

export const rabbit = (): Sprite =>
  critter([hex("#8a7a62"), hex("#b8a888"), hex("#ddd0b4")], 7, 6, true);
export const fowl = (): Sprite => critter([hex("#6e5226"), hex("#9a7434"), hex("#c49a4a")], 7, 7, false);

export function crab(): Sprite {
  const s = sprite(9, 6, 4, 5);
  const red = [hex("#7a2416"), hex("#b8401f"), hex("#e2683a")];
  blob(4.5, 3.5, 3, 2, (x, y, nx, ny) => put(s, x, y, shade(red, lit(nx, ny) + 0.2)));
  for (const [x, y] of [[0, 1], [8, 1], [1, 5], [7, 5], [2, 5], [6, 5]] as const) put(s, x, y, red[0]!);
  outline(s, OUTLINE, 180);
  return s;
}

/** A dark fish shape seen through shallow water. */
export function fish(): Sprite {
  const s = sprite(8, 4, 4, 3);
  blob(3.5, 2, 3, 1.3, (x, y) => put(s, x, y, SEA_DEEP[0]!, 170));
  put(s, 7, 1, SEA_DEEP[0]!, 170);
  put(s, 7, 3, SEA_DEEP[0]!, 170);
  return s;
}

/** A cave mouth in the rock. */
export function cave(): Sprite {
  const s = sprite(14, 10, 7, 9);
  blob(7, 6, 6, 4.5, (x, y, nx, ny) => put(s, x, y, shade(CLIFF, lit(nx, ny) + 0.3)));
  blob(7, 7.5, 3.5, 2.8, (x, y) => put(s, x, y, hex("#0c0b10")));
  outline(s, OUTLINE, 200);
  return s;
}
