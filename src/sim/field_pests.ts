// Field pests. Codex i20: rabbits eat the crop of an unfenced field (harvest ×0.8). The codex gives no
// reach, so "near" is `farming.rabbits.reach` tiles of live rabbits around the field (hunting them clears
// the threat too). A fence keeps rabbits out; rats in fields are a plain event (events.json) a fence
// doesn't stop.
import { BUILDINGS, CONFIG, CROPS, def } from "./content";
import { log_event } from "./queries";
import type { Building, Field, GameState } from "./types";

const R = CONFIG.farming.rabbits;

/** Live rabbits (tiles with meat left) within reach of the field's footprint. */
export function rabbits_near(s: GameState, b: Building): boolean {
  const size = def(BUILDINGS, b.def_id).size;
  const { width: w, height: h } = s.world;
  for (let y = Math.max(0, b.y - R.reach); y < Math.min(h, b.y + size + R.reach); y++)
    for (let x = Math.max(0, b.x - R.reach); x < Math.min(w, b.x + size + R.reach); x++) {
      const i = y * w + x;
      if (s.tiles.terrain[i] === R.terrain && (s.tiles.resource[i] ?? 0) >= 1) return true;
    }
  return false;
}

/** Harvest multiplier from rabbits as the crop ripens (logs the loss). */
export function rabbit_mult(s: GameState, b: Building, f: Field): number {
  if (f.fenced || !rabbits_near(s, b)) return 1;
  const crop = def(CROPS, f.crop_id as string);
  const lost = Math.round((1 - R.yield_mult) * 100);
  log_event(
    s,
    `Rabbits ate into the ${crop.name.toLowerCase()} (−${lost}%). A fence keeps them out.`,
    1,
  );
  return R.yield_mult;
}
