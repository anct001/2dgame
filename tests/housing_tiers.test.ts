import { describe, expect, it } from "vitest";
import { place_building, upgrade_block, upgrade_building } from "../src/sim/actions";
import { BUILDINGS, CONFIG, def, validate_content } from "../src/sim/content";
import { heat_mult, regen_bonus } from "../src/sim/housing_tiers";
import { alive } from "../src/sim/queries";
import { new_game, run } from "../src/sim/sim";
import { firewood_per_day } from "../src/sim/systems/firewood";
import type { Building, GameState } from "../src/sim/types";
import { nearest_spot } from "./place_near";

function home(s: GameState, def_id: string): Building {
  Object.assign(s.stock, { "res.wood": 200, "res.stone": 200, "res.wreck_debris": 50 });
  place_building(s, def_id, ...nearest_spot(s, def_id));
  const b = s.buildings.at(-1)!;
  [b.status, b.build_progress, b.built_tick] = ["active", 1, 1];
  return b;
}

describe("housing tiers (P5)", () => {
  it("are valid content: every upgrade keeps the footprint", () => {
    expect(validate_content()).toEqual([]);
    expect(def(BUILDINGS, "building.tent").upgrades_to).toBe("building.hut");
    expect(def(BUILDINGS, "building.house").upgrades_to).toBe("building.stone_house");
  });

  it("a stone house cuts its residents' firewood by 40% and heals faster", () => {
    const s = new_game(5);
    const winter = CONFIG.firewood.wood_per_villager_per_day.winter;
    for (const v of s.villagers) v.home_id = null;
    expect(firewood_per_day(s, "winter")).toBeCloseTo(winter * alive(s).length);
    s.world.stage = "village";
    s.progress.unlocked.push("tech.stonework");
    const b = home(s, "building.stone_house");
    const v = alive(s)[0]!;
    v.home_id = b.id;
    expect(heat_mult(s, v)).toBe(0.6);
    expect(regen_bonus(s, v)).toBe(0.15);
    expect(firewood_per_day(s, "winter")).toBeCloseTo(winter * (alive(s).length - 0.4));
  });

  it("upgrade in place needs the technique and the cost", () => {
    const s = new_game(5);
    const b = home(s, "building.tent");
    expect(upgrade_block(s, b)).toBe("Requires Carpentry.");
    s.progress.unlocked.push("tech.carpentry");
    s.stock["res.wood"] = 5;
    expect(upgrade_building(s, b.id).ok).toBe(false);
    s.stock["res.wood"] = 30;
    expect(upgrade_building(s, b.id).ok).toBe(true);
    expect(s.stock["res.wood"]).toBe(20);
    expect(b.upgrade_to).toBe("building.hut");
    expect(upgrade_block(s, b)).toBe("Already upgrading.");
  });

  it("builders finish the upgrade while the residents stay home", () => {
    const s = new_game(5);
    s.progress.unlocked.push("tech.carpentry");
    const b = home(s, "building.tent");
    run(s, 2); // housing system moves people in
    const inside = alive(s).filter((v) => v.home_id === b.id);
    expect(inside.length).toBeGreaterThan(0);
    s.stock["res.wood"] = 100;
    expect(upgrade_building(s, b.id).ok).toBe(true);
    for (let d = 0; d < 6 && b.upgrade_to; d++) {
      run(s, CONFIG.time.ticks_per_day);
      for (const v of inside) expect(v.home_id).toBe(b.id);
    }
    expect(b.def_id).toBe("building.hut");
    expect(b.upgrade_to).toBeUndefined();
    expect(s.log.some((e) => e.text === "Tent upgraded to Hut.")).toBe(true);
  });
});
