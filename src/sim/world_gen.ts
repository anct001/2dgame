// New-game generation: coastline map, zones, wreck camp, founders.
import { place_fish, place_wreck } from "./world_coast";
import { BUILDINGS, CONFIG, MONSTERS, NAMES, NEEDS, TERRAIN, TRAITS, def } from "./content";
import { chance, next_float, next_int, pick } from "./rng";
import { footprint, idx, log_event, new_id } from "./queries";
import { new_progress } from "./tech_effects";
import { TICKS_PER_YEAR } from "./time";
import type { GameState, MonsterDef, Villager, World, Zone } from "./types";

export const SAVE_VERSION = 6;

/** Smooth value noise in [0,1): random lattice, bilinear interpolation. */
function value_noise(world: World, w: number, h: number, cell: number): number[] {
  const gw = Math.ceil(w / cell) + 2;
  const gh = Math.ceil(h / cell) + 2;
  const grid = Array.from({ length: gw * gh }, () => next_float(world));
  const out: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx = x / cell;
      const gy = y / cell;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      const g = (ix: number, iy: number) => grid[iy * gw + ix] ?? 0;
      const top = g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx;
      const bot = g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx;
      out.push(top * (1 - fy) + bot * fy);
    }
  return out;
}

function gen_terrain(s: GameState): void {
  const { width: w, height: h } = s.world;
  const coast = value_noise(s.world, 1, h, 6);
  const n1 = value_noise(s.world, w, h, 7);
  const n2 = value_noise(s.world, w, h, 5);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = idx(s, x, y);
      const shore = 5 + Math.floor((coast[y] ?? 0) * 6);
      const a = n1[i] ?? 0;
      const b = n2[i] ?? 0;
      let t = "terrain.grass";
      if (x < shore) t = "terrain.water";
      else if (x < shore + 2) t = "terrain.sand";
      else if (a > 0.62) t = "terrain.forest";
      else if (b > 0.84) t = "terrain.ore";
      else if (b > 0.72) t = "terrain.rock";
      else if (b < 0.18) t = "terrain.meadow";
      else if (a < 0.3 && chance(s.world, 0.2)) t = "terrain.bush";
      s.tiles.terrain[i] = t;
      s.tiles.resource[i] = def(TERRAIN, t).amount ?? 0;
    }
}

/** Monster tier for a danger level: two danger steps per monster, strongest caps the scale. */
export function monster_for(danger: number): MonsterDef | undefined {
  const monsters = [...MONSTERS.values()].sort((a, b) => a.power - b.power);
  return monsters[Math.min(monsters.length - 1, Math.floor((danger - 1) / 2))];
}

function gen_zones(s: GameState, camp_x: number, camp_y: number): void {
  const { width: w, height: h } = s.world;
  const { start_zone_radius: r0, zone_count } = CONFIG.map;
  const zones: Zone[] = [
    {
      id: 0,
      danger: 0,
      monster_def_id: null,
      monster_strength: 0,
      status: "cleared",
      cleared_tick: 0,
      clear_progress: 0,
      squad: [],
      cx: camp_x,
      cy: camp_y,
    },
  ];
  for (let z = 1; z < zone_count; z++) {
    const cx = next_int(s.world, Math.min(w - 1, camp_x + 4), w - 2);
    const cy = next_int(s.world, 1, h - 2);
    const dist = Math.hypot(cx - camp_x, cy - camp_y);
    const danger = Math.min(5, 1 + Math.floor(dist / 12));
    const m = monster_for(danger);
    zones.push({
      id: z,
      danger,
      monster_def_id: m?.id ?? null,
      monster_strength: danger * CONFIG.military.soldiers_per_danger,
      status: "discovered",
      cleared_tick: null,
      clear_progress: 0,
      squad: [],
      cx,
      cy,
    });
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
      for (const z of zones.slice(1)) {
        const d = Math.hypot(x - z.cx, y - z.cy);
        if (d < best_d) [best, best_d] = [z.id, d];
      }
      s.tiles.zone[idx(s, x, y)] = best;
    }
}

/** First spot east of the shore on the middle row whose surroundings are all land. */
function find_camp_site(s: GameState): [number, number] {
  const y = Math.floor(s.world.height / 2);
  const land_around = (x: number) => {
    for (let dy = -2; dy <= 3; dy++)
      for (let dx = -1; dx <= 3; dx++)
        if (s.tiles.terrain[idx(s, x + dx, y + dy)] === "terrain.water") return false;
    return true;
  };
  for (let x = 1; x < s.world.width - 4; x++) if (land_around(x)) return [x, y];
  return [16, y];
}

/** Clear a patch of land around the camp so the first buildings have room. */
function clear_around(s: GameState, cx: number, cy: number, r: number): void {
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      const i = idx(s, x, y);
      if (s.tiles.terrain[i] === undefined || s.tiles.terrain[i] === "terrain.water") continue;
      if (s.tiles.terrain[i] === "terrain.sand") continue;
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
  gen_terrain(s);
  const [cx, cy] = find_camp_site(s);
  clear_around(s, cx, cy, 4);
  gen_zones(s, cx, cy);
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
