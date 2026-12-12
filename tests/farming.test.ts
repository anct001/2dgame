import { nearest_spot } from "./place_near";
import { describe, expect, it } from "vitest";
import { place_building, set_field_plan } from "../src/sim/actions";
import { CONFIG, CROPS } from "../src/sim/content";
import {
  apply_field_yield,
  choose_crop,
  days_to_ripe,
  farming_daily,
  free_room,
  new_field,
} from "../src/sim/farming";
import { alive } from "../src/sim/queries";
import { deserialize, serialize } from "../src/sim/save";
import { new_game, run } from "../src/sim/sim";
import type { Building, GameState } from "../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;
const crop = (id: string) => CROPS.get(id)!;

function active_field(s: GameState, def_id = "building.farm"): Building {
  s.stock["res.wood"] = 50;
  s.stock["res.stone"] = 50;
  s.stock["res.wreck_debris"] = 50;
  s.progress.unlocked.push("tech.farming", "tech.stonework");
  place_building(s, def_id, ...nearest_spot(s, def_id));
  const b = s.buildings.at(-1)!;
  [b.status, b.build_progress, b.built_tick] = ["active", 1, 1];
  return b;
}

describe("crop choice", () => {
  it("auto sows wheat in early spring, turnip in early autumn, nothing late in autumn", () => {
    const f = new_field();
    expect(choose_crop(f, 0)).toBe("crop.wheat");
    expect(choose_crop(f, 30)).toBe("crop.turnip"); // only the quickest crop ripens before winter
    expect(choose_crop(f, 32)).toBeNull();
    expect(choose_crop(f, 50)).toBeNull();
  });

  it("rotates in beans on tired soil and avoids repeating the last crop", () => {
    const f = new_field();
    f.fertility = 0.7;
    expect(choose_crop(f, 0)).toBe("crop.beans");
    f.fertility = 1;
    f.last_crop = "crop.wheat";
    expect(choose_crop(f, 0)).toBe("crop.turnip");
  });

  it("rushes the quickest crop when hungry, and honours a fixed plan only in season", () => {
    const f = new_field();
    expect(choose_crop(f, 0, true)).toBe("crop.turnip");
    f.plan = "crop.wheat";
    expect(choose_crop(f, 22)).toBeNull();
  });

  it("auto skips a crop whose harvest would not fit the stores; a fixed plan does not", () => {
    const f = new_field();
    const room = (r: number) => (res: string) => (res === "res.grain" ? r : 1000);
    expect(choose_crop(f, 0, false, room(1000))).toBe("crop.wheat");
    expect(choose_crop(f, 0, false, room(300))).toBe("crop.turnip"); // wheat ~450 grain
    // Nothing fits: the most meals per field-day that the room can take.
    const rooms = (grain: number, veg: number) => (res: string) =>
      res === "res.grain" ? grain : res === "res.vegetables" ? veg : 0;
    expect(choose_crop(f, 0, false, rooms(200, 130))).toBe("crop.turnip");
    expect(choose_crop(f, 0, false, rooms(200, 20))).toBe("crop.barley"); // same 200 grain, sooner
    f.plan = "crop.wheat";
    expect(choose_crop(f, 0, false, room(0))).toBe("crop.wheat");
  });

  it("free room counts what other growing fields will bring in", () => {
    const s = new_game(1);
    const [a, b] = [active_field(s), active_field(s)];
    const before = free_room(s, "res.grain", a.field!);
    Object.assign(b.field!, { stage: "growing", crop_id: "crop.wheat", fertility: 1 });
    expect(free_room(s, "res.grain", a.field!)).toBe(before - crop("crop.wheat").yield);
    expect(free_room(s, "res.grain", b.field!)).toBe(before);
  });

  it("winter stops every crop, hardy ones too (codex: winter growth 0)", () => {
    expect(days_to_ripe(crop("crop.cabbage"), 30)).toBeNull();
    expect(days_to_ripe(crop("crop.barley"), 30)).toBeNull();
    expect(days_to_ripe(crop("crop.turnip"), 30)).not.toBeNull();
  });
});

describe("field lifecycle", () => {
  it("two farmers plow, sow, grow and harvest; the crop drains fertility", () => {
    const s = new_game(5);
    const b = active_field(s);
    for (const z of s.zones) z.danger = 0; // no raids: on this map the field sits by the border
    b.field!.fenced = true; // rabbits have their own test
    // Room for the whole crop: a well-tended field next to camp outgrows camp + one granary.
    active_field(s, "building.granary");
    active_field(s, "building.granary");
    s.stock["res.berries"] = 60; // keep everyone fed; this test is about the field
    s.stock["res.grain"] = 0;
    for (const v of alive(s).slice(0, 2)) v.job_id = "job.farmer";
    set_field_plan(s, b.id, "crop.wheat");
    let harvested = false;
    for (let d = 0; d < 30 && !harvested; d++) {
      run(s, DAY);
      s.stock["res.berries"] = 60;
      harvested = s.log.some((e) => /Wheat harvest brought in/.test(e.text));
    }
    expect(harvested).toBe(true);
    expect(s.stock["res.grain"]).toBeGreaterThan(250);
    expect(b.field!.stage).toBe("fallow");
    expect(b.field!.last_crop).toBe("crop.wheat");
    expect(b.field!.fertility).toBeLessThan(1);
  });

  it("a ripe crop nobody harvests rots away", () => {
    const s = new_game(6);
    const f = active_field(s).field!;
    Object.assign(f, { stage: "ripe", crop_id: "crop.turnip", ripe_amount: 90, harvest_rate: 3 });
    for (let d = 0; d <= CONFIG.farming.ripe_max_days; d++) farming_daily(s);
    expect(f.stage).toBe("fallow");
    expect(s.log.some((e) => /Turnip rotted in the field/.test(e.text))).toBe(true);
  });

  it("drought halves growth; pests cut one field, frost spares hardy crops", () => {
    const s = new_game(7);
    const a = active_field(s).field!;
    const b = active_field(s).field!;
    s.world.tick = 5 * DAY; // spring
    Object.assign(a, { stage: "growing", crop_id: "crop.wheat", growth: 0 });
    Object.assign(b, { stage: "growing", crop_id: "crop.barley", growth: 0 });
    farming_daily(s);
    const normal = a.growth;
    s.world.drought_days = 3;
    farming_daily(s);
    expect(a.growth - normal).toBeCloseTo(normal * CONFIG.farming.drought_growth);
    expect(s.world.drought_days).toBe(2);
    apply_field_yield(s, { mult: 0.7, scope: "all", spare_frost_safe: true });
    expect(a.yield_mult).toBeCloseTo(0.7);
    expect(b.yield_mult).toBe(1);
    apply_field_yield(s, { mult: 0.6, scope: "one" });
    expect(a.yield_mult * b.yield_mult).toBeCloseTo(0.7 * 0.6); // exactly one field hit
  });
});

describe("save v5", () => {
  it("gives farms from a v4 save a fallow field", () => {
    const s = new_game(8);
    active_field(s);
    const raw = JSON.parse(serialize(s));
    raw.world.save_version = 4;
    delete raw.world.drought_days;
    delete raw.world.last_fired;
    for (const b of raw.buildings) delete b.field;
    const back = deserialize(JSON.stringify(raw));
    expect(back.buildings.at(-1)!.field?.stage).toBe("fallow");
    expect(back.world.drought_days).toBe(0);
    expect(back.world.last_fired).toEqual({});
  });
});
