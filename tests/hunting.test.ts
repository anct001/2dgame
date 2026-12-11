import { describe, expect, it } from "vitest";
import codex from "../codex/data/codex.json";
import { CONFIG, RESOURCES, TERRAIN, def } from "../src/sim/content";
import { alive } from "../src/sim/queries";
import { new_game, run } from "../src/sim/sim";
import { daily_system } from "../src/sim/systems/daily";
import { acting_job } from "../src/sim/systems/work";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;
const DPS = CONFIG.time.days_per_season;
const ANIMALS = ["terrain.deer", "terrain.rabbit", "terrain.fowl", "terrain.crab"];
const meat_drop = (id: string) =>
  (codex.entities.find((e) => e.kind === "creature" && e.id === id)?.harvest?.[0]?.drops?.[0]?.qty ?? 0);
const count = (s: GameState, t: string) => s.tiles.terrain.filter((x) => x === t).length;

describe("codex hunting", () => {
  it("takes meat per animal and meat spoilage from the codex", () => {
    expect(def(TERRAIN, "terrain.deer").amount).toBe(meat_drop("deer"));
    expect(def(TERRAIN, "terrain.rabbit").amount).toBe(meat_drop("rabbit"));
    expect(def(TERRAIN, "terrain.fowl").amount).toBe(meat_drop("wildfowl"));
    expect(def(TERRAIN, "terrain.crab").amount).toBe(meat_drop("crab"));
    const ticks = (codex.entities.find((e) => e.id === "meat")?.props as { spoil_ticks: number }).spoil_ticks;
    expect(def(RESOURCES, "res.meat").spoil_per_day).toBeCloseTo(DAY / ticks);
  });

  it("world gen places herds of every huntable animal", () => {
    const total = new Map<string, number>();
    for (let seed = 1; seed <= 6; seed++) {
      const s = new_game(seed);
      for (const a of ANIMALS) total.set(a, (total.get(a) ?? 0) + count(s, a));
    }
    for (const a of ANIMALS) expect(total.get(a), a).toBeGreaterThan(0);
  });

  it("a hunter brings in meat with bare hands (codex: no tool)", () => {
    const s = new_game(2);
    for (const v of alive(s)) v.job_id = null;
    const v = alive(s)[0]!;
    v.job_id = "job.hunter";
    expect(acting_job(v, s)?.id).toBe("job.hunter");
    run(s, DAY * 2);
    expect(s.progress.counters["gathered.res.meat"] ?? 0).toBeGreaterThan(2);
  });

  it("animals breed back in spring and summer, not in winter", () => {
    const regrown = (season: number) => {
      const s = new_game(2);
      s.tiles.terrain.forEach((t, i) => {
        if (ANIMALS.includes(t)) s.tiles.resource[i] = 0;
      });
      s.world.tick = (season * DPS + 5) * DAY; // mid-season (regrowth counts the day that ended)
      daily_system(s);
      return s.tiles.terrain.reduce((a, t, i) => a + (ANIMALS.includes(t) ? (s.tiles.resource[i] ?? 0) : 0), 0);
    };
    expect(regrown(0)).toBeGreaterThan(0);
    expect(regrown(3)).toBe(0);
  });
});
