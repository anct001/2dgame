// Border pressure: monster zones touching your territory raid it. Longer contact => more raids.
// A raid has strength danger * strength_per_danger; guards at home + watchtowers give defense.
// Enough defense repels it; each missing point of defense adds fixed damage (no dice there).
import { BUILDINGS, CONFIG, MONSTERS, def } from "../content";
import { chance, pick } from "../rng";
import { alive, is_working_building, log_event, walkable } from "../queries";
import { meals_in_store, take_meals } from "../food";
import { damage_building } from "../repairs";
import { calendar } from "../time";
import type { GameState, Zone } from "../types";
import { rank_fighters, total_power } from "./armory";
import { share_glory } from "./heroes";
import { is_soldier, squad_ids } from "./military";

const B = CONFIG.border;

const can_raid = (z: Zone | undefined): z is Zone =>
  !!z && z.status === "discovered" && z.monster_def_id !== null;

/**
 * Tiles within `map.raid_reach` (Chebyshev) of a building: monsters raid what they can see, not empty
 * cleared land, so a camp on the coast far from the monster zones is left alone.
 */
export function watched_tiles(s: GameState): Uint8Array {
  const { width: w, height: h } = s.world;
  const r = CONFIG.map.raid_reach;
  const out = new Uint8Array(w * h);
  for (const b of s.buildings) {
    const size = def(BUILDINGS, b.def_id).size;
    for (let y = Math.max(0, b.y - r); y < Math.min(h, b.y + size + r); y++)
      out.fill(1, y * w + Math.max(0, b.x - r), y * w + Math.min(w, b.x + size + r));
  }
  return out;
}

/** Monster zone id -> territory tiles (walkable, cleared, near a building) that touch it. */
export function border_contacts(s: GameState): Map<number, number[]> {
  const { width: w, height: h } = s.world;
  const zone = s.tiles.zone;
  const out = new Map<number, number[]>();
  const watched = watched_tiles(s);
  for (let i = 0; i < zone.length; i++) {
    if (!watched[i] || s.zones[zone[i] ?? -1]?.status !== "cleared" || !walkable(s, i)) continue;
    const x = i % w;
    const y = (i - x) / w;
    const neighbors = [
      x > 0 ? i - 1 : -1,
      x < w - 1 ? i + 1 : -1,
      y > 0 ? i - w : -1,
      y < h - 1 ? i + w : -1,
    ];
    for (const j of neighbors) {
      if (j < 0) continue;
      const z = s.zones[zone[j] ?? -1];
      if (!can_raid(z)) continue;
      const list = out.get(z.id) ?? [];
      if (list[list.length - 1] !== i) list.push(i);
      out.set(z.id, list);
    }
  }
  return out;
}

/** Distinct territory tiles that touch any raiding zone. */
export function border_length(contacts: Map<number, number[]>): number {
  return new Set([...contacts.values()].flat()).size;
}

export function raid_chance(contact_tiles: number): number {
  return Math.min(B.max_raid_chance, contact_tiles * B.raid_rate_per_tile);
}

/** Chance that at least one raid happens today. */
export function daily_raid_risk(contacts: Map<number, number[]>): number {
  let calm = 1;
  for (const tiles of contacts.values()) calm *= 1 - raid_chance(tiles.length);
  return 1 - calm;
}

export const raid_strength = (z: Zone) => z.danger * B.strength_per_danger;

export function defense(s: GameState): number {
  let towers = 0;
  for (const b of s.buildings)
    if (is_working_building(b)) towers += def(BUILDINGS, b.def_id).defense ?? 0;
  return total_power(s, guards_at_home(s)) * B.defense_per_power + towers;
}

export function guards_at_home(s: GameState) {
  const away = squad_ids(s);
  return alive(s).filter((v) => is_soldier(v) && !away.has(v.id));
}

/** Resolve one raid by zone `z` hitting territory tile `at`. Exported for tests. */
export function resolve_raid(s: GameState, z: Zone, at: number): void {
  const name = z.monster_def_id ? def(MONSTERS, z.monster_def_id).name : "Monsters";
  const deficit = raid_strength(z) - defense(s);
  if (deficit <= 0) {
    const H = CONFIG.heroes;
    const ranked = rank_fighters(s, guards_at_home(s));
    share_glory(
      s,
      ranked,
      z.danger,
      H.renown_raid_lead_per_danger,
      H.renown_raid_member_per_danger,
      z.monster_def_id,
    );
    log_event(s, `A ${name.toLowerCase()} raid on the border was driven off by the guards.`, 1);
    return;
  }
  const d = B.per_deficit;
  const ax = at % s.world.width;
  const ay = Math.floor(at / s.world.width);
  const dist = (x: number, y: number) => Math.hypot(x - ax, y - ay);

  for (const v of alive(s))
    v.needs["need.safety"] = Math.max(0, (v.needs["need.safety"] ?? 0) - d.safety * deficit);
  const victim = alive(s).sort((a, b) => dist(a.x, a.y) - dist(b.x, b.y) || a.id - b.id)[0];
  if (victim) victim.health = Math.max(0, victim.health - d.injury * deficit);
  // Raiders grab what they can carry, never the whole store (a raid shouldn't seal a famine).
  const food = take_meals(s, Math.min(d.food_stolen * deficit, d.food_stolen_max_share * meals_in_store(s)));
  const target = s.buildings
    .filter((b) => is_working_building(b) && b.built_tick !== 0)
    .sort((a, b) => dist(a.x, a.y) - dist(b.x, b.y) || a.id - b.id)[0];
  if (target) damage_building(s, target, d.building_damage * deficit);
  const hurt = victim ? ` ${victim.name} is wounded.` : "";
  const lost = food >= 1 ? ` ${Math.floor(food)} food stolen.` : "";
  log_event(
    s,
    `A ${name.toLowerCase()} breaks through the border (short ${deficit} defense)!${hurt}${lost}`,
    2,
    null,
    victim?.id ?? null,
  );
}

/** Daily: each bordering monster zone may raid. */
export function border_system(s: GameState): void {
  if (calendar(s.world.tick).day < B.grace_days) return;
  const contacts = border_contacts(s);
  for (const [zone_id, tiles] of [...contacts.entries()].sort((a, b) => a[0] - b[0])) {
    const z = s.zones.find((x) => x.id === zone_id);
    if (!z || !chance(s.world, raid_chance(tiles.length))) continue;
    resolve_raid(s, z, pick(s.world, tiles));
  }
}
