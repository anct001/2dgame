// Cheapest-path search on the tile grid (8-directional, cost = codex move_cost of the tile stepped onto).
// Paths are recomputed every step, which keeps the sim stateless between ticks (save/load stays
// deterministic). On a big map that only stays cheap because searches are bounded: walking to a known
// tile is A* (it heads for the target), and "nearest tile that…" searches stop at `max_cost`.
// A diagonal step costs the same as a straight one: one tile per step, only the ground slows it.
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
  max_cost = Infinity,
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
      if (d > max_cost || (seen[n] === gen && d >= (dist[n] as number))) continue;
      reach(n, d, cur);
    }
  }
  return null;
}

/** Cheapest walking cost of one step (grass); A* needs a lower bound per tile to stay exact. */
const MIN_STEP = Math.min(...[...COST.values()].filter((c) => c > 0 && c < Infinity), 1);

/**
 * A* from (sx, sy) to one target tile: the first step on a cheapest path, or null if unreachable within
 * `max_cost`. Heuristic = Chebyshev distance × the cheapest step, so the path is as cheap as Dijkstra's.
 */
export function path_step(
  s: GameState,
  sx: number,
  sy: number,
  target: number,
  max_cost = Infinity,
): number | null {
  const w = s.world.width;
  const start = idx(s, sx, sy);
  if (start === target) return start;
  const tx = target % w;
  const ty = (target - tx) / w;
  const h = (i: number) => {
    const x = i % w;
    return Math.max(Math.abs(x - tx), Math.abs((i - x) / w - ty)) * MIN_STEP;
  };
  const { dist, parent, seen } = buffers(w * s.world.height);
  const gen = ++generation;
  heap.clear();
  dist[start] = 0;
  parent[start] = start;
  seen[start] = gen;
  heap.push(h(start), start);
  while (heap.size) {
    const cur = heap.pop();
    if (cur === target) return first_step(parent, start, cur);
    const cx = cur % w;
    const cy = (cur - cx) / w;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!in_bounds(s, nx, ny)) continue;
      const n = idx(s, nx, ny);
      const d = (dist[cur] as number) + move_cost(s, n);
      if (d > max_cost || (seen[n] === gen && d >= (dist[n] as number))) continue;
      dist[n] = d;
      parent[n] = cur;
      seen[n] = gen;
      heap.push(d + h(n), n);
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
  return advance(s, mover, r.step, r.goal);
}

/** Bank a tick of walking; step onto `step` once the banked ticks cover its move_cost. */
function advance(s: GameState, mover: Mover, step: number, goal: number): StepResult {
  const banked = (mover.move_progress ?? 0) + 1;
  const cost = move_cost(s, step);
  if (banked < cost) {
    mover.move_progress = banked;
    return "moving";
  }
  mover.move_progress = banked - cost;
  mover.x = step % s.world.width;
  mover.y = Math.floor(step / s.world.width);
  return step === goal ? "arrived" : "moving";
}

/** Move a villager-like object toward (tx, ty) for one tick. */
export function step_toward(s: GameState, mover: Mover, tx: number, ty: number): StepResult {
  if (mover.x === tx && mover.y === ty) return "arrived";
  const target = idx(s, tx, ty);
  const step = path_step(s, mover.x, mover.y, target);
  return step === null ? "blocked" : advance(s, mover, step, target);
}
