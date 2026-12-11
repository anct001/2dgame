// Rules taken from the world codex (seasons, storms, bush fruiting, spoilage).
import { describe, expect, it } from "vitest";
import codex from "../codex/data/codex.json";
import { CONFIG, ITEMS, JOBS, TERRAIN, def } from "../src/sim/content";
import { alive } from "../src/sim/queries";
import { run } from "../src/sim/sim";
import { acting_job } from "../src/sim/systems/work";
import { food_daily } from "../src/sim/food";
import { new_game } from "../src/sim/sim";
import { daily_system } from "../src/sim/systems/daily";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;
const DPS = CONFIG.time.days_per_season;

function day(s: GameState, d: number): void {
  s.world.tick = d * DAY;
  daily_system(s);
}

const count = (s: GameState, t: string): number => s.tiles.terrain.filter((x) => x === t).length;

describe("codex rules", () => {
  it("a season lasts 15 days", () => {
    expect(DPS).toBe(15);
  });

  it("exactly one storm each autumn, leaving 3-8 driftwood on the sand", () => {
    for (const seed of [1, 2, 3]) {
      const s = new_game(seed);
      // World gen already scatters driftwood (codex spawn); count only what the storm adds.
      const before = count(s, "terrain.driftwood");
      for (let d = 2 * DPS; d < 3 * DPS; d++) day(s, d);
      expect(s.log.filter((e) => e.event_def_id === "event.storm").length).toBe(1);
      const n = count(s, "terrain.driftwood") - before;
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(8);
    }
  });

  it("berry bushes regrow only in summer and are full by mid-summer", () => {
    const s = new_game(7);
    const bush = s.tiles.terrain.indexOf("terrain.bush");
    s.tiles.resource[bush] = 0;
    for (let d = 1; d < DPS; d++) day(s, d);
    expect(s.tiles.resource[bush]).toBe(0);
    for (let d = DPS; d <= DPS + 7; d++) day(s, d);
    expect(s.tiles.resource[bush]).toBe(12);
  });

  it("berries spoil within about three days in the open; herbs slowly", () => {
    const s = new_game(8);
    s.stock["res.berries"] = 30;
    s.stock["res.herbs"] = 10;
    food_daily(s);
    expect(s.stock["res.berries"]).toBeLessThan(30 * 0.75);
    expect(s.stock["res.herbs"]).toBeCloseTo(9, 0);
  });
});

interface Ent {
  kind: string;
  id: string;
  props?: Record<string, unknown>;
  harvest?: { drops?: { qty: number }[]; uses?: number; ticks?: number }[];
  growth?: { regrow_days?: number };
}
const entity = (key: string): Ent | undefined =>
  (codex.entities as Ent[]).find((e) => `${e.kind}:${e.id}` === key);

describe("codex overlay", () => {
  it("game numbers come from the codex file", () => {
    const bush = entity("plant:berry_bush")!.harvest![0]!;
    expect(def(TERRAIN, "terrain.bush").amount).toBe(bush.drops![0]!.qty * bush.uses!);
    expect(def(JOBS, "job.forager").rate).toBeCloseTo(bush.drops![0]!.qty / bush.ticks!);
    const wreck = entity("object:shipwreck")!.harvest![0]!;
    expect(def(TERRAIN, "terrain.wreck").amount).toBe(wreck.drops![0]!.qty * wreck.uses!);
    const fish = entity("creature:fish_school")!;
    expect(def(TERRAIN, "terrain.fish").regen_per_day).toBeCloseTo(12 / fish.growth!.regrow_days!);
    expect(CONFIG.time.days_per_season).toBe(entity("climate:summer")!.props!.season_days);
    expect(def(ITEMS, "item.stone_axe").work_mult).toBe(2);
    // Hardness gate: trees 3 and boulders 6 from the codex; ore veins take the pickaxe's power (6).
    expect(CONFIG.tools.hand_power).toBe(codex.meta.hand_power);
    expect(def(TERRAIN, "terrain.forest").hardness).toBe(3);
    expect(def(TERRAIN, "terrain.rock").hardness).toBe(6);
    expect(def(TERRAIN, "terrain.ore").hardness).toBe(6);
    expect(def(TERRAIN, "terrain.bush").hardness).toBe(0); // picked, hardness ignored
    expect(def(ITEMS, "item.stone_axe").tool_power).toBe(4);
    expect(def(ITEMS, "item.stone_pick").tool_power).toBe(6);
  });
});

describe("landing coast", () => {
  it("4-8 wreck pieces on the beach near camp and 4-8 fish schools beside the sand", () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = new_game(seed);
      const wreck = count(s, "terrain.wreck");
      expect(wreck).toBeGreaterThanOrEqual(4);
      expect(wreck).toBeLessThanOrEqual(8);
      const fish = count(s, "terrain.fish");
      expect(fish).toBeGreaterThanOrEqual(4);
      expect(fish).toBeLessThanOrEqual(8);
      expect(s.stock["res.wreck_debris"] ?? 0).toBe(0);
    }
  });

  it("salvagers strip the wreck, then forage; it never comes back", () => {
    const s = new_game(11);
    const v = alive(s).find((x) => x.job_id === "job.salvager")!;
    expect(acting_job(v, s)?.id).toBe("job.salvager");
    run(s, DAY * 2);
    expect(s.stock["res.wreck_debris"] ?? 0).toBeGreaterThan(3);
    s.tiles.resource.forEach((_, i) => {
      if (s.tiles.terrain[i] === "terrain.wreck") s.tiles.resource[i] = 0;
    });
    expect(acting_job(v, s)?.id).toBe("job.forager");
  });

  it("fishers need a rod; with one they bring in fish", () => {
    const s = new_game(12);
    for (const x of alive(s)) x.job_id = null;
    const v = alive(s)[0]!;
    v.job_id = "job.fisher";
    expect(acting_job(v, s)?.id).toBe("job.forager");
    s.items.push({
      id: s.world.next_id++,
      def_id: "item.fishing_rod",
      quality: 1,
      owner_villager_id: v.id,
      made_tick: 0,
      durability: 240,
    });
    expect(acting_job(v, s)?.id).toBe("job.fisher");
    run(s, DAY * 2);
    expect(s.progress.counters["gathered.res.fish"] ?? 0).toBeGreaterThan(5); // some got eaten
  });
});
