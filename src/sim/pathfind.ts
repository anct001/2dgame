// Cheapest-path search on the tile grid (8-directional Dijkstra, cost = codex move_cost of the tile
// stepped onto). Maps are small (~2.5k tiles), so recomputing each step is cheap and keeps the sim
// stateless between ticks (save/load stays deterministic). A diagonal step costs the same as a straight
// one: movement is one tile per step either way, only the ground slows it.
import { TERRAIN } from "./content";
import { Heap } from "./heap";
import { idx, in_bounds } from "./queries";
import type { GameState } from "./types";

const DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Ticks to step onto each terrain; Infinity = not walkable. Content is fixed after load. */
const COST = new Map(
  [...TERRAIN.values()].map((t) => [t.id, t.walkable ? (t.move_cost ?? 1) : Infinity]),
);

export function move_cost(s: GameState, i: number): number {
  return COST.get(s.tiles.terrain[i] ?? "") ?? Infinity;
}

// Search scratch reused across calls (one search per villager per tick): a generation stamp marks
// which entries belong to the current search, so nothing is cleared or allocated per call.
let scratch = { dist: new Float64Array(0), parent: new Int32Array(0), seen: new Uint32Array(0) };
let generation = 0;
const heap = new Heap();
function buffers(n: number): typeof scratch {
  if (scratch.seen.length !== n)
    scratch = { dist: new Float64Array(n), parent: new Int32Array(n), seen: new Uint32Array(n) };
  return scratch;
}

/**
 * Cheapest path from (sx, sy) to the nearest tile where `goal(i)` is true (nearest by walking cost).
 * Returns the goal tile index and the first step toward it, or null if unreachable. The start tile
 * itself counts as a goal.
 */
export function search(
  s: GameState,
  sx: number,
  sy: number,
  goal: (i: number) => boolean,
): { goal: number; step: number } | null {
  const w = s.world.width;
  const start = idx(s, sx, sy);
  const { dist, parent, seen } = buffers(w * s.world.height);
  const gen = ++generation;
  const reach = (i: number, d: number, from: number) => {
    dist[i] = d;
    parent[i] = from;
    seen[i] = gen;
    heap.push(d, i);
  };
  heap.clear();
  reach(start, 0, start);
  while (heap.size) {
    const cur = heap.pop();
    if (goal(cur))
      return { goal: cur, step: cur === start ? start : first_step(parent, start, cur) };
    const cx = cur % w;
    const cy = (cur - cx) / w;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!in_bounds(s, nx, ny)) continue;
      const n = idx(s, nx, ny);
      const d = (dist[cur] as number) + move_cost(s, n);
      if (d === Infinity || (seen[n] === gen && d >= (dist[n] as number))) continue;
      reach(n, d, cur);
    }
  }
  return null;
}

function first_step(parent: Int32Array, start: number, end: number): number {
  let cur = end;
  while (parent[cur] !== start) cur = parent[cur] as number;
  return cur;
}

export type StepResult = "arrived" | "moving" | "blocked";
type Mover = { x: number; y: number; move_progress?: number };

/**
 * One tick of walking toward the nearest goal tile: bank a tick, and step once the banked ticks cover
 * the next tile's move_cost (so grass takes 1 tick, mud 2.5, a wade 3).
 */
export function step_by(s: GameState, mover: Mover, goal: (i: number) => boolean): StepResult {
  const r = search(s, mover.x, mover.y, goal);
  if (!r) return "blocked";
  if (r.step === r.goal && r.goal === idx(s, mover.x, mover.y)) return "arrived";
  const banked = (mover.move_progress ?? 0) + 1;
  const cost = move_cost(s, r.step);
  if (banked < cost) {
    mover.move_progress = banked;
    return "moving";
  }
  mover.move_progress = banked - cost;
  mover.x = r.step % s.world.width;
  mover.y = Math.floor(r.step / s.world.width);
  return r.step === r.goal ? "arrived" : "moving";
}

/** Move a villager-like object toward (tx, ty) for one tick. */
export function step_toward(s: GameState, mover: Mover, tx: number, ty: number): StepResult {
  if (mover.x === tx && mover.y === ty) return "arrived";
  const target = idx(s, tx, ty);
  return step_by(s, mover, (i) => i === target);
}
