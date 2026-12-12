// Unit tests run on the worldgen reference map (64×40): every world-gen rule scales with the map,
// so the small map exercises the same code in a fraction of the time. Big-map tests opt out with
// `use_map_size` (tests/big_map.test.ts).
import { CONFIG } from "../src/sim/content";
import worldgen from "../data/worldgen.json";

const GAME_SIZE = { width: CONFIG.map.width, height: CONFIG.map.height };

export function use_map_size(width: number, height: number): void {
  CONFIG.map.width = width;
  CONFIG.map.height = height;
}

export const game_map_size = (): { width: number; height: number } => GAME_SIZE;

const [w = 64, h = 40] = worldgen.reference_map;
use_map_size(w, h);
