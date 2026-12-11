import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/sim/content";
import { alive, full_resources } from "../src/sim/queries";
import { new_game, run } from "../src/sim/sim";
import { burn_firewood, firewood_per_day, winter_need } from "../src/sim/systems/firewood";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;
const SEASON = DAY * CONFIG.time.days_per_season;

/** Jump to the start of winter (season index 3) without simulating the year. */
function to_winter(s: GameState): void {
  s.world.tick = SEASON * 3;
}

describe("firewood", () => {
  it("burns nothing in spring, scales with population in winter", () => {
    const s = new_game(91);
    expect(firewood_per_day(s)).toBe(0);
    to_winter(s);
    const per = CONFIG.firewood.wood_per_villager_per_day.winter;
    expect(firewood_per_day(s)).toBeCloseTo(per * alive(s).length);
    expect(winter_need(s)).toBeCloseTo(per * alive(s).length * CONFIG.time.days_per_season);
  });

  it("consumes stocked wood in winter", () => {
    const s = new_game(92);
    to_winter(s);
    s.stock["res.wood"] = 100;
    expect(burn_firewood(s)).toBe(false);
    expect(s.stock["res.wood"]).toBeLessThan(100);
  });

  it("burns wreck debris once the wood is gone", () => {
    const s = new_game(96);
    to_winter(s);
    s.stock["res.wood"] = 0;
    s.stock["res.wreck_debris"] = 10;
    expect(burn_firewood(s)).toBe(false);
    expect(s.stock["res.wreck_debris"]).toBeLessThan(10);
  });

  it("an empty woodpile makes the village cold: shelter and health fall", () => {
    const warm = new_game(93);
    const cold = new_game(93);
    for (const s of [warm, cold]) to_winter(s);
    warm.stock["res.wood"] = 200;
    cold.stock["res.wood"] = 0;
    cold.stock["res.wreck_debris"] = 0;
    for (const v of alive(cold)) v.job_id = null; // nobody fetches more wood
    for (const v of alive(warm)) v.job_id = null;
    run(warm, DAY * 2);
    run(cold, DAY * 2);
    const avg = (s: GameState, f: (v: ReturnType<typeof alive>[number]) => number) =>
      alive(s).reduce((a, v) => a + f(v), 0) / alive(s).length;
    expect(avg(cold, (v) => v.needs["need.shelter"] ?? 0)).toBeLessThan(
      avg(warm, (v) => v.needs["need.shelter"] ?? 0),
    );
    expect(avg(cold, (v) => v.health)).toBeLessThan(avg(warm, (v) => v.health));
  });

  it("warns about running out once per season, not every hour", () => {
    const s = new_game(94);
    to_winter(s);
    for (const v of alive(s)) v.job_id = null;
    for (let k = 0; k < 20; k++) {
      s.stock["res.wood"] = per_tick_need(s) * 1.5; // a trickle that runs out again
      s.stock["res.wreck_debris"] = 0;
      run(s, 1);
    }
    expect(s.log.filter((e) => e.event_def_id === "firewood.run_out")).toHaveLength(1);
  });

  it("flags a full store that still has gatherers", () => {
    const s = new_game(95);
    const v = alive(s)[0];
    if (!v) throw new Error();
    v.job_id = "job.woodcutter";
    s.stock["res.wood"] = 0;
    expect(full_resources(s).has("res.wood")).toBe(false);
    s.stock["res.wood"] = 1e6;
    expect(full_resources(s).has("res.wood")).toBe(true);
  });
});

function per_tick_need(s: GameState): number {
  return firewood_per_day(s) / DAY;
}
