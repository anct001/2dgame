// Winter looks: snow settling on whatever faces the sky, bare deciduous trees, and the snow and ice
// colours the ground painter uses. Pure sprite work like the other generators.
import { hash2, noise2, put, ramp, rng, shade, sprite, type RGB, type Sprite } from "./pixels";
import { outline } from "./pixels";
import { OUTLINE, TRUNK } from "./ramps";

export const SNOW = ramp("#8d9fbb", "#a9bad0", "#c6d3e2", "#dfe7f0", "#f1f5f9", "#ffffff");
export const ICE = ramp("#7fa9c4", "#97bdd4", "#b2d2e4", "#cfe5f0");

const is_outline = (s: Sprite, i: number): boolean =>
  s.data[i] === OUTLINE[0] && s.data[i + 1] === OUTLINE[1] && s.data[i + 2] === OUTLINE[2];

/**
 * Snow on every surface open to the sky: a pixel whose neighbour above is empty (or just the outline
 * with empty above it) turns white, `depth` pixels deep, lit from the left.
 */
export function snow_cover(s: Sprite, depth: number): Sprite {
  const open_above = (x: number, y: number): boolean => {
    if (y < 1) return true;
    const i = ((y - 1) * s.w + x) * 4;
    if (!s.data[i + 3]) return true;
    return is_outline(s, i) && (y < 2 || !s.data[((y - 2) * s.w + x) * 4 + 3]);
  };
  const tops: number[] = [];
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const i = (y * s.w + x) * 4;
      if (s.data[i + 3] && !is_outline(s, i) && open_above(x, y)) tops.push(x, y);
    }
  for (let k = 0; k < tops.length; k += 2) {
    const x = tops[k] ?? 0;
    const y0 = tops[k + 1] ?? 0;
    for (let y = y0; y < y0 + depth && y < s.h; y++) {
      const i = (y * s.w + x) * 4;
      if (!s.data[i + 3] || is_outline(s, i)) break;
      put(s, x, y, shade(SNOW, 0.85 - (x / s.w) * 0.35 - (y - y0) * 0.15));
    }
  }
  return s;
}

function branch(s: Sprite, x: number, y: number, a: number, len: number, w: number, r: () => number): void {
  for (let k = 0; k < len; k++) {
    x += Math.cos(a);
    y += Math.sin(a);
    put(s, x, y, shade(TRUNK, 0.6 - k * 0.04));
    if (w > 1) put(s, x + 1, y, shade(TRUNK, 0.2));
  }
  if (len < 4) return;
  branch(s, x, y, a - 0.5 - r() * 0.3, Math.floor(len * 0.6), 1, r);
  branch(s, x, y, a + 0.4 + r() * 0.3, Math.floor(len * 0.55), 1, r);
}

/** A leafless broadleaf tree with snow along its branches (same footprint as `leafy`). */
export function bare(seed: number): Sprite {
  const r = rng(seed + 501);
  const h = 25 + Math.floor(r() * 5);
  const s = sprite(22, h, 11, h - 1);
  const top = Math.floor(h * 0.45);
  for (let y = top; y < h; y++) {
    put(s, 10, y, shade(TRUNK, 0.8));
    put(s, 11, y, shade(TRUNK, 0.25));
  }
  const n = 4 + Math.floor(r() * 2);
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 2.2 + (r() - 0.5) * 0.3;
    branch(s, 10.5, top + k * 1.5, a, 6 + Math.floor(r() * 4), 2, r);
  }
  outline(s, OUTLINE, 170);
  return snow_cover(s, 1);
}

/** Snow for a ground pixel, or null where the ground still shows (grass poking through, thin cover). */
export function snow_px(gx: number, gy: number, level: number, dark_blade: boolean): RGB | null {
  // `level` 0..1: thin patches first, then a full blanket; grass blades show through thin snow.
  const cover = level >= 1 ? 1.2 : level * 1.1;
  const n = noise2(gx, gy, 9, 51) * 0.85 + hash2(gx, gy, 52) * 0.15;
  if (n > cover || (dark_blade && level < 1 && hash2(gx, gy, 53) < 0.7)) return null;
  // Soft drifts with blue hollows between them.
  const drift = noise2(gx, gy, 14, 54) * 0.45 + noise2(gx, gy, 5, 56) * 0.2 + hash2(gx, gy, 55) * 0.08;
  return shade(SNOW, 0.32 + drift + (dark_blade ? -0.2 : 0));
}
