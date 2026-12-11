import { describe, expect, it } from "vitest";
import { change_job_count, lock_reason, place_building } from "../src/sim/actions";
import { CONFIG, JOBS, RESOURCES, def, validate_content } from "../src/sim/content";
import { take_meals } from "../src/sim/food";
import { alive, capacity } from "../src/sim/queries";
import { new_game, run } from "../src/sim/sim";
import { produce_block, produce_hour } from "../src/sim/systems/produce";
import { acting_job } from "../src/sim/systems/work";
import type { GameState } from "../src/sim/types";
import { nearest_spot } from "./place_near";

const job = (id: string) => def(JOBS, id);

function workshop(s: GameState, def_id: string, tech: string) {
  s.progress.unlocked.push(tech);
  Object.assign(s.stock, { "res.wood": 100, "res.stone": 100 });
  expect(place_building(s, def_id, ...nearest_spot(s, def_id)).ok).toBe(true);
  const b = s.buildings.at(-1)!;
  [b.status, b.build_progress, b.built_tick] = ["active", 1, 1];
  return b;
}

describe("food processing (P7)", () => {
  it("is valid content; workshops wait for their research", () => {
    expect(validate_content()).toEqual([]);
    const s = new_game(5);
    expect(lock_reason(s, "building.mill")).toBe("Milling");
    expect(lock_reason(s, "building.bakery")).toBe("Baking");
    expect(lock_reason(s, "building.smokehouse")).toBe("Smoking");
  });

  it("mill grinds grain to flour, but only what the bakers can use", () => {
    const s = new_game(5);
    workshop(s, "building.mill", "tech.milling");
    const miller = job("job.miller");
    s.stock["res.grain"] = 0;
    expect(produce_block(s, miller)).toBe("waiting for grain");
    s.stock["res.grain"] = 10;
    s.stock["res.flour"] = 0;
    expect(produce_hour(s, miller, 1)).toBe(true);
    expect([s.stock["res.grain"], s.stock["res.flour"]]).toEqual([9, 1]);
    s.stock["res.flour"] = miller.stock_target!;
    expect(produce_block(s, miller)).toBe(`flour stock at ${miller.stock_target}`);
    expect(produce_hour(s, miller, 1)).toBe(false);
    expect(s.stock["res.grain"]).toBe(9);
  });

  it("smoker takes the more plentiful of fish and meat, whatever the season", () => {
    const s = new_game(5);
    workshop(s, "building.smokehouse", "tech.smoking");
    s.world.tick = 3 * CONFIG.time.days_per_season * CONFIG.time.ticks_per_day; // winter
    Object.assign(s.stock, { "res.fish": 2, "res.meat": 5, "res.preserved": 0, "res.wood": 10 });
    expect(produce_hour(s, job("job.smoker"), 1)).toBe(true);
    expect([s.stock["res.fish"], s.stock["res.meat"], s.stock["res.preserved"]]).toEqual([2, 4, 1]);
    s.stock["res.preserved"] = capacity(s, "res.preserved");
    expect(produce_block(s, job("job.smoker"))).toBe("smoked food store full");
    Object.assign(s.stock, { "res.fish": 0, "res.meat": 0 });
    expect(produce_block(s, job("job.smoker"))).toBe("waiting for fish or meat");
  });

  it("bread feeds more than the grain it came from; eating is counted per food", () => {
    const s = new_game(5);
    for (const k of Object.keys(s.stock)) s.stock[k] = 0;
    s.stock["res.bread"] = 10;
    expect(take_meals(s, 7)).toBeCloseTo(7);
    expect(s.stock["res.bread"]).toBeCloseTo(5);
    expect(s.progress.counters["eaten.res.bread"]).toBeCloseTo(7);
    const nut = (r: string) => def(RESOURCES, r).nutrition ?? 1;
    expect(nut("res.bread")).toBeGreaterThan(nut("res.grain"));
  });

  it("a miller with no grain forages; with grain they mill through the day", () => {
    const s = new_game(5);
    const b = workshop(s, "building.mill", "tech.milling");
    const v = alive(s).find((x) => x.job_id === "job.forager") ?? alive(s)[0]!;
    v.job_id = null;
    expect(change_job_count(s, "job.miller", 1).ok).toBe(true);
    s.stock["res.grain"] = 0;
    run(s, 1);
    expect(v.workplace_id).toBe(b.id);
    expect(acting_job(v, s)?.id).toBe("job.forager");
    s.stock["res.grain"] = 200;
    expect(acting_job(v, s)?.id).toBe("job.miller");
    run(s, CONFIG.time.ticks_per_day);
    expect(s.progress.counters["made.res.flour"] ?? 0).toBeGreaterThan(3);
  });
});
