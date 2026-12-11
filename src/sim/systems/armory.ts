// Weapons: smiths forge items, soldiers auto-equip the best free one, power feeds combat.
import { CONFIG, ITEMS, def } from "../content";
import { alive, can_afford, is_soldier, log_event, new_id, pay } from "../queries";
import type { GameState, Item, ItemDef, Task, Villager } from "../types";

const A = CONFIG.armory;
const H = CONFIG.heroes;

export const item_power = (it: Item) => def(ITEMS, it.def_id).power * it.quality;

export function weapon_of(s: GameState, villager_id: number): Item | undefined {
  return s.items.find((it) => it.owner_villager_id === villager_id);
}

export const is_hero = (s: GameState, villager_id: number) =>
  s.heroes.some((h) => h.villager_id === villager_id);

/** Combat power of one soldier: base + weapon + hero bonus. */
export function power_of(s: GameState, v: Villager): number {
  const w = weapon_of(s, v.id);
  return A.base_soldier_power + (w ? item_power(w) : 0) + (is_hero(s, v.id) ? H.power_bonus : 0);
}

export const total_power = (s: GameState, vs: Villager[]) =>
  vs.reduce((sum, v) => sum + power_of(s, v), 0);

/** Return weapons held by non-soldiers or the dead to the armory, then arm soldiers best-first. */
/** Strongest first; equal power goes to the more renowned, so glory concentrates. */
export function rank_fighters(s: GameState, vs: Villager[]): Villager[] {
  return [...vs].sort(
    (a, b) => power_of(s, b) - power_of(s, a) || b.renown - a.renown || a.id - b.id,
  );
}

export function armory_system(s: GameState): void {
  const soldiers = new Set(
    alive(s)
      .filter(is_soldier)
      .map((v) => v.id),
  );
  for (const it of s.items)
    if (it.owner_villager_id !== null && !soldiers.has(it.owner_villager_id))
      it.owner_villager_id = null;

  const free = s.items
    .filter((it) => it.owner_villager_id === null)
    .sort((a, b) => item_power(b) - item_power(a) || a.id - b.id);
  if (!free.length) return;
  // Heroes first, then by id: stable and deterministic.
  const order = [...soldiers].sort(
    (a, b) => Number(is_hero(s, b)) - Number(is_hero(s, a)) || a - b,
  );
  for (const id of order) {
    const best = free[0];
    if (!best) break;
    const cur = weapon_of(s, id);
    if (cur && item_power(cur) >= item_power(best)) continue;
    free.shift();
    if (cur) {
      cur.owner_villager_id = null;
      free.push(cur);
      free.sort((a, b) => item_power(b) - item_power(a) || a.id - b.id);
    }
    best.owner_villager_id = id;
  }
}

/** Weapons worth forging now, strongest first; empty when the armory is stocked. */
function craft_candidates(s: GameState): ItemDef[] {
  const soldiers = alive(s).filter(is_soldier).length;
  const best_power = Math.max(...[...ITEMS.values()].map((d) => d.power));
  const top_count = s.items.filter((it) => def(ITEMS, it.def_id).power >= best_power).length;
  const short = s.items.length < soldiers + A.spare_weapons;
  if (!short && top_count >= soldiers) return [];
  // Once everyone has *a* weapon, only upgrades are worth materials: wait for the best one.
  return [...ITEMS.values()]
    .filter((d) => short || d.power >= best_power)
    .sort((a, b) => b.power - a.power);
}

/** What a smith should forge next, or null if the armory is stocked / nothing is affordable. */
export function next_craft(s: GameState): ItemDef | null {
  return craft_candidates(s).find((d) => can_afford(s, d.cost)) ?? null;
}

/** Resources missing for the cheapest wanted weapon when the smith has to wait; else empty. */
export function craft_shortfall(s: GameState): string[] {
  const wanted = craft_candidates(s);
  const cheapest = wanted.at(-1);
  if (!cheapest || wanted.some((d) => can_afford(s, d.cost))) return [];
  return Object.entries(cheapest.cost)
    .filter(([r, q]) => (s.stock[r] ?? 0) < q)
    .map(([r]) => r);
}

/** One tick of forging at the smithy. Returns true when the task is finished. */
export function do_craft(s: GameState, v: Villager, task: Task, rate: number): boolean {
  if (task.item_def_id === null) {
    const d = next_craft(s);
    if (!d) return true; // nothing to do; re-plan later
    pay(s, d.cost);
    task.item_def_id = d.id;
  }
  const d = def(ITEMS, task.item_def_id);
  task.progress += rate;
  if (task.progress < d.work_ticks) return false;
  const level = v.skills["job.smith"]?.level ?? 0;
  s.items.push({
    id: new_id(s),
    def_id: d.id,
    quality: 1 + level * A.quality_per_smith_level,
    owner_villager_id: null,
    made_tick: s.world.tick,
  });
  log_event(s, `${v.name} forged a ${d.name.toLowerCase()}.`, 1, null, v.id);
  return true;
}
