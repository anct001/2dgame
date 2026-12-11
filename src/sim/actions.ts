// Player commands. The UI only changes state through these functions.
import { BUILDINGS, JOBS, STAGES, TERRAIN, def } from "./content";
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
  s.tasks = s.tasks.filter((t) => t.villager_id !== v.id);
  return { ok: true };
}

export function repair_building(s: GameState, building_id: number): ActionResult {
  const b = s.buildings.find((x) => x.id === building_id);
  if (!b || b.status !== "damaged") return fail("Nothing to repair.");
  const cost = Object.fromEntries(
    Object.entries(def(BUILDINGS, b.def_id).cost).map(([r, n]) => [r, Math.ceil(n / 3)]),
  );
  if (!can_afford(s, cost)) return fail("Not enough resources.");
  pay(s, cost);
  b.status = "active";
  b.condition = 1;
  return { ok: true };
}
