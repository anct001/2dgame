// Home and coop details in the selection card: tier effects, upgrade progress, the Upgrade button, hens.
import { upgrade_block } from "../sim/actions";
import { BUILDINGS, CONFIG, def } from "../sim/content";
import { residents } from "../sim/queries";
import type { Building, BuildingDef, GameState } from "../sim/types";
import { cost_text, esc, n1 } from "./html";

const pct = (x: number) => `${Math.round(x * 100)}%`;

function effects(d: BuildingDef): string {
  const fire = `firewood ×${d.firewood_mult ?? 1}`;
  const heal = d.health_regen_bonus ? ` · healing +${pct(d.health_regen_bonus)}` : "";
  return `${d.housing} beds · ${fire}${heal}`;
}

/** Coop: flock size, expected eggs and the winter grain it will eat. */
export function flock_info(s: GameState, b: Building): string {
  const cap = def(BUILDINGS, b.def_id).flock_cap;
  if (!cap) return "";
  const L = CONFIG.livestock;
  const hens = b.flock?.hens ?? 0;
  const herder = s.villagers.some((v) => v.death_tick === null && v.workplace_id === b.id);
  const eggs = herder ? hens * L.eggs_per_hen_per_day : 0;
  const lines = [
    `<div>Hens ${hens}/${cap} · eggs ~${n1(eggs)}/day${herder ? "" : ` <span class="warn">no herder: no eggs</span>`}</div>`,
    `<div class="muted">Winter: lays ×${L.winter_lay_mult}, eats ${n1(hens * L.winter_feed_per_hen)} grain/day</div>`,
  ];
  if (hens < cap) lines.push(`<div class="muted">The herder catches wild fowl until the coop is full.</div>`);
  return lines.join("");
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
