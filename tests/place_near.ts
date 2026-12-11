import { check_placement } from "../src/sim/actions";
import type { GameState } from "../src/sim/types";

/** The valid spot for `def_id` closest to the wreck camp, so test workers don't spend days walking. */
export function nearest_spot(s: GameState, def_id: string): [number, number] {
  const camp = s.buildings[0];
  const [cx, cy] = camp ? [camp.x, camp.y] : [0, 0];
  let best: [number, number] | null = null;
  let best_d = Infinity;
  for (let y = 0; y < s.world.height; y++)
    for (let x = 0; x < s.world.width; x++) {
      const d = Math.abs(x - cx) + Math.abs(y - cy);
      if (d < best_d && check_placement(s, def_id, x, y).ok) [best, best_d] = [[x, y], d];
    }
  if (!best) throw new Error(`no spot for ${def_id}`);
  return best;
}
