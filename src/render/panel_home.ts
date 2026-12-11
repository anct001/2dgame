// Home details in the selection card: tier effects, upgrade progress and the Upgrade button.
import { upgrade_block } from "../sim/actions";
import { BUILDINGS, def } from "../sim/content";
import { residents } from "../sim/queries";
import type { Building, BuildingDef, GameState } from "../sim/types";
import { cost_text, esc } from "./html";

const pct = (x: number) => `${Math.round(x * 100)}%`;

function effects(d: BuildingDef): string {
  const fire = `firewood ×${d.firewood_mult ?? 1}`;
  const heal = d.health_regen_bonus ? ` · healing +${pct(d.health_regen_bonus)}` : "";
  return `${d.housing} beds · ${fire}${heal}`;
}

export function home_info(s: GameState, b: Building): string {
  const d = def(BUILDINGS, b.def_id);
  if (!d.housing) return "";
  const lines = [`<div>Residents ${residents(s, b.id).length}/${d.housing} · ${effects(d)}</div>`];
  if (b.upgrade_to) {
    const to = def(BUILDINGS, b.upgrade_to);
    lines.push(`<div>Upgrading to ${to.name}: ${pct(b.build_progress)} (builders; residents stay)</div>`);
  } else if (d.upgrades_to && d.upgrade_cost) {
    const to = def(BUILDINGS, d.upgrades_to);
    const block = upgrade_block(s, b);
    lines.push(
      `<div class="muted">Next: ${to.name} — ${effects(to)}</div>`,
      `<button data-action="upgrade" data-arg="${b.id}" ${block ? "disabled" : ""} title="${esc(block ?? "")}">Upgrade <small>${esc(block && block !== "Not enough resources." ? block : cost_text(d.upgrade_cost))}</small></button>`,
    );
  }
  return lines.join("");
}
