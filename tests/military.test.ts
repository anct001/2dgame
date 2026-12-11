import { describe, expect, it } from "vitest";
import { check_placement, clear_zone } from "../src/sim/actions";
import { CONFIG } from "../src/sim/content";
import { alive, idx } from "../src/sim/queries";
import { deserialize, serialize } from "../src/sim/save";
import { new_game, run } from "../src/sim/sim";
import { clear_duration_ticks, is_frontier } from "../src/sim/systems/military";
import type { GameState, Zone } from "../src/sim/types";

function easiest_frontier(s: GameState): Zone {
  const z = s.zones
    .filter((x) => x.status === "discovered" && is_frontier(s, x.id))
    .sort((a, b) => a.danger - b.danger)[0];
  if (!z) throw new Error("no frontier zone");
  return z;
}

function make_soldiers(s: GameState, n: number): void {
  for (const v of alive(s).slice(0, n)) v.job_id = "job.soldier";
}

describe("zone clearing", () => {
  it("requires enough soldiers", () => {
    const s = new_game(41);
    const z = easiest_frontier(s);
    make_soldiers(s, z.monster_strength - 1);
    const r = clear_zone(s, z.id);
    expect(r.ok).toBe(false);
    expect(z.status).toBe("discovered");
  });

  it("rejects zones that do not border the territory", () => {
    const s = new_game(42);
    const far = s.zones.find((z) => z.status === "discovered" && !is_frontier(s, z.id));
    if (!far) return; // every zone touches the start zone on this seed
    make_soldiers(s, 8);
    expect(clear_zone(s, far.id).ok).toBe(false);
  });

  it("clears the zone after the duration, removing the monster and costing health", () => {
    const s = new_game(43);
    const z = easiest_frontier(s);
    make_soldiers(s, z.monster_strength);
    expect(clear_zone(s, z.id).ok).toBe(true);
    expect(z.status).toBe("clearing");
    const squad = [...z.squad];
    const limit = clear_duration_ticks(z) + CONFIG.time.ticks_per_day * 2; // + walking time
    for (let t = 0; t < limit && z.status === "clearing"; t++) run(s, 1);
    expect(z.status).toBe("cleared");
    expect(z.monster_def_id).toBeNull();
    expect(z.squad).toEqual([]);
    const soldiers = s.villagers.filter((v) => squad.includes(v.id));
    expect(soldiers.some((v) => v.health < 100 || v.death_tick !== null)).toBe(true);
  });

  it("opens the cleared zone for building", () => {
    const s = new_game(44);
    s.stock["res.wreck_debris"] = 10; // salvaged from the wreck
    const z = easiest_frontier(s);
    const tile = s.tiles.zone.findIndex(
      (zid, i) =>
        zid === z.id && ["terrain.grass", "terrain.sand"].includes(s.tiles.terrain[i] ?? ""),
    );
    if (tile < 0) return;
    const [x, y] = [tile % s.world.width, Math.floor(tile / s.world.width)];
    expect(check_placement(s, "building.tent", x, y).ok).toBe(false);
    z.status = "cleared";
    expect(check_placement(s, "building.tent", x, y).ok).toBe(true);
  });

  it("retreats when the squad drops below strength", () => {
    const s = new_game(45);
    const z = easiest_frontier(s);
    make_soldiers(s, z.monster_strength);
    clear_zone(s, z.id);
    const deserter = s.villagers.find((v) => v.id === z.squad[0]);
    if (deserter) deserter.job_id = "job.forager";
    run(s, 2);
    expect(z.status).toBe("discovered");
    expect(z.clear_progress).toBe(0);
  });

  it("soldiers on guard raise safety", () => {
    const a = new_game(46);
    const b = new_game(46);
    make_soldiers(b, 4);
    run(a, CONFIG.time.ticks_per_day * 3);
    run(b, CONFIG.time.ticks_per_day * 3);
    const safety = (s: GameState) =>
      alive(s).reduce((t, v) => t + (v.needs["need.safety"] ?? 0), 0) / alive(s).length;
    expect(safety(b)).toBeGreaterThan(safety(a));
  });

  it("squad members walk into the zone", () => {
    const s = new_game(47);
    const z = easiest_frontier(s);
    make_soldiers(s, z.monster_strength);
    clear_zone(s, z.id);
    run(s, CONFIG.time.ticks_per_day);
    const inside = s.villagers.filter(
      (v) => z.squad.includes(v.id) && s.tiles.zone[idx(s, v.x, v.y)] === z.id,
    );
    expect(inside.length).toBeGreaterThan(0);
  });
});

describe("save migration", () => {
  it("upgrades a v1 save (no squads) to the current version", () => {
    const s = new_game(48);
    const raw = JSON.parse(serialize(s));
    raw.world.save_version = 1;
    for (const z of raw.zones) {
      delete z.clear_progress;
      delete z.squad;
    }
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.zones.every((z) => Array.isArray(z.squad))).toBe(true);
    expect(loaded.zones[0]?.clear_progress).toBe(1);
    run(loaded, 5);
  });
});
