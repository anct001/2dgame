// Food: several edible resources, measured in meals (units × nutrition). Eating takes the most
// perishable food first; stores spoil daily, less in specialised storage (granary, root cellar);
// a varied diet lifts joy, a monotonous one wears it down.
import { BUILDINGS, CONFIG, NEEDS, RESOURCES, def } from "./content";
import { is_working_building, log_event } from "./queries";
import { count, spoil_mult_all, spoil_override, storage_bonus } from "./tech_effects";
import type { GameState, ResourceDef } from "./types";

const F = CONFIG.food;

export const EDIBLES: ResourceDef[] = [...RESOURCES.values()].filter((r) => r.edible);

const nutrition = (r: ResourceDef) => r.nutrition ?? 1;

/** Storage tiers for `res`, best (lowest spoilage) first: [capacity, multiplier, rat_proof]. */
function storage_tiers(s: GameState, res: string): [number, number, boolean][] {
  const tiers: [number, number, boolean][] = [];
  for (const b of s.buildings) {
    if (!is_working_building(b)) continue;
    const d = def(BUILDINGS, b.def_id);
    const cap = (d.storage?.[res] ?? 0) + storage_bonus(s, b.def_id, res);
    const mult = spoil_override(s, b.def_id, res) ?? d.spoil_mult?.[res] ?? 1;
    if (cap > 0) tiers.push([cap, mult, d.rat_proof ?? false]);
  }
  return tiers.sort((a, b) => a[1] - b[1]);
}

/** Effective daily spoilage fraction of `res` given where it is stored (goods fill best storage first). */
export function spoil_rate(s: GameState, res: string): number {
  const base = (def(RESOURCES, res).spoil_per_day ?? 0) * spoil_mult_all(s);
  let left = s.stock[res] ?? 0;
  if (base <= 0 || left <= 0) return 0;
  const total = left;
  let lost = 0;
  for (const [cap, mult] of storage_tiers(s, res)) {
    const here = Math.min(left, cap);
    lost += here * base * mult;
    left -= here;
  }
  lost += left * base; // anything over capacity (rare) spoils at the open rate
  return lost / total;
}

/** Amount of `res` not sitting in rat-proof storage. */
export function unprotected(s: GameState, res: string): number {
  let left = s.stock[res] ?? 0;
  for (const [cap, , safe] of storage_tiers(s, res)) if (safe) left -= Math.min(left, cap);
  return Math.max(0, left);
}

/** Meals one villager eats per day (need decay / meal restore). */
export function meals_per_villager_day(): number {
  const decay = def(NEEDS, "need.food").decay_per_day ?? 0;
  return (decay / CONFIG.eating.restore) * CONFIG.eating.food_per_meal;
}

export function meals_in_store(s: GameState): number {
  return EDIBLES.reduce((a, r) => a + (s.stock[r.id] ?? 0) * nutrition(r), 0);
}

/** Meals lost to spoilage per day at current stock. */
export function spoiling_meals_per_day(s: GameState): number {
  return EDIBLES.reduce((a, r) => a + (s.stock[r.id] ?? 0) * spoil_rate(s, r.id) * nutrition(r), 0);
}

/** Take up to `meals` worth of food, most perishable first. Returns meals actually taken. */
export function take_meals(s: GameState, meals: number): number {
  const order = [...EDIBLES].sort(
    (a, b) => (b.spoil_per_day ?? 0) - (a.spoil_per_day ?? 0) || a.id.localeCompare(b.id),
  );
  let need = meals;
  for (const r of order) {
    if (need <= 1e-9) break;
    const have = s.stock[r.id] ?? 0;
    const units = Math.min(have, need / nutrition(r));
    s.stock[r.id] = have - units;
    need -= units * nutrition(r);
    if (units > 0) count(s, `eaten.${r.id}`, units * nutrition(r));
  }
  return meals - need;
}

/** Food groups with a meaningful amount in store. */
export function diet_groups(s: GameState): Set<string> {
  const g = new Set<string>();
  for (const r of EDIBLES)
    if ((s.stock[r.id] ?? 0) >= F.min_units_for_group && r.food_group) g.add(r.food_group);
  return g;
}

/** Village-wide joy from diet: bonus for variety, penalty after a stretch of one food group. */
export function diet_joy(s: GameState): number {
  const n = diet_groups(s).size;
  let best = 0;
  for (const [k, v] of Object.entries(F.variety_joy)) if (n >= Number(k)) best = Math.max(best, v);
  return s.world.monotony_days >= F.monotony_days ? best + F.monotony_joy : best;
}

/** Daily: spoil stores, track diet monotony. */
export function food_daily(s: GameState): void {
  let lost = 0;
  for (const r of EDIBLES) {
    const have = s.stock[r.id] ?? 0;
    const gone = have * spoil_rate(s, r.id);
    s.stock[r.id] = have - gone;
    lost += gone * nutrition(r);
  }
  for (const r of RESOURCES.values()) {
    if (r.edible || !r.spoil_per_day) continue;
    s.stock[r.id] = (s.stock[r.id] ?? 0) * (1 - spoil_rate(s, r.id));
  }
  if (lost >= F.spoil_log_min) log_event(s, `${Math.round(lost)} meals of food spoiled.`, 1);
  s.world.monotony_days = diet_groups(s).size <= 1 ? s.world.monotony_days + 1 : 0;
}
