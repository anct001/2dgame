import { CONFIG } from "./content";

const T = CONFIG.time;
const DAYS_PER_YEAR = T.days_per_season * T.seasons.length;

export interface Calendar {
  hour: number;
  day: number; // days since landing, 0-based
  day_of_season: number;
  season: string;
  year: number; // 1-based
}

// Derived from tick, never stored (see DATA_MODEL principles).
export function calendar(tick: number): Calendar {
  const day = Math.floor(tick / T.ticks_per_day);
  const season_index = Math.floor(day / T.days_per_season) % T.seasons.length;
  return {
    hour: tick % T.ticks_per_day,
    day,
    day_of_season: day % T.days_per_season,
    season: T.seasons[season_index] ?? "spring",
    year: Math.floor(day / DAYS_PER_YEAR) + 1,
  };
}

export function is_work_hour(tick: number): boolean {
  const h = tick % T.ticks_per_day;
  return h >= (T.work_hours[0] ?? 6) && h < (T.work_hours[1] ?? 20);
}

/** Per-tick share of a per-day rate. */
export function per_tick(per_day: number): number {
  return per_day / T.ticks_per_day;
}

export function age_years(birth_tick: number, now: number): number {
  return Math.floor((now - birth_tick) / (T.ticks_per_day * DAYS_PER_YEAR));
}

export const TICKS_PER_YEAR = T.ticks_per_day * DAYS_PER_YEAR;
