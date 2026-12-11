// Coast features placed at landing (codex): shipwreck pieces on the beach, fish schools in the shallows.
import { CONFIG, TERRAIN, def } from "./content";
import { idx } from "./queries";
import { next_int } from "./rng";
import type { GameState } from "./types";

const WRECK = "terrain.wreck";
const FISH = "terrain.fish";

function set_tile(s: GameState, i: number, terrain: string): void {
  s.tiles.terrain[i] = terrain;
  s.tiles.resource[i] = def(TERRAIN, terrain).amount ?? 0;
}

const dist = (s: GameState, i: number, cx: number, cy: number): number =>
  Math.hypot((i % s.world.width) - cx, Math.floor(i / s.world.width) - cy);

/** Shipwreck pieces on the sand nearest the camp; they never come back once salvaged. */
export function place_wreck(s: GameState, cx: number, cy: number): void {
  const [lo = 4, hi = 8] = CONFIG.wreck.pieces;
  const sand: number[] = [];
  s.tiles.terrain.forEach(
    (t, i) => t === "terrain.sand" && s.tiles.building[i] === null && sand.push(i),
  );
  sand.sort((a, b) => dist(s, a, cx, cy) - dist(s, b, cx, cy) || a - b);
  for (const i of sand.slice(0, next_int(s.world, lo, hi))) set_tile(s, i, WRECK);
}

function touches_sand(s: GameState, i: number): boolean {
  const w = s.world.width;
  const x = i % w;
  const y = Math.floor(i / w);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= s.world.height) continue;
      const t = s.tiles.terrain[idx(s, nx, ny)];
      if (t === "terrain.sand" || t === WRECK) return true;
    }
  return false;
}

/** Fish schools in the shallows next to the beach: the nearest one to camp, the rest anywhere. */
export function place_fish(s: GameState, cx: number, cy: number): void {
  const [lo = 4, hi = 8] = CONFIG.fish.schools;
  const spots: number[] = [];
  s.tiles.terrain.forEach((t, i) => t === "terrain.water" && touches_sand(s, i) && spots.push(i));
  if (!spots.length) return;
  spots.sort((a, b) => dist(s, a, cx, cy) - dist(s, b, cx, cy) || a - b);
  const n = Math.min(spots.length, next_int(s.world, lo, hi));
  set_tile(s, spots.shift() as number, FISH);
  for (let k = 1; k < n && spots.length; k++)
    set_tile(s, spots.splice(next_int(s.world, 0, spots.length - 1), 1)[0] as number, FISH);
}
