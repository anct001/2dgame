// Smooth villager movement. The sim moves a villager one whole tile per tick (4 ticks a second);
// the renderer slides it from its previous tile to its current one at display rate (60 fps).
// Render-side only: the sim stays tick-based and deterministic.
import type { GameState, Villager } from "../sim/types";

const PACK = 65536; // maps are far smaller than this, so x * PACK + y is a unique key
const prev = new Map<number, number>();
let prev_state: GameState | null = null;
const out: [number, number] = [0, 0];

/** Call right before each sim step: remembers where every villager stood. */
export function before_step(s: GameState): void {
  if (s !== prev_state) {
    prev.clear();
    prev_state = s;
  }
  for (const v of s.villagers) if (v.death_tick === null) prev.set(v.id, v.x * PACK + v.y);
}

/**
 * Where to draw `v` (in tiles) `alpha` of the way through the current tick. Jumps of more than one
 * tile (a newcomer, a load) are not slid. Returns a shared array: read it before the next call.
 */
export function shown_pos(s: GameState, v: Villager, alpha: number): [number, number] {
  const p = s === prev_state ? prev.get(v.id) : undefined;
  out[0] = v.x;
  out[1] = v.y;
  if (p === undefined) return out;
  const px = Math.floor(p / PACK);
  const py = p - px * PACK;
  if (Math.abs(px - v.x) > 1 || Math.abs(py - v.y) > 1) return out;
  const a = Math.max(0, Math.min(1, alpha));
  out[0] = px + (v.x - px) * a;
  out[1] = py + (v.y - py) * a;
  return out;
}
