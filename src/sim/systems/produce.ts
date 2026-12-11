// Workshops that turn one stock into another (charcoal kiln, mill, bakery, smokehouse). A workshop only
// starts an hour it can finish: inputs on hand and room for the output, so no grain is ground into a full
// flour store. A smoker takes whichever of its `input_any` goods is most plentiful (fish or meat).
import { CONFIG, def, RESOURCES } from "../content";
import { add_stock, capacity, can_afford, pay } from "../queries";
import { count } from "../tech_effects";
import { calendar } from "../time";
import type { GameState, JobDef, ResMap } from "../types";

/** The `input_any` good to use now: the one with the most in store (ties by id), or null. */
function chosen_any(s: GameState, job: JobDef, mult: number): string | null {
  let best: string | null = null;
  for (const [r, n] of Object.entries(job.input_any ?? {}))
    if ((s.stock[r] ?? 0) >= n * mult && (!best || (s.stock[r] ?? 0) > (s.stock[best] ?? 0)))
      best = r;
  return best;
}

function hour_inputs(s: GameState, job: JobDef, mult: number): ResMap | null {
  const out: ResMap = {};
  for (const [r, n] of Object.entries(job.inputs ?? {})) out[r] = n * mult;
  if (job.input_any) {
    const r = chosen_any(s, job, mult);
    if (!r) return null;
    out[r] = (out[r] ?? 0) + (job.input_any[r] ?? 0) * mult;
  }
  return can_afford(s, out) ? out : null;
}

/** What stops this job's next hour: "waiting for grain", "flour store full", or null. */
export function produce_block(s: GameState, job: JobDef): string | null {
  if (!hour_inputs(s, job, 1)) {
    const want = [...Object.keys(job.inputs ?? {}), ...Object.keys(job.input_any ?? {})];
    const missing = want.filter((r) => (s.stock[r] ?? 0) < 1);
    const names = missing.map((r) => def(RESOURCES, r).name.toLowerCase());
    return `waiting for ${names.join(job.input_any ? " or " : " and ") || "inputs"}`;
  }
  for (const [r, n] of Object.entries(job.outputs ?? {})) {
    if (job.stock_target !== undefined && (s.stock[r] ?? 0) >= job.stock_target)
      return `${def(RESOURCES, r).name.toLowerCase()} stock at ${job.stock_target}`;
    if ((s.stock[r] ?? 0) + n > capacity(s, r))
      return `${def(RESOURCES, r).name.toLowerCase()} store full`;
  }
  return null;
}

/** One work hour. Returns false when it could not run (the task should end). */
export function produce_hour(s: GameState, job: JobDef, mult: number): boolean {
  if (produce_block(s, job)) return false;
  const inputs = hour_inputs(s, job, mult);
  if (!inputs) return false;
  pay(s, inputs);
  // Gathering follows the seasons; a workshop turning stores into stores does not.
  const season = CONFIG.season_yield[calendar(s.world.tick).season as "spring"] ?? 1;
  const processed = !!(job.inputs || job.input_any);
  for (const [r, n] of Object.entries(job.outputs ?? {})) {
    const m = !processed && def(RESOURCES, r).edible ? season : 1;
    count(s, `made.${r}`, add_stock(s, r, n * mult * m));
  }
  return true;
}
