// Monsters return: a cleared zone nobody has settled (no building on it) can be re-infested after a
// quiet spell, a little stronger each time. Keeps the frontier, raids and renown alive once the map
// is cleared; building on land is how the player holds it for good.
import { CONFIG, MONSTERS, def } from "../content";
import { chance } from "../rng";
import { log_event } from "../queries";
import type { GameState, Zone } from "../types";
import { monster_for } from "../world_gen";

const R = CONFIG.reinfest;

/** Zones that hold at least one building (any status): settled land never returns to the wild. */
export function settled_zones(s: GameState): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < s.tiles.building.length; i++)
    if (s.tiles.building[i] !== null) out.add(s.tiles.zone[i] ?? -1);
  return out;
}

/** Cleared, unsettled and past the grace period: monsters may come back today. */
export function can_reinfest(s: GameState, z: Zone, settled: Set<number>): boolean {
  if (z.id === 0 || z.coastal || z.status !== "cleared" || settled.has(z.id) || z.cleared_tick === null)
    return false;
  return s.world.tick - z.cleared_tick >= R.grace_days * CONFIG.time.ticks_per_day;
}

export function reinfest(s: GameState, z: Zone): void {
  z.danger = Math.min(R.max_danger, z.danger + R.danger_step);
  z.monster_def_id = monster_for(z.danger)?.id ?? z.monster_def_id;
  z.monster_strength = z.danger * CONFIG.military.soldiers_per_danger;
  z.status = "discovered";
  z.cleared_tick = null;
  z.clear_progress = 0;
  const name = z.monster_def_id ? def(MONSTERS, z.monster_def_id).name.toLowerCase() : "monster";
  log_event(s, `A ${name} has moved back into the abandoned wilds (danger ${z.danger}).`, 2);
}

/** Daily: each eligible zone rolls once. */
export function reinfest_system(s: GameState): void {
  const settled = settled_zones(s);
  for (const z of s.zones)
    if (can_reinfest(s, z, settled) && chance(s.world, R.chance_per_day)) reinfest(s, z);
}
