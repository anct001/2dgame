// Task assignment and execution: gather, build, produce, farm, craft, research, rest.
import { BUILDINGS, CONFIG, ITEMS, JOBS, RESOURCES, TERRAIN, def } from "../content";
import { search, step_toward } from "../pathfind";
import {
  add_stock,
  alive,
  footprint,
  idx,
  is_working_building,
  log_event,
  skill_mult,
  zone_cleared,
} from "../queries";
import { calendar, is_work_hour } from "../time";
import type { GameState, JobDef, Task, Villager } from "../types";
import { farm_work, field_task } from "../farming";
import { do_craft, next_craft } from "./armory";
import { has_tool_for, tool_of, use_tool } from "./tools";
import { count } from "../tech_effects";
import { squad_ids } from "./military";
import { famine_seeker } from "../famine";
import { meals_per_villager_day } from "../food";
import { advance_upgrade } from "../housing_tiers";
import { herd_has_work, herd_target, herd_work } from "../livestock";
import { produce_block, produce_hour } from "./produce";

function gain_xp(v: Villager, job_id: string): void {
  const sk = (v.skills[job_id] ??= { level: 0, xp: 0 });
  sk.xp += CONFIG.skills.xp_per_work_tick;
  sk.level = Math.min(
    CONFIG.skills.max_level,
    Math.floor(Math.sqrt(sk.xp / CONFIG.skills.xp_per_level)),
  );
}

function make_task(v: Villager, kind: Task["kind"], x: number, y: number, b: number | null): Task {
  return {
    villager_id: v.id,
    kind,
    target_x: x,
    target_y: y,
    target_building_id: b,
    progress: 0,
    item_def_id: null,
  };
}

/** Strength a villager brings against hardness: their tool's power, or bare hands. */
function gather_power(s: GameState, v: Villager): number {
  const it = tool_of(s, v.id);
  const p = it ? def(ITEMS, it.def_id).tool_power : undefined;
  return Math.max(CONFIG.tools.hand_power, p ?? 0);
}

/** Tile `i` holds `res`, is in a cleared zone and is soft enough for `power`. */
function gatherable(s: GameState, i: number, res: string | undefined, power: number): boolean {
  const t = TERRAIN.get(s.tiles.terrain[i] as string);
  return (
    !!t &&
    t.resource === res &&
    (s.tiles.resource[i] ?? 0) >= 1 &&
    (t.hardness ?? 0) <= power &&
    zone_cleared(s, i)
  );
}

/** The store already holds `stock_target_days` of eating in this job's resource (not in a famine). */
export function stocked(s: GameState, job: JobDef): boolean {
  const days = job.stock_target_days;
  if (days === undefined || !job.resource || s.world.famine) return false;
  const meals = days * alive(s).length * meals_per_villager_day();
  return (s.stock[job.resource] ?? 0) * (def(RESOURCES, job.resource).nutrition ?? 1) >= meals;
}

function plan_task(s: GameState, v: Villager, job: JobDef | null): Task | null {
  if (!is_work_hour(s.world.tick) || !job) {
    const home = s.buildings.find((b) => b.id === v.home_id);
    return home
      ? make_task(v, "rest", home.x, home.y, home.id)
      : make_task(v, "idle", v.x, v.y, null);
  }
  const w = s.world.width;
  if (job.kind === "gather" && job.resource) {
    if (stocked(s, job)) return null;
    const power = gather_power(s, v);
    const r = search(s, v.x, v.y, (i) => gatherable(s, i, job.resource, power));
    return r ? make_task(v, "gather", r.goal % w, Math.floor(r.goal / w), null) : null;
  }
  if (job.kind === "build") {
    const site = s.buildings.find((b) => b.status === "constructing" || b.upgrade_to);
    return site ? make_task(v, "build", site.x, site.y, site.id) : null;
  }
  if (job.kind === "craft") {
    const wp = s.buildings.find((b) => b.id === v.workplace_id);
    return wp && next_craft(s, wp.def_id) ? make_task(v, "craft", wp.x, wp.y, wp.id) : null;
  }
  if (job.kind === "guard") {
    const camp = s.buildings[0];
    return camp ? make_task(v, "guard", camp.x, camp.y, null) : null;
  }
  if (job.kind === "herd" && v.workplace_id !== null) {
    const wp = s.buildings.find((b) => b.id === v.workplace_id);
    return wp ? make_task(v, "herd", ...herd_target(s, v, wp)) : null;
  }
  if (job.kind === "farm" && v.workplace_id !== null) {
    const wp = s.buildings.find((b) => b.id === v.workplace_id);
    return wp ? make_task(v, "farm", wp.x, wp.y, wp.id) : null;
  }
  if ((job.kind === "produce" || job.kind === "research") && v.workplace_id !== null) {
    const wp = s.buildings.find((b) => b.id === v.workplace_id);
    if (!wp || (job.kind === "produce" && produce_block(s, job))) return null;
    return make_task(v, job.kind, wp.x, wp.y, wp.id);
  }
  return null;
}

// Job kinds and task kinds share names, so a task belongs to a job when the names match.
const fits = (job: JobDef, task: Task) => job.kind === task.kind;

function deplete(s: GameState, i: number): void {
  const t = def(TERRAIN, s.tiles.terrain[i] as string);
  if ((s.tiles.resource[i] ?? 0) > 0.001 || !t.depleted_to) return;
  s.tiles.terrain[i] = t.depleted_to;
  s.tiles.resource[i] = def(TERRAIN, t.depleted_to).amount ?? 0;
}

/** Returns true when the task is finished. */
function do_work(s: GameState, v: Villager, job: JobDef, task: Task): boolean {
  const yield_mult = CONFIG.season_yield[calendar(s.world.tick).season as "spring"] ?? 1;
  const tool = use_tool(s, v, job.id);
  const mult = skill_mult(v, job.id) * tool;
  if (task.kind === "gather" && job.resource) {
    const i = idx(s, task.target_x, task.target_y);
    const want = (job.rate ?? 0) * mult * (def(RESOURCES, job.resource).edible ? yield_mult : 1);
    const take = Math.min(want, s.tiles.resource[i] ?? 0);
    const stored = add_stock(s, job.resource, take);
    count(s, `gathered.${job.resource}`, stored);
    s.tiles.resource[i] = (s.tiles.resource[i] ?? 0) - stored;
    deplete(s, i);
    gain_xp(v, job.id);
    task.progress++;
    return (
      stored < take || (s.tiles.resource[i] ?? 0) < 1 || task.progress >= CONFIG.gather_task_ticks
    );
  }
  if (task.kind === "build") {
    const b = s.buildings.find((x) => x.id === task.target_building_id);
    if (b?.upgrade_to && b.status !== "ruined") {
      gain_xp(v, job.id);
      return advance_upgrade(s, b, (job.rate ?? 1) * mult);
    }
    if (!b || b.status !== "constructing") return true;
    const d = def(BUILDINGS, b.def_id);
    b.build_progress += ((job.rate ?? 1) * mult) / (d.build_days * CONFIG.time.ticks_per_day);
    gain_xp(v, job.id);
    if (b.build_progress >= 1) {
      b.build_progress = 1;
      b.status = "active";
      b.built_tick = s.world.tick;
      log_event(s, `${d.name} completed.`, 1);
      return true;
    }
    return false;
  }
  if (task.kind === "craft") {
    const b = s.buildings.find((x) => x.id === task.target_building_id);
    if (!b || !is_working_building(b) || v.workplace_id !== b.id) return true;
    gain_xp(v, job.id);
    return do_craft(s, v, task, (job.rate ?? 1) * mult, b.def_id);
  }
  if (task.kind === "farm") {
    const b = s.buildings.find((x) => x.id === task.target_building_id);
    if (!b || v.workplace_id !== b.id) return true;
    gain_xp(v, job.id);
    return farm_work(s, b, v, mult, tool) || !is_work_hour(s.world.tick);
  }
  if (task.kind === "herd") {
    const b = s.buildings.find((x) => x.id === v.workplace_id);
    if (!b || !is_working_building(b)) return true;
    gain_xp(v, job.id);
    const catching = task.target_building_id === null;
    return herd_work(s, b, task.target_x, task.target_y, catching) || !is_work_hour(s.world.tick);
  }
  if (task.kind === "produce") {
    const b = s.buildings.find((x) => x.id === task.target_building_id);
    if (!b || !is_working_building(b) || v.workplace_id !== b.id) return true;
    if (!produce_hour(s, job, mult)) return true;
    gain_xp(v, job.id);
    return !is_work_hour(s.world.tick);
  }
  if (task.kind === "research") {
    const b = s.buildings.find((x) => x.id === task.target_building_id);
    if (!b || !is_working_building(b) || v.workplace_id !== b.id) return true;
    s.progress.knowledge += (job.rate ?? 1) * mult;
    gain_xp(v, job.id);
    return !is_work_hour(s.world.tick);
  }
  return true;
}

function work_target(s: GameState, task: Task): [number, number] {
  if (task.target_building_id === null) return [task.target_x, task.target_y];
  const b = s.buildings.find((x) => x.id === task.target_building_id);
  if (!b) return [task.target_x, task.target_y];
  // Walk to the nearest footprint tile the villager can stand on.
  const tiles = footprint(b.x, b.y, def(BUILDINGS, b.def_id).size);
  return tiles[0] ?? [b.x, b.y];
}

/** Mid-piece: materials are already paid, so the craftsman must not wander off to the fallback job. */
const forging = (s: GameState, v: Villager): boolean =>
  s.tasks.some((t) => t.villager_id === v.id && t.kind === "craft" && t.item_def_id !== null);

/** A gather job can work: it has the tool it needs and some reachable-zone tile still holds its resource. */
function can_gather(s: GameState, v: Villager, job: JobDef): boolean {
  if (job.requires_tool && !has_tool_for(s, v, job.id)) return false;
  const power = gather_power(s, v);
  for (let i = 0; i < s.tiles.terrain.length; i++)
    if (gatherable(s, i, job.resource, power)) return true;
  return false;
}

/**
 * The job a villager actually does now: a gather job with nothing left to gather (or no tool it
 * requires) falls back, so does a craftsman with a fallback and nothing to make, a workplace job without a workplace falls back, and so
 * does a farmer whose field needs no hands at the moment (crop growing, already tended).
 */
export function acting_job(v: Villager, s: GameState): JobDef | null {
  if (!v.job_id) return null;
  const job = def(JOBS, v.job_id);
  // Famine: survival first (fish if a rod is to hand, else hunt, else forage), but a smith mid-piece
  // finishes it (the materials are already spent).
  if (famine_seeker(s, job.id) && !forging(s, v)) {
    const F = CONFIG.famine;
    const food = [F.fish_job, F.hunt_job].map((id) => def(JOBS, id)).find((j) => can_gather(s, v, j));
    return food ?? def(JOBS, F.fallback_job);
  }
  if (job.kind === "gather" && job.fallback)
    return can_gather(s, v, job) ? job : def(JOBS, job.fallback);
  if (!job.workplace || !job.fallback) return job;
  const back = def(JOBS, job.fallback);
  if (v.workplace_id === null) return back;
  const wp = s.buildings.find((b) => b.id === v.workplace_id);
  if (job.kind === "craft") return wp && (forging(s, v) || next_craft(s, wp.def_id)) ? job : back;
  if (job.kind === "herd") return wp && herd_has_work(s, wp) ? job : back;
  if (job.kind === "produce") return produce_block(s, job) ? back : job;
  if (job.kind !== "farm") return job;
  return wp && field_task(s, wp) !== null ? job : back;
}

export function work_system(s: GameState): void {
  const by_villager = new Map(s.tasks.map((t) => [t.villager_id, t]));
  const next: Task[] = [];
  const away = squad_ids(s);
  for (const v of alive(s)) {
    if (away.has(v.id)) continue; // moved by military_system
    const job = acting_job(v, s);
    let task = by_villager.get(v.id) ?? null;
    // Farm repaired or lost mid-task: drop the task that belonged to the other job.
    if (task && job && task.kind !== "rest" && task.kind !== "idle" && !fits(job, task))
      task = null;
    // A smith mid-forge finishes the piece before resting (materials are already spent).
    const forging = task?.kind === "craft" && task.item_def_id !== null;
    const shift_changed =
      task && !forging && (task.kind === "rest") === is_work_hour(s.world.tick) && job;
    if (!task || shift_changed) task = plan_task(s, v, job);
    if (!task) continue;
    const [tx, ty] = work_target(s, task);
    const step = step_toward(s, v, tx, ty);
    if (step === "blocked") continue;
    const arrived = step === "arrived";
    let done = false;
    const passive = task.kind === "rest" || task.kind === "idle" || task.kind === "guard";
    if (arrived && job && !passive) done = do_work(s, v, job, task);
    if (task.kind === "idle") done = true;
    if (!done) next.push(task);
  }
  s.tasks = next;
}
