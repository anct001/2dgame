// Player commands. The UI only changes state through these functions.
import { BUILDINGS, CROPS, ITEMS, JOBS, STAGES, TERRAIN, def } from "./content";
import {
  alive,
  can_afford,
  footprint,
  idx,
  in_bounds,
  log_event,
  new_id,
  pay,
  zone_cleared,
} from "./queries";
import { new_field } from "./farming";
import { needs_repair, repair_cost, repair_queue } from "./repairs";
import { free_power, is_frontier, pick_squad } from "./systems/military";
import type { GameState } from "./types";

export type ActionResult = { ok: true } | { ok: false; reason: string };

const fail = (reason: string): ActionResult => ({ ok: false, reason });

export function is_unlocked(s: GameState, def_id: string): boolean {
  const need = def(BUILDINGS, def_id).unlock_stage;
  if (!need) return true;
  const order = STAGES.map((x) => x.id);
  return order.indexOf(s.world.stage) >= order.indexOf(need);
}

export function check_placement(s: GameState, def_id: string, x: number, y: number): ActionResult {
  const d = def(BUILDINGS, def_id);
  if (d.placeable === false) return fail("Cannot be built.");
  if (!is_unlocked(s, def_id)) return fail(`Requires stage: ${d.unlock_stage}.`);
  for (const [tx, ty] of footprint(x, y, d.size)) {
    if (!in_bounds(s, tx, ty)) return fail("Out of bounds.");
    const i = idx(s, tx, ty);
    if (!def(TERRAIN, s.tiles.terrain[i] as string).buildable)
      return fail("Terrain is not buildable.");
    if (s.tiles.building[i] !== null) return fail("Tile is occupied.");
    if (!zone_cleared(s, i)) return fail("Zone is not cleared of monsters.");
  }
  if (!can_afford(s, d.cost)) return fail("Not enough resources.");
  return { ok: true };
}

export function place_building(s: GameState, def_id: string, x: number, y: number): ActionResult {
  const check = check_placement(s, def_id, x, y);
  if (!check.ok) return check;
  const d = def(BUILDINGS, def_id);
  pay(s, d.cost);
  const id = new_id(s);
  const instant = d.build_days <= 0;
  s.buildings.push({
    id,
    def_id,
    x,
    y,
    status: instant ? "active" : "constructing",
    build_progress: instant ? 1 : 0,
    condition: 1,
    built_tick: instant ? s.world.tick : null,
    ...(d.field ? { field: new_field() } : {}),
  });
  for (const [tx, ty] of footprint(x, y, d.size)) s.tiles.building[idx(s, tx, ty)] = id;
  log_event(s, `${d.name} ${instant ? "built" : "planned"}.`, 1);
  return { ok: true };
}

/** +1: give an idle villager this job. -1: make one villager with this job idle. */
export function change_job_count(s: GameState, job_id: string | null, delta: 1 | -1): ActionResult {
  if (job_id !== null && !JOBS.has(job_id)) return fail(`Unknown job ${job_id}.`);
  const from = delta > 0 ? null : job_id;
  const to = delta > 0 ? job_id : null;
  // Pick the newest villager so long-serving (skilled) workers keep their jobs.
  const v = [...alive(s)].reverse().find((x) => x.job_id === from);
  if (!v) return fail(delta > 0 ? "No idle villagers." : "Nobody has that job.");
  v.job_id = to;
  v.workplace_id = null;
  const forging = s.tasks.find((t) => t.villager_id === v.id && t.item_def_id !== null);
  if (forging?.item_def_id)
    // refund materials of an unfinished piece
    for (const [r, n] of Object.entries(def(ITEMS, forging.item_def_id).cost))
      s.stock[r] = (s.stock[r] ?? 0) + n;
  s.tasks = s.tasks.filter((t) => t.villager_id !== v.id);
  return { ok: true };
}

export function repair_building(s: GameState, building_id: number): ActionResult {
  const b = s.buildings.find((x) => x.id === building_id);
  if (!b || !needs_repair(b)) return fail("Nothing to repair.");
  const cost = repair_cost(b);
  if (!can_afford(s, cost)) return fail("Not enough resources.");
  pay(s, cost);
  b.status = "active";
  b.condition = 1;
  return { ok: true };
}

/** Repair every building the stock can pay for, ruined ones first. Returns how many. */
export function repair_all(s: GameState): number {
  let n = 0;
  for (const b of repair_queue(s)) if (repair_building(s, b.id).ok) n++;
  return n;
}

/** Send the healthiest free soldiers, enough to match the zone's strength. */
export function clear_zone(s: GameState, zone_id: number): ActionResult {
  const z = s.zones.find((x) => x.id === zone_id);
  if (!z) return fail("No such zone.");
  if (z.status === "cleared") return fail("Zone is already cleared.");
  if (z.status === "clearing") return fail("A squad is already fighting there.");
  if (!is_frontier(s, zone_id)) return fail("Zone must border your territory.");
  const squad = pick_squad(s, z.monster_strength);
  if (!squad) return fail(`Needs ${z.monster_strength} power (${free_power(s).toFixed(1)} free).`);
  z.squad = squad.map((v) => v.id);
  z.status = "clearing";
  z.clear_progress = 0;
  s.tasks = s.tasks.filter((t) => !z.squad.includes(t.villager_id));
  log_event(s, `${z.squad.length} soldiers march out to clear the danger-${z.danger} zone.`, 2);
  return { ok: true };
}

/** Choose what a field grows next: a crop id, or "auto" for the rotation. The current crop stays. */
export function set_field_plan(s: GameState, building_id: number, plan: string): ActionResult {
  const f = s.buildings.find((b) => b.id === building_id)?.field;
  if (!f) return fail("Not a field.");
  if (plan !== "auto" && !CROPS.has(plan)) return fail(`Unknown crop ${plan}.`);
  f.plan = plan;
  return { ok: true };
}
