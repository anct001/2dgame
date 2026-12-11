// Side panel + event log as HTML strings. Buttons carry data-action; main.ts handles them.
import { is_unlocked } from "../sim/actions";
import { BUILDINGS, JOBS, NEEDS, RESOURCES, STAGES, TRAITS, def } from "../sim/content";
import {
  alive,
  avg_satisfaction,
  can_afford,
  capacity,
  satisfaction,
  full_resources,
  unworked_resources,
} from "../sim/queries";
import { firewood_per_day, fuel_stock, winter_need } from "../sim/systems/firewood";
import { needs_repair, repair_cost, repair_queue } from "../sim/repairs";
import { age_years, calendar } from "../sim/time";
import type { GameState, ResMap, Villager } from "../sim/types";
import { BUILDING_COLOR, JOB_COLOR, RESOURCE_COLOR, color_of } from "./palette";
import type { ViewState } from "./map_view";
import { bar, dot, esc, n0, n1 } from "./html";
import { armory_section, border_section, villager_military, zone_info } from "./panel_military";

export const SPEEDS = [0, 1, 2, 5, 20] as const;

const cost_text = (c: ResMap) =>
  Object.entries(c)
    .map(([r, n]) => `${n} ${def(RESOURCES, r).name.toLowerCase()}`)
    .join(", ") || "free";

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
  return `<h3>Stock</h3><table>${rows.join("")}</table>${firewood_line(s)}`;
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
      const locked = !is_unlocked(s, b.id);
      const poor = !can_afford(s, b.cost);
      const title = locked ? `Unlocks at ${b.unlock_stage}` : cost_text(b.cost);
      return `<button data-action="build" data-arg="${b.id}" class="build ${view.build_def === b.id ? "on" : ""}"
        ${locked || poor ? "disabled" : ""} title="${title}">${dot(color_of(BUILDING_COLOR, b.id))}${b.name}<small>${locked ? "🔒" : esc(cost_text(b.cost))}</small></button>`;
    });
  return `<h3>Build</h3><div class="grid">${items.join("")}</div>`;
}

function selection(s: GameState, view: ViewState): string {
  const v = s.villagers.find((x) => x.id === view.selected_villager);
  if (v) {
    const needs = [...NEEDS.values()]
      .map((n) => `<tr><td>${n.name}</td><td>${bar(v.needs[n.id] ?? 0)}</td></tr>`)
      .join("");
    const traits = v.traits.map((t) => def(TRAITS, t).name).join(", ");
    const skills = Object.entries(v.skills)
      .map(([j, sk]) => `${def(JOBS, j).name} ${sk.level}`)
      .join(", ");
    const task = s.tasks.find((t) => t.villager_id === v.id)?.kind ?? "—";
    const status =
      v.death_tick !== null
        ? "deceased"
        : `${v.job_id ? def(JOBS, v.job_id).name : "Idle"} · ${task}`;
    return `<h3>${esc(v.name)}</h3><div class="muted">${v.sex === "f" ? "♀" : "♂"} ${age_years(v.birth_tick, s.world.tick)}y · ${v.origin} · ${status}</div>
      <table><tr><td>Health</td><td>${bar(v.health)}</td></tr><tr><td>Satisfied</td><td>${bar(satisfaction(v))}</td></tr>${needs}</table>
      <div class="muted">Traits: ${traits || "—"}<br>Skills: ${skills || "—"}</div>${villager_military(s, v)}`;
  }
  const b = s.buildings.find((x) => x.id === view.selected_building);
  if (b) {
    const d = def(BUILDINGS, b.def_id);
    const extra = needs_repair(b)
      ? `<button data-action="repair" data-arg="${b.id}">Repair <small>${esc(cost_text(repair_cost(b)))}</small></button>`
      : "";
    const progress = b.status === "constructing" ? ` ${Math.round(b.build_progress * 100)}%` : "";
    return `<h3>${d.name}</h3><div class="muted">${b.status}${progress} · condition ${Math.round(b.condition * 100)}%</div>${extra}`;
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
