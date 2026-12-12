// World generation step 8 (codex "Bãi đổ bộ") and the codex's post-generation checks.
import { CONFIG, TERRAIN, def } from "./content";
import { entity } from "./codex";
import { PEAK, WG, clusters, neighbours, type Grid } from "./world_height";
import { dist_to } from "./world_land";
import { FRESH, SEA } from "./world_water";

const CAMP_SIZE = 2;
const FOOD = new Set(["terrain.bush", "terrain.fish", "terrain.seaweed"]);

function within(g: Grid, cx: number, cy: number, r: number, ok: (t: string) => boolean): number {
  let n = 0;
  for (let y = Math.max(0, cy - r); y <= Math.min(g.h - 1, cy + r); y++)
    for (let x = Math.max(0, cx - r); x <= Math.min(g.w - 1, cx + r); x++)
      if (Math.hypot(x - cx, y - cy) <= r && ok(g.terrain[y * g.w + x] ?? "")) n++;
  return n;
}

const fits = (g: Grid, x: number, y: number): boolean => {
  for (let dy = 0; dy < CAMP_SIZE; dy++)
    for (let dx = 0; dx < CAMP_SIZE; dx++) {
      const t = g.terrain[(y + dy) * g.w + x + dx];
      if (x + dx >= g.w || y + dy >= g.h || !t || !def(TERRAIN, t).buildable) return false;
    }
  return true;
};

/** Camp spot next to a sea beach, scored by wood, food and fresh water within the landing reach. */
export function find_landing(g: Grid): [number, number] {
  const beach = dist_to(
    g,
    (i) =>
      g.terrain[i] === "terrain.sand" && neighbours(g, i).some((n) => SEA.has(g.terrain[n] ?? "")),
  );
  const R = WG.landing_reach;
  const mins = CONFIG.map.start_zone_min_tiles as Record<string, number>;
  let best: [number, number] = [Math.floor(g.w / 4), Math.floor(g.h / 2)];
  let best_score = -Infinity;
  for (let y = 1; y < g.h - CAMP_SIZE; y++)
    for (let x = 1; x < g.w - CAMP_SIZE; x++) {
      if ((beach[y * g.w + x] ?? 99) > 3 || !fits(g, x, y)) continue;
      let score = within(g, x, y, R, (t) => FRESH.has(t)) > 0 ? 100 : 0;
      for (const [t, min] of Object.entries(mins))
        score +=
          (Math.min(
            min,
            within(g, x, y, R, (u) => u === t),
          ) /
            min) *
          20;
      score -= (Math.abs(y - g.h / 2) / (g.h / 2)) * 40; // the middle of the coast: room on all sides
      if (score > best_score) [best, best_score] = [[x, y], score];
    }
  return best;
}

function rivers_reach_water(g: Grid): boolean {
  return g.springs.every((s) => {
    const seen = new Set([s]);
    const queue = [s];
    for (let k = 0; k < queue.length; k++) {
      const cur = queue[k] as number;
      if (g.lake[cur] || neighbours(g, cur).some((n) => SEA.has(g.terrain[n] ?? ""))) return true;
      for (const n of neighbours(g, cur, false)) {
        const t = g.terrain[n] ?? "";
        if (!seen.has(n) && (FRESH.has(t) || t === "terrain.fish")) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    return false;
  });
}

function reachable_share(g: Grid, cx: number, cy: number): number {
  const walk = (i: number) =>
    def(TERRAIN, g.terrain[i] ?? "terrain.grass").walkable && !SEA.has(g.terrain[i] ?? "");
  const total = g.terrain.filter((_, i) => walk(i)).length;
  const seen = new Uint8Array(g.terrain.length);
  const queue = [cy * g.w + cx];
  seen[queue[0] as number] = 1;
  for (let k = 0; k < queue.length; k++)
    for (const n of neighbours(g, queue[k] as number))
      if (!seen[n] && walk(n)) {
        seen[n] = 1;
        queue.push(n);
      }
  return queue.length / Math.max(1, total);
}

/** Codex checks after generation (plus reachability); returns the failed ones, empty = good map. */
export function check_world(g: Grid, camp: [number, number]): string[] {
  const out: string[] = [];
  const [cx, cy] = camp;
  const R = WG.landing_reach;
  if (!rivers_reach_water(g)) out.push("a river does not reach the sea or a lake");
  const sand_hi = entity("terrain:sand")?.spawn?.[0]?.group?.[1] ?? 4;
  const to_sea = dist_to(g, (i) => SEA.has(g.terrain[i] ?? ""));
  if (g.terrain.some((t, i) => t === "terrain.sand" && (to_sea[i] ?? 99) > sand_hi))
    out.push("sand away from the sea");
  const min = entity("terrain:mountain")?.spawn?.[0]?.group?.[0] ?? 40;
  const ranges = clusters(g, (i) => g.terrain[i] === "terrain.mountain");
  if (!ranges.length) out.push("no mountain range");
  if (ranges.some((c) => c.length < min)) out.push("a mountain cluster below the minimum size");
  const wall = (i: number) => (g.elev[i] ?? 0) >= PEAK || g.terrain[i] === "terrain.cliff";
  if (g.terrain.some((t, i) => t === "terrain.cave" && !neighbours(g, i).some(wall)))
    out.push("a cave away from mountain or cliff");
  if (!within(g, cx, cy, R, (t) => t === "terrain.forest")) out.push("no wood near the landing");
  if (!within(g, cx, cy, R, (t) => FRESH.has(t))) out.push("no fresh water near the landing");
  if (!within(g, cx, cy, R, (t) => FOOD.has(t))) out.push("no food near the landing");
  if (CONFIG.map.start_zone_radius < R) out.push("monsters within the landing reach");
  if (reachable_share(g, cx, cy) < WG.min_reachable_land)
    out.push("too much land unreachable from the landing");
  return out;
}
