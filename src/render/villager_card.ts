// Villager details as HTML: used by the selection panel and the hover tooltip so both stay in sync.
import { BUILDINGS, CONFIG, ITEMS, JOBS, NEEDS, TRAITS, def } from "../sim/content";
import { alive, is_soldier, satisfaction } from "../sim/queries";
import { item_power, power_of, weapon_of } from "../sim/systems/armory";
import { tool_of, tool_wear } from "../sim/systems/tools";
import { hero_title } from "../sim/systems/heroes";
import { acting_job } from "../sim/systems/work";
import { age_years } from "../sim/time";
import type { GameState, Villager } from "../sim/types";
import { bar, esc, n1 } from "./html";

const PICK_RADIUS = 1.5; // tiles: dots are small, so be forgiving

/** Nearest living villager within the pick radius of tile (x, y), or undefined. */
export function villager_near(s: GameState, x: number, y: number): Villager | undefined {
  let best: Villager | undefined;
  let best_d = PICK_RADIUS;
  for (const v of alive(s)) {
    const d = Math.hypot(v.x - x, v.y - y);
    if (d <= best_d) [best, best_d] = [v, d];
  }
  return best;
}

function building_name(s: GameState, id: number | null): string {
  const b = id === null ? undefined : s.buildings.find((x) => x.id === id);
  return b ? def(BUILDINGS, b.def_id).name : "—";
}

function job_line(s: GameState, v: Villager): string {
  if (v.death_tick !== null) return "deceased";
  const job = v.job_id ? def(JOBS, v.job_id) : null;
  const acting = acting_job(v, s);
  const doing = acting && job && acting.id !== job.id ? ` (as ${acting.name.toLowerCase()})` : "";
  const task = s.tasks.find((t) => t.villager_id === v.id)?.kind ?? "—";
  return `${job ? job.name : "Idle"}${doing} · ${task}`;
}

function gear(s: GameState, v: Villager): string {
  const w = weapon_of(s, v.id);
  const weapon = w
    ? `${def(ITEMS, w.def_id).name} <span class="muted">power ${n1(item_power(w))} · q${n1(w.quality)}</span>`
    : "—";
  const t = tool_of(s, v.id);
  const tool = t
    ? `${def(ITEMS, t.def_id).name} <span class="muted">×${n1(def(ITEMS, t.def_id).work_mult ?? 1)} · ${Math.round(tool_wear(t) * 100)}% left</span>`
    : "—";
  const rows = [`<tr><td>Tool</td><td>${tool}</td></tr>`, `<tr><td>Weapon</td><td>${weapon}</td></tr>`];
  if (is_soldier(v)) rows.push(`<tr><td>Power</td><td>${n1(power_of(s, v))}</td></tr>`);
  if (v.renown > 0)
    rows.push(`<tr><td>Renown</td><td>${n1(v.renown)} / ${CONFIG.heroes.renown_to_hero}</td></tr>`);
  return rows.join("");
}

/** Full card: identity, job, health, needs, equipment, traits, skills, home and work. */
export function villager_card(s: GameState, v: Villager): string {
  const title = hero_title(s, v.id);
  const needs = [...NEEDS.values()]
    .map((n) => `<tr><td>${n.name}</td><td>${bar(v.needs[n.id] ?? 0)}</td></tr>`)
    .join("");
  const traits = v.traits.map((t) => def(TRAITS, t).name).join(", ");
  const skills = Object.entries(v.skills)
    .map(([j, sk]) => `${def(JOBS, j).name} ${sk.level}`)
    .join(", ");
  const sex = v.sex === "f" ? "♀" : "♂";
  return `<h3>${esc(v.name)}${title ? ` <span class="hero">★ ${esc(title)}</span>` : ""}</h3>
    <div class="muted">${sex} ${age_years(v.birth_tick, s.world.tick)}y · ${v.origin} · ${job_line(s, v)}</div>
    <table><tr><td>Health</td><td>${bar(v.health)}</td></tr><tr><td>Satisfied</td><td>${bar(satisfaction(v))}</td></tr>${needs}
    ${gear(s, v)}
    <tr><td>Home</td><td>${building_name(s, v.home_id)}</td></tr><tr><td>Work</td><td>${building_name(s, v.workplace_id)}</td></tr></table>
    <div class="muted">Traits: ${traits || "—"}<br>Skills: ${skills || "—"}</div>`;
}
