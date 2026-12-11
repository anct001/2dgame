// Panel sections for the military side: border, zone orders, armory and heroes.
import { CONFIG, ITEMS, MONSTERS, RESOURCES, def } from "../sim/content";
import { alive, is_soldier } from "../sim/queries";
import {
  craft_shortfall,
  item_power,
  power_of,
  total_power,
  weapon_of,
} from "../sim/systems/armory";
import {
  border_contacts,
  border_length,
  daily_raid_risk,
  defense,
  raid_strength,
} from "../sim/systems/border";
import { hero_title } from "../sim/systems/heroes";
import {
  available_soldiers,
  clear_duration_ticks,
  free_power,
  is_frontier,
} from "../sim/systems/military";
import { settled_zones } from "../sim/systems/reinfest";
import type { GameState, Villager, Zone } from "../sim/types";
import { bar, esc, n1 } from "./html";

/** Cleared zones with no building: monsters can move back in. */
function wilds_note(s: GameState): string {
  const settled = settled_zones(s);
  const n = s.zones.filter(
    (z) => z.id !== 0 && z.status === "cleared" && !settled.has(z.id),
  ).length;
  return n
    ? `<div class="muted">${n} cleared zone(s) unsettled: monsters may return. Build there to hold the land.</div>`
    : "";
}

function cleared_note(s: GameState, z: Zone): string {
  if (z.id === 0) return "Home land — always safe.";
  if (settled_zones(s).has(z.id)) return "Cleared and settled — held for good.";
  const R = CONFIG.reinfest;
  const grace_left =
    (z.cleared_tick ?? 0) + R.grace_days * CONFIG.time.ticks_per_day - s.world.tick;
  const days = Math.ceil(grace_left / CONFIG.time.ticks_per_day);
  const when = days > 0 ? `in ${days} day(s)` : "any day now";
  return `Cleared but unsettled — monsters may return ${when} (${Math.round(R.chance_per_day * 100)}%/day). Build here to hold it.`;
}

export function border_section(s: GameState): string {
  const c = border_contacts(s);
  const strongest = Math.max(
    0,
    ...[...c.keys()].map((id) => {
      const z = s.zones.find((x) => x.id === id);
      return z ? raid_strength(z) : 0;
    }),
  );
  const def_now = defense(s);
  const warn = def_now < strongest ? ` <span class="warn">⚠ weak</span>` : "";
  return `<h3>Border</h3><table>
    <tr><td>Length</td><td class="num">${border_length(c)} tiles</td></tr>
    <tr><td>Raid risk</td><td class="num">${Math.round(daily_raid_risk(c) * 100)}% / day</td></tr>
    <tr><td>Defense</td><td class="num">${n1(def_now)} vs ${strongest}${warn}</td></tr></table>
    <div class="muted">Guards (Soldiers at home, by power) and watchtowers add defense.</div>${wilds_note(s)}`;
}

export function armory_section(s: GameState): string {
  const soldiers = alive(s).filter(is_soldier);
  if (!soldiers.length && !s.items.length && !s.heroes.length) return "";
  const rows = [...ITEMS.values()].map((d) => {
    const all = s.items.filter((it) => it.def_id === d.id);
    const held = all.filter((it) => it.owner_villager_id !== null).length;
    return `<tr><td>${d.name}</td><td class="num">${all.length}</td><td class="muted">${held} held</td></tr>`;
  });
  const armed = soldiers.filter((v) => weapon_of(s, v.id)).length;
  const living = new Set(alive(s).map((v) => v.id));
  const heroes = s.heroes
    .map((h) => `<div>${living.has(h.villager_id) ? "★" : "†"} ${esc(h.title)}</div>`)
    .join("");
  const smiths = alive(s).some((v) => v.job_id === "job.smith");
  const missing = smiths ? craft_shortfall(s).map((r) => def(RESOURCES, r).name) : [];
  const wait = missing.length
    ? `<div class="warn">Smith waiting for: ${missing.join(", ")}</div>`
    : "";
  return `<h3>Armory</h3>${wait}<table>${rows.join("")}
    <tr><td>Armed</td><td class="num">${armed}/${soldiers.length}</td><td></td></tr>
    <tr><td>Army power</td><td class="num">${n1(total_power(s, soldiers))}</td><td class="muted">${n1(free_power(s))} free</td></tr></table>
    ${heroes ? `<div class="muted">Heroes</div>${heroes}` : ""}`;
}

export function zone_info(s: GameState, zone_id: number): string {
  const z = s.zones.find((x) => x.id === zone_id);
  if (!z) return "";
  if (z.status === "cleared") return `<h3>Zone</h3><div class="muted">${cleared_note(s, z)}</div>`;
  const monster = z.monster_def_id ? def(MONSTERS, z.monster_def_id).name : "Unknown";
  const days = clear_duration_ticks(z) / CONFIG.time.ticks_per_day;
  const head = `<h3>${monster} · danger ${z.danger}</h3>`;
  if (z.status === "clearing")
    return `${head}<div class="muted">${z.squad.length} soldiers fighting</div><table><tr><td>Progress</td><td>${bar(z.clear_progress * 100)}</td></tr></table>`;
  const free = free_power(s);
  const frontier = is_frontier(s, z.id);
  const ok = frontier && free >= z.monster_strength;
  const why = !frontier
    ? "Must border your territory."
    : !ok
      ? "Not enough free power — add Soldiers or forge weapons."
      : "";
  const hp = z.danger * CONFIG.military.health_cost_per_danger;
  const n = available_soldiers(s).length;
  return `${head}<div class="muted">Needs ${z.monster_strength} power (${n1(free)} free from ${n} soldiers) · ~${days} day(s) · −${hp} health each</div>
    <button data-action="clear" data-arg="${z.id}" ${ok ? "" : "disabled"}>Send soldiers</button>
    ${why ? `<div class="muted">${why}</div>` : ""}`;
}

/** Extra lines for a selected villager: hero title, weapon, power, renown. */
export function villager_military(s: GameState, v: Villager): string {
  const title = hero_title(s, v.id);
  const w = weapon_of(s, v.id);
  const parts: string[] = [];
  if (title) parts.push(`★ ${esc(title)}`);
  if (w) parts.push(`Weapon: ${def(ITEMS, w.def_id).name} (${n1(item_power(w))})`);
  if (is_soldier(v)) parts.push(`Power ${n1(power_of(s, v))}`);
  if (v.renown > 0) parts.push(`Renown ${n1(v.renown)}/${CONFIG.heroes.renown_to_hero}`);
  return parts.length ? `<div class="muted">${parts.join(" · ")}</div>` : "";
}
