// What a villager actually does this tick: the job they are assigned (an emergency stand-in job beats
// the player's choice), unless it can't work right now. Then its fallback, down the chain
// (woodcutter → forager → beachcomber), so nobody stands idle while there is food on the shore.
import { CONFIG, ITEMS, JOBS, RESOURCES, TERRAIN, def } from "../content";
import { alive, zone_cleared } from "../queries";
import type { GameState, JobDef, Villager } from "../types";
import { field_task } from "../farming";
import { next_craft } from "./armory";
import { has_tool_for, tool_of } from "./tools";
import { famine_seeker, food_days } from "../famine";
import { resource_tiles } from "../resource_index";
import { meals_per_villager_day } from "../food";
import { herd_has_work } from "../livestock";
import { produce_block } from "./produce";

/** Strength a villager brings against hardness: their tool's power, or bare hands. */
export function gather_power(s: GameState, v: Villager): number {
  const it = tool_of(s, v.id);
  const p = it ? def(ITEMS, it.def_id).tool_power : undefined;
  return Math.max(CONFIG.tools.hand_power, p ?? 0);
}

/** Tile `i` holds `res`, is in a cleared zone and is soft enough for `power`. */
export function gatherable(
  s: GameState,
  i: number,
  res: string | undefined,
  power: number,
): boolean {
  const t = TERRAIN.get(s.tiles.terrain[i] as string);
  return (
    !!t &&
    t.resource === res &&
    (s.tiles.resource[i] ?? 0) >= 1 &&
    (t.hardness ?? 0) <= power &&
    zone_cleared(s, i)
  );
}

/**
 * The store already holds `stock_target_days` of eating in this job's resource, or the stores as a
 * whole already feed everyone for `famine.plenty_days`: then fresh picking would only be eaten ahead
 * of the harvest, which then rots in full barns. Never while the stores are thin (under the famine's
 * `leave_days`): then every bit of food counts, spoiled or not.
 */
export function stocked(s: GameState, job: JobDef): boolean {
  const days = job.stock_target_days;
  if (days === undefined || !job.resource || s.world.famine) return false;
  const all = food_days(s);
  if (all < CONFIG.famine.leave_days) return false;
  if (all >= CONFIG.famine.plenty_days) return true;
  const meals = days * alive(s).length * meals_per_villager_day();
  return (s.stock[job.resource] ?? 0) * (def(RESOURCES, job.resource).nutrition ?? 1) >= meals;
}

/** Mid-piece: materials are already paid, so the craftsman must not wander off to the fallback job. */
export const forging = (s: GameState, v: Villager): boolean =>
  s.tasks.some((t) => t.villager_id === v.id && t.kind === "craft" && t.item_def_id !== null);

/**
 * A gather job can work: it has the tool it needs and a tile within `gather_reach` (in a cleared zone)
 * still holds its resource. Farther away is not worth the walk: the villager falls back instead.
 */
export function can_gather(s: GameState, v: Villager, job: JobDef): boolean {
  if (job.requires_tool && !has_tool_for(s, v, job.id)) return false;
  const res = job.resource;
  if (!res) return false;
  const power = gather_power(s, v);
  const w = s.world.width;
  const R = CONFIG.gather_reach;
  const near_ok = (i: number) => {
    const x = i % w;
    return (
      Math.abs(x - v.x) <= R && Math.abs((i - x) / w - v.y) <= R && gatherable(s, i, res, power)
    );
  };
  const tiles = resource_tiles(s, res);
  if (tiles) return tiles.some(near_ok);
  for (let i = 0; i < s.tiles.terrain.length; i++) if (near_ok(i)) return true;
  return false;
}

/** The job the villager is assigned now: an emergency stand-in job beats the player's choice. */
export const assigned_job = (v: Villager): string | null => v.emergency_job ?? v.job_id;

/** A gather job that can't work (or has stocked enough) hands over to its fallback, down the chain. */
function settle(s: GameState, v: Villager, job: JobDef): JobDef {
  let j = job;
  for (let k = 0; k < 4 && j.kind === "gather" && j.fallback; k++) {
    if (can_gather(s, v, j) && !stocked(s, j)) break;
    j = def(JOBS, j.fallback);
  }
  return j;
}

/** Meals an hour of this gather job brings in, before walking. */
const meals_per_hour = (j: JobDef): number =>
  (j.rate ?? 0) * (j.resource ? (def(RESOURCES, j.resource).nutrition ?? 1) : 0);

let food_jobs: JobDef[] | null = null;
/**
 * Famine food jobs, the most meals per hour first (forage beats hunting with bare hands). Ties keep
 * the config order (a lent rod makes fishing worth it over seaweed of the same worth).
 */
function famine_jobs(): JobDef[] {
  const diff = (a: JobDef, b: JobDef) => meals_per_hour(b) - meals_per_hour(a);
  food_jobs ??= CONFIG.famine.food_jobs
    .map((id) => def(JOBS, id))
    .sort((a, b) => (Math.abs(diff(a, b)) < 1e-6 ? 0 : diff(a, b)));
  return food_jobs;
}

/** Famine: the most rewarding food job that can work here (the shore always has seaweed). */
function famine_food(s: GameState, v: Villager): JobDef {
  const best = famine_jobs().find((j) => can_gather(s, v, j));
  return best ?? settle(s, v, def(JOBS, CONFIG.famine.fallback_job));
}

/**
 * The job a villager actually does now: a gather job with nothing left to gather (or no tool it
 * requires) falls back, so does a craftsman with a fallback and nothing to make, a workplace job
 * without a workplace, and a farmer whose field needs no hands at the moment (crop growing, tended).
 */
export function acting_job(v: Villager, s: GameState): JobDef | null {
  const id = assigned_job(v);
  if (!id) return null;
  const job = def(JOBS, id);
  // Famine: survival first, but a smith mid-piece finishes it (the materials are already spent).
  if (famine_seeker(s, job.id) && !forging(s, v)) return famine_food(s, v);
  if (job.kind === "gather") return settle(s, v, job);
  if (!job.workplace || !job.fallback) return job;
  const back = settle(s, v, def(JOBS, job.fallback));
  if (v.workplace_id === null) return back;
  const wp = s.buildings.find((b) => b.id === v.workplace_id);
  if (job.kind === "craft") return wp && (forging(s, v) || next_craft(s, wp.def_id)) ? job : back;
  if (job.kind === "herd") return wp && herd_has_work(s, wp) ? job : back;
  if (job.kind === "produce") return produce_block(s, job) ? back : job;
  if (job.kind !== "farm") return job;
  return wp && field_task(s, wp) !== null ? job : back;
}
