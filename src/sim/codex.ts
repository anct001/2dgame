// World codex overlay: numbers the codex owns are read from codex/data/codex.json at load time and
// written over the game data, so editing the codex (in the repo or the artifact) changes the game.
// Which game id maps to which codex key lives in data/codex_links.json. Linking a draft entry uses it
// anyway (listed in CODEX_DRAFTS) so the codex owner can approve it.
import codex from "../../codex/data/codex.json";
import links from "../../data/codex_links.json";
import type { EventDef, ItemDef, JobDef, ResourceDef, TerrainDef } from "./types";

interface Drop {
  item: string;
  qty: number;
}
interface Harvest {
  method: string;
  tools?: string[];
  drops?: Drop[];
  uses?: number;
  ticks?: number;
}
export interface Entity {
  kind: string;
  id: string;
  draft?: boolean;
  props?: Record<string, unknown>;
  harvest?: Harvest[];
  growth?: { regrow_days?: number };
  seasons?: Record<string, string[]>;
  habitat?: Habitat;
  spawn?: SpawnRule[] | null;
}
export interface Near {
  to: string;
  within?: number;
  min?: number;
}
export interface Habitat {
  on?: string[];
  elevation?: string[];
  moisture?: [number, number];
  slope?: [number, number];
}
export interface SpawnRule {
  pattern: string;
  group?: [number, number];
  rarity?: string;
  per_map?: [number, number];
  near?: Near[];
  outside?: { rarity?: string; group?: [number, number]; on?: string[]; elevation?: string[]; near?: Near[] };
}
export interface Interaction {
  id: string;
  src: string;
  dst: string;
  when?: Record<string, unknown>;
  do?: Record<string, unknown>[];
}

const ENTITIES = new Map((codex.entities as Entity[]).map((e) => [`${e.kind}:${e.id}`, e]));
export const INTERACTIONS = codex.interactions as Interaction[];
export const CODEX_PROBLEMS: string[] = [];
/** Draft entries the links use anyway (no approved source yet); shown so they get approved. */
export const CODEX_DRAFTS: string[] = [];

/** Codex entity by `kind:id`; a missing key is reported, a draft one is listed in CODEX_DRAFTS. */
export function entity(key: string): Entity | undefined {
  const e = ENTITIES.get(key);
  if (!e) CODEX_PROBLEMS.push(`codex: ${key} is linked but missing`);
  else if (e.draft && !CODEX_DRAFTS.includes(key)) CODEX_DRAFTS.push(key);
  return e;
}

const season = (s: string): string => (links.codex_seasons as Record<string, string>)[s] ?? s;
const harvest = (e: Entity): Harvest | undefined => e.harvest?.[0];
const amount = (h: Harvest): number => (h.drops?.[0]?.qty ?? 0) * (h.uses ?? 1);

export interface Content {
  config: {
    time: { ticks_per_day: number; days_per_season: number };
    farming: {
      season_growth: Record<string, number>;
      hardy_winter_growth: number;
      rabbits: { terrain: string; yield_mult: number };
    };
    wreck: { pieces: number[] };
    tools: { hand_power: number };
    water: {
      fresh_growth: { terrain: string[]; within: number; mult: number };
      drought_dry: { days_min: number; from: string; to: string };
    };
  };
  terrain: Map<string, TerrainDef>;
  resources: Map<string, ResourceDef>;
  jobs: Map<string, JobDef>;
  events: Map<string, EventDef>;
  items: Map<string, ItemDef>;
}

function apply_seasons(c: Content): void {
  const days: number[] = [];
  for (const [game, key] of Object.entries(links.seasons)) {
    const p = entity(key)?.props;
    if (!p) continue;
    if (typeof p.season_days === "number") days.push(p.season_days);
    if (typeof p.growth_mult === "number") c.config.farming.season_growth[game] = p.growth_mult;
  }
  if (days[0] !== undefined) c.config.time.days_per_season = days[0];
  if (new Set(days).size > 1)
    CODEX_PROBLEMS.push("codex: seasons have different lengths; using the first");
  c.config.farming.hardy_winter_growth = c.config.farming.season_growth.winter ?? 0;
}

/** Day of season an interaction's `phase` names (start / mid / end). */
function phase_day(phase: unknown, dps: number): number {
  return phase === "mid" ? Math.floor(dps / 2) : phase === "end" ? dps - 1 : 0;
}

function apply_terrain(c: Content): void {
  const dps = c.config.time.days_per_season;
  for (const [game, key] of Object.entries(links.terrain)) {
    const t = c.terrain.get(game);
    const e = entity(key);
    const h = e && harvest(e);
    if (!t || !e || !h) continue;
    t.amount = amount(h);
    const regrow = e.growth?.regrow_days;
    if (!regrow) continue;
    t.regen_per_day = t.amount / regrow;
    const active = e.seasons?.fruit ?? e.seasons?.active;
    t.regen_seasons = active ? active.map(season) : Object.keys(links.seasons);
    const refill = INTERACTIONS.find(
      (i) => i.dst === key && i.do?.some((d) => d.set === "harvest.uses_left"),
    );
    if (refill?.when)
      t.refill = {
        season: season(String(refill.when.season)),
        day_of_season: phase_day(refill.when.phase, dps),
      };
  }
}

/**
 * Codex move_cost on every linked codex terrain. Resource cover (forest, driftwood…) has no codex cost:
 * it walks like the ground it leaves when used up.
 */
function apply_move_cost(c: Content): void {
  for (const [key, game] of Object.entries(links.codex_terrain as Record<string, string>)) {
    const t = c.terrain.get(game);
    const p = entity(`terrain:${key}`)?.props;
    if (!t || !p) continue;
    if (typeof p.move_cost === "number") t.move_cost = p.move_cost;
    if (typeof p.walkable === "boolean" && p.walkable !== t.walkable)
      CODEX_PROBLEMS.push(`codex: ${key} walkable ${p.walkable} but ${game} is ${t.walkable}`);
  }
  for (const t of c.terrain.values()) {
    const ground = t.depleted_to ? c.terrain.get(t.depleted_to) : undefined;
    if (t.move_cost === undefined && ground?.move_cost !== undefined) t.move_cost = ground.move_cost;
  }
}

/** Hand speed for chop/mine (the codex gives tick counts with the tool; i23: the tool halves them). */
function hand_mult(): number {
  const i = INTERACTIONS.find((x) => x.id === links.tool_speed.interaction);
  const v = i?.do?.find((d) => d.stat === "harvest_ticks")?.value;
  return typeof v === "number" && v > 0 ? v : 1;
}

function apply_jobs_tools(c: Content): void {
  const hand = hand_mult();
  for (const [game, key] of Object.entries(links.jobs)) {
    const j = c.jobs.get(game);
    const e = entity(key);
    const h = e && harvest(e);
    if (!j || !h?.ticks || !h.drops?.[0]) continue;
    const by_hand = links.tool_speed.methods.includes(h.method) ? hand : 1;
    j.rate = (h.drops[0].qty / h.ticks) * by_hand;
  }
  for (const id of links.tool_speed.items) {
    const it = c.items.get(id);
    if (it) it.work_mult = 1 / hand;
  }
}

function apply_resources(c: Content): void {
  for (const [game, key] of Object.entries(links.resources)) {
    const r = c.resources.get(game);
    const ticks = entity(key)?.props?.spoil_ticks;
    if (r && typeof ticks === "number")
      r.spoil_per_day = ticks > 0 ? c.config.time.ticks_per_day / ticks : 0;
  }
}

function apply_events(c: Content): void {
  for (const [game, key] of Object.entries(links.events)) {
    const ev = c.events.get(game);
    const p = entity(key)?.props;
    if (!ev || !p) continue;
    const occurs = p.occurs as { seasons?: string[]; per_season?: number } | undefined;
    if (occurs?.seasons) ev.conditions.seasons = occurs.seasons.map(season);
    if (occurs?.per_season !== undefined) ev.conditions.per_season = occurs.per_season;
    if (typeof p.duration_days === "number" && ev.effects.drought_days !== undefined)
      ev.effects.drought_days = p.duration_days;
    const spawn = INTERACTIONS.find((i) => i.src === key && i.do?.some((d) => d.spawn))?.do?.[0]
      ?.spawn as { count?: [number, number]; on?: string[] } | undefined;
    const fx = ev.effects.spawn_terrain;
    if (fx && spawn?.count) fx.count = spawn.count;
    const on = spawn?.on?.[0] && (links.codex_terrain as Record<string, string>)[spawn.on[0]];
    if (fx && on) fx.on = on;
  }
}

const power_of = (codex_item: string): number | undefined => {
  const p = entity(`item:${codex_item}`)?.props?.tool_power;
  return typeof p === "number" ? p : undefined;
};

/** Codex rule: chop/cut/mine needs tool_power ≥ hardness; with no hardness, the weakest listed tool. */
function required_power(e: Entity): number {
  const h = harvest(e);
  if (!h || !links.hardness_methods.includes(h.method)) return 0;
  if (typeof e.props?.hardness === "number") return e.props.hardness;
  const powers = (h.tools ?? []).map(power_of).filter((p): p is number => p !== undefined);
  return powers.length ? Math.min(...powers) : 0;
}

function apply_hardness(c: Content): void {
  if (typeof codex.meta.hand_power === "number") c.config.tools.hand_power = codex.meta.hand_power;
  for (const [game, key] of Object.entries(links.terrain)) {
    const t = c.terrain.get(game);
    const e = entity(key);
    if (t && e) t.hardness = required_power(e);
  }
  for (const [game, key] of Object.entries(links.tool_power)) {
    const it = c.items.get(game);
    const p = power_of(key.replace(/^item:/, ""));
    if (it && p !== undefined) it.tool_power = p;
  }
}

/** Codex i15 (plants near streams grow faster) and i08 (a long drought dries far streams to mud). */
function apply_water(c: Content): void {
  const terrain = (k: string | undefined) => (k ? (links.codex_terrain as Record<string, string>)[k] : undefined);
  const grow = INTERACTIONS.find((i) => i.id === links.water.fresh_growth);
  const near = grow?.when?.near as Near | undefined;
  const mult = grow?.do?.find((d) => d.stat === "growth_mult")?.value;
  const g = c.config.water.fresh_growth;
  if (near?.within !== undefined) g.within = near.within;
  if (typeof mult === "number") g.mult = mult;
  const to = terrain(near?.to);
  if (to) g.terrain = [to];
  const dry = INTERACTIONS.find((i) => i.id === links.water.drought_dry);
  const d = c.config.water.drought_dry;
  if (typeof dry?.when?.days_min === "number") d.days_min = dry.when.days_min;
  const from = terrain(dry?.dst);
  const into = terrain((dry?.do?.[0]?.convert as { to?: string } | undefined)?.to);
  if (from) d.from = from;
  if (into) d.to = into;
  if (!grow || !dry) CODEX_PROBLEMS.push("codex: water interactions i15/i08 missing");
}

/** Codex i20: rabbits cut an unfenced field's harvest. */
function apply_rabbits(c: Content): void {
  const i = INTERACTIONS.find((x) => x.id === links.rabbit_crops);
  const v = i?.do?.find((d) => d.stat === "harvest_yield")?.value;
  const who = (links.terrain as Record<string, string>)[c.config.farming.rabbits.terrain];
  if (!i || typeof v !== "number" || who !== i.src) {
    CODEX_PROBLEMS.push(`codex: ${links.rabbit_crops} rabbit crop rule missing or not about rabbits`);
    return;
  }
  c.config.farming.rabbits.yield_mult = v;
}

export function apply_codex(c: Content): void {
  apply_seasons(c);
  apply_terrain(c);
  apply_move_cost(c);
  apply_jobs_tools(c);
  apply_resources(c);
  apply_events(c);
  apply_hardness(c);
  apply_water(c);
  apply_rabbits(c);
  const group = entity(links.wreck_pieces)?.spawn?.[0]?.group;
  if (group) c.config.wreck.pieces = [...group];
}
