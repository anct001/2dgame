// Rules taken from the world codex (seasons, storms, bush fruiting, spoilage).
import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/sim/content";
import { food_daily } from "../src/sim/food";
import { new_game } from "../src/sim/sim";
import { daily_system } from "../src/sim/systems/daily";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;
const DPS = CONFIG.time.days_per_season;

function day(s: GameState, d: number): void {
  s.world.tick = d * DAY;
  daily_system(s);
}

const count = (s: GameState, t: string): number => s.tiles.terrain.filter((x) => x === t).length;

describe("codex rules", () => {
  it("a season lasts 15 days", () => {
    expect(DPS).toBe(15);
  });

  it("exactly one storm each autumn, leaving 3-8 driftwood on the sand", () => {
    for (const seed of [1, 2, 3]) {
      const s = new_game(seed);
      for (let d = 2 * DPS; d < 3 * DPS; d++) day(s, d);
      expect(s.log.filter((e) => e.event_def_id === "event.storm").length).toBe(1);
      const n = count(s, "terrain.driftwood");
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(8);
    }
  });

  it("berry bushes regrow only in summer and are full by mid-summer", () => {
    const s = new_game(7);
    const bush = s.tiles.terrain.indexOf("terrain.bush");
    s.tiles.resource[bush] = 0;
    for (let d = 1; d < DPS; d++) day(s, d);
    expect(s.tiles.resource[bush]).toBe(0);
    for (let d = DPS; d <= DPS + 7; d++) day(s, d);
    expect(s.tiles.resource[bush]).toBe(12);
  });

  it("berries spoil within about three days in the open; herbs slowly", () => {
    const s = new_game(8);
    s.stock["res.berries"] = 30;
    s.stock["res.herbs"] = 10;
    food_daily(s);
    expect(s.stock["res.berries"]).toBeLessThan(30 * 0.75);
    expect(s.stock["res.herbs"]).toBeCloseTo(9, 0);
  });
});
