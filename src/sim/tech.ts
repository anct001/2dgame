// Progress: techniques unlock themselves from activity counters (checked daily); research is
// bought with knowledge that scholars (and idle elders) produce, one chosen research at a time.
import { CONFIG, JOBS, TECHS, def } from "./content";
import { pick } from "./rng";
import { alive, log_event, skill_mult } from "./queries";
import { has_tech } from "./tech_effects";
import { age_years, is_work_hour } from "./time";
import type { GameState, TechDef, Villager } from "./types";

const R = CONFIG.research;
const T = CONFIG.time;
const WORK_HOURS = (T.work_hours[1] ?? 20) - (T.work_hours[0] ?? 6);

const requires_met = (s: GameState, t: TechDef) => (t.requires ?? []).every((r) => has_tech(s, r));
const counters_met = (s: GameState, t: TechDef) =>
  Object.entries(t.counters ?? {}).every(([k, n]) => (s.progress.counters[k] ?? 0) >= n);

function unlock(s: GameState, t: TechDef): void {
  s.progress.unlocked.push(t.id);
  const pop = alive(s);
  const who = pop.length ? pick(s.world, pop).name : "Someone";
  log_event(s, t.text.replace("{name}", who), t.kind === "research" ? 3 : 2);
}

/** Daily: techniques whose counters are reached unlock themselves. */
export function techniques_daily(s: GameState): void {
  for (const t of TECHS.values())
    if (t.kind === "technique" && !has_tech(s, t.id) && requires_met(s, t) && counters_met(s, t))
      unlock(s, t);
}

/** Research the player can pick now. */
export const available_research = (s: GameState): TechDef[] =>
  [...TECHS.values()].filter(
    (t) => t.kind === "research" && !has_tech(s, t.id) && requires_met(s, t) && counters_met(s, t),
  );

/** Techniques still to find whose prerequisites are known: [tech, share of its counters reached]. */
export function upcoming_techniques(s: GameState): [TechDef, number][] {
  return [...TECHS.values()]
    .filter((t) => t.kind === "technique" && !has_tech(s, t.id) && requires_met(s, t))
    .map((t) => {
      const parts = Object.entries(t.counters ?? {}).map(([k, n]) =>
        Math.min(1, (s.progress.counters[k] ?? 0) / n),
      );
      return [t, parts.reduce((a, b) => a + b, 0) / Math.max(1, parts.length)];
    });
}

const is_elder = (s: GameState, v: Villager) =>
  v.job_id === null && age_years(v.birth_tick, s.world.tick) >= R.elder_age;

/** Knowledge one scholar adds per work hour. */
export const scholar_rate = (v: Villager) =>
  (def(JOBS, "job.scholar").rate ?? 1) * skill_mult(v, "job.scholar");

/** Estimated knowledge per day from scholars at work and idle elders. */
export function knowledge_per_day(s: GameState): number {
  let per_hour = 0;
  for (const v of alive(s)) {
    if (v.job_id === "job.scholar" && v.workplace_id !== null) per_hour += scholar_rate(v);
    else if (is_elder(s, v)) per_hour += R.elder_rate;
  }
  return per_hour * WORK_HOURS;
}

/** Every tick: elders muse during work hours; banked knowledge flows into the chosen research. */
export function research_system(s: GameState): void {
  const p = s.progress;
  if (is_work_hour(s.world.tick))
    for (const v of alive(s)) if (is_elder(s, v)) p.knowledge += R.elder_rate;
  if (!p.research || p.knowledge <= 0) return;
  const t = def(TECHS, p.research);
  const have = p.research_points[t.id] ?? 0;
  const put = Math.min(p.knowledge, (t.points ?? 0) - have);
  p.research_points[t.id] = have + put;
  p.knowledge -= put;
  if (have + put < (t.points ?? 0)) return;
  p.research = null;
  unlock(s, t);
}
