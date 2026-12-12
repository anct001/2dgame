// World generation steps 3–4 (codex "Độ ẩm", "Loại địa hình"): moisture from water distance and height,
// then the base terrain by elevation band, moisture and position (gentle shore → sand, steep → cliff).
import { entity } from "./codex";
import {
  BANDS,
  PEAK,
  WG,
  band_of,
  map_scale,
  neighbours,
  value_noise,
  type Grid,
} from "./world_height";
import { FRESH, SEA } from "./world_water";
import type { World } from "./types";

/** 8-neighbour step distance to the nearest tile matching `from` (Infinity when there is none). */
export function dist_to(g: Grid, from: (i: number) => boolean): number[] {
  const d = new Array<number>(g.elev.length).fill(Infinity);
  const queue: number[] = [];
  for (let i = 0; i < d.length; i++)
    if (from(i)) {
      d[i] = 0;
      queue.push(i);
    }
  for (let k = 0; k < queue.length; k++) {
    const cur = queue[k] as number;
    for (const n of neighbours(g, cur))
      if ((d[n] ?? 0) === Infinity) {
        d[n] = (d[cur] ?? 0) + 1;
        queue.push(n);
      }
  }
  return d;
}

export const is_water = (g: Grid, i: number): boolean =>
  SEA.has(g.terrain[i] ?? "") || FRESH.has(g.terrain[i] ?? "");

function moisture(world: World, g: Grid): void {
  const M = WG.moisture;
  const fresh = dist_to(g, (i) => FRESH.has(g.terrain[i] ?? ""));
  const sea = dist_to(g, (i) => SEA.has(g.terrain[i] ?? ""));
  const noise = value_noise(world, g.w, g.h, 5);
  // Regional rain: wide wetter and drier stretches, so a big plain is mostly grass with dry patches
  // instead of drying out everywhere beyond a stream's few tiles.
  const rain = value_noise(world, g.w, g.h, M.rain_cell * map_scale(g.w, g.h));
  const low_top = BANDS.low?.[1] ?? 0.55;
  for (let i = 0; i < g.elev.length; i++) {
    const m =
      M.base +
      M.fresh * Math.exp(-(fresh[i] ?? 99) / M.fresh_reach) +
      M.sea * Math.exp(-(sea[i] ?? 99) / M.sea_reach) -
      M.height * Math.max(0, (g.elev[i] ?? 0) - low_top) +
      ((noise[i] ?? 0.5) - 0.5) * 2 * M.noise +
      (rain[i] ?? 0) * M.rain;
    g.moist[i] = Math.max(0, Math.min(1, m));
  }
}

const range = (r: number[] | undefined, lo: number, hi: number): [number, number] => [
  r?.[0] ?? lo,
  r?.[1] ?? hi,
];

/** Base terrain for every land tile; water was set by gen_water. */
function classify(world: World, g: Grid): void {
  const sand = entity("terrain:sand");
  const [sand_lo, sand_hi] = range(sand?.spawn?.[0]?.group, 1, 4);
  const sand_slope = sand?.habitat?.slope?.[1] ?? 0.15;
  const rock = entity("terrain:rock")?.spawn?.[0];
  const [rock_lo, rock_hi] = range(rock?.group, 2, 6);
  const cliff_slope = entity("feature:cliff")?.habitat?.slope?.[0] ?? 0.5;
  const dry = entity("terrain:grass")?.habitat?.moisture?.[0] ?? 0.35;
  const width = value_noise(world, g.w, g.h, 6);
  const to_sea = dist_to(g, (i) => SEA.has(g.terrain[i] ?? ""));
  const to_mtn = dist_to(g, (i) => (g.elev[i] ?? 0) >= PEAK);
  for (let i = 0; i < g.elev.length; i++) {
    if (is_water(g, i)) continue;
    const e = g.elev[i] ?? 0;
    const b = band_of(e);
    const wn = width[i] ?? 0.5;
    const steep = (g.slope[i] ?? 0) >= cliff_slope;
    let t = (g.moist[i] ?? 0) >= dry ? "terrain.grass" : "terrain.soil";
    if (e >= PEAK) t = "terrain.mountain";
    else if ((to_sea[i] ?? 99) <= sand_lo + wn * (sand_hi - sand_lo) && b !== "high")
      t = (g.slope[i] ?? 0) <= sand_slope ? "terrain.sand" : steep ? "terrain.cliff" : t;
    else if (steep && (b === "mid" || b === "high") && (to_mtn[i] ?? 99) <= 2) t = "terrain.cliff";
    else if (
      (b === "mid" || b === "high") &&
      (to_mtn[i] ?? 99) <= rock_lo + wn * (rock_hi - rock_lo)
    )
      t = "terrain.bedrock";
    else if (b === "high") t = "terrain.bedrock";
    g.terrain[i] = t;
  }
}

export function gen_land(world: World, g: Grid): void {
  moisture(world, g);
  classify(world, g);
}
