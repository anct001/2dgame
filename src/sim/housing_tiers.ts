// Housing tiers (design P5): better homes burn less firewood and heal faster. A home is upgraded in place —
// builders work it like a site while residents stay, so a winter upgrade never puts anyone out in the cold.
import { BUILDINGS, CONFIG, def } from "./content";
import { is_working_building, log_event } from "./queries";
import type { Building, BuildingDef, GameState, Villager } from "./types";

function home_def(s: GameState, v: Villager): BuildingDef | null {
  if (v.home_id === null) return null;
  const home = s.buildings.find((b) => b.id === v.home_id);
  return home && is_working_building(home) ? def(BUILDINGS, home.def_id) : null;
}

/** Share of the base firewood this villager burns: the homeless sit by the open fire (×1). */
export const heat_mult = (s: GameState, v: Villager) => home_def(s, v)?.firewood_mult ?? 1;

/** Extra health regen fraction from the villager's home. */
export const regen_bonus = (s: GameState, v: Villager) => home_def(s, v)?.health_regen_bonus ?? 0;

/** Builder progress on an upgrade; returns true when the home has become the next tier. */
export function advance_upgrade(s: GameState, b: Building, work: number): boolean {
  const from = def(BUILDINGS, b.def_id);
  if (!b.upgrade_to) return true;
  b.build_progress += work / ((from.upgrade_days ?? 1) * CONFIG.time.ticks_per_day);
  if (b.build_progress < 1) return false;
  const to = def(BUILDINGS, b.upgrade_to);
  b.def_id = to.id;
  b.build_progress = 1;
  b.condition = 1;
  delete b.upgrade_to;
  log_event(s, `${from.name} upgraded to ${to.name}.`, 1);
  return true;
}
