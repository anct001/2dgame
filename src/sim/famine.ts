// Famine instinct: when the stores run low, villagers whose work doesn't feed or protect the village drop
// it to fish, hunt or forage until there is a cushion again (two thresholds so they don't flip every day). Also the
// winter forecast the panel shows: winter has no forage and no harvest, so the stores must carry it.
import { CONFIG } from "./content";
import { meals_in_store, meals_per_villager_day } from "./food";
import { alive, log_event } from "./queries";
import { calendar } from "./time";
import type { GameState } from "./types";

const F = CONFIG.famine;

/** Days the stores feed everyone alive. */
export function food_days(s: GameState): number {
  const eat = meals_per_villager_day() * alive(s).length;
  return eat > 0 ? meals_in_store(s) / eat : Infinity;
}

/** Meals the village eats from now until spring (only counted from autumn on). */
export function winter_meals_needed(s: GameState): number {
  const { season, day_of_season } = calendar(s.world.tick);
  const dps = CONFIG.time.days_per_season;
  const left =
    season === "winter" ? dps - day_of_season : season === "autumn" ? 2 * dps - day_of_season : 0;
  return left * meals_per_villager_day() * alive(s).length;
}

/** Whether `job_id` keeps its work during a famine. */
export const famine_exempt = (job_id: string): boolean => F.exempt_jobs.includes(job_id);

/** Villagers who look for food in a famine: non-food workers, and foragers (fish beat empty bushes). */
export const famine_seeker = (s: GameState, job_id: string | null): boolean =>
  s.world.famine && !!job_id && (!famine_exempt(job_id) || job_id === F.fallback_job);

export function famine_daily(s: GameState): void {
  const { season, day_of_season } = calendar(s.world.tick);
  const need = winter_meals_needed(s);
  if (season === "autumn" && day_of_season === 0 && meals_in_store(s) < need)
    log_event(
      s,
      `Autumn: winter brings no forage and no harvest. Stores hold ${Math.round(meals_in_store(s))} of the ~${Math.round(need)} meals needed until spring.`,
      3,
    );
  const days = food_days(s);
  if (!s.world.famine && days < F.enter_days) {
    s.world.famine = true;
    log_event(s, "Food is running out. Crafts and building stop; everyone who can goes fishing, hunting or foraging.", 3);
  } else if (s.world.famine && days >= F.leave_days) {
    s.world.famine = false;
    log_event(s, "The stores hold again. Villagers go back to their work.", 2);
  }
}
