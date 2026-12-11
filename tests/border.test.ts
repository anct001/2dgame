import { describe, expect, it } from "vitest";
import { meals_in_store } from "../src/sim/food";
import { CONFIG } from "../src/sim/content";
import { alive } from "../src/sim/queries";
import { new_game, run } from "../src/sim/sim";
import {
  border_contacts,
  border_length,
  daily_raid_risk,
  defense,
  raid_chance,
  raid_strength,
  resolve_raid,
} from "../src/sim/systems/border";
import type { GameState, Zone } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;

function first_contact(s: GameState): { zone: Zone; tile: number } {
  const [zone_id, tiles] = [...border_contacts(s).entries()][0] ?? [];
  const zone = s.zones.find((z) => z.id === zone_id);
  if (!zone || !tiles?.[0]) throw new Error("no border");
  return { zone, tile: tiles[0] };
}

function make_soldiers(s: GameState, n: number): void {
  for (const v of alive(s).slice(0, n)) v.job_id = "job.soldier";
}

describe("border", () => {
  it("measures a border around the start zone", () => {
    const s = new_game(51);
    const c = border_contacts(s);
    expect(border_length(c)).toBeGreaterThan(0);
    expect(daily_raid_risk(c)).toBeGreaterThan(0);
    expect(daily_raid_risk(c)).toBeLessThan(1);
  });

  it("a longer border means a higher raid risk", () => {
    const short = new Map([[1, [1, 2, 3, 4, 5]]]);
    const long = new Map([
      [1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
      [2, [11, 12, 13, 14, 15]],
    ]);
    expect(raid_chance(10)).toBeGreaterThan(raid_chance(5));
    expect(raid_chance(10_000)).toBe(CONFIG.border.max_raid_chance);
    expect(border_length(long)).toBeGreaterThan(border_length(short));
    expect(daily_raid_risk(long)).toBeGreaterThan(daily_raid_risk(short));
  });

  it("enough guards repel a raid with no damage", () => {
    const s = new_game(53);
    const { zone, tile } = first_contact(s);
    make_soldiers(s, Math.ceil(raid_strength(zone) / CONFIG.border.defense_per_power));
    expect(defense(s)).toBeGreaterThanOrEqual(raid_strength(zone));
    const hp = alive(s).map((v) => v.health);
    const food = meals_in_store(s);
    resolve_raid(s, zone, tile);
    expect(alive(s).map((v) => v.health)).toEqual(hp);
    expect(meals_in_store(s)).toBe(food);
  });

  it("a breach wounds the nearest villager, steals some food (capped share) and lowers safety", () => {
    const s = new_game(54);
    const { zone, tile } = first_contact(s);
    const food = meals_in_store(s);
    const safety = alive(s)[0]?.needs["need.safety"] ?? 0;
    resolve_raid(s, zone, tile);
    const deficit = raid_strength(zone);
    expect(
      alive(s).some((v) => v.health === 100 - CONFIG.border.per_deficit.injury * deficit),
    ).toBe(true);
    const d = CONFIG.border.per_deficit;
    const stolen = Math.min(d.food_stolen * deficit, d.food_stolen_max_share * food);
    expect(meals_in_store(s)).toBeCloseTo(food - stolen);
    expect(alive(s)[0]?.needs["need.safety"] ?? 0).toBeLessThan(safety);
  });

  it("squads away do not defend", () => {
    const s = new_game(55);
    make_soldiers(s, 2);
    const home = defense(s);
    const zone = s.zones.find((z) => z.status === "discovered");
    if (!zone) return;
    zone.status = "clearing";
    zone.squad = alive(s)
      .filter((v) => v.job_id === "job.soldier")
      .map((v) => v.id);
    expect(defense(s)).toBe(home - 2 * CONFIG.border.defense_per_power);
  });

  it("no raids during the grace period", () => {
    const s = new_game(56);
    run(s, DAY * CONFIG.border.grace_days - 1);
    expect(s.log.some((e) => e.text.includes("border"))).toBe(false);
  });

  it("raids happen over a long run without guards", () => {
    const s = new_game(57);
    run(s, DAY * 40);
    expect(s.log.some((e) => e.text.includes("breaks through"))).toBe(true);
  });
});
