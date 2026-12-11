import { describe, expect, it } from "vitest";
import { CONFIG, ITEMS, def } from "../src/sim/content";
import { alive } from "../src/sim/queries";
import { damage_building, repair_cost } from "../src/sim/repairs";
import { new_game, run } from "../src/sim/sim";
import { next_craft } from "../src/sim/systems/armory";
import { tool_candidates, tool_of, tools_system, use_tool } from "../src/sim/systems/tools";
import type { GameState, Villager } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;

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
    expect(s.log.at(-1)?.text).toMatch(/stone axe broke; no spare left/);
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

  it("make a woodcutter gather about twice the wood (codex: axe halves chop time)", () => {
    const gathered = (with_axe: boolean) => {
      const s = new_game(84);
      const v = only_job(s, "job.woodcutter");
      if (with_axe) give(s, "item.stone_axe", v.id);
      s.stock["res.wood"] = 0;
      run(s, DAY * 3);
      return s.stock["res.wood"] ?? 0;
    };
    const ratio = gathered(true) / gathered(false);
    expect(ratio).toBeGreaterThan(1.7);
    expect(ratio).toBeLessThan(2.1);
  });
});

describe("tool crafting", () => {
  it("the carpentry makes missing tools, but not from the wood reserve", () => {
    const s = new_game(85);
    only_job(s, "job.woodcutter");
    s.stock["res.stone"] = 20;
    s.stock["res.wood"] = 2 + CONFIG.tools.reserve["res.wood"];
    expect(next_craft(s, "building.workshop")?.id).toBe("item.stone_axe");
    s.stock["res.wood"] = CONFIG.tools.reserve["res.wood"];
    expect(next_craft(s, "building.workshop")).toBeNull();
  });

  it("once every worker has a tool plus a spare, only upgrades are wanted", () => {
    const s = new_game(86);
    const v = only_job(s, "job.woodcutter");
    give(s, "item.stone_axe", v.id);
    give(s, "item.stone_axe");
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
