// Weapons: smiths forge items, soldiers auto-equip the best free one, power feeds combat.
// Crafting for every workshop also lives here: weapons first, then tools (see tools.ts).
import { CONFIG, ITEMS, def } from "../content";
import { alive, can_afford, is_soldier, log_event, new_id, pay } from "../queries";
import type { GameState, Item, ItemDef, Task, Villager } from "../types";
import { is_tool, tool_candidates } from "./tools";
import { count, fx_sum } from "../tech_effects";

const A = CONFIG.armory;
const H = CONFIG.heroes;
const WEAPONS = [...ITEMS.values()].filter((d) => d.kind === "weapon");

export const item_power = (it: Item) => (def(ITEMS, it.def_id).power ?? 0) * it.quality;
/** Tools never eat into the reserve kept for firewood and repairs. */
const with_reserve = (cost: Record<string, number>) => {
  const out = { ...cost };
  for (const [r, n] of Object.entries(CONFIG.tools.reserve as Record<string, number>))
    if (out[r] !== undefined) out[r] += n;
  return out;
};
const affordable = (s: GameState, d: ItemDef) =>
  can_afford(s, d.kind === "tool" && !d.first_tool ? with_reserve(d.cost) : d.cost);
const weapons = (s: GameState) => s.items.filter((it) => !is_tool(it));

export function weapon_of(s: GameState, villager_id: number): Item | undefined {
  return s.items.find((it) => it.owner_villager_id === villager_id && !is_tool(it));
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
  for (const it of weapons(s))
    if (it.owner_villager_id !== null && !soldiers.has(it.owner_villager_id))
      it.owner_villager_id = null;

  const free = weapons(s)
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
  const power = (d: ItemDef) => d.power ?? 0;
  const best_power = Math.max(...WEAPONS.map(power));
  const have = weapons(s);
  const top_count = have.filter((it) => power(def(ITEMS, it.def_id)) >= best_power).length;
  const short = have.length < soldiers + A.spare_weapons;
  if (!short && top_count >= soldiers) return [];
  // Once everyone has *a* weapon, only upgrades are worth materials: wait for the best one.
  return WEAPONS.filter((d) => short || power(d) >= best_power).sort(
    (a, b) => power(b) - power(a),
  );
}

/** What this workshop should make next (weapons, then tools), or null if nothing is wanted / affordable. */
export function next_craft(s: GameState, workshop: string): ItemDef | null {
  const ok = (d: ItemDef) => d.workshop === workshop && affordable(s, d);
  return craft_candidates(s).find(ok) ?? tool_candidates(s).find(ok) ?? null;
}

/** Resources missing for something this workshop wants to make, when it has to wait; else empty. */
export function craft_shortfall(s: GameState, workshop = "building.smithy"): string[] {
  const here = (list: ItemDef[]) => list.filter((d) => d.workshop === workshop);
  const wanted = [...here(craft_candidates(s)), ...here(tool_candidates(s))];
  // Weapons come first and are listed strongest-first, so their last entry is the cheapest.
  const cheapest = here(craft_candidates(s)).at(-1) ?? wanted.at(-1);
  if (!cheapest || wanted.some((d) => affordable(s, d))) return [];
  return Object.entries(cheapest.cost)
    .filter(([r, q]) => (s.stock[r] ?? 0) < q)
    .map(([r]) => r);
}

/** One tick of crafting at a workshop. Returns true when the task is finished. */
export function do_craft(
  s: GameState,
  v: Villager,
  task: Task,
  rate: number,
  workshop: string,
): boolean {
  if (task.item_def_id === null) {
    const d = next_craft(s, workshop);
    if (!d) return true; // nothing to do; re-plan later
    pay(s, d.cost);
    task.item_def_id = d.id;
  }
  const d = def(ITEMS, task.item_def_id);
  task.progress += rate;
  if (task.progress < d.work_ticks) return false;
  const level = v.skills[v.job_id ?? ""]?.level ?? 0;
  const tool = d.kind === "tool";
  const quality = 1 + level * (tool ? CONFIG.tools.quality_per_level : A.quality_per_smith_level);
  s.items.push({
    id: new_id(s),
    def_id: d.id,
    quality,
    owner_villager_id: null,
    made_tick: s.world.tick,
    ...(tool ? { durability: (d.durability ?? 0) * quality * (1 + fx_sum(s, "tool_durability")) } : {}),
  });
  count(s, `made.${d.workshop}`);
  if (tool) count(s, "made.tool");
  // Tools are made by the dozen; only weapons are news.
  if (!tool) log_event(s, `${v.name} forged a ${d.name.toLowerCase()}.`, 1, null, v.id);
  return true;
}
