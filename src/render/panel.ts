// Side panel + event log as HTML strings. Buttons carry data-action; main.ts handles them.
import { is_unlocked } from "../sim/actions";
import { available_soldiers, clear_duration_ticks, is_frontier } from "../sim/systems/military";
import {
  border_contacts,
  border_length,
  daily_raid_risk,
  defense,
  raid_strength,
} from "../sim/systems/border";
import {
  BUILDINGS,
  CONFIG,
  JOBS,
  MONSTERS,
  NEEDS,
  RESOURCES,
  STAGES,
  TRAITS,
  def,
} from "../sim/content";
import { alive, avg_satisfaction, can_afford, capacity, satisfaction } from "../sim/queries";
import { age_years, calendar } from "../sim/time";
import type { GameState, ResMap } from "../sim/types";
import { BUILDING_COLOR, JOB_COLOR, RESOURCE_COLOR, color_of } from "./palette";
import type { ViewState } from "./map_view";

export const SPEEDS = [0, 1, 2, 5, 20] as const;

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const n0 = (v: number) => Math.floor(v).toString();
const dot = (col: string) => `<span class="dot" style="background:${col}"></span>`;
const bar = (v: number) =>
  `<span class="bar"><span style="width:${Math.round(v)}%;background:${v < 30 ? "#e55" : v < 60 ? "#eb5" : "#5c7"}"></span></span>`;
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
  const rows = [...RESOURCES.values()].map(
    (r) =>
      `<tr><td>${dot(color_of(RESOURCE_COLOR, r.id))}${r.name}</td><td class="num">${n0(s.stock[r.id] ?? 0)}</td><td class="muted">/ ${capacity(s, r.id)}</td></tr>`,
  );
  return `<h3>Stock</h3><table>${rows.join("")}</table>`;
}

function border(s: GameState): string {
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
    <tr><td>Defense</td><td class="num">${def_now} vs ${strongest}${warn}</td></tr></table>
    <div class="muted">Guards (Soldiers at home) and watchtowers add defense.</div>`;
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

function jobs(s: GameState): string {
  const pop = alive(s);
  const idle = pop.filter((v) => v.job_id === null).length;
  const rows = [...JOBS.values()].map((j) => {
    const count = pop.filter((v) => v.job_id === j.id).length;
    return `<tr><td>${dot(color_of(JOB_COLOR, j.id))}${j.name}</td><td class="num">${count}</td>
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

function zone_info(s: GameState, zone_id: number): string {
  const z = s.zones.find((x) => x.id === zone_id);
  if (!z) return "";
  if (z.status === "cleared")
    return `<h3>Zone</h3><div class="muted">Cleared — safe to build.</div>`;
  const monster = z.monster_def_id ? def(MONSTERS, z.monster_def_id).name : "Unknown";
  const days = clear_duration_ticks(z) / CONFIG.time.ticks_per_day;
  const head = `<h3>${monster} · danger ${z.danger}</h3>`;
  if (z.status === "clearing")
    return `${head}<div class="muted">${z.squad.length} soldiers fighting</div><table><tr><td>Progress</td><td>${bar(z.clear_progress * 100)}</td></tr></table>`;
  const free = available_soldiers(s).length;
  const frontier = is_frontier(s, z.id);
  const ok = frontier && free >= z.monster_strength;
  const why = !frontier
    ? "Must border your territory."
    : !ok
      ? "Not enough free soldiers — assign more Soldiers in Jobs."
      : "";
  const hp = z.danger * CONFIG.military.health_cost_per_danger;
  return `${head}<div class="muted">Needs ${z.monster_strength} soldiers (${free} free) · ~${days} day(s) · −${hp} health each</div>
    <button data-action="clear" data-arg="${z.id}" ${ok ? "" : "disabled"}>Send soldiers</button>
    ${why ? `<div class="muted">${why}</div>` : ""}`;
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
      <div class="muted">Traits: ${traits || "—"}<br>Skills: ${skills || "—"}</div>`;
  }
  const b = s.buildings.find((x) => x.id === view.selected_building);
  if (b) {
    const d = def(BUILDINGS, b.def_id);
    const extra =
      b.status === "damaged"
        ? `<button data-action="repair" data-arg="${b.id}">Repair</button>`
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
    resources(s),
    population(s),
    border(s),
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
