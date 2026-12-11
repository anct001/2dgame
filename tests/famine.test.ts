import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/sim/content";
import { famine_daily, food_days, winter_meals_needed } from "../src/sim/famine";
import { EDIBLES, meals_per_villager_day } from "../src/sim/food";
import { alive } from "../src/sim/queries";
import { new_game } from "../src/sim/sim";
import { acting_job } from "../src/sim/systems/work";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;
const DPS = CONFIG.time.days_per_season;

/** Leave exactly `days` of food (as berries) for everyone alive. */
function stores(s: GameState, days: number): void {
  for (const r of EDIBLES) s.stock[r.id] = 0;
  s.stock["res.berries"] = days * meals_per_villager_day() * alive(s).length;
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

  it("sends crafts and builders foraging; food workers, soldiers and woodcutters keep their job", () => {
    const s = new_game(3);
    const [a, b, c] = alive(s);
    a!.job_id = "job.builder";
    b!.job_id = "job.soldier";
    c!.job_id = "job.woodcutter";
    // Woodcutters act as they would anyway (winter needs firewood), even if that is foraging without an axe.
    const woodcutter_normally = acting_job(c!, s)?.id;
    s.world.famine = true;
    expect(acting_job(a!, s)?.id).toBe(CONFIG.famine.fallback_job);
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
