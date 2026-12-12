// New-game generation: coastline map, zones, wreck camp, founders.
import { place_fish, place_seaweed, place_wreck } from "./world_coast";
import { gen_map } from "./world_map";
import { BUILDINGS, CONFIG, MONSTERS, NAMES, NEEDS, TERRAIN, TRAITS, def } from "./content";
import { chance, next_float, next_int, pick } from "./rng";
import { footprint, idx, log_event, new_id } from "./queries";
import { new_progress } from "./tech_effects";
import { TICKS_PER_YEAR } from "./time";
import type { GameState, MonsterDef, Villager, Zone } from "./types";

export const SAVE_VERSION = 9;

/** Codex world: copy the generated map in; returns the landing spot and each tile's distance to the sea. */
function gen_terrain(s: GameState): { camp: [number, number]; depth: number[] } {
  const { grid, camp } = gen_map(s.world, s.world.width, s.world.height);
  grid.terrain.forEach((t, i) => {
    s.tiles.terrain[i] = t;
    s.tiles.resource[i] = def(TERRAIN, t).amount ?? 0;
  });
  return { camp, depth: grid.depth };
}

/** Monster tier for a danger level: two danger steps per monster, strongest caps the scale. */
export function monster_for(danger: number): MonsterDef | undefined {
  const monsters = [...MONSTERS.values()].sort((a, b) => a.power - b.power);
  return monsters[Math.min(monsters.length - 1, Math.floor((danger - 1) / 2))];
}

function new_zone(id: number, danger: number, cx: number, cy: number): Zone {
  const m = danger > 0 ? monster_for(danger) : undefined;
  return {
    id,
    danger,
    monster_def_id: m?.id ?? null,
    monster_strength: danger * CONFIG.military.soldiers_per_danger,
    status: danger > 0 ? "discovered" : "cleared",
    cleared_tick: danger > 0 ? null : 0,
    clear_progress: 0,
    squad: [],
    cx,
    cy,
    ...(danger > 0 ? {} : { coastal: true }),
  };
}

/**
 * Zones on a jittered grid (about `zone_tiles` each). Danger grows with distance from the sea: the
 * coastal plain (`safe_depth` of the deepest land) is monster-free, the far interior is the worst.
 */
function zone_centres(s: GameState, depth: number[]): [number, number][] {
  const { width: w, height: h } = s.world;
  const want = Math.max(CONFIG.map.zone_count - 1, Math.round((w * h) / CONFIG.map.zone_tiles));
  const cols = Math.max(1, Math.round(Math.sqrt((want * w) / h)));
  const rows = Math.max(1, Math.round(want / cols));
  const out: [number, number][] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      for (let tries = 0; tries < 12; tries++) {
        const x = Math.min(w - 1, Math.floor(((c + next_float(s.world)) * w) / cols));
        const y = Math.min(h - 1, Math.floor(((r + next_float(s.world)) * h) / rows));
        if ((depth[y * w + x] ?? 0) > 0) {
          out.push([x, y]);
          break;
        }
      }
    }
  return out;
}

function gen_zones(s: GameState, camp_x: number, camp_y: number, depth: number[]): void {
  const { width: w, height: h } = s.world;
  const { start_zone_radius: r0, safe_depth } = CONFIG.map;
  let max = 1;
  for (const d of depth) if (d < Infinity && d > max) max = d;
  const zones: Zone[] = [new_zone(0, 0, camp_x, camp_y)];
  for (const [cx, cy] of zone_centres(s, depth)) {
    if (Math.hypot(cx - camp_x, cy - camp_y) <= r0) continue; // inside the start zone
    const dn = (depth[cy * w + cx] ?? 0) / max;
    const danger =
      dn <= safe_depth ? 0 : Math.min(5, 1 + Math.floor(((dn - safe_depth) / (1 - safe_depth)) * 5));
    zones.push(new_zone(zones.length, danger, cx, cy));
  }
  s.zones = zones;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (Math.hypot(x - camp_x, y - camp_y) <= r0) {
        s.tiles.zone[idx(s, x, y)] = 0;
        continue;
      }
      let best = 1;
      let best_d = Infinity;
      for (let z = 1; z < zones.length; z++) {
        const zz = zones[z] as Zone;
        const d = (x - zz.cx) ** 2 + (y - zz.cy) ** 2;
        if (d < best_d) [best, best_d] = [z, d];
      }
      s.tiles.zone[idx(s, x, y)] = best;
    }
  drop_empty_zones(s);
}

/** A zone whose tiles all went to a neighbour is dropped; the rest are renumbered in order. */
function drop_empty_zones(s: GameState): void {
  const used = new Set(s.tiles.zone);
  const keep = s.zones.filter((z) => used.has(z.id));
  const renum = new Map(keep.map((z, k) => [z.id, k]));
  keep.forEach((z, k) => (z.id = k));
  s.zones = keep;
  s.tiles.zone = s.tiles.zone.map((z) => renum.get(z) ?? 0);
}

/** Clear a patch of land around the camp so the first buildings have room. */
function clear_around(s: GameState, cx: number, cy: number, r: number): void {
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      const i = idx(s, x, y);
      const t = s.tiles.terrain[i];
      // Only harvestable cover is cleared; the codex base terrain (water, rock, mud…) stays.
      if (t === undefined || !def(TERRAIN, t).resource || t === "terrain.fish") continue;
      s.tiles.terrain[i] = "terrain.grass";
      s.tiles.resource[i] = 0;
    }
}

/** Guarantee the start zone has enough of each key resource so every seed is playable. */
function ensure_start_resources(s: GameState, cx: number, cy: number): void {
  const mins: Record<string, number> = CONFIG.map.start_zone_min_tiles;
  for (const [terrain, min] of Object.entries(mins)) {
    const in_zone: number[] = [];
    const candidates: number[] = [];
    s.tiles.terrain.forEach((t, i) => {
      if (s.tiles.zone[i] !== 0) return;
      if (t === terrain) in_zone.push(i);
      const x = i % s.world.width;
      const y = Math.floor(i / s.world.width);
      if (t === "terrain.grass" && Math.hypot(x - cx, y - cy) > 5) candidates.push(i);
    });
    for (let k = in_zone.length; k < min && candidates.length; k++) {
      const [i] = candidates.splice(next_int(s.world, 0, candidates.length - 1), 1);
      if (i === undefined) break;
      s.tiles.terrain[i] = terrain;
      s.tiles.resource[i] = def(TERRAIN, terrain).amount ?? 0;
    }
  }
}

export function make_villager(s: GameState, x: number, y: number, job: string | null): Villager {
  const [min_age, max_age] = CONFIG.founders.age_years;
  const age = next_int(s.world, min_age ?? 18, max_age ?? 50);
  const needs: Record<string, number> = {};
  for (const n of NEEDS.values()) needs[n.id] = 70;
  return {
    id: new_id(s),
    name: pick(s.world, NAMES),
    birth_tick: s.world.tick - age * TICKS_PER_YEAR - next_int(s.world, 0, TICKS_PER_YEAR - 1),
    death_tick: null,
    sex: chance(s.world, 0.5) ? "f" : "m",
    job_id: job,
    home_id: null,
    workplace_id: null,
    x,
    y,
    health: 100,
    origin: "founder",
    generation: 0,
    needs,
    traits: [pick(s.world, [...TRAITS.keys()])],
    skills: {},
    renown: 0,
  };
}

export function new_game(seed: number): GameState {
  const { width, height } = CONFIG.map;
  const n = width * height;
  const s: GameState = {
    world: {
      save_version: SAVE_VERSION,
      seed,
      rng_state: seed >>> 0,
      tick: 0,
      width,
      height,
      next_id: 1,
      stage: "survival",
      fired_once: [],
      monotony_days: 0,
      drought_days: 0,
      drought_run: 0,
      dried: [],
      famine: false,
      last_fired: {},
    },
    tiles: {
      terrain: new Array(n),
      zone: new Array(n).fill(0),
      building: new Array(n).fill(null),
      resource: new Array(n).fill(0),
    },
    zones: [],
    stock: {},
    buildings: [],
    villagers: [],
    tasks: [],
    items: [],
    heroes: [],
    log: [],
    progress: new_progress(),
  };
  const { camp: [cx, cy], depth } = gen_terrain(s);
  clear_around(s, cx, cy, 4);
  gen_zones(s, cx, cy, depth);
  ensure_start_resources(s, cx, cy);

  const camp = {
    id: new_id(s),
    def_id: "building.wreck_camp",
    x: cx,
    y: cy,
    status: "active" as const,
    build_progress: 0,
    condition: 1,
    built_tick: 0,
  };
  s.buildings.push(camp);
  for (const [x, y] of footprint(cx, cy, def(BUILDINGS, camp.def_id).size))
    s.tiles.building[idx(s, x, y)] = camp.id;

  place_wreck(s, cx, cy);
  place_fish(s, cx, cy);
  place_seaweed(s, cx, cy);
  for (const [r, amount] of Object.entries(CONFIG.start_stock)) s.stock[r] = amount;
  for (const job of CONFIG.founders.jobs.slice(0, CONFIG.founders.count))
    s.villagers.push(make_villager(s, cx, cy, job));

  log_event(
    s,
    "The ship breaks apart on the rocks. A handful of survivors drag themselves ashore.",
    3,
  );
  return s;
}
