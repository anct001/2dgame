// Workshop details in the selection card: the recipe per worker hour and what holds it up.
import { BUILDINGS, JOBS, RESOURCES, def } from "../sim/content";
import { produce_block } from "../sim/systems/produce";
import type { Building, GameState, ResMap } from "../sim/types";
import { esc, n1 } from "./html";

const list = (m: ResMap | undefined, sep: string) =>
  Object.entries(m ?? {})
    .map(([r, n]) => `${n1(n)} ${def(RESOURCES, r).name.toLowerCase()}`)
    .join(sep);

export function workshop_info(s: GameState, b: Building): string {
  const out: string[] = [];
  for (const [job_id, slots] of Object.entries(def(BUILDINGS, b.def_id).job_slots ?? {})) {
    const job = def(JOBS, job_id);
    if (job.kind !== "produce") continue;
    const ins = [list(job.inputs, " + "), list(job.input_any, " or ")].filter(Boolean).join(" + ");
    const staff = s.villagers.filter((v) => v.death_tick === null && v.workplace_id === b.id).length;
    const block = produce_block(s, job);
    out.push(
      `<div>${job.name}s ${staff}/${slots}: ${esc(ins)} → ${esc(list(job.outputs, " + "))} per hour</div>`,
      block ? `<div class="warn">${esc(block)}</div>` : "",
    );
  }
  return out.join("");
}
