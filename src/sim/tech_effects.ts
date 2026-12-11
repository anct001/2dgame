// What unlocked techniques and research change, read by the systems they touch. Kept free of
// other sim imports so storage, food and farming can all use it without import cycles.
import { TECHS, def } from "./content";
import type { GameState, Progress, TechEffects } from "./types";

export function new_progress(): Progress {
  return { counters: {}, unlocked: [], research: null, research_points: {}, knowledge: 0 };
}

export const has_tech = (s: GameState, id: string) => s.progress.unlocked.includes(id);

/** Add to an activity counter (techniques unlock from these). */
export function count(s: GameState, key: string, n = 1): void {
  const c = s.progress.counters;
  c[key] = (c[key] ?? 0) + n;
}

const effects = (s: GameState): TechEffects[] =>
  s.progress.unlocked.map((id) => def(TECHS, id).effects);

/** Sum of a numeric effect over everything unlocked (0 when none). */
export function fx_sum(s: GameState, key: "near_water_yield" | "tool_durability"): number {
  return effects(s).reduce((a, e) => a + (e[key] ?? 0), 0);
}

export function fx_any(s: GameState, key: "drought_immune"): boolean {
  return effects(s).some((e) => e[key] === true);
}

export function spoil_mult_all(s: GameState): number {
  return effects(s).reduce((a, e) => a * (e.spoil_mult_all ?? 1), 1);
}

export function crop_fertility_bonus(s: GameState, crop: string): number {
  return effects(s).reduce((a, e) => a + (e.crop_fertility?.[crop] ?? 0), 0);
}

export function event_chance_mult(s: GameState, event: string): number {
  return effects(s).reduce((a, e) => a * (e.event_chance?.[event] ?? 1), 1);
}

export function storage_bonus(s: GameState, building: string, res: string): number {
  return effects(s).reduce((a, e) => a + (e.building_storage?.[building]?.[res] ?? 0), 0);
}

/** Spoil multiplier override for a building's resource (lowest wins), or undefined. */
export function spoil_override(s: GameState, building: string, res: string): number | undefined {
  let best: number | undefined;
  for (const e of effects(s)) {
    const m = e.building_spoil?.[building]?.[res];
    if (m !== undefined) best = Math.min(best ?? m, m);
  }
  return best;
}
