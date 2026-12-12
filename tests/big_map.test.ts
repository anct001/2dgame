// The game's own map size (the other tests run on the small reference map). Story layout: the
// wreck lands on a beach in the west, a safe coastal plain, then danger and riches grow inland.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CONFIG } from "../src/sim/content";
import { alive } from "../src/sim/queries";
import { new_game, step } from "../src/sim/sim";
import type { GameState } from "../src/sim/types";
import { game_map_size, use_map_size } from "./setup_small_map";
import worldgen from "../data/worldgen.json";

const SEEDS = [1, 2, 9];
/** Seeds whose idle colony starved before shore food and the meals-per-hour famine order. */
const HARD_SEEDS = [7, 9];
const games = new Map<number, GameState>();
const small = { width: CONFIG.map.width, height: CONFIG.map.height };

beforeAll(() => {
  const { width, height } = game_map_size();
  use_map_size(width, height);
  for (const seed of new Set([...SEEDS, ...HARD_SEEDS])) games.set(seed, new_game(seed));
}, 120_000);
afterAll(() => use_map_size(small.width, small.height));

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

describe("big map (game size)", () => {
  it.each(SEEDS)("seed %i: the camp is on a safe, monster-free coastal plain", (seed) => {
    const s = games.get(seed)!;
    expect(s.world.width).toBe(game_map_size().width);
    const camp = s.buildings[0]!;
    const home = s.zones[s.tiles.zone[camp.y * s.world.width + camp.x] ?? -1]!;
    expect(home.status).toBe("cleared");
    const coastal = s.zones.filter((z) => z.coastal);
    expect(coastal.length).toBeGreaterThanOrEqual(3);
    for (const z of coastal) {
      expect(z.danger).toBe(0);
      expect(z.status).toBe("cleared");
    }
  });

  it.each(SEEDS)("seed %i: danger grows from the coast inland (west to east)", (seed) => {
    const s = games.get(seed)!;
    const third = s.world.width / 3;
    const band = (lo: number, hi: number) =>
      mean(s.zones.filter((z) => z.cx >= lo && z.cx < hi).map((z) => z.danger));
    const west = band(0, third);
    const middle = band(third, 2 * third);
    const east = band(2 * third, s.world.width);
    expect(west).toBeLessThan(middle);
    expect(middle).toBeLessThan(east);
    expect(Math.max(...s.zones.map((z) => z.danger))).toBe(5);
  });

  it.each(SEEDS)("seed %i: seaweed grows on the shore near the landing", (seed) => {
    const s = games.get(seed)!;
    const camp = s.buildings[0]!;
    const R = worldgen.landing_reach;
    let near = 0;
    s.tiles.terrain.forEach((t, i) => {
      const x = i % s.world.width;
      const y = Math.floor(i / s.world.width);
      if (t === "terrain.seaweed" && Math.max(Math.abs(x - camp.x), Math.abs(y - camp.y)) <= R)
        near++;
    });
    expect(near).toBeGreaterThanOrEqual(worldgen.seaweed_near_landing / 2);
  });

  it.each(HARD_SEEDS)(
    "seed %i: left alone (no orders at all), the castaways live through two winters",
    (seed) => {
      const s = games.get(seed)!;
      const days = 2 * 4 * CONFIG.time.days_per_season;
      for (let k = 0; k < days * CONFIG.time.ticks_per_day; k++) step(s);
      expect(alive(s).length).toBe(s.villagers.length);
    },
    120_000,
  );
});
