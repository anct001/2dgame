// Livestock (design P6). Codex: wildfowl is tameable and can be brought home to raise from the village
// stage. A herder catches live wild fowl for the coop (the wild herd shrinks, as with hunting), then tends
// the flock; tended hens lay eggs daily and must be fed grain through the winter or they starve.
import { BUILDINGS, CONFIG, def } from "./content";
import { search } from "./pathfind";
import { add_stock, is_working_building, log_event, zone_cleared } from "./queries";
import { count } from "./tech_effects";
import { calendar } from "./time";
import type { Building, Flock, GameState, Villager } from "./types";

const L = CONFIG.livestock;

export const new_flock = (): Flock => ({ hens: 0, tended_day: -1 });

const wild_fowl = (s: GameState, i: number) =>
  s.tiles.terrain[i] === L.wild_terrain && (s.tiles.resource[i] ?? 0) >= 1 && zone_cleared(s, i);

const has_room = (b: Building) => (b.flock?.hens ?? 0) < (def(BUILDINGS, b.def_id).flock_cap ?? 0);

/** Where the herder goes next: a wild bird to catch while the coop has room, else the coop. */
export function herd_target(
  s: GameState,
  v: Villager,
  coop: Building,
): [number, number, number | null] {
  if (has_room(coop)) {
    const r = search(s, v.x, v.y, (i) => wild_fowl(s, i));
    if (r) return [r.goal % s.world.width, Math.floor(r.goal / s.world.width), null];
  }
  return [coop.x, coop.y, coop.id];
}

/** The coop has work: hens to tend, or room and a wild bird to catch. */
export function herd_has_work(s: GameState, coop: Building): boolean {
  if ((coop.flock?.hens ?? 0) > 0) return true;
  return has_room(coop) && s.tiles.terrain.some((_, i) => wild_fowl(s, i));
}

/** One work tick. Catching ends at the bird; tending lasts the shift. Returns true when done. */
export function herd_work(
  s: GameState,
  coop: Building,
  x: number,
  y: number,
  catching: boolean,
): boolean {
  const f = (coop.flock ??= new_flock());
  if (!catching) {
    f.tended_day = calendar(s.world.tick).day;
    return false;
  }
  const i = y * s.world.width + x;
  if (!wild_fowl(s, i) || !has_room(coop)) return true;
  s.tiles.resource[i] = (s.tiles.resource[i] ?? 0) - 1;
  f.hens++;
  if (f.hens === 1) log_event(s, "The first wild hen is penned in the coop.", 1);
  return true;
}

/** Daily: winter feed, then eggs from flocks tended yesterday. */
export function livestock_daily(s: GameState): void {
  const c = calendar(s.world.tick);
  const winter = c.season === "winter";
  for (const b of s.buildings) {
    const f = b.flock;
    if (!f || f.hens <= 0 || !is_working_building(b)) continue;
    if (winter && !feed(s, f)) continue;
    if (f.tended_day < c.day - 1) continue;
    const lay = f.hens * L.eggs_per_hen_per_day * (winter ? L.winter_lay_mult : 1);
    count(s, `laid.${L.product}`, add_stock(s, L.product, lay));
  }
}

/** Pay the winter grain; a hungry flock loses a hen and lays nothing. */
function feed(s: GameState, f: Flock): boolean {
  const need = f.hens * L.winter_feed_per_hen;
  if ((s.stock[L.feed] ?? 0) >= need) {
    s.stock[L.feed] = (s.stock[L.feed] ?? 0) - need;
    return true;
  }
  f.hens--;
  log_event(s, "No grain for the hens: one starved in the coop.", 2);
  return false;
}
