import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/sim/content";
import codex from "../codex/data/codex.json";
import { new_game } from "../src/sim/sim";
import { fresh_growth_mult, water_daily } from "../src/sim/water_cycle";
import type { World } from "../src/sim/types";
import { neighbours } from "../src/sim/world_height";
import { gen_map } from "../src/sim/world_map";

const { width: W, height: H } = CONFIG.map;
const map = (seed: number) => gen_map({ rng_state: seed >>> 0 } as World, W, H);

describe("codex world generation", () => {
  it("passes every codex check (rivers, sand, mountains, caves, landing) on seeds 1-20", () => {
    for (let seed = 1; seed <= 20; seed++) expect(map(seed).problems, `seed ${seed}`).toEqual([]);
  });

  it("is deterministic for a seed (codex: same seed, same map)", () => {
    expect(new_game(7).tiles.terrain).toEqual(new_game(7).tiles.terrain);
    expect(new_game(7).tiles.terrain).not.toEqual(new_game(8).tiles.terrain);
  });

  it("has sea, fresh water, mountains and the codex land types", () => {
    const counts = new Map<string, number>();
    for (const t of map(3).grid.terrain) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const id of ["sea_deep", "sea_shallow", "sand", "grass", "forest", "mountain", "spring", "cave"])
      expect(counts.get(`terrain.${id}`) ?? 0, id).toBeGreaterThan(0);
    expect(counts.get("terrain.water")).toBeUndefined();
  });

  it("puts every cave next to a mountain or cliff", () => {
    const { grid } = map(5);
    grid.terrain.forEach((t, i) => {
      if (t !== "terrain.cave") return;
      const near = neighbours(grid, i, true).map((n) => grid.terrain[n]);
      expect(near.some((n) => n === "terrain.mountain" || n === "terrain.cliff")).toBe(true);
    });
  });
});

const rule = (id: string) => codex.interactions.find((i) => i.id === id) as unknown as {
  when: { near?: { within: number }; days_min?: number };
  do: { value?: number }[];
};

describe("codex fresh water interactions", () => {
  it("i15: a field within reach of a stream grows by the codex multiplier", () => {
    const s = new_game(2);
    const i15 = rule("i15");
    expect(CONFIG.water.fresh_growth.within).toBe(i15.when.near?.within);
    expect(CONFIG.water.fresh_growth.mult).toBe(i15.do[0]?.value);
    const field = { id: 1, def_id: "building.farm", x: 0, y: 0 } as never;
    s.tiles.terrain.fill("terrain.grass");
    expect(fresh_growth_mult(s, field)).toBe(1);
    s.tiles.terrain[3 * W + 5] = "terrain.fresh_shallow"; // 4 tiles right of a 2-wide farm
    expect(fresh_growth_mult(s, field)).toBe(CONFIG.water.fresh_growth.mult);
  });

  it("i08: after the codex days of drought far streams dry to mud, and fill again after", () => {
    const s = new_game(1);
    const streams = () => s.tiles.terrain.filter((t) => t === "terrain.fresh_shallow").length;
    const before = streams();
    const days_min = rule("i08").when.days_min ?? 0;
    s.world.drought_days = days_min + 2;
    for (let d = 1; d < days_min; d++) water_daily(s);
    expect(streams()).toBe(before);
    water_daily(s);
    expect(s.world.dried.length).toBeGreaterThan(0);
    expect(streams()).toBe(before - s.world.dried.length);
    s.world.drought_days = 0;
    water_daily(s);
    expect(streams()).toBe(before);
    expect(s.world.dried).toEqual([]);
  });
});
