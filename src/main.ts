// Browser entry: game loop, input, save/load. Glue only — rules live in src/sim.
import {
  change_job_count,
  check_placement,
  clear_zone,
  place_building,
  repair_all,
  repair_building,
  set_field_plan,
  build_fence,
  upgrade_building,
  set_research,
} from "./sim/actions";
import { CONFIG } from "./sim/content";
import { deserialize, serialize } from "./sim/save";
import { new_game, step } from "./sim/sim";
import type { GameState } from "./sim/types";
import { draw, type ViewState } from "./render/map_view";
import { attach_camera, center_on, clamp, fit_width, new_camera, tile_at } from "./render/camera";
import { before_step } from "./render/motion";
import { villager_card, villager_near } from "./render/villager_card";
import { SPEEDS, render_log, render_panel } from "./render/panel";
import "./style.css";

const SAVE_KEY = "2dgame.save";
const BASE_TICKS_PER_SEC = 4;
const MAX_TICKS_PER_FRAME = 240;
const PANEL_REFRESH_MS = 200;

const canvas = document.querySelector<HTMLCanvasElement>("#map")!;
const panel = document.querySelector<HTMLElement>("#panel")!;
const log_el = document.querySelector<HTMLElement>("#log")!;
const tooltip = document.querySelector<HTMLElement>("#tooltip")!;
let mouse: { x: number; y: number } | null = null;

/** Show the hovered villager's card next to the cursor (hidden while placing buildings). */
function update_tooltip(): void {
  const v = view.hover && !view.build_def ? villager_near(state, ...view.hover) : undefined;
  if (!v || !mouse) {
    tooltip.hidden = true;
    return;
  }
  tooltip.innerHTML = villager_card(state, v);
  tooltip.hidden = false;
  const pad = 14;
  const x =
    mouse.x + pad + tooltip.offsetWidth > innerWidth
      ? mouse.x - pad - tooltip.offsetWidth
      : mouse.x + pad;
  const y = Math.min(mouse.y + pad, innerHeight - tooltip.offsetHeight - 4);
  tooltip.style.left = `${Math.max(4, x)}px`;
  tooltip.style.top = `${Math.max(4, y)}px`;
}
const ctx = canvas.getContext("2d")!;

let state: GameState = load_or_new();
let speed: number = 1;
let message = "";
let acc = 0;
let last = performance.now();
let last_panel = 0;
const view: ViewState = {
  selected_villager: null,
  selected_building: null,
  selected_zone: null,
  build_def: null,
  hover: null,
  hover_ok: false,
};

const cam = new_camera(state.world.width, state.world.height);
const cam_ctl = attach_camera(canvas, cam);

/** The canvas fills its CSS box; the camera only shows part of a big map. */
function resize(): void {
  canvas.width = Math.max(1, canvas.clientWidth);
  canvas.height = Math.max(1, canvas.clientHeight);
  cam.map_w = state.world.width;
  cam.map_h = state.world.height;
  clamp(cam, canvas);
}

/** Tiles across the start view: the camp and the beach and woods around it. */
const START_VIEW_TILES = 60;
/** On a narrow screen show fewer tiles rather than drop below the pixel-art detail zoom. */
const START_MIN_ZOOM = 0.8;

/** Look at the wreck camp (the start, and the first building of every game). */
function center_on_camp(): void {
  const camp = state.buildings[0];
  if (camp) center_on(cam, canvas, camp.x, camp.y);
}

/** A fresh view of the camp at the start zoom (new game, load, page open). */
function start_view(): void {
  fit_width(cam, canvas, START_VIEW_TILES);
  cam.zoom = Math.max(cam.zoom, START_MIN_ZOOM);
  center_on_camp();
}

function load_or_new(): GameState {
  const saved = localStorage.getItem(SAVE_KEY);
  if (saved) {
    try {
      return deserialize(saved);
    } catch (e) {
      console.warn("Ignoring bad save:", e);
    }
  }
  return new_game((Math.random() * 2 ** 32) >>> 0);
}

function flash(text: string): void {
  message = text;
  last_panel = 0;
}

function tick_frame(now: number): void {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  acc += dt * BASE_TICKS_PER_SEC * speed;
  let n = 0;
  while (acc >= 1 && n < MAX_TICKS_PER_FRAME) {
    before_step(state);
    step(state);
    acc -= 1;
    n++;
    if (state.world.tick % CONFIG.time.ticks_per_day === 0)
      localStorage.setItem(SAVE_KEY, serialize(state));
  }
  if (n === MAX_TICKS_PER_FRAME) acc = 0;
  draw(ctx, state, view, cam, acc);
  if (now - last_panel > PANEL_REFRESH_MS) {
    panel.innerHTML = render_panel(state, view, speed, message);
    log_el.innerHTML = render_log(state);
    update_tooltip();
    last_panel = now;
  }
  requestAnimationFrame(tick_frame);
}

function handle_action(action: string, arg: string, delta: number): void {
  if (action === "speed") speed = Number(arg);
  else if (action === "build") view.build_def = view.build_def === arg ? null : arg;
  else if (action === "job") {
    const r = change_job_count(state, arg, delta > 0 ? 1 : -1);
    if (!r.ok) flash(r.reason);
  } else if (action === "clear") {
    const r = clear_zone(state, Number(arg));
    flash(r.ok ? "" : r.reason);
  } else if (action === "repair_all") {
    const n = repair_all(state);
    flash(n ? `Repaired ${n} building(s).` : "Not enough resources.");
  } else if (action === "upgrade") {
    const r = upgrade_building(state, Number(arg));
    flash(r.ok ? "Upgrade planned: builders will do it." : r.reason);
  } else if (action === "fence") {
    const r = build_fence(state, Number(arg));
    flash(r.ok ? "Field fenced." : r.reason);
  } else if (action === "field_plan") {
    const [id, plan] = arg.split(":");
    const r = set_field_plan(state, Number(id), plan ?? "auto");
    if (!r.ok) flash(r.reason);
  } else if (action === "research") {
    const r = set_research(state, state.progress.research === arg ? null : arg);
    if (!r.ok) flash(r.reason);
  } else if (action === "repair") {
    const r = repair_building(state, Number(arg));
    flash(r.ok ? "Repaired." : r.reason);
  } else if (action === "save") {
    localStorage.setItem(SAVE_KEY, serialize(state));
    flash("Saved.");
  } else if (action === "load") {
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved) state = deserialize(saved);
    flash(saved ? "Loaded." : "No save found.");
    resize();
    start_view();
  } else if (action === "new" && confirm("Start a new game? Unsaved progress is lost.")) {
    state = new_game((Math.random() * 2 ** 32) >>> 0);
    view.selected_villager = view.selected_building = view.selected_zone = null;
    resize();
    start_view();
  }
  last_panel = 0;
}

// pointerdown, not click: the panel re-renders every 200 ms and could swallow a click.
panel.addEventListener("pointerdown", (ev) => {
  const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>("button[data-action]");
  if (!btn || btn.disabled) return;
  handle_action(btn.dataset.action ?? "", btn.dataset.arg ?? "", Number(btn.dataset.delta ?? 0));
});

canvas.addEventListener("mousemove", (ev) => {
  const hover = tile_at(canvas, cam, ev);
  view.hover = hover;
  mouse = { x: ev.clientX, y: ev.clientY };
  if (view.build_def) view.hover_ok = check_placement(state, view.build_def, ...hover).ok;
  update_tooltip();
});
canvas.addEventListener("mouseleave", () => {
  view.hover = null;
  mouse = null;
  update_tooltip();
});
canvas.addEventListener("contextmenu", (ev) => {
  ev.preventDefault();
  view.build_def = null;
});

canvas.addEventListener("click", (ev) => {
  if (cam_ctl.dragged()) return; // the end of a pan, not a pick
  const [x, y] = tile_at(canvas, cam, ev);
  if (view.build_def) {
    const r = place_building(state, view.build_def, x, y);
    flash(r.ok ? "" : r.reason);
    if (r.ok && !ev.shiftKey) view.build_def = null; // shift-click to place several
    return;
  }
  const near = villager_near(state, x, y);
  view.selected_villager = near?.id ?? null;
  const bid = state.tiles.building[y * state.world.width + x] ?? null;
  view.selected_building = near ? null : bid;
  view.selected_zone =
    near || bid !== null ? null : (state.tiles.zone[y * state.world.width + x] ?? null);
  last_panel = 0;
});

window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") view.build_def = null;
  else if (ev.key === "Home" || ev.key === "c") center_on_camp();
  else if (ev.key === " ") {
    ev.preventDefault();
    speed = speed === 0 ? 1 : 0;
  } else if (/^[0-4]$/.test(ev.key)) speed = SPEEDS[Number(ev.key)] ?? 1;
  last_panel = 0;
});

window.addEventListener("resize", resize);
resize();
start_view();
requestAnimationFrame(tick_frame);
