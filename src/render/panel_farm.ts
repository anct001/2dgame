// Field details for the selection panel: crop, growth, fertility, and the crop plan buttons.
import { CONFIG, CROPS, RESOURCES, def } from "../sim/content";
import { days_to_ripe, field_task } from "../sim/farming";
import { calendar } from "../sim/time";
import { rabbits_near } from "../sim/field_pests";
import { can_afford } from "../sim/queries";
import type { Building, Field, GameState } from "../sim/types";
import { cost_text, esc, n0, n1 } from "./html";

const TASK_TEXT = {
  plow: "farmers are plowing",
  sow: "farmers are sowing",
  tend: "needs today's tending",
  harvest: "farmers are harvesting",
};

function status_line(s: GameState, b: Building, f: Field): string {
  const crop = f.crop_id ? def(CROPS, f.crop_id) : null;
  const today = calendar(s.world.tick).day;
  if (f.stage === "growing" && crop) {
    const left = days_to_ripe(crop, today, f.growth);
    const when = left === null ? "waits for spring" : `ripe in ~${left} day(s)`;
    return `${crop.name} growing ${Math.round(f.growth * 100)}% · ${when}`;
  }
  if (f.stage === "ripe" && crop) {
    const res = def(RESOURCES, crop.output).name.toLowerCase();
    const stuck = field_task(s, b) === null ? ` · <span class="warn">no storage room</span>` : "";
    return `${crop.name} ripe: ${n0(f.ripe_amount)} ${res} left, rots in ${CONFIG.farming.ripe_max_days - f.ripe_days} day(s)${stuck}`;
  }
  return f.stage === "plowed" ? "Plowed, ready to sow" : "Fallow (resting)";
}

/** Rabbits (codex i20) and the fence that keeps them out. */
function fence_line(s: GameState, b: Building, f: Field): string {
  const R = CONFIG.farming.rabbits;
  if (f.fenced) return `<div class="muted">Fenced: rabbits stay out</div>`;
  const near = rabbits_near(s, b);
  const risk = near
    ? `<span class="warn">Rabbits nearby: harvest ×${R.yield_mult}</span>`
    : `<span class="muted">No rabbits nearby</span>`;
  const cost = cost_text(R.fence_cost);
  return `<div>${risk} <button data-action="fence" data-arg="${b.id}" ${can_afford(s, R.fence_cost) ? "" : "disabled"}>Fence <small>${esc(cost)}</small></button></div>`;
}

/** HTML block for a selected field. */
export function field_info(s: GameState, b: Building): string {
  const f = b.field;
  if (!f) return "";
  const task = field_task(s, b);
  const doing = task ? TASK_TEXT[task] : f.stage === "growing" ? "tended; farmers forage" : "idle";
  const plans = [["auto", "Auto"], ...[...CROPS.values()].map((c) => [c.id, c.name])];
  const buttons = plans
    .map(
      ([id, name]) =>
        `<button data-action="field_plan" data-arg="${b.id}:${id}" class="${f.plan === id ? "on" : ""}">${name}</button>`,
    )
    .join("");
  const last = f.last_crop ? ` · last: ${def(CROPS, f.last_crop).name}` : "";
  const weather =
    f.yield_mult !== 1 && f.stage === "growing" ? ` · harvest ×${n1(f.yield_mult)}` : "";
  return `<div>${status_line(s, b, f)}</div>
    ${fence_line(s, b, f)}
    <div class="muted">Fertility ${n0(f.fertility * 100)}%${last}${weather} · ${doing}</div>
    <div class="muted">Next crop (Auto rotates and sows beans on tired soil):</div>
    <div class="grid">${buttons}</div>`;
}
