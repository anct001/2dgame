// World generation pipeline from the codex "Quy trình sinh thế giới": elevation → sea/lakes/rivers →
// moisture/terrain → caves, minerals, plants → landing, then the codex checks. A map that fails a check
// is generated again (same RNG stream, so a seed always gives the same map); the best attempt is kept.
import { WG, gen_elevation, type Grid } from "./world_height";
import { dist_to, gen_land } from "./world_land";
import { gen_spawn } from "./world_spawn";
import { SEA, gen_water } from "./world_water";
import { check_world, find_landing } from "./world_checks";
import type { World } from "./types";

export interface MapResult {
  grid: Grid;
  camp: [number, number];
  problems: string[];
  attempts: number;
}

export function gen_map(world: World, w: number, h: number): MapResult {
  let best: MapResult | null = null;
  for (let a = 1; a <= WG.max_attempts; a++) {
    const grid = gen_elevation(world, w, h);
    gen_water(world, grid);
    gen_land(world, grid);
    grid.depth = dist_to(grid, (i) => SEA.has(grid.terrain[i] ?? ""));
    gen_spawn(world, grid);
    const camp = find_landing(grid);
    const problems = check_world(grid, camp);
    if (!best || problems.length < best.problems.length)
      best = { grid, camp, problems, attempts: a };
    if (!problems.length) break;
  }
  return best as MapResult;
}
