// Side panel + event log as HTML strings. Buttons carry data-action; main.ts handles them.
import { lock_reason } from "../sim/actions";
import { BUILDINGS, JOBS, NEEDS, RESOURCES, STAGES, def } from "../sim/content";
import {
  alive,
  avg_satisfaction,
  can_afford,
  capacity,
  full_resources,
  unworked_resources,
} from "../sim/queries";
import {
  diet_groups,
  diet_joy,
  meals_in_store,
  meals_per_villager_day,
  spoiling_meals_per_day,
} from "../sim/food";
import { firewood_per_day, fuel_stock, winter_need } from "../sim/systems/firewood";
import { needs_repair, repair_cost, repair_queue } from "../sim/repairs";
import { field_info } from "./panel_farm";
import { flock_info, home_info } from "./panel_home";
import { workshop_info } from "./panel_workshop";
import { tools_section } from "./panel_tools";
import { progress_section } from "./panel_progress";
import { calendar } from "../sim/time";
import { winter_meals_needed } from "../sim/famine";
import type { GameState, Villager } from "../sim/types";
import { BUILDING_COLOR, JOB_COLOR, RESOURCE_COLOR, color_of } from "./palette";
import type { ViewState } from "./map_view";
import { bar, cost_text, dot, esc, n0, n1 } from "./html";
import { armory_section, border_section, zone_info } from "./panel_military";
import { villager_card } from "./villager_card";

export const SPEEDS = [0, 1, 2, 5, 20] as const;


function header(s: GameState, speed: number): string {
  const c = calendar(s.world.tick);
  const stage = STAGES.find((x) => x.id === s.world.stage)?.name ?? s.world.stage;
  const speeds = SPEEDS.map(
    (sp) =>
      `<button data-action="speed" data-arg="${sp}" class="${sp === speed ? "on" : ""}">${sp === 0 ? "❚❚" : `${sp}×`}</button>`,
  ).join("");
  return `<h2>${stage}</h2>
    <div class="muted">Year ${c.year} · ${c.season} · day ${c.day_of_season + 1} · ${String(c.hour).padStart(2, "0")}:00</div>
    <div class="row speeds">${speeds}</div>`;
}

function resources(s: GameState): string {
  const unworked = unworked_resources(s);
  const full = full_resources(s);
  const rows = [...RESOURCES.values()].map((r) => {
    const warn = unworked.has(r.id)
      ? ` <span class="warn" title="Running low and nobody gathers it">⚠</span>`
      : full.has(r.id)
        ? ` <span class="muted" title="Store full: gatherers are wasting effort, reassign some">full</span>`
        : "";
    return `<tr><td>${dot(color_of(RESOURCE_COLOR, r.id))}${r.name}${warn}</td><td class="num">${n0(s.stock[r.id] ?? 0)}</td><td class="muted">/ ${capacity(s, r.id)}</td></tr>`;
  });
  return `<h3>Stock</h3><table>${rows.join("")}</table>${food_line(s)}${firewood_line(s)}`;
}

function food_line(s: GameState): string {
  const meals = meals_in_store(s);
  const days = meals / Math.max(1e-9, meals_per_villager_day() * alive(s).length);
  const spoil = spoiling_meals_per_day(s);
  const groups = diet_groups(s).size;
  const joy = diet_joy(s);
  const diet = `diet ${groups} group(s)${joy ? ` (joy ${joy > 0 ? "+" : ""}${joy})` : ""}`;
  const cls = days < 5 ? "warn" : "muted";
  return `<div class="${cls}">Food: ${n0(meals)} meals (~${n0(days)} days) · spoiling ${n1(spoil)}/day · ${diet}</div>${winter_food_line(s, meals)}`;
}

/** From autumn: what the stores must carry through winter, and the famine state. */
function winter_food_line(s: GameState, meals: number): string {
  const need = winter_meals_needed(s);
  const famine = s.world.famine ? `<div class="warn">Famine: crafts and building stopped; fishing, hunting, foraging</div>` : "";
  if (need <= 0) return famine;
  return `${famine}<div class="${meals < need ? "warn" : "muted"}">Until spring: needs ~${n0(need)} meals (have ${n0(meals)})</div>`;
}

function firewood_line(s: GameState): string {
  const now = firewood_per_day(s);
  const need = winter_need(s);
  const wood = fuel_stock(s);
  const burning = now > 0 ? `burning ${n1(now)}/day · ` : "";
  const cls = wood < need && calendar(s.world.tick).season !== "spring" ? "warn" : "muted";
  return `<div class="${cls}">Firewood: ${burning}winter needs ~${n0(need)} (have ${n0(wood)} wood + debris)</div>`;
}

function repairs(s: GameState): string {
  const queue = repair_queue(s);
  if (!queue.length) return "";
  const rows = queue.map((b) => {
    const cost = repair_cost(b);
    const ruined = b.status === "ruined";
    return `<tr><td>${def(BUILDINGS, b.def_id).name}</td><td class="${ruined ? "warn" : "muted"}">${ruined ? "ruined · not working" : "damaged"}</td>
      <td><button data-action="repair" data-arg="${b.id}" ${can_afford(s, cost) ? "" : "disabled"} title="${cost_text(cost)}">Repair <small>${esc(cost_text(cost))}</small></button></td></tr>`;
  });
  const all =
    queue.length > 1 ? `<button data-action="repair_all">Repair all affordable</button>` : "";
  return `<h3 class="warn">Repairs · ${queue.length}</h3><table>${rows.join("")}</table>${all}`;
}

function population(s: GameState): string {
  const pop = alive(s);
  const needs = [...NEEDS.values()].map((n) => {
    const avg = pop.length ? pop.reduce((a, v) => a + (v.needs[n.id] ?? 0), 0) / pop.length : 0;
    return `<tr><td>${n.name}</td><td>${bar(avg)}</td></tr>`;
  });
  return `<h3>People · ${pop.length}</h3><table>
    <tr><td>Satisfaction</td><td>${bar(avg_satisfaction(s))}</td></tr>${needs.join("")}</table>`;
}

/** Workers of a workplace job with no room at one (building missing, full or ruined). */
function no_workplace(pop: Villager[], job_id: string): string {
  const j = def(JOBS, job_id);
  if (!j.workplace) return "";
  const n = pop.filter((v) => v.job_id === job_id && v.workplace_id === null).length;
  if (!n) return "";
  const where = def(BUILDINGS, j.workplace).name.toLowerCase();
  const doing = j.fallback ? `${def(JOBS, j.fallback).name.toLowerCase()}` : "idle";
  return ` <span class="warn" title="No working ${where} with room: build or repair one">${n} ${doing}</span>`;
}

function jobs(s: GameState): string {
  const pop = alive(s);
  const idle = pop.filter((v) => v.job_id === null).length;
  const rows = [...JOBS.values()].map((j) => {
    const count = pop.filter((v) => v.job_id === j.id).length;
    return `<tr><td>${dot(color_of(JOB_COLOR, j.id))}${j.name}${no_workplace(pop, j.id)}</td><td class="num">${count}</td>
      <td><button data-action="job" data-arg="${j.id}" data-delta="-1">−</button><button data-action="job" data-arg="${j.id}" data-delta="1">+</button></td></tr>`;
  });
  return `<h3>Jobs <span class="muted">(${idle} idle)</span></h3><table>${rows.join("")}</table>`;
}

function build_menu(s: GameState, view: ViewState): string {
  const items = [...BUILDINGS.values()]
    .filter((b) => b.placeable !== false)
    .map((b) => {
      const reason = lock_reason(s, b.id);
      const locked = reason !== null;
      const poor = !can_afford(s, b.cost);
      const title = locked ? `Needs ${reason}` : cost_text(b.cost);
      return `<button data-action="build" data-arg="${b.id}" class="build ${view.build_def === b.id ? "on" : ""}"
        ${locked || poor ? "disabled" : ""} title="${title}">${dot(color_of(BUILDING_COLOR, b.id))}${b.name}<small>${locked ? `🔒 ${esc(reason)}` : esc(cost_text(b.cost))}</small></button>`;
    });
  return `<h3>Build</h3><div class="grid">${items.join("")}</div>`;
}

function selection(s: GameState, view: ViewState): string {
  const v = s.villagers.find((x) => x.id === view.selected_villager);
  if (v) return villager_card(s, v);
  const b = s.buildings.find((x) => x.id === view.selected_building);
  if (b) {
    const d = def(BUILDINGS, b.def_id);
    const extra = needs_repair(b)
      ? `<button data-action="repair" data-arg="${b.id}">Repair <small>${esc(cost_text(repair_cost(b)))}</small></button>`
      : "";
    const progress = b.status === "constructing" ? ` ${Math.round(b.build_progress * 100)}%` : "";
    return `<h3>${d.name}</h3><div class="muted">${b.status}${progress} · condition ${Math.round(b.condition * 100)}%</div>${extra}${home_info(s, b)}${flock_info(s, b)}${workshop_info(s, b)}${field_info(s, b)}`;
  }
  const z = s.zones.find((x) => x.id === view.selected_zone);
  if (z) return zone_info(s, z.id);
  return `<h3>Selection</h3><div class="muted">Click a dot, building or monster zone. Pick a building above, then click the map to place it (right-click / Esc cancels).</div>`;
}

export function render_panel(s: GameState, view: ViewState, speed: number, msg: string): string {
  return [
    header(s, speed),
    msg ? `<div class="msg">${esc(msg)}</div>` : "",
    repairs(s),
    resources(s),
    population(s),
    border_section(s),
    armory_section(s),
    tools_section(s),
    progress_section(s),
    jobs(s),
    build_menu(s, view),
    selection(s, view),
    `<h3>Game</h3><div class="row"><button data-action="save">Save</button><button data-action="load">Load</button><button data-action="new">New game</button></div>`,
  ].join("");
}

export function render_log(s: GameState): string {
  return s.log
    .slice(-12)
    .reverse()
    .map((e) => {
      const c = calendar(e.tick);
      return `<div class="log-${e.importance}"><span class="muted">Y${c.year} ${c.season.slice(0, 3)} ${c.day_of_season + 1}</span> ${esc(e.text)}</div>`;
    })
    .join("");
}
