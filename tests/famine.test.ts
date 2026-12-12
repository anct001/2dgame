import { describe, expect, it } from "vitest";
import { CONFIG, TERRAIN } from "../src/sim/content";
import { famine_daily, food_days, winter_meals_needed } from "../src/sim/famine";
import { EDIBLES, meals_per_villager_day } from "../src/sim/food";
import { alive } from "../src/sim/queries";
import { new_game } from "../src/sim/sim";
import { tool_of, tools_system } from "../src/sim/systems/tools";
import { acting_job } from "../src/sim/systems/work";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;
const DPS = CONFIG.time.days_per_season;

/** Leave exactly `days` of food (as berries) for everyone alive. */
function stores(s: GameState, days: number): void {
  for (const r of EDIBLES) s.stock[r.id] = 0;
  s.stock["res.berries"] = days * meals_per_villager_day() * alive(s).length;
}

/** Pick every berry bush bare, so foraging (the most meals per hour) can't work. */
function strip_berries(s: GameState): void {
  s.tiles.terrain.forEach((t, i) => {
    if (TERRAIN.get(t)?.resource === "res.berries") s.tiles.resource[i] = 0;
  });
}

describe("famine instinct", () => {
  it("starts below enter_days and ends only at leave_days (no daily flip-flop)", () => {
    const s = new_game(3);
    stores(s, CONFIG.famine.enter_days + 0.5);
    famine_daily(s);
    expect(s.world.famine).toBe(false);
    stores(s, CONFIG.famine.enter_days - 0.5);
    famine_daily(s);
    expect(s.world.famine).toBe(true);
    stores(s, CONFIG.famine.leave_days - 0.5);
    famine_daily(s);
    expect(s.world.famine).toBe(true);
    stores(s, CONFIG.famine.leave_days + 0.5);
    famine_daily(s);
    expect(s.world.famine).toBe(false);
    expect(food_days(s)).toBeCloseTo(CONFIG.famine.leave_days + 0.5);
  });

  it("sends crafts and builders after food; food workers, soldiers and woodcutters keep their job", () => {
    const s = new_game(3);
    const [a, b, c] = alive(s);
    a!.job_id = "job.builder";
    b!.job_id = "job.soldier";
    c!.job_id = "job.woodcutter";
    // Woodcutters act as they would anyway (winter needs firewood), even if that is foraging without an axe.
    const woodcutter_normally = acting_job(c!, s)?.id;
    s.world.famine = true;
    expect(acting_job(a!, s)?.id).toBe("job.forager"); // berries nearby: the most meals per hour
    expect(acting_job(b!, s)?.id).toBe("job.soldier");
    expect(acting_job(c!, s)?.id).toBe(woodcutter_normally);
    s.world.famine = false;
    expect(acting_job(a!, s)?.id).toBe("job.builder");
  });

  it("warns at the start of autumn when the stores won't last until spring", () => {
    const s = new_game(3);
    s.world.tick = 2 * DPS * DAY; // first day of autumn
    const need = winter_meals_needed(s);
    expect(need).toBeCloseTo(2 * DPS * meals_per_villager_day() * alive(s).length);
    stores(s, DPS); // half of what autumn + winter need
    famine_daily(s);
    expect(s.log.some((e) => /^Autumn: winter brings no forage/.test(e.text))).toBe(true);
    s.world.tick = DPS * DAY; // summer: nothing to warn about yet
    expect(winter_meals_needed(s)).toBe(0);
  });
});

function give(s: GameState, def_id: string, owner: number | null = null): void {
  const durability = 240;
  s.items.push({
    id: s.world.next_id++,
    def_id,
    quality: 1,
    owner_villager_id: owner,
    made_tick: 0,
    durability,
  });
}

describe("famine fishing", () => {
  it("food seekers borrow a spare rod and fish; it goes back when the famine ends", () => {
    const s = new_game(3);
    const [a] = alive(s);
    for (const v of alive(s)) v.job_id = null;
    a!.job_id = "job.scholar";
    strip_berries(s);
    give(s, "item.fishing_rod");
    s.world.famine = true;
    tools_system(s);
    expect(tool_of(s, a!.id)?.def_id).toBe("item.fishing_rod");
    expect(acting_job(a!, s)?.id).toBe(CONFIG.famine.fish_job);
    s.world.famine = false;
    tools_system(s);
    expect(tool_of(s, a!.id)).toBeUndefined();
    expect(acting_job(a!, s)?.id).not.toBe(CONFIG.famine.fish_job);
  });

  it("a real fisher gets the only rod first; the rest comb the shore (seaweed beats bare-handed hunting)", () => {
    const s = new_game(3);
    const [a, b, c] = alive(s);
    for (const v of alive(s)) v.job_id = null;
    a!.job_id = "job.builder";
    b!.job_id = "job.fisher";
    c!.job_id = "job.miner";
    strip_berries(s);
    give(s, "item.fishing_rod");
    give(s, "item.stone_pick", c!.id);
    s.world.famine = true;
    tools_system(s);
    expect(tool_of(s, b!.id)?.def_id).toBe("item.fishing_rod");
    expect(tool_of(s, a!.id)).toBeUndefined();
    expect(acting_job(a!, s)?.id).toBe("job.beachcomber"); // no rod: seaweed beats hunting
    expect(tool_of(s, c!.id)?.def_id).toBe("item.stone_pick");
    expect(acting_job(c!, s)?.id).toBe("job.beachcomber");
  });
});

describe("hunting", () => {
  it("in a famine with no game left in reach, seekers forage", () => {
    const s = new_game(3);
    const [a] = alive(s);
    for (const v of alive(s)) v.job_id = null;
    a!.job_id = "job.builder";
    s.tiles.terrain.forEach((t, i) => {
      if (TERRAIN.get(t)?.resource === "res.meat") s.tiles.resource[i] = 0;
    });
    s.world.famine = true;
    expect(acting_job(a!, s)?.id).toBe(CONFIG.famine.fallback_job);
  });
});
