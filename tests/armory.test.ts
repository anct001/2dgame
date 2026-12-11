import { describe, expect, it } from "vitest";
import { change_job_count, check_placement, clear_zone, place_building } from "../src/sim/actions";
import { CONFIG, ITEMS, def } from "../src/sim/content";
import { alive, unworked_resources } from "../src/sim/queries";
import { deserialize, serialize } from "../src/sim/save";
import { new_game, run } from "../src/sim/sim";
import {
  armory_system,
  craft_shortfall,
  next_craft,
  power_of,
  rank_fighters,
  weapon_of,
} from "../src/sim/systems/armory";
import { border_contacts, defense, resolve_raid } from "../src/sim/systems/border";
import { grant_renown, hero_joy_bonus } from "../src/sim/systems/heroes";
import { clear_duration_ticks, free_power, is_frontier } from "../src/sim/systems/military";
import type { GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;

function give_item(s: GameState, def_id: string, quality = 1): void {
  s.items.push({ id: s.world.next_id++, def_id, quality, owner_villager_id: null, made_tick: 0 });
}

function build_active(s: GameState, def_id: string): void {
  for (let y = 0; y < s.world.height; y++)
    for (let x = 0; x < s.world.width; x++)
      if (check_placement(s, def_id, x, y).ok) {
        place_building(s, def_id, x, y);
        const b = s.buildings.at(-1);
        if (b) [b.status, b.build_progress] = ["active", 1];
        return;
      }
  throw new Error(`no spot for ${def_id}`);
}

describe("smithing", () => {
  it("a smith at a smithy forges a weapon for an unarmed soldier, paying its cost", () => {
    const s = new_game(61);
    s.stock["res.wood"] = 40;
    s.stock["res.stone"] = 30;
    build_active(s, "building.smithy");
    const [a, b] = alive(s);
    if (!a || !b) throw new Error("need villagers");
    for (const v of alive(s)) v.job_id = null; // isolate: nobody else gathers stone
    a.job_id = "job.soldier";
    b.job_id = "job.smith";
    const stone = s.stock["res.stone"] ?? 0;
    run(s, DAY * 2);
    expect(s.items.length).toBeGreaterThan(0);
    expect(s.stock["res.stone"] ?? 0).toBeLessThan(stone);
    expect(weapon_of(s, a.id)).toBeDefined();
  });

  it("forges the best affordable weapon and stops when the armory is stocked", () => {
    const s = new_game(62);
    for (const v of alive(s)) v.job_id = null; // no tool users: the smith only weighs weapons
    for (const v of alive(s).slice(0, 2)) v.job_id = "job.soldier";
    s.stock["res.ore"] = 10;
    s.stock["res.wood"] = 10;
    s.stock["res.stone"] = 10;
    expect(next_craft(s, "building.smithy")?.id).toBe("item.iron_sword");
    s.stock["res.ore"] = 0;
    expect(next_craft(s, "building.smithy")?.id).toBe("item.spear");
    for (let k = 0; k < 2 + CONFIG.armory.spare_weapons; k++) give_item(s, "item.iron_sword");
    expect(next_craft(s, "building.smithy")).toBeNull();
  });

  it("once stocked with spears, waits for ore instead of forging more spears", () => {
    const s = new_game(63);
    for (const v of alive(s)) v.job_id = null;
    for (const v of alive(s).slice(0, 2)) v.job_id = "job.soldier";
    for (let k = 0; k < 2 + CONFIG.armory.spare_weapons; k++) give_item(s, "item.spear");
    [s.stock["res.ore"], s.stock["res.wood"], s.stock["res.stone"]] = [0, 10, 10];
    expect(next_craft(s, "building.smithy")).toBeNull();
    s.stock["res.ore"] = 10;
    expect(next_craft(s, "building.smithy")?.id).toBe("item.iron_sword");
  });

  it("refunds materials when a smith is reassigned mid-forge", () => {
    const s = new_game(63);
    const v = alive(s).at(-1);
    if (!v) throw new Error();
    v.job_id = "job.smith";
    s.tasks.push({
      villager_id: v.id,
      kind: "craft",
      target_x: 0,
      target_y: 0,
      target_building_id: null,
      progress: 3,
      item_def_id: "item.spear",
    });
    const wood = s.stock["res.wood"] ?? 0;
    expect(change_job_count(s, "job.smith", -1).ok).toBe(true);
    expect(s.stock["res.wood"]).toBe(wood + (def(ITEMS, "item.spear").cost["res.wood"] ?? 0));
  });
});

describe("equipment and power", () => {
  it("soldiers equip the best free weapon; others give theirs back", () => {
    const s = new_game(64);
    const [a, b] = alive(s);
    if (!a || !b) throw new Error();
    a.job_id = "job.soldier";
    give_item(s, "item.spear");
    give_item(s, "item.iron_sword");
    armory_system(s);
    expect(weapon_of(s, a.id)?.def_id).toBe("item.iron_sword");
    expect(power_of(s, a)).toBe(CONFIG.armory.base_soldier_power + 2);
    a.job_id = "job.forager";
    armory_system(s);
    expect(weapon_of(s, a.id)).toBeUndefined();
    expect(power_of(s, b)).toBe(CONFIG.armory.base_soldier_power);
  });

  it("weapons raise border defense", () => {
    const s = new_game(65);
    alive(s)[0]!.job_id = "job.soldier";
    const bare = defense(s);
    give_item(s, "item.iron_sword");
    armory_system(s);
    expect(defense(s)).toBeGreaterThan(bare);
  });

  it("one well-armed soldier can match a zone needing 2 bare soldiers", () => {
    const s = new_game(66);
    const z = s.zones
      .filter((x) => x.status === "discovered" && is_frontier(s, x.id))
      .sort((a, b) => a.danger - b.danger)[0];
    if (!z) throw new Error();
    z.monster_strength = 3;
    alive(s)[0]!.job_id = "job.soldier";
    expect(clear_zone(s, z.id).ok).toBe(false);
    give_item(s, "item.iron_sword");
    armory_system(s);
    expect(free_power(s)).toBe(3);
    expect(clear_zone(s, z.id).ok).toBe(true);
    expect(z.squad).toHaveLength(1);
  });
});

describe("heroes", () => {
  it("renown past the threshold makes a titled hero with a power bonus", () => {
    const s = new_game(67);
    const v = alive(s)[0]!;
    v.job_id = "job.soldier";
    const before = power_of(s, v);
    grant_renown(s, v, CONFIG.heroes.renown_to_hero, "monster.giant_boar");
    expect(s.heroes).toHaveLength(1);
    expect(s.heroes[0]?.title).toBe(`${v.name} Boar-Slayer`);
    expect(power_of(s, v)).toBe(before + CONFIG.heroes.power_bonus);
    expect(hero_joy_bonus(s)).toBe(CONFIG.heroes.joy_bonus_each);
    grant_renown(s, v, 50, null); // no double promotion
    expect(s.heroes).toHaveLength(1);
  });

  it("clearing a zone earns renown for the squad", () => {
    const s = new_game(68);
    const z = s.zones
      .filter((x) => x.status === "discovered" && is_frontier(s, x.id))
      .sort((a, b) => a.danger - b.danger)[0];
    if (!z) throw new Error();
    for (const v of alive(s).slice(0, z.monster_strength)) v.job_id = "job.soldier";
    expect(clear_zone(s, z.id).ok).toBe(true);
    const squad = [...z.squad];
    for (let t = 0; t < clear_duration_ticks(z) + DAY * 2 && z.status === "clearing"; t++)
      run(s, 1);
    expect(z.status).toBe("cleared");
    const fame = s.villagers
      .filter((v) => squad.includes(v.id))
      .map((v) => v.renown)
      .sort((a, b) => b - a);
    expect(fame[0]).toBe(z.danger * CONFIG.heroes.renown_lead_per_danger);
    expect(
      fame.slice(1).every((r) => r === z.danger * CONFIG.heroes.renown_member_per_danger),
    ).toBe(true);
  });

  it("repelling a raid earns renown, most of it for the strongest guard", () => {
    const s = new_game(69);
    const [zone_id, tiles] = [...border_contacts(s).entries()][0] ?? [];
    const z = s.zones.find((x) => x.id === zone_id);
    if (!z || !tiles?.[0]) throw new Error();
    for (const v of alive(s).slice(0, 6)) v.job_id = "job.soldier";
    resolve_raid(s, z, tiles[0]);
    const H = CONFIG.heroes;
    const fame = alive(s)
      .slice(0, 6)
      .map((v) => v.renown)
      .sort((x, y) => y - x);
    expect(fame[0]).toBeCloseTo(z.danger * H.renown_raid_lead_per_danger);
    expect(
      fame.slice(1).every((r) => Math.abs(r - z.danger * H.renown_raid_member_per_danger) < 1e-9),
    ).toBe(true);
  });

  it("equal fighters: glory goes to the more renowned one", () => {
    const s = new_game(70);
    const [a, b] = alive(s);
    if (!a || !b) throw new Error();
    [a.job_id, b.job_id] = ["job.soldier", "job.soldier"];
    b.renown = 5;
    expect(rank_fighters(s, [a, b])[0]?.id).toBe(b.id);
  });
});

describe("save v3", () => {
  it("migrates a v2 save (no items/heroes/renown)", () => {
    const s = new_game(70);
    const raw = JSON.parse(serialize(s));
    raw.world.save_version = 2;
    delete raw.items;
    delete raw.heroes;
    for (const v of raw.villagers) delete v.renown;
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.items).toEqual([]);
    expect(loaded.heroes).toEqual([]);
    expect(loaded.villagers.every((v) => v.renown === 0)).toBe(true);
    run(loaded, 5);
  });

  it("generates some ore in the start zone", () => {
    const s = new_game(71);
    const ore = s.tiles.terrain.filter((t, i) => t === "terrain.ore" && s.tiles.zone[i] === 0);
    expect(ore.length).toBeGreaterThanOrEqual(CONFIG.map.start_zone_min_tiles["terrain.ore"]);
  });
});

describe("shortage hints", () => {
  it("reports what the smith is waiting for", () => {
    const s = new_game(71);
    for (const v of alive(s).slice(0, 2)) v.job_id = "job.soldier";
    [s.stock["res.ore"], s.stock["res.wood"], s.stock["res.stone"]] = [0, 0, 10];
    expect(craft_shortfall(s)).toEqual(["res.wood"]);
    s.stock["res.wood"] = 10;
    expect(craft_shortfall(s)).toEqual([]);
  });

  it("flags a low resource nobody gathers", () => {
    const s = new_game(72);
    for (const v of alive(s)) if (v.job_id === "job.woodcutter") v.job_id = null;
    s.stock["res.wood"] = 0;
    expect(unworked_resources(s).has("res.wood")).toBe(true);
    const v = alive(s)[0];
    if (v) v.job_id = "job.woodcutter";
    expect(unworked_resources(s).has("res.wood")).toBe(false);
    expect(unworked_resources(s).has("res.wreck_debris")).toBe(false);
  });
});
