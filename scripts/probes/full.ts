// Probe: a fuller player (farms, granary, root cellar, 2nd storehouse, workshop + fishers, study hall
// researching, smokehouse) who always keeps 2 spare beds so survivors can join. Run with
//   npm run probe -- scripts/probes/full.ts --seeds 1-32 --days 180 --out rows.jsonl
import { check_placement } from "../../src/sim/actions";
/** Nearest valid spot within 40 tiles of the camp (the whole big map is too slow to scan daily). */
function nearest_spot(s: GameState, def_id: string): [number, number] {
  const c = s.buildings[0]!;
  for (let r = 0; r <= 40; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = c.x + dx,
          y = c.y + dy;
        if (x < 0 || y < 0 || x >= s.world.width || y >= s.world.height) continue;
        if (check_placement(s, def_id, x, y).ok) return [x, y];
      }
  throw new Error("no spot");
}
import {
  build_fence,
  set_research,
  repair_all,
  change_job_count,
  is_unlocked,
  place_building,
} from "../../src/sim/actions";
import { BUILDINGS, CONFIG } from "../../src/sim/content";
import { meals_in_store, meals_per_villager_day, spoiling_meals_per_day } from "../../src/sim/food";
import { alive, avg_satisfaction } from "../../src/sim/queries";
import { has_tool_for } from "../../src/sim/systems/tools";
import { new_game, step } from "../../src/sim/sim";
import { calendar } from "../../src/sim/time";
import type { GameState } from "../../src/sim/types";

const DAY = CONFIG.time.ticks_per_day;

function try_place(s: GameState, id: string): number | null {
  if (!is_unlocked(s, id)) return null;
  try {
    const [x, y] = nearest_spot(s, id);
    return place_building(s, id, x, y).ok ? s.buildings[s.buildings.length - 1]!.id : null;
  } catch {
    return null;
  }
}
const has = (s: GameState, id: string) =>
  s.buildings.some((b) => b.def_id === id && b.status !== "ruined");
const n_of = (s: GameState, id: string) => s.buildings.filter((b) => b.def_id === id).length;
const jobs = (s: GameState, id: string) => alive(s).filter((v) => v.job_id === id).length;

const JOB_ORDER = [
  "job.toolmaker",
  "job.builder",
  "job.farmer",
  "job.woodcutter",
  "job.quarrier",
  "job.soldier",
  "job.scholar",
  "job.fisher",
  "job.carpenter",
  "job.smoker",
  "soldier2",
  "job.salvager",
];
const REAL_SET = new Set([
  "job.toolmaker",
  "job.builder",
  "job.farmer",
  "job.woodcutter",
  "job.quarrier",
  "job.soldier",
  "job.scholar",
  "job.fisher",
  "job.carpenter",
  "job.smoker",
  "job.salvager",
]);
const RESEARCH = [
  "tech.pottery",
  "tech.smoking",
  "tech.better_granary",
  "tech.irrigation",
  "tech.milling",
];
const active = (s: GameState, id: string) =>
  s.buildings.some((b) => b.def_id === id && b.status === "active");

/** Fuller player: granary, root cellar, 2nd storehouse, workshop + fishers, study hall + research, smokehouse. */
export function play_full(s: GameState): void {
  const pop = alive(s).length;
  const day = calendar(s.world.tick).day;
  const wood = s.stock["res.wood"] ?? 0;
  const stone = s.stock["res.stone"] ?? 0;
  if (!has(s, "building.campfire")) try_place(s, "building.campfire");
  if (!has(s, "building.storage") && wood >= 20) try_place(s, "building.storage");
  if (n_of(s, "building.farm") < (pop >= 12 ? 2 : 1)) try_place(s, "building.farm");
  for (const b of s.buildings) if (b.field && !b.field.fenced) build_fence(s, b.id);
  repair_all(s);
  if (!has(s, "building.granary") && stone >= 10 && wood >= 25) try_place(s, "building.granary");
  if (!has(s, "building.root_cellar") && stone >= 15 && wood >= 10)
    try_place(s, "building.root_cellar");
  if (!has(s, "building.workshop") && wood >= 25) try_place(s, "building.workshop");
  if (!has(s, "building.study_hall") && stone >= 30 && wood >= 15)
    try_place(s, "building.study_hall");
  if (!has(s, "building.smokehouse")) try_place(s, "building.smokehouse");
  if (n_of(s, "building.storage") < 2 && day >= 15 && wood >= 30) try_place(s, "building.storage");
  const beds = s.buildings.reduce(
    (a, b) => a + (b.status === "active" ? (BUILDINGS.get(b.def_id)?.housing ?? 0) : 0),
    0,
  );
  if (beds < pop + 2) try_place(s, "building.tent");
  if (active(s, "building.study_hall") && !s.progress.research)
    for (const t of RESEARCH) if (set_research(s, t).ok) break;
  const building = s.buildings.some((b) => b.status === "constructing" || b.upgrade_to);
  const fishers = active(s, "building.workshop") ? (pop >= 10 ? 2 : 1) : 0;
  const want: Record<string, number> = {
    "job.farmer": 3 * n_of(s, "building.farm"),
    "job.soldier": day >= 5 ? (pop >= 12 ? 3 : 2) : 0,
    "job.builder": building ? 1 : 0,
    "job.woodcutter": wood < 40 && pop >= 10 ? 2 : 1,
    "job.salvager": 1,
    "job.toolmaker": 1,
    "job.quarrier":
      (stone < 40 || !s.progress.unlocked.includes("tech.stonework")) &&
      !(
        has(s, "building.study_hall") &&
        has(s, "building.root_cellar") &&
        has(s, "building.granary")
      )
        ? 1
        : 0,
    "job.fisher": fishers,
    "job.carpenter":
      fishers &&
      alive(s).some((v) => v.job_id === "job.fisher" && !has_tool_for(s, v, "job.fisher"))
        ? 1
        : 0,
    "job.scholar": active(s, "building.study_hall") && s.progress.research ? 1 : 0,
    "job.smoker": active(s, "building.smokehouse") ? 1 : 0,
  };
  want["soldier2"] = Math.max(0, (want["job.soldier"] ?? 0) - 1);
  want["job.soldier"] = Math.min(1, want["job.soldier"] ?? 0);
  let left = pop - 1; // always one forager
  for (const j of JOB_ORDER) {
    want[j] = Math.min(want[j] ?? 0, Math.max(0, left));
    left -= want[j]!;
  }
  want["job.soldier"] = want["job.soldier"]! + want["soldier2"]!;
  for (const v of alive(s))
    if (v.job_id && v.job_id !== "job.forager" && !REAL_SET.has(v.job_id))
      change_job_count(s, v.job_id, -1);
  const REAL = JOB_ORDER.filter((j) => j.startsWith("job."));
  for (const j of REAL) while (jobs(s, j) > want[j]!) change_job_count(s, j, -1);
  for (const v of alive(s)) if (v.job_id === "job.forager") v.job_id = null;
  for (const j of REAL) while (jobs(s, j) < want[j]! && change_job_count(s, j, 1).ok);
  for (const v of alive(s)) if (v.job_id === null) v.job_id = "job.forager";
}

interface Row {
  seed: number;
  pop_end: number;
  deaths: number;
  famine_days: number;
  min_food_days: number;
  winter_start: number[];
  winter_end: number[];
  spoiled: number;
  eaten: Record<string, number>;
  made: Record<string, number>;
  first_farm_day: number;
  village_day: number;
  monotony_days_max: number;
  first_death_day: number;
  harvested_meals: number;
}

export function run(seed: number, opts: { days: number }): Row {
  const scripted = true;
  const s = new_game(seed);
  const r: Row = {
    seed,
    pop_end: 0,
    deaths: 0,
    famine_days: 0,
    min_food_days: Infinity,
    winter_start: [],
    winter_end: [],
    spoiled: 0,
    eaten: {},
    made: {},
    first_farm_day: -1,
    village_day: -1,
    monotony_days_max: 0,
    first_death_day: -1,
    harvested_meals: 0,
  };
  for (let d = 0; d < opts.days; d++) {
    if (scripted) play_full(s);
    if (r.first_farm_day < 0 && has(s, "building.farm")) r.first_farm_day = d;
    for (let h = 0; h < DAY; h++) {
      if (h === DAY - 1) r.spoiled += spoiling_meals_per_day(s);
      step(s);
    }
    const c = calendar(s.world.tick);
    const pop = alive(s).length;
    const meals = meals_in_store(s);
    const fd = pop ? meals / (pop * meals_per_villager_day()) : 0;
    if (c.day >= 10) r.min_food_days = Math.min(r.min_food_days, fd);
    if (s.world.famine) r.famine_days++;
    if (r.village_day < 0 && s.world.stage !== "survival") r.village_day = d;
    if (r.first_death_day < 0 && s.villagers.length > pop) r.first_death_day = d;
    r.monotony_days_max = Math.max(r.monotony_days_max, s.world.monotony_days);
    if (c.season === "winter" && c.day_of_season === 0) r.winter_start.push(Math.round(meals));
    if (c.season === "spring" && c.day_of_season === 0 && c.day > 0)
      r.winter_end.push(Math.round(meals));
  }
  (r as unknown as Record<string, unknown>).built =
    [
      "building.granary",
      "building.root_cellar",
      "building.workshop",
      "building.study_hall",
      "building.smokehouse",
      "building.storage",
    ]
      .map(
        (id) =>
          `${id.slice(9)}:${s.buildings.filter((b) => b.def_id === id && b.status === "active").length}`,
      )
      .join(" ") +
    ` jobs ${[...new Set(alive(s).map((v) => v.job_id))].map((j) => `${j?.slice(4)}:${alive(s).filter((v) => v.job_id === j).length}`).join(" ")}`;
  (r as unknown as Record<string, unknown>).techs = s.progress.unlocked
    .map((t) => t.slice(5))
    .join(" ");
  (r as unknown as Record<string, unknown>).sat = Math.round(avg_satisfaction(s));
  r.pop_end = alive(s).length;
  r.deaths = s.villagers.length - r.pop_end;
  const ctr = s.progress.counters;
  for (const [k, v] of Object.entries(ctr)) {
    if (k.startsWith("eaten.")) r.eaten[k.slice(6)] = Math.round(v);
    if (
      k.startsWith("gathered.res.") ||
      k.startsWith("laid.") ||
      k.startsWith("made.res.") ||
      k.startsWith("harvest.")
    )
      r.made[k] = Math.round(v);
  }
  return r;
}
