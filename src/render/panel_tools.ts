// Tools section: per tool family, how many workers hold one, spares, worn tools, workshop status.
import { BUILDINGS, JOBS, RESOURCES, def } from "../sim/content";
import { alive } from "../sim/queries";
import { craft_shortfall } from "../sim/systems/armory";
import { tool_status } from "../sim/systems/tools";
import type { GameState } from "../sim/types";

function workshop_note(s: GameState): string {
  const pop = alive(s);
  const has_shop = s.buildings.some((b) => b.def_id === "building.workshop");
  if (!has_shop) return `<div class="muted">Build a Carpentry to make tools (faster work; fishing needs a rod).</div>`;
  if (!pop.some((v) => v.job_id === "job.carpenter"))
    return `<div class="warn">Carpentry has no carpenter.</div>`;
  const missing = craft_shortfall(s, "building.workshop").map((r) => def(RESOURCES, r).name);
  const name = def(BUILDINGS, "building.workshop").name;
  return missing.length ? `<div class="warn">${name} waiting for: ${missing.join(", ")}</div>` : "";
}

export function tools_section(s: GameState): string {
  const rows = tool_status(s)
    .filter((f) => f.workers > 0 || f.spare > 0)
    .map((f) => {
      const who = f.jobs.map((j) => def(JOBS, j).name).join("/");
      const worn = f.wearing_out ? ` · <span class="warn">${f.wearing_out} worn</span>` : "";
      const cls = f.equipped < f.workers ? "warn" : "";
      return `<tr><td>${who}</td><td class="num ${cls}">${f.equipped}/${f.workers}</td><td class="muted">${f.spare} spare${worn}</td></tr>`;
    });
  if (!rows.length) return "";
  return `<h3>Tools</h3>${workshop_note(s)}<table>${rows.join("")}</table>`;
}
