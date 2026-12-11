// Knowledge section: known techniques, the next ones to discover, and research to choose.
import { TECHS, def } from "../sim/content";
import { available_research, knowledge_per_day, upcoming_techniques } from "../sim/tech";
import type { GameState } from "../sim/types";
import { bar, esc, n0, n1 } from "./html";

function research_block(s: GameState): string {
  const p = s.progress;
  const rate = knowledge_per_day(s);
  const cur = p.research ? def(TECHS, p.research) : null;
  const head = cur
    ? `<div>Researching ${cur.name} ${bar((100 * (p.research_points[cur.id] ?? 0)) / (cur.points ?? 1))} ${n0(p.research_points[cur.id] ?? 0)}/${cur.points}</div>`
    : `<div class="muted">No research chosen${p.knowledge >= 1 ? ` · ${n0(p.knowledge)} knowledge banked` : ""}</div>`;
  const source = rate > 0 ? `${n1(rate)} knowledge/day` : "Scholars at a Study hall (Village) or idle elders make knowledge";
  const options = available_research(s)
    .map(
      (t) =>
        `<button data-action="research" data-arg="${t.id}" class="${p.research === t.id ? "on" : ""}" title="${esc(t.text)}">${t.name}<small>${n0(p.research_points[t.id] ?? 0)}/${t.points}</small></button>`,
    )
    .join("");
  return `${head}<div class="muted">${source}</div>${options ? `<div class="grid">${options}</div>` : ""}`;
}

export function progress_section(s: GameState): string {
  const known = s.progress.unlocked.map((id) => def(TECHS, id).name).join(", ");
  const next = upcoming_techniques(s)
    .map(([t, share]) => `${t.name} ${Math.round(share * 100)}%`)
    .join(" · ");
  return `<h3>Knowledge</h3><div>${known || "Nothing yet: the village learns by working."}</div>
    ${next ? `<div class="muted">Learning: ${next}</div>` : ""}${research_block(s)}`;
}
