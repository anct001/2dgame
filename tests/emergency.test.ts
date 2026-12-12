import { describe, expect, it } from "vitest";
import { place_building } from "../src/sim/actions";
import { emergency_system } from "../src/sim/emergency";
import { alive } from "../src/sim/queries";
import { new_game } from "../src/sim/sim";
import { next_craft } from "../src/sim/systems/armory";
import { housing_system } from "../src/sim/systems/housing";
import { acting_job } from "../src/sim/systems/work";
import type { GameState } from "../src/sim/types";
import { nearest_spot } from "./place_near";

function everyone(s: GameState, job: string): void {
  for (const v of alive(s)) {
    v.job_id = job;
    delete v.emergency_job;
  }
}

function site(s: GameState): number {
  s.stock["res.wood"] = 99;
  const [x, y] = nearest_spot(s, "building.campfire");
  expect(place_building(s, "building.campfire", x, y).ok).toBe(true);
  return s.buildings[s.buildings.length - 1]!.id;
}

describe("emergency stand-ins", () => {
  it("a building site nobody builds gets one stand-in builder, who goes back when it is done", () => {
    const s = new_game(3);
    everyone(s, "job.forager");
    const id = site(s);
    emergency_system(s);
    const stand_ins = alive(s).filter((v) => v.emergency_job === "job.builder");
    expect(stand_ins).toHaveLength(1);
    const v = stand_ins[0]!;
    expect(v.job_id).toBe("job.forager"); // the player's choice is kept
    expect(acting_job(v, s)?.id).toBe("job.builder");
    expect(s.log.some((e) => e.text.includes("raise the waiting building"))).toBe(true);
    emergency_system(s); // no second stand-in for the same site
    expect(alive(s).filter((u) => u.emergency_job)).toHaveLength(1);

    const b = s.buildings.find((x) => x.id === id)!;
    b.status = "active";
    b.build_progress = 1;
    emergency_system(s);
    expect(v.emergency_job).toBeUndefined();
    expect(acting_job(v, s)?.id).not.toBe("job.builder");
  });

  it("no stand-in while the player has a builder", () => {
    const s = new_game(3);
    everyone(s, "job.forager");
    alive(s)[0]!.job_id = "job.builder";
    site(s);
    emergency_system(s);
    expect(alive(s).some((v) => v.emergency_job)).toBe(false);
  });

  it("only spare hands step in: farmers, soldiers and smiths keep their work", () => {
    const s = new_game(3);
    everyone(s, "job.soldier");
    site(s);
    emergency_system(s);
    expect(alive(s).some((v) => v.emergency_job)).toBe(false);
  });

  it("tools wanted with no toolmaker: a stand-in works at the wreck camp", () => {
    const s = new_game(3);
    everyone(s, "job.woodcutter"); // axes wanted
    s.stock["res.wood"] = 10;
    s.stock["res.wreck_debris"] = 5;
    expect(next_craft(s, "building.wreck_camp")).not.toBeNull();
    emergency_system(s);
    const v = alive(s).find((u) => u.emergency_job === "job.toolmaker");
    expect(v).toBeDefined();
    housing_system(s);
    expect(v!.workplace_id).toBe(s.buildings[0]!.id);
    expect(acting_job(v!, s)?.id).toBe("job.toolmaker");
  });
});
