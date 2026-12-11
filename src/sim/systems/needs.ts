// Needs, eating, health and death. Runs every tick for every living villager.
import { BUILDINGS, CONFIG, JOBS, NEEDS, def } from "../content";
import { alive, is_working_building, log_event, satisfaction, trait_mod } from "../queries";
import { diet_joy, meals_in_store, take_meals } from "../food";
import { regen_bonus } from "../housing_tiers";
import { per_tick } from "../time";
import type { GameState, NeedDef, Villager } from "../types";
import { burn_firewood } from "./firewood";
import { hero_joy_bonus } from "./heroes";
import { squad_ids } from "./military";

const clamp = (v: number) => Math.max(0, Math.min(100, v));

/** Sum of global bonuses from active buildings, per need (each building type counts once per copy). */
function global_bonuses(s: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of s.buildings) {
    if (!is_working_building(b)) continue;
    for (const [n, v] of Object.entries(def(BUILDINGS, b.def_id).global_bonus ?? {}))
      out[n] = (out[n] ?? 0) + v;
  }
  // Workers whose job radiates a bonus (soldiers on guard); squads in the field don't count.
  const away = squad_ids(s);
  const from_jobs: Record<string, number> = {};
  for (const v of alive(s)) {
    if (!v.job_id || away.has(v.id)) continue;
    for (const [n, b] of Object.entries(def(JOBS, v.job_id).global_bonus ?? {}))
      from_jobs[n] = (from_jobs[n] ?? 0) + b;
  }
  for (const [n, b] of Object.entries(from_jobs))
    out[n] = (out[n] ?? 0) + Math.min(b, CONFIG.military.guard_bonus_cap);
  out["need.joy"] = (out["need.joy"] ?? 0) + hero_joy_bonus(s) + diet_joy(s);
  return out;
}

function target_for(
  s: GameState,
  v: Villager,
  n: NeedDef,
  globals: Record<string, number>,
): number {
  let t = (n.base_target ?? 50) + (globals[n.id] ?? 0) + trait_mod(v, `target.${n.id}`);
  if (v.home_id !== null) {
    const home = s.buildings.find((b) => b.id === v.home_id);
    if (home && is_working_building(home))
      t += def(BUILDINGS, home.def_id).resident_bonus?.[n.id] ?? 0;
  }
  return clamp(t);
}

function update_needs(s: GameState, v: Villager, globals: Record<string, number>): void {
  for (const n of NEEDS.values()) {
    const cur = v.needs[n.id] ?? 0;
    if (n.model === "consume") {
      const decay = per_tick(n.decay_per_day ?? 0) * (1 + trait_mod(v, "food_decay"));
      v.needs[n.id] = clamp(cur - decay);
    } else {
      const target = target_for(s, v, n, globals);
      const step = per_tick(n.rate_per_day ?? 10);
      v.needs[n.id] = cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
    }
  }
}

function eat(s: GameState, v: Villager): void {
  const { threshold, food_per_meal, restore } = CONFIG.eating;
  if ((v.needs["need.food"] ?? 0) >= threshold) return;
  if (meals_in_store(s) < food_per_meal) return;
  take_meals(s, food_per_meal);
  v.needs["need.food"] = clamp((v.needs["need.food"] ?? 0) + restore);
}

function update_health(s: GameState, v: Villager, cold: boolean): void {
  const h = CONFIG.health;
  if (cold) v.health -= per_tick(CONFIG.firewood.cold_health_per_day);
  const food_critical = def(NEEDS, "need.food").critical ?? 10;
  if ((v.needs["need.food"] ?? 0) <= food_critical) v.health -= per_tick(h.starve_per_day);
  else if (satisfaction(v) < h.misery_below) v.health -= per_tick(h.misery_per_day);
  else if (!cold) v.health += per_tick(h.regen_per_day * (1 + trait_mod(v, "health_regen") + regen_bonus(s, v)));

  if (v.health < h.heal_below && (s.stock["res.herbs"] ?? 0) >= 1) {
    s.stock["res.herbs"] = (s.stock["res.herbs"] ?? 0) - 1;
    v.health += h.herb_heal;
  }
  v.health = clamp(v.health);
}

function die(s: GameState, v: Villager, cold: boolean): void {
  v.death_tick = s.world.tick;
  v.home_id = null;
  v.workplace_id = null;
  s.tasks = s.tasks.filter((t) => t.villager_id !== v.id);
  const cause = (v.needs["need.food"] ?? 0) <= 10 ? "of hunger" : cold ? "of cold" : "";
  log_event(s, `${v.name} has died ${cause}`.trim() + ".", 3, null, v.id);
}

export function needs_system(s: GameState): void {
  const globals = global_bonuses(s);
  const cold = burn_firewood(s);
  if (cold)
    globals["need.shelter"] = (globals["need.shelter"] ?? 0) - CONFIG.firewood.cold_shelter_penalty;
  for (const v of alive(s)) {
    update_needs(s, v, globals);
    eat(s, v);
    update_health(s, v, cold);
    if (v.health <= 0) die(s, v, cold);
  }
}
