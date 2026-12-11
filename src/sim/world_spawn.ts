// World generation step 6–7 (codex "Hang động", "Quặng, thực vật, sinh vật"): every linked codex entity is
// placed by its own spawn rules — habitat (on / elevation / moisture / slope), near-targets, pattern,
// group size, rarity or per-map count, and the sparser "outside" rule away from its main area.
import links from "../../data/codex_links.json";
import { entity, type Habitat, type Near, type SpawnRule } from "./codex";
import { next_float, next_int } from "./rng";
import { PEAK, WG, band_of, neighbours, type Grid } from "./world_height";
import { dist_to } from "./world_land";
import type { World } from "./types";

const TERRAIN_OF = links.codex_terrain as Record<string, string>;
const TARGETS = links.codex_targets as Record<string, string[]>;
const COVER = WG.coverage as Record<string, number>;
/** Bare land a rule without `on` may use (never water, never another entity's tiles). */
const BASE = ["terrain.grass", "terrain.soil", "terrain.bedrock", "terrain.clay", "terrain.mud", "terrain.sand"];

/** Codex hill: mid band, slope at most 0.3 (feature:hill habitat). */
function is_hill(g: Grid, i: number): boolean {
  const h = entity("feature:hill")?.habitat;
  return (
    (h?.elevation ?? ["mid"]).includes(band_of(g.elev[i] ?? 0)) &&
    (g.slope[i] ?? 0) <= (h?.slope?.[1] ?? 0.3)
  );
}

function target_tiles(key: string): (g: Grid, i: number) => boolean {
  if (key === "feature:hill") return is_hill;
  if (key === "terrain:mountain") return (g, i) => (g.elev[i] ?? 0) >= PEAK;
  const ids = TARGETS[key] ?? [TERRAIN_OF[key.replace(/^terrain:/, "")] ?? key];
  return (g, i) => ids.includes(g.terrain[i] ?? "");
}

/** Distance maps per near-target, recomputed for each spawn pass (earlier passes change the map). */
function near_ok(g: Grid, near: Near[] | undefined): (i: number) => boolean {
  if (!near?.length) return () => true;
  const maps = near.map((n) => ({
    within: n.within ?? 0,
    d: dist_to(g, (i) => target_tiles(n.to)(g, i)),
  }));
  return (i) => maps.some((m) => (m.d[i] ?? Infinity) <= m.within);
}

function habitat_ok(g: Grid, h: Habitat | undefined, i: number): boolean {
  const t = g.terrain[i] ?? "";
  if (
    h?.on ? !h.on.some((o) => TERRAIN_OF[o] === t) : !BASE.includes(t)
  )
    return false;
  if (h?.elevation && !h.elevation.includes(band_of(g.elev[i] ?? 0))) return false;
  const m = g.moist[i] ?? 0;
  if (h?.moisture && (m < h.moisture[0] || m > h.moisture[1])) return false;
  const s = g.slope[i] ?? 0;
  return !h?.slope || (s >= h.slope[0] && s <= h.slope[1]);
}

/** Grow one group from a random seed: blobs for patches/forests/groves, a wandering line for veins. */
function grow(
  world: World,
  g: Grid,
  spots: number[],
  size: number,
  ok: (i: number) => boolean,
  vein: boolean,
): number[] {
  const seed = spots[next_int(world, 0, spots.length - 1)] as number;
  const group = [seed];
  const taken = new Set(group);
  const frontier = neighbours(g, seed, false).filter(ok);
  while (group.length < size && frontier.length) {
    const k = vein
      ? frontier.length - 1 - Math.floor(next_float(world) * Math.min(2, frontier.length))
      : next_int(world, 0, frontier.length - 1);
    const i = frontier.splice(k, 1)[0] as number;
    if (taken.has(i)) continue;
    taken.add(i);
    group.push(i);
    for (const n of neighbours(g, i, false)) if (!taken.has(n) && ok(n)) frontier.push(n);
  }
  return group;
}

function group_count(
  world: World,
  rule: { rarity?: string; group?: number[] },
  habitat: number,
  scale = 1,
): number {
  const [lo = 1, hi = 1] = rule.group ?? [];
  // Coverage is tuned for plants and ground; animals use a fraction of it (a herd tile is one animal).
  const share = (COVER[rule.rarity ?? "uncommon"] ?? 0) * scale;
  const x = (share * habitat) / ((lo + hi) / 2);
  const n = Math.floor(x) + (next_float(world) < x - Math.floor(x) ? 1 : 0);
  return n === 0 && habitat >= lo && (rule.rarity === "common" || rule.rarity === "uncommon")
    ? 1
    : n;
}

function place(
  world: World,
  g: Grid,
  id: string,
  rule: SpawnRule,
  h: Habitat | undefined,
  ranges: number,
  scale: number,
): void {
  const near = near_ok(g, rule.near);
  const ok = (i: number) => habitat_ok(g, h, i) && near(i);
  let spots = g.terrain.map((_, i) => i).filter(ok);
  let n = group_count(world, rule, spots.length, scale);
  if (rule.per_map)
    n = next_int(world, rule.per_map[0], Math.min(rule.per_map[1], WG.caves_per_range * ranges));
  const [lo = 1, hi = 1] = rule.group ?? [];
  const point = rule.pattern === "point";
  for (let k = 0; k < n && spots.length; k++) {
    const tiles = point
      ? [spots[next_int(world, 0, spots.length - 1)] as number]
      : grow(
          world,
          g,
          spots,
          next_int(world, lo, hi),
          ok,
          rule.pattern === "vein" || rule.pattern === "seam",
        );
    for (const i of tiles) g.terrain[i] = id;
    if (point)
      spots = spots.filter((i) =>
        tiles.every(
          (t) =>
            Math.hypot((t % g.w) - (i % g.w), Math.floor(t / g.w) - Math.floor(i / g.w)) >=
            WG.cave_spacing,
        ),
      );
    else spots = spots.filter(ok);
  }
  const out = rule.outside;
  if (!out) return;
  const oh: Habitat = {
    ...h,
    ...(out.on ? { on: out.on } : {}),
    ...(out.elevation ? { elevation: out.elevation } : {}),
  };
  const onear = near_ok(g, out.near);
  const ook = (i: number) => habitat_ok(g, oh, i) && !near(i) && onear(i);
  const ospots = g.terrain.map((_, i) => i).filter(ook);
  const on = group_count(
    world,
    { rarity: out.rarity ?? "rare", group: out.group ?? [1, 2] },
    ospots.length,
    scale,
  );
  const [olo = 1, ohi = 2] = out.group ?? [];
  for (let k = 0; k < on && ospots.length; k++)
    for (const i of grow(world, g, ospots, next_int(world, olo, ohi), ook, false))
      g.terrain[i] = id;
}

export function gen_spawn(world: World, g: Grid): void {
  for (const [id, key] of links.spawn as [string, string][]) {
    const e = entity(key);
    const scale = key.startsWith("creature:") ? WG.creature_scale : 1;
    for (const rule of e?.spawn ?? []) place(world, g, id, rule, e?.habitat, g.ranges, scale);
  }
}
