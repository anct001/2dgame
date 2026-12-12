import { describe, expect, it } from "vitest";
import { CONFIG } from "../src/sim/content";
import { new_game } from "../src/sim/sim";
import {
  can_reinfest,
  reinfest,
  reinfest_system,
  settled_zones,
} from "../src/sim/systems/reinfest";
import type { GameState, Zone } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;
const R = CONFIG.reinfest;

/** The first monster zone, cleared at tick 0, with the clock past the grace period. */
function quiet_zone(s: GameState): Zone {
  const z = s.zones.find((x) => !x.coastal);
  if (!z) throw new Error("no monster zone");
  [z.status, z.cleared_tick] = ["cleared", 0];
  s.world.tick = (R.grace_days + 1) * DAY;
  return z;
}

describe("reinfestation", () => {
  it("monsters return to a quiet unsettled zone, one danger step stronger", () => {
    const s = new_game(111);
    const z = quiet_zone(s);
    z.danger = 2;
    expect(can_reinfest(s, z, settled_zones(s))).toBe(true);
    reinfest(s, z);
    expect(z.status).toBe("discovered");
    expect(z.danger).toBe(2 + R.danger_step);
    expect(z.monster_strength).toBe(z.danger * CONFIG.military.soldiers_per_danger);
    expect(z.monster_def_id).toBe("monster.giant_boar");
    expect(s.log.at(-1)?.text).toMatch(/moved back/);
  });

  it("not during the grace period after clearing", () => {
    const s = new_game(112);
    const z = quiet_zone(s);
    s.world.tick = (R.grace_days - 1) * DAY;
    expect(can_reinfest(s, z, settled_zones(s))).toBe(false);
  });

  it("a zone with a building on it is held for good", () => {
    const s = new_game(113);
    const z = quiet_zone(s);
    const tile = s.tiles.zone.findIndex((id) => id === z.id);
    s.tiles.building[tile] = 999;
    expect(can_reinfest(s, z, settled_zones(s))).toBe(false);
    for (let d = 0; d < 200; d++) reinfest_system(s);
    expect(z.status).toBe("cleared");
  });

  it("danger caps at the maximum and the start zone never returns", () => {
    const s = new_game(114);
    const z = quiet_zone(s);
    z.danger = R.max_danger;
    reinfest(s, z);
    expect(z.danger).toBe(R.max_danger);
    expect(z.monster_def_id).toBe("monster.troll");
    const home = s.zones[0];
    if (!home) throw new Error();
    expect(can_reinfest(s, home, new Set())).toBe(false);
  });
});

describe("coastal plain", () => {
  it("is monster-free from the start and never re-infested", () => {
    const s = new_game(111);
    const coast = s.zones.filter((z) => z.coastal);
    expect(coast.length).toBeGreaterThan(0);
    for (const z of coast) {
      expect(z.danger).toBe(0);
      expect(z.status).toBe("cleared");
    }
    s.world.tick = (R.grace_days + 1) * DAY;
    for (const z of coast) expect(can_reinfest(s, z, settled_zones(s))).toBe(false);
  });
});
