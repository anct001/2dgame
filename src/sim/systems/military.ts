// Zone clearing with simple stats: send at least `monster_strength` soldiers to a frontier zone;
// while that many stand inside it, progress fills over `danger * days_per_danger` days and each
// fighter pays a fixed health cost. Too few soldiers left => the squad retreats.
import { CONFIG, JOBS, def } from "../content";
import { search } from "../pathfind";
import { alive, idx, log_event } from "../queries";
import type { GameState, Villager, Zone } from "../types";

const M = CONFIG.military;

export const is_soldier = (v: Villager) =>
  v.job_id !== null && def(JOBS, v.job_id).kind === "guard";

export function squad_ids(s: GameState): Set<number> {
  return new Set(s.zones.flatMap((z) => z.squad));
}

/** Soldiers not already on a squad, healthiest first (ties by id for determinism). */
export function available_soldiers(s: GameState): Villager[] {
  const busy = squad_ids(s);
  return alive(s)
    .filter((v) => is_soldier(v) && !busy.has(v.id))
    .sort((a, b) => b.health - a.health || a.id - b.id);
}

const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** A zone can be attacked only if one of its tiles touches cleared territory. */
export function is_frontier(s: GameState, zone_id: number): boolean {
  const { width: w, height: h } = s.world;
  const zone = s.tiles.zone;
  for (let i = 0; i < zone.length; i++) {
    if (zone[i] !== zone_id) continue;
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (s.zones[zone[ny * w + nx] ?? -1]?.status === "cleared") return true;
    }
  }
  return false;
}

export const clear_duration_ticks = (z: Zone) =>
  Math.max(1, z.danger * M.days_per_danger * CONFIG.time.ticks_per_day);

function retreat(s: GameState, z: Zone): void {
  z.status = "discovered";
  z.clear_progress = 0;
  z.squad = [];
  log_event(s, `Too few soldiers remain — the squad retreats from the danger-${z.danger} zone.`, 2);
}

function finish(s: GameState, z: Zone): void {
  z.status = "cleared";
  z.cleared_tick = s.world.tick;
  z.clear_progress = 1;
  z.squad = [];
  z.monster_def_id = null;
  z.monster_strength = 0;
  log_event(s, `The danger-${z.danger} zone has been cleared! New land is open for building.`, 3);
}

function advance(s: GameState, z: Zone): void {
  const members = z.squad
    .map((id) => s.villagers.find((v) => v.id === id))
    .filter((v): v is Villager => !!v && v.death_tick === null && is_soldier(v));
  z.squad = members.map((v) => v.id);
  if (members.length < z.monster_strength) return retreat(s, z);

  const fighters: Villager[] = [];
  for (const v of members) {
    if (s.tiles.zone[idx(s, v.x, v.y)] === z.id) {
      fighters.push(v);
      continue;
    }
    const r = search(s, v.x, v.y, (i) => s.tiles.zone[i] === z.id);
    if (!r) return retreat(s, z); // zone unreachable on foot
    v.x = r.step % s.world.width;
    v.y = Math.floor(r.step / s.world.width);
  }
  if (fighters.length < z.monster_strength) return;

  const d = clear_duration_ticks(z);
  const hp_cost = (z.danger * M.health_cost_per_danger) / d;
  for (const v of fighters) v.health = Math.max(0, v.health - hp_cost);
  z.clear_progress = Math.min(1, z.clear_progress + 1 / d);
  if (z.clear_progress >= 1) finish(s, z);
}

export function military_system(s: GameState): void {
  for (const z of s.zones) if (z.status === "clearing") advance(s, z);
}
