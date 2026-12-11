import { describe, expect, it } from "vitest";
import { CONFIG, ITEMS, def } from "../src/sim/content";
import { alive } from "../src/sim/queries";
import { damage_building, repair_cost } from "../src/sim/repairs";
import { new_game, run } from "../src/sim/sim";
import { next_craft } from "../src/sim/systems/armory";
import { tool_candidates, tool_of, tools_system, use_tool } from "../src/sim/systems/tools";
import { acting_job } from "../src/sim/systems/work";
import type { GameState, Villager } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;

/** World gen scatters driftwood (needs no axe); remove it so only trees are left to chop. */
function no_driftwood(s: GameState): void {
  s.tiles.terrain.forEach((t, i) => {
    if (t === "terrain.driftwood") [s.tiles.terrain[i], s.tiles.resource[i]] = ["terrain.sand", 0];
  });
}

function give(s: GameState, def_id: string, owner: number | null = null) {
  const d = def(ITEMS, def_id);
  const it = {
    id: s.world.next_id++,
    def_id,
    quality: 1,
    owner_villager_id: owner,
    made_tick: 0,
    durability: d.durability,
  };
  s.items.push(it);
  return it;
}

function only_job(s: GameState, job: string): Villager {
  for (const v of alive(s)) v.job_id = null;
  const v = alive(s)[0]!;
  v.job_id = job;
  return v;
}

describe("tools", () => {
  it("speed up only their own job and wear one point per work hour", () => {
    const s = new_game(81);
    const v = only_job(s, "job.woodcutter");
    const axe = give(s, "item.stone_axe", v.id);
    expect(use_tool(s, v, "job.woodcutter")).toBe(2);
    expect(axe.durability).toBe(149);
    expect(use_tool(s, v, "job.forager")).toBe(1);
    expect(axe.durability).toBe(149);
  });

  it("break at zero durability and say so when no spare is left", () => {
    const s = new_game(82);
    const v = only_job(s, "job.woodcutter");
    give(s, "item.stone_axe", v.id).durability = 1;
    use_tool(s, v, "job.woodcutter");
    expect(tool_of(s, v.id)).toBeUndefined();
    expect(s.log.at(-1)?.text).toMatch(/axe broke; no spare left/);
  });

  it("go to matching workers, better ones replace worse, job changers hand them back", () => {
    const s = new_game(83);
    const v = only_job(s, "job.woodcutter");
    const stone = give(s, "item.stone_axe");
    give(s, "item.stone_pick");
    tools_system(s);
    expect(tool_of(s, v.id)?.def_id).toBe("item.stone_axe");
    const iron = give(s, "item.iron_axe");
    tools_system(s);
    expect(tool_of(s, v.id)?.id).toBe(iron.id);
    expect(stone.owner_villager_id).toBeNull();
    v.job_id = "job.builder";
    tools_system(s);
    expect(tool_of(s, v.id)).toBeUndefined();
  });

  it("trees need an axe (codex: hardness 3 > hand power 2); with one, the codex chop rate", () => {
    const gathered = (with_axe: boolean) => {
      const s = new_game(84);
      no_driftwood(s);
      const v = only_job(s, "job.woodcutter");
      if (with_axe) give(s, "item.stone_axe", v.id);
      s.stock["res.wood"] = 0;
      run(s, DAY * 3);
      return s.progress.counters["gathered.res.wood"] ?? 0;
    };
    expect(gathered(false)).toBe(0);
    expect(gathered(true)).toBeGreaterThan(10);
  });

  it("without the tool the job falls back to foraging; driftwood needs no axe", () => {
    const s = new_game(87);
    no_driftwood(s);
    const v = only_job(s, "job.woodcutter");
    expect(acting_job(v, s)?.id).toBe("job.forager");
    const sand = s.tiles.terrain.findIndex((x, i) => x === "terrain.sand" && s.tiles.zone[i] === 0);
    s.tiles.terrain[sand] = "terrain.driftwood";
    s.tiles.resource[sand] = 2;
    expect(acting_job(v, s)?.id).toBe("job.woodcutter");
  });
});

describe("tool crafting", () => {
  it("the wreck camp makes the first axe from scrap, even below the wood reserve", () => {
    const s = new_game(85);
    only_job(s, "job.woodcutter");
    s.stock["res.wood"] = 1;
    s.stock["res.wreck_debris"] = 1;
    expect(next_craft(s, "building.wreck_camp")?.id).toBe("item.stone_axe");
    s.stock["res.wreck_debris"] = 0;
    expect(next_craft(s, "building.wreck_camp")).toBeNull();
  });

  it("a toolmaker who spends the last scrap still finishes the axe (regression)", () => {
    const s = new_game(89);
    for (const v of alive(s)) if (v.job_id !== "job.toolmaker") v.job_id = "job.woodcutter";
    s.stock["res.wood"] = 1;
    s.stock["res.wreck_debris"] = 1;
    s.tiles.terrain.forEach((x, i) => x === "terrain.wreck" && (s.tiles.resource[i] = 0));
    run(s, DAY);
    expect(s.items.filter((it) => it.def_id === "item.stone_axe")).toHaveLength(1);
  });

  it("the carpentry makes other missing tools, but not from the wood reserve", () => {
    const s = new_game(88);
    only_job(s, "job.forager");
    s.stock["res.wood"] = 2 + CONFIG.tools.reserve["res.wood"];
    expect(next_craft(s, "building.workshop")?.id).toBe("item.basket");
    s.stock["res.wood"] = CONFIG.tools.reserve["res.wood"];
    expect(next_craft(s, "building.workshop")).toBeNull();
  });

  it("once every worker has a tool plus a spare, only upgrades are wanted", () => {
    const s = new_game(86);
    const v = only_job(s, "job.woodcutter");
    give(s, "item.stone_axe", v.id);
    give(s, "item.stone_axe");
    // The map has fish: rods for lean times are wanted even with no fisher, until the reserve is full.
    expect(tool_candidates(s).map((d) => d.id)).toEqual(["item.fishing_rod", "item.iron_axe"]);
    const schools = s.tiles.terrain.filter((t) => t === "terrain.fish").length;
    for (let k = 0; k < schools * CONFIG.famine.reserve_rods_per_school; k++) give(s, "item.fishing_rod");
    const wanted = tool_candidates(s).map((d) => d.id);
    expect(wanted).toEqual(["item.iron_axe"]);
    give(s, "item.iron_axe");
    expect(tool_candidates(s)).toEqual([]);
  });
});

describe("repairs", () => {
  it("pay wood instead of wreck salvage, which runs out", () => {
    const s = new_game(87);
    const farm = { ...s.buildings[0]!, def_id: "building.farm", status: "active" as const };
    damage_building(s, farm, 2);
    const cost = repair_cost(farm);
    expect(cost["res.wreck_debris"]).toBeUndefined();
    expect(cost["res.wood"]).toBe(Math.ceil(15 * 0.66) + Math.ceil(2 * 0.66));
  });
});
