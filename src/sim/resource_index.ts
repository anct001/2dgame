// Tiles grouped by the resource they hold, so gather jobs don't scan the whole map per villager.
// Built at the start of the work pass and dropped at its end: during the pass tiles only lose
// resources (every use re-checks the tile), so the list is exact. Outside the pass (UI, tests)
// callers get null and scan the map themselves.
import { TERRAIN } from "./content";
import type { GameState } from "./types";

const RES_OF = new Map([...TERRAIN.values()].map((t) => [t.id, t.resource]));
const EMPTY: readonly number[] = [];
let active: { s: GameState; by: Map<string, number[]> } | null = null;

export function open_resource_index(s: GameState): void {
  const by = new Map<string, number[]>();
  const terrain = s.tiles.terrain;
  for (let i = 0; i < terrain.length; i++) {
    const r = RES_OF.get(terrain[i] as string);
    if (!r) continue;
    const list = by.get(r);
    if (list) list.push(i);
    else by.set(r, [i]);
  }
  active = { s, by };
}

export function close_resource_index(): void {
  active = null;
}

/** Tiles whose terrain yields `res` during the work pass (check each one), else null. */
export function resource_tiles(s: GameState, res: string): readonly number[] | null {
  return active?.s === s ? (active.by.get(res) ?? EMPTY) : null;
}
