// World generation step 1 (codex "Độ cao"): elevation from a west→east profile plus mountain ranges.
// Sea in the west, a beach, a wide coastal plain, hills, then mountain ranges in the east. Mountains only
// grow along ridges, fall off through hills to the plain, and small clusters are removed.
// Tile-sized numbers in worldgen.json are for the reference map; `map_scale` stretches them to the real one.
import codex from "../../codex/data/codex.json";
import worldgen from "../../data/worldgen.json";
import { entity } from "./codex";
import { next_float, next_int } from "./rng";
import type { World } from "./types";

export const WG = worldgen;
/** Codex elevation bands, e.g. peak = [0.85, 1]. */
export const BANDS = codex.meta.elevation_bands as unknown as Record<string, [number, number]>;
const band = (name: string): [number, number] => BANDS[name] ?? [0, 0];
export const SEA_LEVEL = band("coast")[0];
export const DEEP_BELOW = band("sea_shallow")[0];
export const PEAK = band("peak")[0];

/** Name of the codex band an elevation falls in. */
export function band_of(e: number): string {
  for (const [name, [lo, hi]] of Object.entries(BANDS)) if (e >= lo && e < hi) return name;
  return e >= 1 ? "peak" : "sea_deep";
}

/**
 * How much bigger than the reference map (linear): lengths and counts of map features scale with it,
 * so a big map gets longer ranges and more rivers instead of the same few features spread thin.
 */
export function map_scale(w: number, h: number): number {
  const [rw = 64, rh = 40] = WG.reference_map;
  return Math.max(1, Math.sqrt((w * h) / (rw * rh)));
}

/** Base height at a fraction of the way from the west edge (sea) to the east edge (worldgen profile). */
function profile(xf: number): number {
  const P = WG.base.profile as [number, number][];
  for (let k = 1; k < P.length; k++) {
    const [x0, e0] = P[k - 1] as [number, number];
    const [x1, e1] = P[k] as [number, number];
    if (xf <= x1) return e0 + ((e1 - e0) * (xf - x0)) / (x1 - x0 || 1);
  }
  return P[P.length - 1]?.[1] ?? 0.5;
}

/** Working map shared by the generation steps; copied into GameState.tiles at the end. */
export interface Grid {
  w: number;
  h: number;
  elev: number[];
  terrain: string[];
  moist: number[];
  slope: number[];
  /** Downhill neighbour toward the sea (priority flood), -1 for sea tiles. */
  flow: number[];
  lake: boolean[];
  springs: number[];
  ranges: number;
  /** Tiles from the sea (land only, 0 for water); filled after the water step. */
  depth: number[];
}

export function neighbours(g: Grid, i: number, diag = true): number[] {
  const x = i % g.w;
  const y = (i - x) / g.w;
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || (!diag && dx && dy)) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < g.w && ny < g.h) out.push(ny * g.w + nx);
    }
  return out;
}

/** Smooth value noise in [0,1): random lattice, bilinear interpolation. */
export function value_noise(world: World, w: number, h: number, cell: number): number[] {
  const gw = Math.ceil(w / cell) + 2;
  const gh = Math.ceil(h / cell) + 2;
  const grid = Array.from({ length: gw * gh }, () => next_float(world));
  const out: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx = x / cell;
      const gy = y / cell;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const g = (ix: number, iy: number) => grid[iy * gw + ix] ?? 0;
      const top = g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx;
      const bot = g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx;
      out.push(top * (1 - fy) + bot * fy);
    }
  return out;
}

const between = (world: World, [lo, hi]: number[]): number =>
  (lo ?? 0) + next_float(world) * ((hi ?? 0) - (lo ?? 0));

/** Distance from (x, y) to the segment a→b. */
function seg_dist(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(x - ax - t * vx, y - ay - t * vy);
}

function add_ridges(world: World, g: Grid): void {
  const [lo = 1, hi = 3] = entity("terrain:mountain")?.spawn?.[0]?.per_map ?? [];
  const k = map_scale(g.w, g.h);
  // Codex counts ranges per (reference-sized) map. A bigger map gets more of them, but they also get
  // longer (× k), so the count grows only with √k to keep mountains to a band in the east.
  const more = Math.sqrt(k);
  g.ranges = next_int(world, Math.round(lo * more), Math.round(hi * more));
  for (let r = 0; r < g.ranges; r++) {
    const ax = between(world, [WG.ridge.east_from * g.w, g.w - 3]);
    const ay = between(world, [2, g.h - 3]);
    const angle = Math.PI / 2 + (next_float(world) - 0.5) * 1.2; // ranges run roughly along the coast
    const len = between(world, WG.ridge.length) * k;
    const bx = ax + Math.cos(angle) * len;
    const by = ay + Math.sin(angle) * len;
    const width = between(world, WG.ridge.width) * Math.sqrt(k);
    const amp = between(world, WG.ridge.amp);
    // Only the ridge's bounding box can be within `width` of it.
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - width));
    const x1 = Math.min(g.w - 1, Math.ceil(Math.max(ax, bx) + width));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - width));
    const y1 = Math.min(g.h - 1, Math.ceil(Math.max(ay, by) + width));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const d = seg_dist(x, y, ax, ay, bx, by);
        const i = y * g.w + x;
        if (d < width) g.elev[i] = (g.elev[i] ?? 0) + amp * (1 - d / width) ** 1.2;
      }
  }
}

function smooth(g: Grid): void {
  for (let p = 0; p < WG.smooth_passes; p++) {
    const next = g.elev.map((e, i) => {
      const ns = neighbours(g, i);
      return (e * 2 + ns.reduce((a, n) => a + (g.elev[n] ?? 0), 0)) / (2 + ns.length);
    });
    g.elev = next;
  }
}

/** Connected groups of tiles matching `ok` (8-neighbour). */
export function clusters(g: Grid, ok: (i: number) => boolean): number[][] {
  const seen = new Uint8Array(g.elev.length);
  const out: number[][] = [];
  for (let i = 0; i < g.elev.length; i++) {
    if (seen[i] || !ok(i)) continue;
    const group = [i];
    seen[i] = 1;
    for (let k = 0; k < group.length; k++)
      for (const n of neighbours(g, group[k] as number))
        if (!seen[n] && ok(n)) {
          seen[n] = 1;
          group.push(n);
        }
    out.push(group);
  }
  return out;
}

/** Codex: no mountain cluster smaller than the range minimum; those sink to just below the peak band. */
function drop_small_mountains(g: Grid): void {
  const min = entity("terrain:mountain")?.spawn?.[0]?.group?.[0] ?? 40;
  for (const c of clusters(g, (i) => (g.elev[i] ?? 0) >= PEAK))
    if (c.length < min) for (const i of c) g.elev[i] = PEAK - 0.01;
}

export function gen_elevation(world: World, w: number, h: number): Grid {
  const n = w * h;
  const k = map_scale(w, h);
  const B = WG.base;
  const wobble = value_noise(world, 1, h, B.wobble_cell * k);
  const noise = value_noise(world, w, h, B.noise_cell * k);
  const detail = value_noise(world, w, h, B.detail_cell);
  const g: Grid = {
    w,
    h,
    elev: new Array<number>(n).fill(0),
    terrain: new Array<string>(n).fill("terrain.grass"),
    moist: new Array<number>(n).fill(0),
    slope: new Array<number>(n).fill(0),
    flow: new Array<number>(n).fill(-1),
    lake: new Array<boolean>(n).fill(false),
    springs: [],
    ranges: 0,
    depth: [],
  };
  for (let i = 0; i < n; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    g.elev[i] =
      profile(x / (w - 1)) +
      ((wobble[y] ?? 0.5) - 0.5) * 2 * B.coast_wobble +
      ((noise[i] ?? 0.5) - 0.5) * 2 * B.noise +
      ((detail[i] ?? 0.5) - 0.5) * 2 * B.detail;
  }
  add_ridges(world, g);
  smooth(g);
  drop_small_mountains(g);
  for (let i = 0; i < n; i++)
    g.slope[i] = Math.min(
      1,
      Math.max(...neighbours(g, i).map((m) => Math.abs((g.elev[m] ?? 0) - (g.elev[i] ?? 0)))) /
        WG.slope_scale,
    );
  return g;
}
