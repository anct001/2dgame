// Work tools: one tool slot per villager. A tool speeds up the jobs it is made for, wears one
// point per work hour and breaks at zero. Free tools go to the most skilled worker who lacks a
// better one; workshops make missing tools first, then upgrades to the best tier they can make.
import { CONFIG, ITEMS, def } from "../content";
import { alive, log_event } from "../queries";
import { has_tech } from "../tech_effects";
import type { GameState, Item, ItemDef, Villager } from "../types";

const TL = CONFIG.tools;
const TOOLS = [...ITEMS.values()].filter((d) => d.kind === "tool");

export const is_tool = (it: Item) => def(ITEMS, it.def_id).kind === "tool";
const fits = (d: ItemDef, job_id: string | null) => !!job_id && (d.jobs ?? []).includes(job_id);
const mult = (it: Item) => def(ITEMS, it.def_id).work_mult ?? 1;
const level = (v: Villager) => v.skills[v.job_id ?? ""]?.level ?? 0;
/** Tools that serve the same jobs (an axe family, a pick family...). */
const family = (d: ItemDef) => (d.jobs ?? []).join(",");

export function tool_of(s: GameState, villager_id: number): Item | undefined {
  return s.items.find((it) => it.owner_villager_id === villager_id && is_tool(it));
}

/** Share of a tool's life left, 0..1. */
export function tool_wear(it: Item): number {
  const d = def(ITEMS, it.def_id);
  return (it.durability ?? 0) / ((d.durability ?? 1) * it.quality);
}

/** Speed multiplier for one work hour at `job_id`; wears the tool and breaks it at zero. */
export function use_tool(s: GameState, v: Villager, job_id: string): number {
  const it = tool_of(s, v.id);
  if (!it) return 1;
  const d = def(ITEMS, it.def_id);
  if (!fits(d, job_id)) return 1;
  it.durability = (it.durability ?? 0) - 1;
  if (it.durability <= 0) {
    s.items = s.items.filter((x) => x !== it);
    const spare = s.items.some(
      (x) => x.owner_villager_id === null && fits(def(ITEMS, x.def_id), job_id),
    );
    if (!spare)
      log_event(s, `${v.name}'s ${d.name.toLowerCase()} broke; no spare left.`, 1, null, v.id);
  }
  return d.work_mult ?? 1;
}

/** Return tools from the dead and from job changers, then hand out free ones, most skilled first. */
export function tools_system(s: GameState): void {
  const pop = new Map(alive(s).map((v) => [v.id, v]));
  const free: Item[] = [];
  for (const it of s.items) {
    if (!is_tool(it)) continue;
    const v = it.owner_villager_id === null ? undefined : pop.get(it.owner_villager_id);
    if (v && fits(def(ITEMS, it.def_id), v.job_id)) continue;
    it.owner_villager_id = null;
    free.push(it);
  }
  if (!free.length) return;
  const workers = [...pop.values()]
    .filter((v) => v.job_id)
    .sort((a, b) => level(b) - level(a) || a.id - b.id);
  for (const v of workers) {
    const best = free
      .filter((it) => fits(def(ITEMS, it.def_id), v.job_id))
      .sort((a, b) => mult(b) - mult(a) || (b.durability ?? 0) - (a.durability ?? 0))[0];
    if (!best) continue;
    const cur = tool_of(s, v.id);
    if (cur && mult(cur) >= mult(best)) continue;
    free.splice(free.indexOf(best), 1);
    if (cur) {
      cur.owner_villager_id = null;
      free.push(cur);
    }
    best.owner_villager_id = v.id;
  }
}

export interface ToolFamilyStatus {
  jobs: string[];
  workers: number;
  equipped: number;
  spare: number;
  wearing_out: number;
}

/** Per tool family: how many workers, how many hold one, spares, and tools nearly worn out. */
export function tool_status(s: GameState): ToolFamilyStatus[] {
  const pop = alive(s);
  const seen = new Map<string, ToolFamilyStatus>();
  for (const d of TOOLS) {
    const key = family(d);
    if (seen.has(key)) continue;
    const workers = pop.filter((v) => fits(d, v.job_id)).length;
    const mine = s.items.filter((it) => is_tool(it) && family(def(ITEMS, it.def_id)) === key);
    seen.set(key, {
      jobs: d.jobs ?? [],
      workers,
      equipped: mine.filter((it) => it.owner_villager_id !== null).length,
      spare: mine.filter((it) => it.owner_villager_id === null).length,
      wearing_out: mine.filter((it) => tool_wear(it) < TL.wearing_out).length,
    });
  }
  return [...seen.values()];
}

/**
 * Tools worth making, best tier first within each need: a family short of tools (one per
 * worker plus a spare) wants any tier; otherwise only a higher tier than some worker holds.
 */
export function tool_candidates(s: GameState): ItemDef[] {
  const pop = alive(s);
  const short: ItemDef[] = [];
  const upgrade: ItemDef[] = [];
  for (const d of TOOLS) {
    if (d.unlock_tech && !has_tech(s, d.unlock_tech)) continue;
    const workers = pop.filter((v) => fits(d, v.job_id)).length;
    if (!workers) continue;
    const mine = s.items.filter((it) => is_tool(it) && family(def(ITEMS, it.def_id)) === family(d));
    const as_good = mine.filter((it) => (def(ITEMS, it.def_id).tier ?? 0) >= (d.tier ?? 0)).length;
    if (mine.length < workers + TL.spare_per_family) short.push(d);
    else if (as_good < workers) upgrade.push(d);
  }
  const by_tier = (a: ItemDef, b: ItemDef) => (b.tier ?? 0) - (a.tier ?? 0);
  return [...short.sort(by_tier), ...upgrade.sort(by_tier)];
}
