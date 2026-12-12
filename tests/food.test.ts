import { describe, expect, it } from "vitest";
import { CONFIG, JOBS, RESOURCES } from "../src/sim/content";
import {
  EDIBLES,
  diet_joy,
  food_daily,
  meals_in_store,
  meals_per_villager_day,
  spoil_rate,
  take_meals,
  unprotected,
} from "../src/sim/food";
import { deserialize, serialize } from "../src/sim/save";
import { alive } from "../src/sim/queries";
import { new_game } from "../src/sim/sim";
import { stocked } from "../src/sim/systems/work";
import type { GameState } from "../src/sim/types";

const GRAIN = RESOURCES.get("res.grain")!;
const BERRIES = RESOURCES.get("res.berries")!;

function add_building(s: GameState, def_id: string) {
  const camp = s.buildings[0]!;
  s.buildings.push({ ...camp, id: s.world.next_id++, def_id, built_tick: 1, status: "active" });
}

describe("food types", () => {
  it("counts meals by nutrition and eats the most perishable food first", () => {
    const s = new_game(121);
    s.stock["res.preserved"] = 0;
    s.stock["res.berries"] = 10;
    s.stock["res.grain"] = 10;
    expect(meals_in_store(s)).toBeCloseTo(10 * BERRIES.nutrition! + 10 * GRAIN.nutrition!);
    take_meals(s, 5);
    expect(s.stock["res.berries"]).toBeCloseTo(10 - 5 / BERRIES.nutrition!);
    expect(s.stock["res.grain"]).toBe(10);
    take_meals(s, 100);
    expect(meals_in_store(s)).toBeCloseTo(0);
  });

  it("a granary slows grain spoilage; overflow spoils at the open rate", () => {
    const s = new_game(122);
    s.stock["res.grain"] = 80;
    const open = spoil_rate(s, "res.grain");
    expect(open).toBeCloseTo(GRAIN.spoil_per_day!);
    add_building(s, "building.granary");
    expect(spoil_rate(s, "res.grain")).toBeCloseTo(GRAIN.spoil_per_day! * 0.2);
    s.stock["res.grain"] = 400; // 300 in the granary, 100 in the camp
    expect(spoil_rate(s, "res.grain")).toBeCloseTo(
      ((300 * 0.2 + 100) * GRAIN.spoil_per_day!) / 400,
    );
  });

  it("spoils stores daily and logs a noticeable loss", () => {
    const s = new_game(123);
    s.stock["res.berries"] = 100;
    food_daily(s);
    expect(s.stock["res.berries"]).toBeCloseTo(100 * (1 - BERRIES.spoil_per_day!));
    expect(s.log.at(-1)?.text).toMatch(/spoiled/);
  });

  it("rats only reach grain outside rat-proof storage", () => {
    const s = new_game(124);
    s.stock["res.grain"] = 200;
    expect(unprotected(s, "res.grain")).toBe(200);
    add_building(s, "building.granary");
    expect(unprotected(s, "res.grain")).toBe(0);
  });
});

describe("diet", () => {
  it("a long stretch of one food group costs joy", () => {
    const s = new_game(125);
    s.stock["res.preserved"] = 0;
    s.stock["res.berries"] = 50;
    s.stock["res.grain"] = 0;
    for (let d = 0; d < CONFIG.food.monotony_days; d++) food_daily(s);
    expect(diet_joy(s)).toBe(CONFIG.food.monotony_joy);
    s.stock["res.berries"] = 50;
    s.stock["res.grain"] = 50;
    food_daily(s);
    expect(s.world.monotony_days).toBe(0);
    expect(diet_joy(s)).toBe(0); // two groups: no penalty, no bonus yet
  });
});

describe("save v4", () => {
  it("migrates generic food from a v3 save into berries", () => {
    const s = new_game(126);
    const raw = JSON.parse(serialize(s));
    raw.world.save_version = 3;
    delete raw.world.monotony_days;
    raw.stock["res.food"] = 33;
    delete raw.stock["res.berries"];
    const back = deserialize(JSON.stringify(raw));
    expect(back.stock["res.berries"]).toBe(33);
    expect(back.stock["res.food"]).toBeUndefined();
    expect(back.world.monotony_days).toBe(0);
  });
});

describe("foraging target", () => {
  it("foragers stop once berries cover the target days of eating, but never in a famine", () => {
    const s = new_game(1);
    const job = { ...JOBS.get("job.forager")!, stock_target_days: 2 };
    const two_days = 2 * alive(s).length * meals_per_villager_day();
    s.stock["res.berries"] = two_days - 1;
    expect(stocked(s, job)).toBe(false);
    s.stock["res.berries"] = two_days;
    expect(stocked(s, job)).toBe(true);
    s.world.famine = true;
    expect(stocked(s, job)).toBe(false);
    s.world.famine = false;
    expect(stocked(s, { ...job, stock_target_days: undefined })).toBe(false);
  });

  it("nobody picks fresh food while the barns already hold plenty (the harvest would rot)", () => {
    const s = new_game(1);
    const job = JOBS.get("job.forager")!;
    const day = alive(s).length * meals_per_villager_day();
    for (const r of EDIBLES) s.stock[r.id] = 0;
    s.stock["res.grain"] = ((CONFIG.famine.plenty_days - 1) * day) / 0.8;
    expect(stocked(s, job)).toBe(false);
    s.stock["res.grain"] = ((CONFIG.famine.plenty_days + 1) * day) / 0.8;
    expect(stocked(s, job)).toBe(true);
    expect(stocked(s, JOBS.get("job.beachcomber")!)).toBe(true);
  });
});
