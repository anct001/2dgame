import { describe, expect, it } from "vitest";
import { repair_all, repair_building } from "../src/sim/actions";
import { is_working_building } from "../src/sim/queries";
import { damage_building, repair_cost, repair_queue } from "../src/sim/repairs";
import { new_game, run } from "../src/sim/sim";
import type { GameState } from "../src/sim/types";

/** A finished building other than the wreck camp (which raids never target). */
function a_building(s: GameState, def_id = "building.tent") {
  const b = s.buildings[0];
  if (!b) throw new Error("no camp");
  const t = { ...b, id: s.world.next_id++, def_id, x: b.x + 3, built_tick: 1 };
  s.buildings.push(t);
  return t;
}

describe("building wear", () => {
  it("goes damaged, then ruined, logging a repair reminder each step", () => {
    const s = new_game(81);
    const b = a_building(s);
    const logs = s.log.length;
    damage_building(s, b, 0.6);
    expect(b.status).toBe("damaged");
    expect(is_working_building(b)).toBe(true);
    damage_building(s, b, 0.6);
    expect(b.status).toBe("ruined");
    expect(is_working_building(b)).toBe(false);
    expect(s.log.length).toBe(logs + 2);
    expect(s.log.at(-1)?.text).toMatch(/ruins/);
  });

  it("a ruined house stops sheltering its residents", () => {
    const s = new_game(82);
    run(s, 1);
    const home = s.buildings.find((x) => s.villagers.some((v) => v.home_id === x.id));
    if (!home) throw new Error("nobody housed");
    home.built_tick = 1;
    damage_building(s, home, 2);
    run(s, 1);
    expect(s.villagers.some((v) => v.home_id === home.id)).toBe(false);
  });

  it("ruins cost more to repair; repair restores a working building", () => {
    const s = new_game(83);
    const b = a_building(s, "building.storage");
    damage_building(s, b, 0.6);
    const light = repair_cost(b)["res.wood"] ?? 0;
    damage_building(s, b, 1);
    const heavy = repair_cost(b)["res.wood"] ?? 0;
    expect(heavy).toBeGreaterThan(light);
    s.stock["res.wood"] = 0;
    expect(repair_building(s, b.id).ok).toBe(false);
    s.stock["res.wood"] = 500;
    s.stock["res.stone"] = 500;
    expect(repair_building(s, b.id).ok).toBe(true);
    expect([b.status, b.condition]).toEqual(["active", 1]);
  });

  it("repair_all fixes ruined buildings first when stock is short", () => {
    const s = new_game(84);
    const dmg = a_building(s);
    const ruin = a_building(s);
    damage_building(s, dmg, 0.6);
    damage_building(s, ruin, 2);
    expect(repair_queue(s)[0]?.id).toBe(ruin.id);
    for (const r of Object.keys(s.stock)) s.stock[r] = 0;
    Object.assign(s.stock, repair_cost(ruin));
    expect(repair_all(s)).toBe(1);
    expect(ruin.status).toBe("active");
    expect(dmg.status).toBe("damaged");
  });
});
