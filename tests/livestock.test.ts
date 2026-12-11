import { describe, expect, it } from "vitest";
import { change_job_count, lock_reason, place_building } from "../src/sim/actions";
import { CONFIG, validate_content } from "../src/sim/content";
import { livestock_daily, new_flock } from "../src/sim/livestock";
import { alive } from "../src/sim/queries";
import { new_game, run } from "../src/sim/sim";
import { acting_job } from "../src/sim/systems/work";
import type { Building, GameState } from "../src/sim/types";
import { nearest_spot } from "./place_near";

const L = CONFIG.livestock;
const T = CONFIG.time;

/** An active coop with no wild fowl anywhere (tests place their own). */
function coop(s: GameState): Building {
  s.world.stage = "village";
  s.progress.unlocked.push("tech.taming");
  s.stock["res.wood"] = 100;
  expect(place_building(s, "building.coop", ...nearest_spot(s, "building.coop")).ok).toBe(true);
  const b = s.buildings.at(-1)!;
  [b.status, b.build_progress, b.built_tick] = ["active", 1, 1];
  s.tiles.terrain.forEach((t, i) => {
    if (t === L.wild_terrain) s.tiles.resource[i] = 0;
  });
  return b;
}

/** Set the clock to hour 0 of `day` in `season`. */
function at(s: GameState, season: string, day = 1): number {
  const d = T.seasons.indexOf(season as never) * T.days_per_season + day;
  s.world.tick = d * T.ticks_per_day;
  return d;
}

describe("livestock (codex: wildfowl is tameable from the village stage)", () => {
  it("coop needs the village stage and the Taming technique", () => {
    expect(validate_content()).toEqual([]);
    const s = new_game(5);
    expect(lock_reason(s, "building.coop")).toBe("stage village");
    s.world.stage = "village";
    expect(lock_reason(s, "building.coop")).toBe("Taming");
  });

  it("tended hens lay daily; untended ones don't", () => {
    const s = new_game(5);
    const b = coop(s);
    const d = at(s, "summer");
    b.flock = { hens: 3, tended_day: d - 1 };
    livestock_daily(s);
    expect(s.stock["res.eggs"]).toBeCloseTo(3 * L.eggs_per_hen_per_day);
    b.flock.tended_day = d - 3;
    livestock_daily(s);
    expect(s.stock["res.eggs"]).toBeCloseTo(3 * L.eggs_per_hen_per_day);
  });

  it("winter: hens eat grain and lay less; without grain one starves", () => {
    const s = new_game(5);
    const b = coop(s);
    const d = at(s, "winter");
    b.flock = { hens: 3, tended_day: d - 1 };
    s.stock[L.feed] = 10;
    livestock_daily(s);
    expect(s.stock[L.feed]).toBeCloseTo(10 - 3 * L.winter_feed_per_hen);
    expect(s.stock["res.eggs"]).toBeCloseTo(3 * L.eggs_per_hen_per_day * L.winter_lay_mult);
    s.stock[L.feed] = 0;
    livestock_daily(s);
    expect(b.flock.hens).toBe(2);
    expect(s.log.at(-1)?.text).toMatch(/one starved/);
  });

  it("a herder catches wild fowl into the coop, then falls back when there is nothing to do", () => {
    const s = new_game(5);
    const b = coop(s);
    expect(b.flock).toEqual(new_flock());
    const v = alive(s).find((x) => x.job_id === "job.forager") ?? alive(s)[0]!;
    v.job_id = null;
    expect(change_job_count(s, "job.herder", 1).ok).toBe(true);
    run(s, 1); // workplace assigned
    expect(acting_job(v, s)?.id).toBe("job.forager"); // no hens, no wild fowl
    const i = (b.y + 4) * s.world.width + b.x;
    s.tiles.terrain[i] = L.wild_terrain;
    s.tiles.resource[i] = 1;
    expect(acting_job(v, s)?.id).toBe("job.herder");
    at(s, "summer");
    s.world.tick += 8; // work hours
    run(s, T.ticks_per_day);
    expect(b.flock!.hens).toBe(1);
    expect(s.tiles.resource[i]).toBeLessThan(1);
    expect(acting_job(v, s)?.id).toBe("job.herder"); // hens to tend now
  });
});
