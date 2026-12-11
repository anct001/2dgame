import { describe, expect, it } from "vitest";
import { check_placement, place_building, repair_building } from "../src/sim/actions";
import { CONFIG } from "../src/sim/content";
import { alive } from "../src/sim/queries";
import { damage_building } from "../src/sim/repairs";
import { new_game, run } from "../src/sim/sim";
import { acting_job } from "../src/sim/systems/work";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;

function active_farm(s: GameState) {
  s.stock["res.wood"] = 50;
  s.stock["res.wreck_debris"] = 50;
  s.progress.unlocked.push("tech.farming", "tech.stonework");
  for (let y = 0; y < s.world.height; y++)
    for (let x = 0; x < s.world.width; x++)
      if (check_placement(s, "building.farm", x, y).ok) {
        place_building(s, "building.farm", x, y);
        const b = s.buildings.at(-1);
        if (!b) break;
        [b.status, b.build_progress, b.built_tick] = ["active", 1, 1];
        return b;
      }
  throw new Error("no farm spot");
}

describe("workplace fallback", () => {
  it("farmers without a working farm forage instead of standing idle", () => {
    const s = new_game(101);
    const farm = active_farm(s);
    for (const v of alive(s)) v.job_id = null;
    const [a] = alive(s);
    if (!a) throw new Error();
    a.job_id = "job.farmer";
    run(s, 1);
    expect(a.workplace_id).toBe(farm.id);
    expect(acting_job(a, s)?.id).toBe("job.farmer");

    damage_building(s, farm, 2); // ruined
    run(s, 1);
    expect(a.workplace_id).toBeNull();
    expect(acting_job(a, s)?.id).toBe("job.forager");
    s.world.tick = DAY + 6; // start of a work shift
    run(s, 3);
    expect(s.tasks.find((t) => t.villager_id === a.id)?.kind).toBe("gather");
  });

  it("goes back to the farm once it is repaired", () => {
    const s = new_game(102);
    const farm = active_farm(s);
    for (const v of alive(s)) v.job_id = null;
    const [a] = alive(s);
    if (!a) throw new Error();
    a.job_id = "job.farmer";
    damage_building(s, farm, 2);
    s.stock["res.wood"] = 100;
    s.stock["res.wreck_debris"] = 100;
    s.world.tick = DAY + 6;
    run(s, 3);
    expect(repair_building(s, farm.id).ok).toBe(true);
    run(s, 3);
    expect(a.workplace_id).toBe(farm.id);
    expect(s.tasks.find((t) => t.villager_id === a.id)?.kind).toBe("farm");
  });
});
