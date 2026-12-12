// Assign homes and workplaces to villagers that lack them. Order is by id => deterministic.
import { BUILDINGS, JOBS, def } from "../content";
import { alive, is_working_building } from "../queries";
import type { Building, GameState } from "../types";
import { assigned_job } from "./acting";

function occupancy(s: GameState, key: "home_id" | "workplace_id"): Map<number, number> {
  const m = new Map<number, number>();
  for (const v of alive(s)) {
    const id = v[key];
    if (id !== null) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return m;
}

function valid(s: GameState, id: number | null): Building | undefined {
  if (id === null) return undefined;
  const b = s.buildings.find((x) => x.id === id);
  return b && is_working_building(b) ? b : undefined;
}

export function housing_system(s: GameState): void {
  const homes = occupancy(s, "home_id");
  const jobs = occupancy(s, "workplace_id");
  for (const v of alive(s)) {
    if (v.home_id !== null && !valid(s, v.home_id)) v.home_id = null;
    if (v.home_id === null) {
      const home = s.buildings.find(
        (b) =>
          is_working_building(b) &&
          (homes.get(b.id) ?? 0) < (def(BUILDINGS, b.def_id).housing ?? 0),
      );
      if (home) {
        v.home_id = home.id;
        homes.set(home.id, (homes.get(home.id) ?? 0) + 1);
      }
    }

    const id = assigned_job(v);
    const job = id ? def(JOBS, id) : null;
    const wp = valid(s, v.workplace_id);
    if (!job?.workplace || (wp && wp.def_id !== job.workplace)) {
      if (v.workplace_id !== null) jobs.set(v.workplace_id, (jobs.get(v.workplace_id) ?? 1) - 1);
      v.workplace_id = null;
    } else if (!wp) v.workplace_id = null;
    if (job?.workplace && v.workplace_id === null) {
      const place = s.buildings.find(
        (b) =>
          is_working_building(b) &&
          b.def_id === job.workplace &&
          (jobs.get(b.id) ?? 0) < (def(BUILDINGS, b.def_id).job_slots?.[job.id] ?? 0),
      );
      if (place) {
        v.workplace_id = place.id;
        jobs.set(place.id, (jobs.get(place.id) ?? 0) + 1);
      }
    }
  }
}
