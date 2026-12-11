// Systems that run once per in-game day (at hour 0): events, resource regrowth, stage check.
import { CONFIG, EVENTS, STAGES, TERRAIN, def } from "../content";
import { chance, next_int, pick } from "../rng";
import {
  alive,
  avg_satisfaction,
  count_buildings,
  free_housing,
  is_working_building,
  log_event,
} from "../queries";
import { calendar } from "../time";
import { make_villager } from "../world_gen";
import { border_system } from "./border";
import { reinfest_system } from "./reinfest";
import type { EventDef, GameState } from "../types";
import { damage_building } from "../repairs";
import { food_daily, unprotected } from "../food";
import { apply_field_yield, farming_daily, growing_fields } from "../farming";
import { event_chance_mult } from "../tech_effects";
import { techniques_daily } from "../tech";

function conditions_met(s: GameState, e: EventDef): boolean {
  const c = e.conditions;
  const cal = calendar(s.world.tick);
  if (c.once && s.world.fired_once.includes(e.id)) return false;
  const last = s.world.last_fired[e.id];
  if (c.once_per_year && last !== undefined && calendar(last * CONFIG.time.ticks_per_day).year === cal.year) return false;
  if (c.growing_fields && growing_fields(s).length === 0) return false;
  if (c.min_day !== undefined && cal.day < c.min_day) return false;
  if (c.max_day !== undefined && cal.day > c.max_day) return false;
  if (c.seasons && !c.seasons.includes(cal.season)) return false;
  if (c.min_pop !== undefined && alive(s).length < c.min_pop) return false;
  if (c.min_free_housing !== undefined && free_housing(s) < c.min_free_housing) return false;
  if (c.min_satisfaction !== undefined && avg_satisfaction(s) < c.min_satisfaction) return false;
  return true;
}

function apply_effects(s: GameState, e: EventDef): number | null {
  const fx = e.effects;
  let victim: number | null = null;
  for (const [r, [lo, hi]] of Object.entries(fx.stock ?? {}))
    s.stock[r] = (s.stock[r] ?? 0) + next_int(s.world, lo, hi);
  for (const [n, d] of Object.entries(fx.need_all ?? {}))
    for (const v of alive(s)) v.needs[n] = Math.max(0, Math.min(100, (v.needs[n] ?? 0) + d));
  const pop = alive(s);
  if (fx.health_random && pop.length) {
    const v = pick(s.world, pop);
    v.health = Math.max(1, v.health + fx.health_random);
    victim = v.id;
  }
  const standing = s.buildings.filter((b) => is_working_building(b) && b.built_tick !== 0);
  if (fx.building_damage && standing.length) {
    damage_building(s, pick(s.world, standing), fx.building_damage);
  }
  const camp = s.buildings[0];
  for (const [r, frac] of Object.entries(fx.stock_loss_unprotected ?? {}))
    s.stock[r] = (s.stock[r] ?? 0) - unprotected(s, r) * frac;
  if (fx.field_yield) apply_field_yield(s, fx.field_yield);
  if (fx.drought_days) s.world.drought_days = Math.max(s.world.drought_days, fx.drought_days);
  for (let k = 0; k < (fx.add_villager ?? 0) && camp; k++)
    s.villagers.push(make_villager(s, camp.x, camp.y, null));
  return victim;
}

function events_system(s: GameState): void {
  for (const e of EVENTS.values()) {
    if (!conditions_met(s, e) || !chance(s.world, e.chance * event_chance_mult(s, e.id))) continue;
    const victim = apply_effects(s, e);
    if (e.conditions.once) s.world.fired_once.push(e.id);
    s.world.last_fired[e.id] = calendar(s.world.tick).day;
    const who = victim !== null ? s.villagers.find((v) => v.id === victim)?.name : null;
    log_event(s, who ? `${e.text} (${who})` : e.text, e.importance, e.id, victim);
  }
}

function regrow_system(s: GameState): void {
  const season = calendar(s.world.tick).season;
  if (season === "winter") return;
  const t = s.tiles;
  for (let i = 0; i < t.terrain.length; i++) {
    const d = def(TERRAIN, t.terrain[i] as string);
    if (!d.regen_per_day || !d.amount) continue;
    t.resource[i] = Math.min(d.amount, (t.resource[i] ?? 0) + d.regen_per_day);
  }
}

function stage_system(s: GameState): void {
  const cur = STAGES.findIndex((x) => x.id === s.world.stage);
  const nxt = STAGES[cur + 1];
  if (!nxt?.requires) return;
  const req = nxt.requires;
  if (req.min_pop !== undefined && alive(s).length < req.min_pop) return;
  for (const [b, n] of Object.entries(req.buildings ?? {})) if (count_buildings(s, b) < n) return;
  s.world.stage = nxt.id;
  log_event(s, `The settlement has grown into a ${nxt.name.toLowerCase()}!`, 3);
}

export function daily_system(s: GameState): void {
  if (calendar(s.world.tick).hour !== 0 || s.world.tick === 0) return;
  regrow_system(s);
  food_daily(s);
  farming_daily(s);
  techniques_daily(s);
  events_system(s);
  reinfest_system(s);
  border_system(s);
  stage_system(s);
}
