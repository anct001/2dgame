// Probe: the castaways left alone (no player orders). Run with
//   npm run probe -- scripts/probes/idle.ts --seeds 1-32 --days 240
import { CONFIG } from "../../src/sim/content";
import { food_days } from "../../src/sim/famine";
import { alive } from "../../src/sim/queries";
import { new_game, step } from "../../src/sim/sim";

export function run(seed: number, opts: { days: number }): Record<string, unknown> {
  const s = new_game(seed);
  let famine_days = 0;
  let min_food_days = Infinity;
  let first_death = -1;
  for (let d = 0; d < opts.days; d++) {
    for (let h = 0; h < CONFIG.time.ticks_per_day; h++) step(s);
    if (s.world.famine) famine_days++;
    if (d >= 5) min_food_days = Math.min(min_food_days, food_days(s));
    if (first_death < 0 && alive(s).length < s.villagers.length) first_death = d;
  }
  const eaten: Record<string, number> = {};
  for (const [k, v] of Object.entries(s.progress.counters))
    if (k.startsWith("eaten.")) eaten[k.slice("eaten.res.".length)] = Math.round(v);
  return {
    pop: alive(s).length,
    dead: s.villagers.length - alive(s).length,
    first_death,
    famine_days,
    min_food_days: Math.round(min_food_days * 10) / 10,
    eaten,
  };
}
