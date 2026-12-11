// Fresh water in the living world (codex interactions): plants near streams grow faster (i15) and a long
// drought dries streams far from their spring into mud until it ends (i08; the game has no rain yet, so
// the drought ending stands in for the codex "revert on rain").
import { BUILDINGS, CONFIG, def } from "./content";
import { log_event } from "./queries";
import type { Building, GameState } from "./types";

const WATER = CONFIG.water;

/** Any tile of `terrain` within `r` of the building's footprint. */
export function water_within(
  s: GameState,
  b: Building,
  r: number,
  terrain: readonly string[],
): boolean {
  const size = def(BUILDINGS, b.def_id).size;
  for (let y = Math.max(0, b.y - r); y < Math.min(s.world.height, b.y + size + r); y++)
    for (let x = Math.max(0, b.x - r); x < Math.min(s.world.width, b.x + size + r); x++)
      if (terrain.includes(s.tiles.terrain[y * s.world.width + x] ?? "")) return true;
  return false;
}

/** Codex i15: growth multiplier for a field near shallow fresh water. */
export function fresh_growth_mult(s: GameState, b: Building): number {
  const g = WATER.fresh_growth;
  return water_within(s, b, g.within, g.terrain) ? g.mult : 1;
}

/** Stream tiles farther than `far` (8-neighbour steps) from every spring. */
function far_from_spring(s: GameState, from: string, far: number): number[] {
  const { width: w, height: h } = s.world;
  const dist = new Array<number>(w * h).fill(Infinity);
  const queue: number[] = [];
  s.tiles.terrain.forEach((t, i) => {
    if (t === "terrain.spring") [dist[i], queue[queue.length]] = [0, i];
  });
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q] as number;
    const [x, y] = [i % w, Math.floor(i / w)];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const [nx, ny] = [x + dx, y + dy];
        const n = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || dist[n] !== Infinity) continue;
        if (s.tiles.terrain[n] !== from) continue;
        dist[n] = (dist[i] as number) + 1;
        queue.push(n);
      }
  }
  return s.tiles.terrain.flatMap((t, i) => (t === from && (dist[i] as number) > far ? [i] : []));
}

/** Runs each day before farming (which counts the drought down). */
export function water_daily(s: GameState): void {
  const d = WATER.drought_dry;
  const w = s.world;
  if (w.drought_days > 0) {
    w.drought_run++;
    if (w.drought_run < d.days_min || w.dried.length) return;
    w.dried = far_from_spring(s, d.from, d.far_from_spring);
    for (const i of w.dried) s.tiles.terrain[i] = d.to;
    if (w.dried.length)
      log_event(s, "The drought has dried the streams far from their springs to mud.", 1);
    return;
  }
  w.drought_run = 0;
  if (!w.dried.length) return;
  for (const i of w.dried) if (s.tiles.terrain[i] === d.to) s.tiles.terrain[i] = d.from;
  w.dried = [];
  log_event(s, "The drought is over; the streams run again.", 1);
}
