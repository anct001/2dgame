// Firewood: villagers burn wood in the cold seasons. Winter gathering is slow, so the village must
// stockpile in summer/autumn — a steady sink that keeps woodcutters useful as the town grows.
import { CONFIG } from "../content";
import { heat_mult } from "../housing_tiers";
import { log_event } from "../queries";
import { calendar, per_tick } from "../time";
import type { GameState } from "../types";

const F = CONFIG.firewood;

/** Wood burned per day by the whole village in `season` (default: the current one); better homes burn less. */
export function firewood_per_day(s: GameState, season?: string): number {
  const ss = season ?? calendar(s.world.tick).season;
  const per = F.wood_per_villager_per_day[ss as keyof typeof F.wood_per_villager_per_day] ?? 0;
  if (per <= 0) return 0;
  let heat = 0;
  for (const v of s.villagers) if (v.death_tick === null) heat += heat_mult(s, v);
  return per * heat;
}

/** Wood the coming (or current) winter will burn at today's population. */
export function winter_need(s: GameState): number {
  return firewood_per_day(s, "winter") * CONFIG.time.days_per_season;
}

/** Fuel on hand for the fire: wood plus burnable salvage. */
export function fuel_stock(s: GameState): number {
  return F.fuels.reduce((a, r) => a + (s.stock[r] ?? 0), 0);
}

/** Burn this tick's firewood. Returns true when the village is cold (no fuel left). */
export function burn_firewood(s: GameState): boolean {
  const need = per_tick(firewood_per_day(s));
  if (need <= 0) return false;
  // Wood first; old ship timbers keep the first winters survivable.
  const fuel = F.fuels.find((r) => (s.stock[r] ?? 0) >= need);
  if (!fuel) return true;
  s.stock[fuel] = (s.stock[fuel] ?? 0) - need;
  if (fuel_stock(s) < need) warn_once_per_season(s);
  return false;
}

const RUN_OUT = "firewood.run_out";

/** Wood trickles in and runs out again all winter: say it once per season, not every hour. */
function warn_once_per_season(s: GameState): void {
  const c = calendar(s.world.tick);
  const season_start = (c.day - c.day_of_season) * CONFIG.time.ticks_per_day;
  if (s.log.some((e) => e.event_def_id === RUN_OUT && e.tick >= season_start)) return;
  log_event(s, "The firewood has run out. The village is freezing!", 2, RUN_OUT);
}
