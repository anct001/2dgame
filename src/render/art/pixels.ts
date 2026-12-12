// Pixel-art building blocks. A sprite is a plain RGBA buffer (no DOM), so every generator runs
// headless in tests; the renderer turns it into a canvas once. Randomness here is render-only and
// keyed by position or a fixed seed, so the picture never touches the simulation's RNG.

export type RGB = readonly [number, number, number];

export interface Sprite {
  w: number;
  h: number;
  data: Uint8ClampedArray;
  /** Anchor in sprite pixels: the point that sits on the tile's bottom centre. */
  ax: number;
  ay: number;
}

export function sprite(w: number, h: number, ax = Math.floor(w / 2), ay = h - 1): Sprite {
  return { w, h, data: new Uint8ClampedArray(w * h * 4), ax, ay };
}

export function put(s: Sprite, x: number, y: number, c: RGB, a = 255): void {
  if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
  const o = (Math.floor(y) * s.w + Math.floor(x)) * 4;
  s.data[o] = c[0];
  s.data[o + 1] = c[1];
  s.data[o + 2] = c[2];
  s.data[o + 3] = a;
}

export const alpha_at = (s: Sprite, x: number, y: number): number =>
  x < 0 || y < 0 || x >= s.w || y >= s.h ? 0 : (s.data[(y * s.w + x) * 4 + 3] ?? 0);

export function hex(h: string): RGB {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Colour ramp, darkest first. */
export const ramp = (...hexes: string[]): RGB[] => hexes.map(hex);

/** Pick from a ramp by t in [0, 1] (clamped). */
export function shade(r: readonly RGB[], t: number): RGB {
  const i = Math.max(0, Math.min(r.length - 1, Math.floor(t * r.length)));
  return r[i] as RGB;
}

export const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Integer hash of a 2D point to [0, 1). */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + seed * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1) with cells of `cell` pixels. */
export function noise2(x: number, y: number, cell: number, seed = 0): number {
  const fx = x / cell;
  const fy = y / cell;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a + (a - b + d - c) * sx) * sy;
}

/** Small seeded generator (mulberry32) for building one sprite variant. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A dark outline around the opaque pixels (pixel-art readability against busy ground). */
export function outline(s: Sprite, c: RGB, a = 255): void {
  const edge: number[] = [];
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      if (alpha_at(s, x, y)) continue;
      if (alpha_at(s, x - 1, y) || alpha_at(s, x + 1, y) || alpha_at(s, x, y - 1) || alpha_at(s, x, y + 1))
        edge.push(x, y);
    }
  for (let k = 0; k < edge.length; k += 2) put(s, edge[k] ?? 0, edge[k + 1] ?? 0, c, a);
}

/** Mirror left-right (villagers facing the other way). */
export function flipped(s: Sprite): Sprite {
  const out = sprite(s.w, s.h, s.w - 1 - s.ax, s.ay);
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const i = (y * s.w + x) * 4;
      const o = (y * s.w + (s.w - 1 - x)) * 4;
      for (let k = 0; k < 4; k++) out.data[o + k] = s.data[i + k] ?? 0;
    }
  return out;
}

/** Fill an ellipse (centre cx, cy; radii rx, ry) through `paint(x, y, nx, ny)`, n = offset in -1..1. */
export function blob(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  paint: (x: number, y: number, nx: number, ny: number) => void,
): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) paint(x, y, nx, ny);
    }
}

/** Light comes from the top left: how lit a surface facing (nx, ny) is, 0..1. */
export const lit = (nx: number, ny: number): number =>
  Math.max(0, Math.min(1, 0.55 - nx * 0.35 - ny * 0.45));

/** The sprite on a soft pixel shadow (2 px taller), so it sits on the ground instead of floating. */
export function with_shadow(s: Sprite, alpha: number): Sprite {
  const out = sprite(s.w, s.h + 2, s.ax, s.ay);
  blob(s.w / 2, s.ay + 0.5, Math.max(2, s.w * 0.42), 2.6, (x, y) => put(out, x, y, [0, 0, 0], alpha));
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const i = (y * s.w + x) * 4;
      if (s.data[i + 3]) put(out, x, y, [s.data[i]!, s.data[i + 1]!, s.data[i + 2]!], s.data[i + 3]);
    }
  return out;
}
