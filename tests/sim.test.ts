import { describe, expect, it } from "vitest";
import { EDIBLES, meals_in_store } from "../src/sim/food";
import { change_job_count, check_placement, place_building } from "../src/sim/actions";
import { CONFIG, validate_content } from "../src/sim/content";
import { alive, capacity, idx } from "../src/sim/queries";
import { next_float } from "../src/sim/rng";
import { deserialize, serialize } from "../src/sim/save";
import { new_game, run, step } from "../src/sim/sim";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;

/** First free buildable spot in the start zone for a building of `size`. */
function find_spot(s: GameState, def_id: string): [number, number] {
  for (let y = 0; y < s.world.height; y++)
    for (let x = 0; x < s.world.width; x++) if (check_placement(s, def_id, x, y).ok) return [x, y];
  throw new Error(`no spot for ${def_id}`);
}

describe("content", () => {
  it("has no broken cross-references", () => {
    expect(validate_content()).toEqual([]);
  });
});

describe("rng", () => {
  it("is reproducible from the saved state", () => {
    const a = new_game(7).world;
    const b = { ...a };
    expect([next_float(a), next_float(a)]).toEqual([next_float(b), next_float(b)]);
  });
});

describe("new game", () => {
  const s = new_game(42);

  it("starts with founders, camp and stock from config", () => {
    expect(alive(s)).toHaveLength(CONFIG.founders.count);
    expect(s.buildings[0]?.def_id).toBe("building.wreck_camp");
    expect(s.stock["res.berries"]).toBe(CONFIG.start_stock["res.berries"]);
  });

  it("puts founders on walkable land inside the cleared start zone", () => {
    for (const v of s.villagers) {
      const i = idx(s, v.x, v.y);
      expect(s.tiles.terrain[i]).not.toBe("terrain.water");
      expect(s.zones[s.tiles.zone[i] ?? -1]?.status).toBe("cleared");
    }
  });

  it("has dangerous uncleared zones with monsters", () => {
    const wild = s.zones.filter((z) => z.status !== "cleared");
    expect(wild.length).toBeGreaterThan(0);
    expect(wild.every((z) => z.monster_def_id !== null && z.danger >= 1)).toBe(true);
  });
});

describe("simulation", () => {
  it("is deterministic for a given seed", () => {
    const a = new_game(123);
    const b = new_game(123);
    run(a, DAY * 5);
    run(b, DAY * 5);
    expect(serialize(a)).toBe(serialize(b));
  });

  it("gathers resources over a day", () => {
    const s = new_game(5);
    run(s, DAY);
    expect(s.progress.counters["gathered.res.berries"] ?? 0).toBeGreaterThan(0);
    expect(s.progress.counters["gathered.res.wreck_debris"] ?? 0).toBeGreaterThan(0);
  });

  it("never exceeds storage capacity", () => {
    const s = new_game(9);
    run(s, DAY * 10);
    for (const r of ["res.berries", "res.grain", "res.wood", "res.stone", "res.herbs"])
      expect(s.stock[r] ?? 0).toBeLessThanOrEqual(capacity(s, r) + 1e-9);
  });

  it("food need drops without food and villagers eat from stock", () => {
    const s = new_game(11);
    const food = meals_in_store(s);
    run(s, DAY);
    expect(meals_in_store(s)).toBeLessThan(food + 50); // ate something or foraged
    for (const r of EDIBLES) s.stock[r.id] = 0;
    for (const v of alive(s)) v.job_id = null;
    const before = alive(s)[0]?.needs["need.food"] ?? 0;
    run(s, DAY);
    expect(alive(s)[0]?.needs["need.food"] ?? 0).toBeLessThan(before);
  });

  it("starving villagers eventually die and stay in the record", () => {
    const s = new_game(13);
    for (const v of alive(s)) v.job_id = null;
    for (const r of EDIBLES) s.stock[r.id] = 0;
    s.stock["res.herbs"] = 0;
    run(s, DAY * 12);
    expect(alive(s).length).toBeLessThan(CONFIG.founders.count);
    expect(s.villagers.some((v) => v.death_tick !== null)).toBe(true);
  });
});

describe("actions", () => {
  it("places a building, pays the cost, and builders complete it", () => {
    const s = new_game(21);
    const [x, y] = find_spot(s, "building.campfire");
    const wood = s.stock["res.wood"] ?? 0;
    expect(place_building(s, "building.campfire", x, y).ok).toBe(true);
    expect(s.stock["res.wood"]).toBe(wood - 6);
    const b = s.buildings.at(-1);
    expect(b?.status).toBe("constructing");
    run(s, DAY * 2);
    expect(b?.status).toBe("active");
  });

  it("rejects locked, unaffordable or blocked placements", () => {
    const s = new_game(22);
    s.stock["res.wreck_debris"] = 10; // salvaged from the wreck
    const [x, y] = find_spot(s, "building.tent");
    expect(check_placement(s, "building.house", x, y).ok).toBe(false); // locked until village
    s.stock["res.wreck_debris"] = 0;
    expect(check_placement(s, "building.tent", x, y).ok).toBe(false);
    const camp = s.buildings[0];
    expect(camp && check_placement(s, "building.campfire", camp.x, camp.y).ok).toBe(false);
  });

  it("moves villagers between jobs", () => {
    const s = new_game(23);
    expect(change_job_count(s, "job.forager", 1).ok).toBe(false); // nobody idle
    expect(change_job_count(s, "job.herbalist", -1).ok).toBe(true);
    expect(change_job_count(s, "job.forager", 1).ok).toBe(true);
    expect(alive(s).filter((v) => v.job_id === "job.forager")).toHaveLength(2);
  });
});

describe("save", () => {
  it("round-trips and continues identically", () => {
    const a = new_game(31);
    run(a, DAY * 3);
    const b = deserialize(serialize(a));
    run(a, DAY * 2);
    run(b, DAY * 2);
    expect(serialize(b)).toBe(serialize(a));
  });

  it("rejects non-save data", () => {
    expect(() => deserialize('{"hello":1}')).toThrow();
  });

  it("survives a long run without errors", () => {
    const s = new_game(77);
    for (let i = 0; i < DAY * 40; i++) step(s);
    expect(s.world.tick).toBe(DAY * 40);
  });
});
