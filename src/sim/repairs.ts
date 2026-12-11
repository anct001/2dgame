// Building wear: damage from raids/events, the damaged → ruined ladder, and repair costs.
// Damaged buildings still work (a warning); ruined ones stop until repaired (the price of ignoring it).
import { BUILDINGS, CONFIG, def } from "./content";
import { log_event } from "./queries";
import type { Building, GameState, ResMap } from "./types";

const R = CONFIG.repair;

export const needs_repair = (b: Building) => b.status === "damaged" || b.status === "ruined";

export function damage_building(s: GameState, b: Building, amount: number): void {
  const before = b.status;
  b.condition = Math.max(0, b.condition - amount);
  if (b.condition <= 0) b.status = "ruined";
  else if (b.condition < R.damaged_below) b.status = "damaged";
  if (b.status === before) return;
  const name = def(BUILDINGS, b.def_id).name;
  if (b.status === "ruined")
    log_event(s, `The ${name} lies in ruins and stops working. Repair it!`, 2);
  else log_event(s, `The ${name} was damaged. Repair it before it falls to ruin.`, 1);
}

/**
 * Share of the build cost, paid in replaceable goods: wreck salvage runs out (and burns as
 * firewood), so it is swapped for wood or a building could never be repaired again.
 */
export function repair_cost(b: Building): ResMap {
  const frac = b.status === "ruined" ? R.cost_fraction_ruined : R.cost_fraction_damaged;
  const sub = R.substitute as Record<string, string>;
  const cost: ResMap = {};
  for (const [r, n] of Object.entries(def(BUILDINGS, b.def_id).cost)) {
    const res = sub[r] ?? r;
    cost[res] = (cost[res] ?? 0) + Math.ceil(n * frac);
  }
  return cost;
}

/** Buildings waiting for repair, ruined first (they are the ones not working). */
export function repair_queue(s: GameState): Building[] {
  return s.buildings
    .filter(needs_repair)
    .sort((a, b) => Number(b.status === "ruined") - Number(a.status === "ruined") || a.id - b.id);
}
