import { describe, expect, it } from "vitest";
import codex from "../codex/data/codex.json";
import { build_fence, place_building } from "../src/sim/actions";
import { CONFIG, EVENTS, def } from "../src/sim/content";
import { rabbit_mult, rabbits_near } from "../src/sim/field_pests";
import { deserialize, serialize } from "../src/sim/save";
import { new_game } from "../src/sim/sim";
import type { Building, GameState } from "../src/sim/types";
import { nearest_spot } from "./place_near";

const R = CONFIG.farming.rabbits;

function field(s: GameState): Building {
  Object.assign(s.stock, { "res.wood": 50, "res.stone": 50, "res.wreck_debris": 50 });
  s.progress.unlocked.push("tech.farming");
  place_building(s, "building.farm", ...nearest_spot(s, "building.farm"));
  const b = s.buildings.at(-1)!;
  [b.status, b.build_progress, b.built_tick] = ["active", 1, 1];
  b.field!.crop_id = "crop.wheat";
  // No wild rabbits; the test places its own.
  s.tiles.terrain.forEach((t, i) => {
    if (t === R.terrain) s.tiles.resource[i] = 0;
  });
  return b;
}

/** Put a live rabbit `d` tiles right of the field's footprint. */
function rabbit_at(s: GameState, b: Building, d: number): number {
  const i = (b.y + 1) * s.world.width + b.x + 3 - 1 + d;
  s.tiles.terrain[i] = R.terrain;
  s.tiles.resource[i] = 1;
  return i;
}

describe("rabbits and fences (codex i20)", () => {
  it("cut an unfenced field's harvest by the codex factor", () => {
    const i20 = codex.interactions.find((x) => x.id === "i20")!;
    expect(R.yield_mult).toBe((i20.do[0] as { value: number }).value);
    const s = new_game(5);
    const b = field(s);
    expect(rabbit_mult(s, b, b.field!)).toBe(1);
    rabbit_at(s, b, R.reach);
    expect(rabbits_near(s, b)).toBe(true);
    expect(rabbit_mult(s, b, b.field!)).toBe(R.yield_mult);
    expect(s.log.at(-1)?.text).toMatch(/^Rabbits ate into the wheat/);
  });

  it("are kept out by a fence; hunted-out rabbits are no threat either", () => {
    const s = new_game(5);
    const b = field(s);
    const i = rabbit_at(s, b, 1);
    s.tiles.resource[i] = 0;
    expect(rabbit_mult(s, b, b.field!)).toBe(1);
    s.tiles.resource[i] = 1;
    s.stock["res.wood"] = 100;
    expect(build_fence(s, b.id).ok).toBe(true);
    expect(s.stock["res.wood"]).toBe(100 - (R.fence_cost["res.wood"] ?? 0));
    expect(build_fence(s, b.id).ok).toBe(false);
    expect(rabbit_mult(s, b, b.field!)).toBe(1);
  });

  it("a fence needs the wood", () => {
    const s = new_game(5);
    const b = field(s);
    s.stock["res.wood"] = 0;
    expect(build_fence(s, b.id).ok).toBe(false);
    expect(b.field!.fenced).toBe(false);
  });

  it("old saves get unfenced fields", () => {
    const s = new_game(5);
    const b = field(s);
    const raw = JSON.parse(serialize(s));
    raw.world.save_version = 8;
    delete raw.buildings.find((x: Building) => x.id === b.id).field.fenced;
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.buildings.find((x) => x.id === b.id)?.field?.fenced).toBe(false);
  });
});

describe("rats in fields", () => {
  it("are an event that eats part of one growing field (a fence doesn't stop them)", () => {
    const e = def(EVENTS, "event.field_rats");
    expect(e.conditions.growing_fields).toBe(true);
    expect(e.effects.field_yield?.scope).toBe("one");
    expect(e.effects.field_yield?.mult).toBeLessThan(1);
  });
});
