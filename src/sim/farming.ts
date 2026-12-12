// Crop fields: fallow → plow → sow → grow (daily, by season) → ripe → harvest → fallow.
// Farmers work a field only while it needs hands (plow, sow, a daily tend, harvest) and forage
// otherwise. "auto" fields pick a crop that can ripen before winter and rotate in beans when
// the soil is tired; a harvest only comes in as fast as there is storage room for it.
import { CONFIG, CROPS, RESOURCES, def } from "./content";
import { meals_in_store, meals_per_villager_day } from "./food";
import { pick } from "./rng";
import { add_stock, alive, capacity, is_working_building, log_event } from "./queries";
import { fresh_growth_mult, water_within } from "./water_cycle";
import { rabbit_mult } from "./field_pests";
import { count, crop_fertility_bonus, fx_any, fx_sum } from "./tech_effects";
import { calendar } from "./time";
import type { Building, CropDef, EventDef, Field, GameState, Villager } from "./types";

const FM = CONFIG.farming;
const T = CONFIG.time;
const WORK_HOURS = (T.work_hours[1] ?? 20) - (T.work_hours[0] ?? 6);
const DAYS_PER_YEAR = T.days_per_season * T.seasons.length;

export type FieldTask = "plow" | "sow" | "tend" | "harvest";

const labor = (kind: keyof typeof FM.labor_days) => FM.labor_days[kind] * WORK_HOURS;
const season_of = (day: number) => calendar(day * T.ticks_per_day).season;
const clamp_fertility = (x: number) => Math.min(FM.fertility.max, Math.max(FM.fertility.min, x));

export function new_field(): Field {
  return {
    plan: "auto",
    stage: "fallow",
    crop_id: null,
    growth: 0,
    fertility: FM.fertility.start,
    work: 0,
    yield_mult: 1,
    ripe_amount: 0,
    harvest_rate: 0,
    ripe_days: 0,
    tended_day: -1,
    last_crop: null,
    fenced: false,
  };
}

export function growth_mult(crop: CropDef, season: string): number {
  const m = FM.season_growth[season as "spring"] ?? 0;
  return m <= 0 && crop.hardy ? FM.hardy_winter_growth : m;
}

/** Days until `crop` sown on `start` ripens, from `growth` done; null if winter kills it first. */
export function days_to_ripe(crop: CropDef, start: number, growth = 0): number | null {
  let g = growth;
  for (let d = start; d < start + DAYS_PER_YEAR; d++) {
    const m = growth_mult(crop, season_of(d));
    if (m <= 0) return null;
    g += m / crop.grow_days;
    if (g >= 1) return d - start + 1;
  }
  return null;
}

/** Fewer than `hungry_days` of food in store: auto fields sow the fastest crop. */
function hungry(s: GameState): boolean {
  return meals_in_store(s) < FM.hungry_days * alive(s).length * meals_per_villager_day();
}

/**
 * Storage room for `res` not already promised to other fields growing a crop of it. A ripe crop
 * only comes in while there is room, so auto fields avoid sowing more than the stores can take.
 */
export function free_room(s: GameState, res: string, except: Field): number {
  let room = capacity(s, res) - (s.stock[res] ?? 0);
  for (const b of s.buildings) {
    const o = b.field;
    if (!o || o === except || !o.crop_id || def(CROPS, o.crop_id).output !== res) continue;
    room -= o.stage === "ripe" ? o.ripe_amount : def(CROPS, o.crop_id).yield * o.fertility;
  }
  return room;
}

const FIELD_LABOR_DAYS = Object.values(FM.labor_days).reduce((a, b) => a + b, 0);

/**
 * When no crop fits the stores: the one that brings in the most meals per field-day, counting
 * only what the room can take (the rest rots in the field).
 */
function most_meals_per_day(
  ids: string[],
  f: Field,
  day: number,
  room: (res: string) => number,
): string | null {
  const score = (id: string) => {
    const c = def(CROPS, id);
    const kept = Math.max(0, Math.min(c.yield * f.fertility, room(c.output)));
    const days = (days_to_ripe(c, day + 2) ?? Infinity) + FIELD_LABOR_DAYS;
    return (kept * (def(RESOURCES, c.output).nutrition ?? 1)) / days;
  };
  return ids.reduce<string | null>(
    (best, id) => (best && score(best) >= score(id) ? best : id),
    null,
  );
}

/**
 * Crop to sow on this field now (sowing season, and ripe before winter), or null to wait.
 * `room(res)`: storage left for a crop's output; auto fields prefer crops whose expected harvest
 * fits it (a wheat crop bigger than the granary rots in the field); when none fits, the crop that
 * brings in the most meals per field-day.
 */
export function choose_crop(
  f: Field,
  day: number,
  rush = false,
  room?: (res: string) => number,
): string | null {
  const season = season_of(day);
  const ok = (id: string) => {
    const c = CROPS.get(id);
    return !!c && c.sow_seasons.includes(season) && days_to_ripe(c, day + 2) !== null;
  };
  if (f.plan !== "auto") return ok(f.plan) ? f.plan : null;
  const in_season = FM.auto_order.filter(ok);
  const fits = (id: string) =>
    !room || def(CROPS, id).yield * f.fertility <= room(def(CROPS, id).output);
  const fitting = in_season.filter(fits);
  if (room && !fitting.length) return most_meals_per_day(in_season, f, day, room);
  const options = fitting;
  if (rush && options.length) {
    const quickest = (id: string) => days_to_ripe(def(CROPS, id), day + 2) ?? Infinity;
    return [...options].sort((a, b) => quickest(a) - quickest(b))[0] ?? null;
  }
  if (f.fertility < FM.fertility.rotate_below) {
    const restore = options.find((id) => def(CROPS, id).fertility > 0);
    if (restore) return restore;
  }
  return options.find((id) => id !== f.last_crop) ?? options[0] ?? null;
}

const out_name = (crop: CropDef) => def(RESOURCES, crop.output).name.toLowerCase();
const room = (s: GameState, res: string) => capacity(s, res) - (s.stock[res] ?? 0);

/** What the field needs from its farmers right now, or null (they forage). */
export function field_task(s: GameState, b: Building): FieldTask | null {
  const f = b.field;
  if (!f || !is_working_building(b)) return null;
  const day = calendar(s.world.tick).day;
  if (f.stage === "fallow") return choose_crop(f, day) ? "plow" : null;
  if (f.stage === "plowed") return choose_crop(f, day) ? "sow" : null;
  if (f.stage === "growing") return f.tended_day === day ? null : "tend";
  return room(s, def(CROPS, f.crop_id as string).output) >= 1 ? "harvest" : null;
}

function finish_crop(s: GameState, f: Field, rotted: boolean): void {
  const crop = def(CROPS, f.crop_id as string);
  const got = `${Math.round(f.work)} ${out_name(crop)}`;
  if (rotted)
    log_event(s, `${crop.name} rotted in the field (only ${got} brought in; build storage).`, 2);
  else {
    log_event(s, `${crop.name} harvest brought in: ${got}.`, 1);
    count(s, "harvests");
    count(s, `harvest.${crop.id}`);
  }
  f.fertility = clamp_fertility(f.fertility + crop.fertility + crop_fertility_bonus(s, crop.id));
  Object.assign(f, { stage: "fallow", crop_id: null, last_crop: crop.id, growth: 0, work: 0 });
  Object.assign(f, { ripe_amount: 0, harvest_rate: 0, ripe_days: 0 });
}

function harvest_hour(s: GameState, f: Field, v: Villager, mult: number, tool: number): void {
  const crop = def(CROPS, f.crop_id as string);
  const bonus = tool * (1 + FM.skill_yield_per_level * (v.skills[v.job_id ?? ""]?.level ?? 0));
  const take = Math.min(f.ripe_amount, f.harvest_rate * mult);
  const stored = add_stock(s, crop.output, take * bonus);
  f.ripe_amount -= stored / bonus;
  f.work += stored;
  if (f.ripe_amount < 0.5) finish_crop(s, f, false);
}

/**
 * One work hour on the field (`mult` = skill × tool speed; a tool also raises the harvest).
 * Returns true when the field has nothing more for now.
 */
export function farm_work(s: GameState, b: Building, v: Villager, mult: number, tool = 1): boolean {
  const f = b.field;
  const task = field_task(s, b);
  if (!f || task === null) return true;
  const day = calendar(s.world.tick).day;
  if (task === "harvest") harvest_hour(s, f, v, mult, tool);
  else f.work += mult;
  if (task === "plow" && f.work >= labor("plow")) Object.assign(f, { stage: "plowed", work: 0 });
  if (task === "tend" && f.work >= FM.tend_hours) Object.assign(f, { tended_day: day, work: 0 });
  if (task === "sow" && f.work >= labor("sow")) {
    const crop = choose_crop(f, day, hungry(s), (res) => free_room(s, res, f));
    if (crop)
      Object.assign(f, { stage: "growing", crop_id: crop, growth: 0, yield_mult: 1, work: 0 });
  }
  return field_task(s, b) === null;
}

/** Water within the irrigation radius of the field's footprint. */
export const near_water = (s: GameState, b: Building): boolean =>
  water_within(s, b, CONFIG.research.irrigation_radius, CONFIG.research.water_terrain);

function ripen(s: GameState, b: Building, f: Field): void {
  const crop = def(CROPS, f.crop_id as string);
  const irrigated = near_water(s, b) ? 1 + fx_sum(s, "near_water_yield") : 1;
  f.stage = "ripe";
  f.ripe_amount = crop.yield * f.fertility * f.yield_mult * irrigated * rabbit_mult(s, b, f);
  f.harvest_rate = f.ripe_amount / labor("harvest");
  Object.assign(f, { ripe_days: 0, work: 0 });
  log_event(s, `${crop.name} is ripe. Bring in the harvest.`, 1);
}

function grow(s: GameState, b: Building, f: Field, day: number): void {
  const crop = def(CROPS, f.crop_id as string);
  const tended = f.tended_day === day ? 1 + FM.tend_bonus : 1;
  const dry = s.world.drought_days > 0 && !fx_any(s, "drought_immune") ? FM.drought_growth : 1;
  const water = fresh_growth_mult(s, b);
  f.growth += (growth_mult(crop, season_of(day)) * tended * dry * water) / crop.grow_days;
  if (f.growth >= 1) ripen(s, b, f);
}

function rot(s: GameState, f: Field): void {
  f.ripe_amount *= 1 - FM.ripe_rot_per_day;
  f.ripe_days++;
  if (f.ripe_days > FM.ripe_max_days) finish_crop(s, f, true);
}

/** Runs at the start of each day; growth and rot count the day that just ended. */
export function farming_daily(s: GameState): void {
  const yesterday = calendar(s.world.tick).day - 1;
  for (const b of s.buildings) {
    const f = b.field;
    if (!f || !is_working_building(b)) continue;
    if (f.stage === "growing") grow(s, b, f, yesterday);
    else if (f.stage === "ripe") rot(s, f);
    else f.fertility = clamp_fertility(f.fertility + FM.fertility.fallow_regen);
  }
  if (s.world.drought_days > 0) s.world.drought_days--;
}

export const growing_fields = (s: GameState): Field[] =>
  s.buildings.flatMap((b) =>
    b.field?.stage === "growing" && is_working_building(b) ? [b.field] : [],
  );

/** Weather/pest event: scale the coming harvest of one or all growing fields. */
export function apply_field_yield(
  s: GameState,
  fx: NonNullable<EventDef["effects"]["field_yield"]>,
): void {
  const all = growing_fields(s);
  const hit = fx.scope === "one" && all.length ? [pick(s.world, all)] : all;
  for (const f of hit) {
    if (fx.spare_frost_safe && def(CROPS, f.crop_id as string).frost_safe) continue;
    f.yield_mult *= fx.mult;
  }
}
