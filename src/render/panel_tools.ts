// Tools section: per tool family, how many workers hold one, spares, worn tools, workshop status.
import { BUILDINGS, JOBS, RESOURCES, def } from "../sim/content";
import { alive } from "../sim/queries";
import { craft_shortfall } from "../sim/systems/armory";
import { tool_status } from "../sim/systems/tools";
import type { GameState } from "../sim/types";

/** Trees and stone need tool power (codex hardness); without a toolmaker nothing gets the first axe. */
function camp_note(s: GameState): string {
  if (alive(s).some((v) => v.job_id === "job.toolmaker")) {
    const missing = craft_shortfall(s, "building.wreck_camp").map((r) => def(RESOURCES, r).name);
    return missing.length
      ? `<div class="warn">Toolmaker waiting for: ${missing.join(", ")}</div>`
      : "";
  }
  return `<div class="muted">Trees need an axe, stone and ore a pickaxe: a Toolmaker at the wreck camp makes them from scrap.</div>`;
}

function workshop_note(s: GameState): string {
  const pop = alive(s);
  const has_shop = s.buildings.some((b) => b.def_id === "building.workshop");
  if (!has_shop)
    return `<div class="muted">Build a Carpentry for other tools (faster work; fishing needs a rod).</div>`;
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
  return `<h3>Tools</h3>${camp_note(s)}${workshop_note(s)}<table>${rows.join("")}</table>`;
}
