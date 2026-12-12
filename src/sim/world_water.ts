// World generation step 2 (codex "Biển và hồ", "Sông"): sea below sea level, lakes in closed hollows,
// rivers from springs on high ground following the steepest way down until they reach sea or lake.
import { entity } from "./codex";
import { Heap } from "./heap";
import { next_int } from "./rng";
import {
  BANDS,
  DEEP_BELOW,
  PEAK,
  SEA_LEVEL,
  WG,
  band_of,
  map_scale,
  neighbours,
  type Grid,
} from "./world_height";
import type { World } from "./types";

export const SEA = new Set(["terrain.sea_deep", "terrain.sea_shallow"]);
export const FRESH = new Set(["terrain.fresh_shallow", "terrain.fresh_deep", "terrain.spring"]);

/** Sea = below sea level and connected to the map edge; everything else drains toward it. */
function flood_sea(g: Grid): number[] {
  const sea: number[] = [];
  const seen = new Uint8Array(g.elev.length);
  for (let i = 0; i < g.elev.length; i++) {
    const x = i % g.w;
    const y = (i - x) / g.w;
    const edge = x === 0 || y === 0 || x === g.w - 1 || y === g.h - 1;
    if (edge && (g.elev[i] ?? 0) < SEA_LEVEL) {
      seen[i] = 1;
      sea.push(i);
    }
  }
  for (let k = 0; k < sea.length; k++)
    for (const n of neighbours(g, sea[k] as number, false))
      if (!seen[n] && (g.elev[n] ?? 0) < SEA_LEVEL) {
        seen[n] = 1;
        sea.push(n);
      }
  for (const i of sea)
    g.terrain[i] = (g.elev[i] ?? 0) < DEEP_BELOW ? "terrain.sea_deep" : "terrain.sea_shallow";
  return sea;
}

/** Priority flood from the sea: every land tile gets a downhill path out; hollows fill into lakes. */
function drain(g: Grid, sea: number[]): number[] {
  const filled = g.elev.slice();
  const done = new Uint8Array(g.elev.length);
  const heap = new Heap();
  for (const i of sea) {
    done[i] = 1;
    heap.push(filled[i] ?? 0, i);
  }
  while (heap.size) {
    const cur = heap.pop();
    for (const n of neighbours(g, cur, false)) {
      if (done[n]) continue;
      done[n] = 1;
      filled[n] = Math.max(g.elev[n] ?? 0, (filled[cur] ?? 0) + 1e-5);
      g.flow[n] = cur;
      heap.push(filled[n] ?? 0, n);
    }
  }
  return filled;
}

function make_lakes(g: Grid, filled: number[]): void {
  const hollow = (i: number) =>
    !SEA.has(g.terrain[i] ?? "") && (filled[i] ?? 0) - (g.elev[i] ?? 0) > WG.lake.min_depth;
  const seen = new Uint8Array(g.elev.length);
  for (let i = 0; i < g.elev.length; i++) {
    if (seen[i] || !hollow(i)) continue;
    const group = [i];
    seen[i] = 1;
    for (let k = 0; k < group.length; k++)
      for (const n of neighbours(g, group[k] as number, false))
        if (!seen[n] && hollow(n)) {
          seen[n] = 1;
          group.push(n);
        }
    if (group.length < WG.lake.min_tiles) continue;
    // A wide basin (between two ranges) is a valley with a lake at its bottom, not one inland sea.
    const max = WG.lake.max_tiles * map_scale(g.w, g.h);
    if (group.length > max) group.sort((a, b) => (g.elev[a] ?? 0) - (g.elev[b] ?? 0) || a - b);
    for (const t of group.slice(0, max)) {
      g.lake[t] = true;
      const deep = (filled[t] ?? 0) - (g.elev[t] ?? 0) > WG.lake.deep_depth;
      g.terrain[t] = deep ? "terrain.fresh_deep" : "terrain.fresh_shallow";
    }
  }
  // Codex: lakes have a wadeable rim.
  for (let i = 0; i < g.elev.length; i++)
    if (g.terrain[i] === "terrain.fresh_deep" && neighbours(g, i).some((n) => !g.lake[n]))
      g.terrain[i] = "terrain.fresh_shallow";
}

/** Codex spring: high band, within 3 of a mountain (or on a hill top); spaced apart. */
function pick_springs(world: World, g: Grid): void {
  const near =
    entity("feature:spring")?.spawn?.[0]?.near?.find((x) => x.to === "terrain:mountain")?.within ??
    3;
  const [hlo = 0.72] = BANDS.high ?? [];
  const mountain = (i: number) => (g.elev[i] ?? 0) >= PEAK;
  const ring = (i: number, r: number) => {
    const x = i % g.w;
    const y = Math.floor(i / g.w);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < g.w && ny < g.h && mountain(ny * g.w + nx)) return true;
      }
    return false;
  };
  const spots: number[] = [];
  for (let i = 0; i < g.elev.length; i++)
    if (
      band_of(g.elev[i] ?? 0) === "high" &&
      (g.elev[i] ?? 0) >= hlo &&
      !g.lake[i] &&
      ring(i, near)
    )
      spots.push(i);
  const k = map_scale(g.w, g.h);
  const want = next_int(world, Math.round((WG.springs[0] ?? 2) * k), Math.round((WG.springs[1] ?? 4) * k));
  const spacing = WG.spring_spacing * Math.sqrt(k);
  const dist = (a: number, b: number) =>
    Math.hypot((a % g.w) - (b % g.w), Math.floor(a / g.w) - Math.floor(b / g.w));
  while (g.springs.length < want && spots.length) {
    const s = spots.splice(next_int(world, 0, spots.length - 1), 1)[0] as number;
    if (g.springs.every((o) => dist(o, s) >= spacing)) g.springs.push(s);
  }
}

/** Follow the drainage from each spring; stop at the sea, a lake or an earlier river (they merge). */
function carve_rivers(g: Grid): void {
  for (const s of g.springs) {
    g.terrain[s] = "terrain.spring";
    for (let i = g.flow[s] ?? -1; i >= 0; i = g.flow[i] ?? -1) {
      const t = g.terrain[i] ?? "";
      if (SEA.has(t) || g.lake[i] || FRESH.has(t)) break;
      g.terrain[i] = "terrain.fresh_shallow";
    }
  }
}

export function gen_water(world: World, g: Grid): void {
  const sea = flood_sea(g);
  const filled = drain(g, sea);
  make_lakes(g, filled);
  pick_springs(world, g);
  carve_rivers(g);
}
