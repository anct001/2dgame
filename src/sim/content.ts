import buildings from "../../data/buildings.json";
import config from "../../data/config.json";
import crops from "../../data/crops.json";
import events from "../../data/events.json";
import items from "../../data/items.json";
import jobs from "../../data/jobs.json";
import monsters from "../../data/monsters.json";
import names from "../../data/names.json";
import needs from "../../data/needs.json";
import resources from "../../data/resources.json";
import stages from "../../data/stages.json";
import techs from "../../data/techs.json";
import terrain from "../../data/terrain.json";
import traits from "../../data/traits.json";
import { CODEX_PROBLEMS, apply_codex } from "./codex";
import type {
  BuildingDef,
  CropDef,
  EventDef,
  ItemDef,
  JobDef,
  MonsterDef,
  NeedDef,
  ResourceDef,
  StageDef,
  TechDef,
  TerrainDef,
  TraitDef,
} from "./types";

export type Config = typeof config;

function by_id<T extends { id: string }>(list: T[]): Map<string, T> {
  return new Map(list.map((d) => [d.id, d]));
}

export const CONFIG: Config = config;
export const NAMES: readonly string[] = names;
export const TERRAIN = by_id(terrain as unknown as TerrainDef[]);
export const RESOURCES = by_id(resources as unknown as ResourceDef[]);
export const BUILDINGS = by_id(buildings as unknown as BuildingDef[]);
export const JOBS = by_id(jobs as unknown as JobDef[]);
export const NEEDS = by_id(needs as unknown as NeedDef[]);
export const TRAITS = by_id(traits as unknown as TraitDef[]);
export const EVENTS = by_id(events as unknown as EventDef[]);
export const CROPS = by_id(crops as unknown as CropDef[]);
export const TECHS = by_id(techs as unknown as TechDef[]);
export const MONSTERS = by_id(monsters as unknown as MonsterDef[]);
export const ITEMS = by_id(items as unknown as ItemDef[]);
export const STAGES: readonly StageDef[] = stages as unknown as StageDef[];

apply_codex({ config: CONFIG, terrain: TERRAIN, resources: RESOURCES, jobs: JOBS, events: EVENTS, items: ITEMS });

export function def<T>(map: Map<string, T>, id: string): T {
  const d = map.get(id);
  if (!d) throw new Error(`Unknown content id: ${id}`);
  return d;
}

/** Cross-reference check; returns human-readable problems (empty = valid). */
export function validate_content(): string[] {
  const errors: string[] = [];
  const need = (ok: boolean, msg: string) => ok || errors.push(msg);
  errors.push(...CODEX_PROBLEMS);
  const res_ok = (r: string) => RESOURCES.has(r);
  const stage_ids = new Set(STAGES.map((s) => s.id));

  for (const r of RESOURCES.values())
    if (r.edible)
      need((r.nutrition ?? 0) > 0 && !!r.food_group, `${r.id}: edible needs nutrition + group`);
  for (const t of TERRAIN.values()) {
    if (t.resource) need(res_ok(t.resource), `${t.id}: unknown resource ${t.resource}`);
    if (t.depleted_to) need(TERRAIN.has(t.depleted_to), `${t.id}: bad depleted_to`);
  }
  for (const b of BUILDINGS.values()) {
    for (const r of Object.keys(b.cost)) need(res_ok(r), `${b.id}: cost uses ${r}`);
    for (const r of Object.keys(b.storage ?? {})) need(res_ok(r), `${b.id}: storage ${r}`);
    for (const r of Object.keys(b.spoil_mult ?? {}))
      need(!!b.storage?.[r], `${b.id}: spoil_mult for ${r} it does not store`);
    for (const j of Object.keys(b.job_slots ?? {})) need(JOBS.has(j), `${b.id}: job ${j}`);
    for (const n of Object.keys({ ...b.resident_bonus, ...b.global_bonus }))
      need(NEEDS.has(n), `${b.id}: bonus for unknown need ${n}`);
    if (b.unlock_stage) need(stage_ids.has(b.unlock_stage), `${b.id}: bad unlock_stage`);
    if (b.upgrades_to) {
      const to = BUILDINGS.get(b.upgrades_to);
      need(to?.size === b.size, `${b.id}: upgrades_to must exist with the same size`);
      need((b.upgrade_days ?? 0) > 0 && !!b.upgrade_cost, `${b.id}: upgrade needs cost and days`);
      for (const r of Object.keys(b.upgrade_cost ?? {})) need(res_ok(r), `${b.id}: upgrade ${r}`);
    }
  }
  for (const j of JOBS.values()) {
    if (j.resource) need(res_ok(j.resource), `${j.id}: unknown resource`);
    if (j.workplace) need(BUILDINGS.has(j.workplace), `${j.id}: unknown workplace`);
    for (const r of Object.keys(j.outputs ?? {})) need(res_ok(r), `${j.id}: output ${r}`);
    for (const r of Object.keys({ ...j.inputs, ...j.input_any })) need(res_ok(r), `${j.id}: input ${r}`);
    for (const n of Object.keys(j.global_bonus ?? {})) need(NEEDS.has(n), `${j.id}: bonus ${n}`);
    if (j.fallback) need(JOBS.has(j.fallback), `${j.id}: fallback ${j.fallback}`);
  }
  for (const it of ITEMS.values()) {
    for (const r of Object.keys(it.cost)) need(res_ok(r), `${it.id}: cost uses ${r}`);
    need(BUILDINGS.has(it.workshop), `${it.id}: unknown workshop ${it.workshop}`);
    if (it.kind === "tool") {
      need((it.durability ?? 0) > 0 && (it.work_mult ?? 0) >= 1, `${it.id}: tool needs durability, work_mult`);
      for (const j of it.jobs ?? []) need(JOBS.has(j), `${it.id}: unknown job ${j}`);
    } else need((it.power ?? 0) > 0, `${it.id}: weapon needs power`);
  }
  const L = CONFIG.livestock;
  need(TERRAIN.has(L.wild_terrain) && res_ok(L.product) && res_ok(L.feed), "config.livestock: bad ids");
  for (const j of CONFIG.founders.jobs) need(JOBS.has(j), `config.founders: job ${j}`);
  for (const r of Object.keys(CONFIG.start_stock)) need(res_ok(r), `config.start_stock: ${r}`);
  for (const e of EVENTS.values()) {
    for (const r of Object.keys(e.effects.stock ?? {})) need(res_ok(r), `${e.id}: stock ${r}`);
    for (const n of Object.keys(e.effects.need_all ?? {})) need(NEEDS.has(n), `${e.id}: ${n}`);
  }
  const seasons = new Set<string>(CONFIG.time.seasons);
  for (const c of CROPS.values()) {
    need(res_ok(c.output), `${c.id}: unknown output ${c.output}`);
    need(c.grow_days > 0 && c.yield > 0, `${c.id}: needs grow_days and yield`);
    for (const se of c.sow_seasons) need(seasons.has(se), `${c.id}: bad season ${se}`);
  }
  for (const c of CONFIG.farming.auto_order) need(CROPS.has(c), `config.farming: crop ${c}`);
  for (const t of TECHS.values()) {
    for (const r of t.requires ?? []) need(TECHS.has(r), `${t.id}: requires unknown ${r}`);
    need(t.kind === "technique" || (t.points ?? 0) > 0, `${t.id}: research needs points`);
    need(t.kind === "research" || !!t.counters, `${t.id}: technique needs counters`);
  }
  for (const b of BUILDINGS.values())
    if (b.unlock_tech) need(TECHS.has(b.unlock_tech), `${b.id}: unknown tech ${b.unlock_tech}`);
  for (const it of ITEMS.values())
    if (it.unlock_tech) need(TECHS.has(it.unlock_tech), `${it.id}: unknown tech ${it.unlock_tech}`);
  for (const j of JOBS.values())
    for (const r of Object.keys(j.inputs ?? {})) need(res_ok(r), `${j.id}: input ${r}`);
  for (const s of STAGES)
    for (const b of Object.keys(s.requires?.buildings ?? {}))
      need(BUILDINGS.has(b), `stage ${s.id}: building ${b}`);
  return errors;
}
