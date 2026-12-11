import { describe, expect, it } from "vitest";
import codex from "../codex/data/codex.json";
import { TERRAIN, def } from "../src/sim/content";
import { move_cost, search, step_toward } from "../src/sim/pathfind";
import { new_game } from "../src/sim/sim";
import type { GameState } from "../src/sim/types";

const codex_cost = (id: string) =>
  (codex.entities.find((e) => e.kind === "terrain" && e.id === id)?.props as { move_cost?: number })
    ?.move_cost;

/** A blank grass map so routes are easy to reason about. */
function flat(): GameState {
  const s = new_game(1);
  s.tiles.terrain.fill("terrain.grass");
  return s;
}
const at = (s: GameState, x: number, y: number) => y * s.world.width + x;

describe("codex move cost", () => {
  it("terrain costs come from the codex", () => {
    for (const [codex_id, game] of [
      ["grass", "terrain.grass"],
      ["sand", "terrain.sand"],
      ["mud", "terrain.mud"],
      ["rock", "terrain.bedrock"],
      ["fresh_shallow", "terrain.fresh_shallow"],
      ["sea_shallow", "terrain.sea_shallow"],
    ] as const)
      expect(def(TERRAIN, game).move_cost, game).toBe(codex_cost(codex_id));
    // Resource cover walks like the ground it leaves behind (the codex gives it no cost).
    expect(def(TERRAIN, "terrain.driftwood").move_cost).toBe(codex_cost("sand"));
    expect(def(TERRAIN, "terrain.forest").move_cost ?? 1).toBe(codex_cost("grass"));
    const s = flat();
    s.tiles.terrain[0] = "terrain.mountain";
    expect(move_cost(s, 0)).toBe(Infinity);
  });

  it("stepping onto a tile takes its cost in ticks (mud 2.5: steps on ticks 3 and 5)", () => {
    const s = flat();
    // A one-tile-high mud corridor walled by mountains: no way around the mud.
    for (let x = 11; x <= 14; x++)
      for (let y = 0; y < s.world.height; y++)
        s.tiles.terrain[at(s, x, y)] = y === 5 ? "terrain.mud" : "terrain.mountain";
    const v = { x: 10, y: 5 };
    const xs: number[] = [];
    for (let t = 0; t < 5; t++) {
      step_toward(s, v, 14, 5);
      xs.push(v.x);
    }
    expect(xs).toEqual([10, 10, 11, 11, 12]);
  });

  it("walks around a river when the detour is cheaper than wading", () => {
    const s = flat();
    // A 3-wide shallow river from y=0 to y=8 between the walker and the goal; open below.
    for (let y = 0; y <= 8; y++)
      for (let x = 20; x <= 22; x++) s.tiles.terrain[at(s, x, y)] = "terrain.fresh_shallow";
    const r = search(s, 19, 7, (i) => i === at(s, 23, 7));
    expect(s.tiles.terrain[r!.step]).toBe("terrain.grass"); // first step heads down, not into the water
    // A long river (whole map height) leaves no detour: wade straight across.
    for (let y = 0; y < s.world.height; y++)
      for (let x = 20; x <= 22; x++) s.tiles.terrain[at(s, x, y)] = "terrain.fresh_shallow";
    expect(s.tiles.terrain[search(s, 19, 7, (i) => i === at(s, 23, 7))!.step]).toBe(
      "terrain.fresh_shallow",
    );
  });

  it("nearest goal is by walking cost, not tiles", () => {
    const s = flat();
    s.tiles.terrain[at(s, 30, 10)] = "terrain.bush";
    s.tiles.terrain[at(s, 30, 20)] = "terrain.bush";
    // The bush at y=10 sits inside a ring of shallow sea (one wade needed); the one at y=20 is on grass.
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if (dx || dy) s.tiles.terrain[at(s, 30 + dx, 10 + dy)] = "terrain.sea_shallow";
    const r = search(s, 30, 13, (i) => s.tiles.terrain[i] === "terrain.bush");
    expect(r!.goal).toBe(at(s, 30, 10)); // 2 grass + 1 wade (cost 3+1+1=5) beats 7 grass
    s.tiles.terrain[at(s, 30, 17)] = "terrain.bush";
    expect(search(s, 30, 13, (i) => s.tiles.terrain[i] === "terrain.bush")!.goal).toBe(
      at(s, 30, 17),
    );
  });
});
