// Coast features placed at landing (codex): shipwreck pieces on the beach, fish schools in the shallows.
import { CONFIG, TERRAIN, def } from "./content";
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

/** Codex fish habitat: shallow sea and shallow fresh water. The nearest school to camp, the rest anywhere. */
const FISH_ON = new Set(["terrain.sea_shallow", "terrain.fresh_shallow"]);

export function place_fish(s: GameState, cx: number, cy: number): void {
  const [lo = 4, hi = 8] = CONFIG.fish.schools;
  const spots: number[] = [];
  s.tiles.terrain.forEach((t, i) => FISH_ON.has(t) && s.tiles.zone[i] !== undefined && spots.push(i));
  if (!spots.length) return;
  spots.sort((a, b) => dist(s, a, cx, cy) - dist(s, b, cx, cy) || a - b);
  const n = Math.min(spots.length, next_int(s.world, lo, hi));
  set_tile(s, spots.shift() as number, FISH);
  for (let k = 1; k < n && spots.length; k++)
    set_tile(s, spots.splice(next_int(s.world, 0, spots.length - 1), 1)[0] as number, FISH);
}
