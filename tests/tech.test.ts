import { describe, expect, it } from "vitest";
import { check_placement, place_building, set_research } from "../src/sim/actions";
import { CONFIG } from "../src/sim/content";
import { spoil_rate } from "../src/sim/food";
import { alive, capacity } from "../src/sim/queries";
import { deserialize, serialize } from "../src/sim/save";
import { new_game, run } from "../src/sim/sim";
import { tool_candidates } from "../src/sim/systems/tools";
import { available_research, research_system, techniques_daily } from "../src/sim/tech";
import { count, has_tech } from "../src/sim/tech_effects";
import type { Building, GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;

function active(s: GameState, def_id: string): Building {
  Object.assign(s.stock, { "res.wood": 60, "res.stone": 60, "res.wreck_debris": 20 });
  for (let y = 0; y < s.world.height; y++)
    for (let x = 0; x < s.world.width; x++)
      if (check_placement(s, def_id, x, y).ok) {
        place_building(s, def_id, x, y);
        const b = s.buildings.at(-1)!;
        [b.status, b.build_progress, b.built_tick] = ["active", 1, 1];
        return b;
      }
  throw new Error(`no spot for ${def_id}`);
}

describe("techniques", () => {
  it("unlock themselves from activity counters and gate buildings", () => {
    const s = new_game(91);
    s.stock["res.wood"] = 60;
    s.stock["res.wreck_debris"] = 20;
    const fits = () => {
      for (let y = 0; y < s.world.height; y++)
        for (let x = 0; x < s.world.width; x++)
          if (check_placement(s, "building.farm", x, y).ok) return true;
      return false;
    };
    expect(fits()).toBe(false);
    expect(check_placement(s, "building.farm", 0, 0)).toEqual({ ok: false, reason: "Requires Farming." });
    count(s, "gathered.res.berries", 30);
    techniques_daily(s);
    expect(has_tech(s, "tech.farming")).toBe(true);
    expect(s.log.at(-1)?.text).toMatch(/Farming: fields can be built/);
    expect(fits()).toBe(true);
  });

  it("foragers discover farming within the first days", () => {
    const s = new_game(92);
    run(s, DAY * 6);
    expect(has_tech(s, "tech.farming")).toBe(true);
  });

  it("crop rotation needs farming, three harvests and a bean crop", () => {
    const s = new_game(93);
    count(s, "harvests", 3);
    count(s, "harvest.crop.beans");
    techniques_daily(s);
    expect(has_tech(s, "tech.crop_rotation")).toBe(false);
    s.progress.unlocked.push("tech.farming");
    techniques_daily(s);
    expect(has_tech(s, "tech.crop_rotation")).toBe(true);
  });
});

describe("research", () => {
  it("scholars at a study hall turn knowledge into the chosen research", () => {
    const s = new_game(94);
    s.progress.unlocked.push("tech.farming", "tech.stonework");
    active(s, "building.study_hall");
    expect(set_research(s, "tech.better_granary").ok).toBe(false); // needs pottery first
    expect(set_research(s, "tech.irrigation").ok).toBe(true);
    for (const v of alive(s)) v.job_id = null;
    alive(s)[0]!.job_id = "job.scholar";
    for (let d = 0; d < 15 && !has_tech(s, "tech.irrigation"); d++) run(s, DAY);
    expect(has_tech(s, "tech.irrigation")).toBe(true);
    expect(s.progress.research).toBeNull();
    expect(s.log.some((e) => /^Irrigation:/.test(e.text))).toBe(true);
  });

  it("banks knowledge when nothing is chosen, and spends it later", () => {
    const s = new_game(95);
    s.progress.unlocked.push("tech.stonework");
    s.progress.knowledge = 80;
    research_system(s);
    expect(s.progress.knowledge).toBe(80);
    set_research(s, "tech.pottery");
    research_system(s);
    expect(has_tech(s, "tech.pottery")).toBe(true);
    expect(s.progress.knowledge).toBe(30);
  });

  it("steel needs twenty smithy pieces, then unlocks steel tools", () => {
    const s = new_game(96);
    expect(available_research(s).some((t) => t.id === "tech.steel")).toBe(false);
    count(s, "made.building.smithy", 20);
    expect(available_research(s).some((t) => t.id === "tech.steel")).toBe(true);
    for (const v of alive(s)) v.job_id = null;
    alive(s)[0]!.job_id = "job.woodcutter";
    expect(tool_candidates(s).map((d) => d.id)).not.toContain("item.steel_axe");
    s.progress.unlocked.push("tech.steel");
    expect(tool_candidates(s)[0]?.id).toBe("item.steel_axe");
  });
});

describe("effects", () => {
  it("pottery cuts spoilage; the improved granary stores more and spoils less", () => {
    const s = new_game(97);
    s.stock["res.berries"] = 50;
    const before = spoil_rate(s, "res.berries");
    s.progress.unlocked.push("tech.pottery");
    expect(spoil_rate(s, "res.berries")).toBeCloseTo(before * 0.7);
    active(s, "building.granary");
    const cap = capacity(s, "res.grain");
    s.stock["res.grain"] = 300;
    const g = spoil_rate(s, "res.grain");
    s.progress.unlocked.push("tech.better_granary");
    expect(capacity(s, "res.grain")).toBe(cap + 100);
    expect(spoil_rate(s, "res.grain")).toBeLessThan(g);
  });

  it("charcoal burners turn wood into coal and stop when wood runs out", () => {
    const s = new_game(98);
    s.progress.unlocked.push("tech.steel");
    active(s, "building.charcoal_kiln");
    for (const v of alive(s)) v.job_id = null;
    alive(s)[0]!.job_id = "job.charcoal_burner";
    s.stock["res.wood"] = 6;
    run(s, DAY * 6);
    expect(s.stock["res.coal"]).toBeCloseTo(2, 0);
    expect(s.stock["res.wood"]).toBeLessThan(0.5);
  });
});

describe("save v6", () => {
  it("old saves keep farming, carpentry and stonework", () => {
    const s = new_game(99);
    const raw = JSON.parse(serialize(s));
    raw.world.save_version = 5;
    delete raw.progress;
    const back = deserialize(JSON.stringify(raw));
    expect(back.progress.unlocked).toEqual(["tech.farming", "tech.carpentry", "tech.stonework"]);
    expect(back.progress.research).toBeNull();
  });
});
