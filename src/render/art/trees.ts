// Plants: pines, round-crowned trees (green, yellow, autumn orange), berry bushes, seaweed, flowers.
// Each call with the same seed gives the same sprite; the renderer keeps a few variants per kind.
import { blob, hash2, lit, outline, put, rng, shade, sprite, type RGB, type Sprite } from "./pixels";
import { SNOW } from "./winter";
import {
  BERRY,
  FLOWERS,
  LEAF_GREEN,
  LEAF_ORANGE,
  LEAF_YELLOW,
  OUTLINE,
  PINE,
  TRUNK,
} from "./ramps";

function trunk(s: Sprite, x: number, top: number, bottom: number, w = 2): void {
  for (let y = top; y <= bottom; y++)
    for (let k = 0; k < w; k++) put(s, x + k, y, shade(TRUNK, k === 0 ? 0.9 : 0.3));
}

/** A tiered conifer, 18 wide: drooping tiers, lit on the left; tall ones poke over their neighbours. */
export function pine(seed: number, snow = false): Sprite {
  const r = rng(seed);
  const W = 18;
  const cx = W / 2;
  const h = 30 + Math.floor(r() * 9);
  const s = sprite(W, h, cx, h - 1);
  trunk(s, cx - 1, h - 6, h - 1);
  const tiers = 4 + Math.floor(r() * 2);
  const bottom = h - 6;
  for (let t = 0; t < tiers; t++) {
    const y0 = 1 + Math.floor(((bottom - 1) * t) / (tiers + 0.8));
    const y1 = 1 + Math.floor(((bottom - 1) * (t + 1.8)) / (tiers + 0.8));
    const half = 2.5 + (6 * (t + 1)) / tiers;
    for (let y = y0; y <= y1; y++) {
      const f = (y - y0) / Math.max(1, y1 - y0);
      const w = half * (0.2 + 0.8 * f);
      for (let x = Math.ceil(cx - w); x < cx + w; x++) {
        const nx = (x + 0.5 - cx) / Math.max(1, w);
        // Ragged lower rim: branch tips hang a pixel lower here and there.
        if (f > 0.9 && r() < 0.3) continue;
        const t2 = lit(nx, f * 1.6 - 0.6) + r() * 0.22 - (f > 0.82 ? 0.28 : 0);
        // Snow rests on the upper face of each tier (hash, not r(), so the shape matches summer's).
        const white = snow && f < 0.45 && hash2(x, y, seed + 7) < 0.95 - f * 1.6 - (nx > 0.3 ? 0.35 : 0);
        put(s, x, y, white ? shade(SNOW, t2 + 0.35) : shade(PINE, t2));
      }
    }
  }
  outline(s, OUTLINE, 200);
  return s;
}

const CROWNS = [LEAF_GREEN, LEAF_GREEN, LEAF_YELLOW, LEAF_ORANGE];

/** A round-crowned tree: a few overlapping leaf clumps, lit from the top left. */
export function leafy(seed: number, colour = -1): Sprite {
  const r = rng(seed);
  const leaves = CROWNS[colour >= 0 ? colour : Math.floor(r() * CROWNS.length)] as RGB[];
  const w = 22;
  const h = 25 + Math.floor(r() * 5);
  const s = sprite(w, h, 11, h - 1);
  trunk(s, 10, h - 8, h - 1);
  const clumps = 5 + Math.floor(r() * 3);
  const cy = (h - 8) / 2 + 1;
  for (let k = 0; k < clumps; k++) {
    const a = (k / clumps) * Math.PI * 2 + r();
    const d = k === 0 ? 0 : 3 + r() * 2.5;
    const bx = 11 + Math.cos(a) * d;
    const by = cy + Math.sin(a) * d * 0.7;
    const rad = 4 + r() * 2.6;
    blob(bx, by, rad, rad * 0.9, (x, y, nx, ny) => {
      put(s, x, y, shade(leaves, lit(nx, ny) + (r() - 0.5) * 0.25));
    });
  }
  outline(s, OUTLINE, 200);
  return s;
}

/** A berry bush; `berries` 0..5 red clusters (fewer as it is picked). */
export function bush(seed: number, berries: number): Sprite {
  const r = rng(seed);
  const s = sprite(14, 11, 7, 10);
  blob(7, 6, 6.5, 4.6, (x, y, nx, ny) => put(s, x, y, shade(LEAF_GREEN, lit(nx, ny) + (r() - 0.5) * 0.3)));
  for (let k = 0; k < berries; k++) {
    const x = 2 + Math.floor(r() * 10);
    const y = 3 + Math.floor(r() * 5);
    put(s, x, y, BERRY[1]!);
    put(s, x + 1, y, BERRY[2]!);
    put(s, x, y + 1, BERRY[0]!);
  }
  outline(s, OUTLINE, 190);
  return s;
}

/** Seaweed swaying in shallow water (semi-transparent so the water shows through). */
export function seaweed(seed: number): Sprite {
  const r = rng(seed);
  const s = sprite(14, 12, 7, 10);
  for (let k = 0; k < 5; k++) {
    let x = 2 + r() * 10;
    const len = 5 + Math.floor(r() * 6);
    for (let i = 0; i < len; i++) {
      x += Math.sin(i * 0.9 + k) * 0.6;
      put(s, x, 11 - i, shade(LEAF_GREEN, 0.2 + (i / len) * 0.6), 210);
    }
  }
  return s;
}

/** A clump of wild flowers (the herb meadow). */
export function flowers(seed: number): Sprite {
  const r = rng(seed);
  const s = sprite(14, 8, 7, 7);
  for (let k = 0; k < 7; k++) {
    const x = 1 + Math.floor(r() * 12);
    const y = 2 + Math.floor(r() * 5);
    put(s, x, y + 1, shade(LEAF_GREEN, 0.5));
    put(s, x, y, FLOWERS[Math.floor(r() * FLOWERS.length)]!);
  }
  return s;
}

/** A felled tree's stump. */
export function stump(): Sprite {
  const s = sprite(8, 5, 4, 4);
  blob(4, 2.5, 3.2, 2, (x, y, nx, ny) => put(s, x, y, shade(TRUNK, lit(nx, ny) + 0.2)));
  outline(s, OUTLINE, 180);
  return s;
}
