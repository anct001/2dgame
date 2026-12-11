// BFS on the tile grid (8-directional). Maps are small (~2.5k tiles), so recomputing each
// step is cheap and keeps the sim stateless between ticks (save/load stays deterministic).
import { idx, in_bounds, walkable } from "./queries";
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

/**
 * BFS from (sx, sy) until `goal(i)` is true. Returns the goal tile index and the first step
 * toward it, or null if unreachable. The start tile itself counts as a goal.
 */
export function search(
  s: GameState,
  sx: number,
  sy: number,
  goal: (i: number) => boolean,
): { goal: number; step: number } | null {
  const w = s.world.width;
  const start = idx(s, sx, sy);
  if (goal(start)) return { goal: start, step: start };
  const parent = new Int32Array(w * s.world.height).fill(-1);
  parent[start] = start;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head] as number;
    const cx = cur % w;
    const cy = (cur - cx) / w;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!in_bounds(s, nx, ny)) continue;
      const n = idx(s, nx, ny);
      if (parent[n] !== -1 || !walkable(s, n)) continue;
      parent[n] = cur;
      if (goal(n)) return { goal: n, step: first_step(parent, start, n) };
      queue.push(n);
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

/** Move a villager-like object one tile toward (tx, ty). */
export function step_toward(
  s: GameState,
  mover: { x: number; y: number },
  tx: number,
  ty: number,
): StepResult {
  if (mover.x === tx && mover.y === ty) return "arrived";
  const target = idx(s, tx, ty);
  const r = search(s, mover.x, mover.y, (i) => i === target);
  if (!r) return "blocked";
  mover.x = r.step % s.world.width;
  mover.y = Math.floor(r.step / s.world.width);
  return mover.x === tx && mover.y === ty ? "arrived" : "moving";
}
