// Read helpers and small shared mutations. Derived values are computed, never stored.
import { BUILDINGS, CONFIG, JOBS, NEEDS, TERRAIN, TRAITS, def } from "./content";
import { storage_bonus } from "./tech_effects";
import type { Building, GameState, ResMap, Villager } from "./types";

export const idx = (s: GameState, x: number, y: number) => y * s.world.width + x;
export const in_bounds = (s: GameState, x: number, y: number) =>
  x >= 0 && y >= 0 && x < s.world.width && y < s.world.height;

export function new_id(s: GameState): number {
  return s.world.next_id++;
}

export const alive = (s: GameState): Villager[] => s.villagers.filter((v) => v.death_tick === null);

export const is_soldier = (v: Villager) =>
  v.job_id !== null && def(JOBS, v.job_id).kind === "guard";

export const is_working_building = (b: Building) => b.status === "active" || b.status === "damaged";

export function walkable(s: GameState, i: number): boolean {
  const t = s.tiles.terrain[i];
  return t !== undefined && def(TERRAIN, t).walkable;
}

export function zone_cleared(s: GameState, i: number): boolean {
  const z = s.zones[s.tiles.zone[i] ?? -1];
  return z?.status === "cleared";
}

/** Tiles covered by a building footprint (top-left anchored). */
export function footprint(x: number, y: number, size: number): [number, number][] {
  const out: [number, number][] = [];
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) out.push([x + dx, y + dy]);
  return out;
}

export function capacity(s: GameState, res: string): number {
  let cap = 0;
  for (const b of s.buildings)
    if (is_working_building(b))
      cap += (def(BUILDINGS, b.def_id).storage?.[res] ?? 0) + storage_bonus(s, b.def_id, res);
  return cap;
}

/**
 * Resources that some job can supply, nobody is assigned to, and that are below the
 * low-stock fraction of capacity: the usual cause of a silent stall (e.g. no woodcutter left).
 */
export function unworked_resources(s: GameState): Set<string> {
  const worked = new Set(alive(s).map((v) => v.job_id));
  const supplied = new Map<string, boolean>();
  for (const j of JOBS.values())
    for (const r of [j.resource, ...Object.keys(j.outputs ?? {})])
      if (r) supplied.set(r, (supplied.get(r) ?? false) || worked.has(j.id));
  const out = new Set<string>();
  for (const [r, any_worker] of supplied)
    if (!any_worker && (s.stock[r] ?? 0) < capacity(s, r) * CONFIG.stock_warning.low_fraction)
      out.add(r);
  return out;
}

/** Resources at (nearly) full storage while someone still gathers them: wasted labour. */
export function full_resources(s: GameState): Set<string> {
  const out = new Set<string>();
  for (const v of alive(s)) {
    const r = v.job_id ? def(JOBS, v.job_id).resource : undefined;
    if (!r || out.has(r)) continue;
    const cap = capacity(s, r);
    if (cap > 0 && (s.stock[r] ?? 0) >= cap * CONFIG.stock_warning.full_fraction) out.add(r);
  }
  return out;
}

/** Adds up to capacity; returns the amount actually stored. */
export function add_stock(s: GameState, res: string, amount: number): number {
  const have = s.stock[res] ?? 0;
  const room = Math.max(0, capacity(s, res) - have);
  const added = Math.min(room, amount);
  s.stock[res] = have + added;
  return added;
}

export function can_afford(s: GameState, cost: ResMap): boolean {
  return Object.entries(cost).every(([r, n]) => (s.stock[r] ?? 0) >= n);
}

export function pay(s: GameState, cost: ResMap): void {
  for (const [r, n] of Object.entries(cost)) s.stock[r] = (s.stock[r] ?? 0) - n;
}

export function residents(s: GameState, building_id: number): Villager[] {
  return alive(s).filter((v) => v.home_id === building_id);
}

export function free_housing(s: GameState): number {
  let total = 0;
  for (const b of s.buildings)
    if (is_working_building(b)) total += def(BUILDINGS, b.def_id).housing ?? 0;
  return total - alive(s).filter((v) => v.home_id !== null).length;
}

export function count_buildings(s: GameState, def_id: string): number {
  return s.buildings.filter((b) => b.def_id === def_id && is_working_building(b)).length;
}

export function trait_mod(v: Villager, key: string): number {
  let sum = 0;
  for (const t of v.traits) sum += def(TRAITS, t).modifiers[key] ?? 0;
  return sum;
}

export function satisfaction(v: Villager): number {
  let total = 0;
  let weights = 0;
  for (const n of NEEDS.values()) {
    total += (v.needs[n.id] ?? 0) * n.weight;
    weights += n.weight;
  }
  return weights ? total / weights : 0;
}

export function avg_satisfaction(s: GameState): number {
  const pop = alive(s);
  return pop.length ? pop.reduce((a, v) => a + satisfaction(v), 0) / pop.length : 0;
}

export function skill_mult(v: Villager, job_id: string): number {
  const level = v.skills[job_id]?.level ?? 0;
  return 1 + level * CONFIG.skills.bonus_per_level + trait_mod(v, "work_rate");
}

export function log_event(
  s: GameState,
  text: string,
  importance = 1,
  event_def_id: string | null = null,
  villager_id: number | null = null,
): void {
  s.log.push({ id: new_id(s), tick: s.world.tick, event_def_id, text, importance, villager_id });
  if (s.log.length > CONFIG.log_cap) s.log.splice(0, s.log.length - CONFIG.log_cap);
}
