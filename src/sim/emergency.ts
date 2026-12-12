// Emergencies the villagers sort out themselves: a building site with nobody to build it, or tools
// wanted with nobody to make them. One villager steps in as a stand-in (`emergency_job`); the
// player's choice (`job_id`) is kept and resumes once the emergency is over. Food shortages are the
// famine instinct (famine.ts), which already pulls everyone who can onto food.
import { CONFIG } from "./content";
import { alive, is_working_building, log_event } from "./queries";
import type { GameState, Villager } from "./types";
import { next_craft } from "./systems/armory";
import { assigned_job, forging } from "./systems/acting";

const E = CONFIG.emergency;

interface Emergency {
  job: string;
  /** Whether the village needs a stand-in for `job` right now. */
  needed: (s: GameState) => boolean;
  start: string;
  end: string;
}

const site_waiting = (s: GameState): boolean =>
  s.buildings.some((b) => b.status === "constructing" || !!b.upgrade_to);

const tools_wanted = (s: GameState): boolean =>
  s.buildings.some((b) => b.def_id === E.toolmaker_at && is_working_building(b)) &&
  next_craft(s, E.toolmaker_at) !== null;

const EMERGENCIES: Emergency[] = [
  {
    job: "job.builder",
    needed: site_waiting,
    start: "{name} puts down their work to raise the waiting building; nobody else is building.",
    end: "{name} goes back to their own work: nothing is left to build.",
  },
  {
    job: "job.toolmaker",
    needed: tools_wanted,
    start: "{name} sits down at the wreck to make tools; nobody else is making them.",
    end: "{name} goes back to their own work: the tools are made.",
  },
];

/** Villagers whose own work can wait (or who have none), lowest id first. */
function free_hands(s: GameState): Villager[] {
  return alive(s).filter(
    (v) => !v.emergency_job && (v.job_id === null || E.stand_in_from.includes(v.job_id)),
  );
}

const say = (s: GameState, text: string, v: Villager) =>
  log_event(s, text.replace("{name}", v.name), 1);

export function emergency_system(s: GameState): void {
  for (const e of EMERGENCIES) {
    const pop = alive(s);
    const own = pop.some((v) => v.job_id === e.job);
    const stand_ins = pop.filter((v) => v.emergency_job === e.job);
    if (own || !e.needed(s)) {
      for (const v of stand_ins) {
        if (forging(s, v)) continue; // finish the paid-for piece first
        delete v.emergency_job;
        v.workplace_id = null;
        say(s, e.end, v);
      }
      continue;
    }
    if (stand_ins.length || pop.some((v) => assigned_job(v) === e.job)) continue;
    const v = free_hands(s)[0];
    if (!v) continue;
    v.emergency_job = e.job;
    v.workplace_id = null;
    s.tasks = s.tasks.filter((t) => t.villager_id !== v.id);
    say(s, e.start, v);
  }
}
