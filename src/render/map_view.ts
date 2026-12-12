// Canvas renderer: reads GameState, draws it through the camera. Never mutates the state. Zoomed in:
// painted ground, sprites sorted by row, time-of-day light. Zoomed out: the overview image with
// dots and outlines, which stay readable at any size.
import { BUILDINGS, def } from "../sim/content";
import { alive, footprint } from "../sim/queries";
import { is_tool } from "../sim/systems/tools";
import { border_contacts } from "../sim/systems/border";
import type { GameState } from "../sim/types";
import { TILE, type Camera } from "./camera";
import { shown_pos } from "./motion";
import { draw_ground } from "./ground_layer";
import { draw_light } from "./light_layer";
import { draw_scene } from "./scene_layer";
import { draw_snowfall, smoke_puffs, snow_level, snowfall } from "./weather";

/** Snow cover from which trees, roofs and rocks switch to their snowy sprites. */
const WINTER_SPRITES = 0.6;
import { DETAIL_ZOOM, draw_overview, draw_tint, type Visible } from "./terrain_layer";
import {
  BORDER_COLOR,
  BUILDING_COLOR,
  HERO_COLOR,
  JOB_COLOR,
  MONSTER_COLOR,
  color_of,
} from "./palette";

export { TILE };

export interface ViewState {
  selected_villager: number | null;
  selected_building: number | null;
  selected_zone: number | null;
  build_def: string | null;
  hover: [number, number] | null;
  hover_ok: boolean;
}

/** Changes only when zones or buildings do; the expensive overlays are rebuilt on change, not per frame. */
function layout_key(s: GameState): string {
  let cleared = 0;
  for (const z of s.zones) if (z.status === "cleared") cleared++;
  const last = s.buildings[s.buildings.length - 1];
  return `${s.world.seed}|${cleared}|${s.buildings.length}|${last?.id}|${last?.status}`;
}

// Frontier zones (attackable: touch cleared land), found in one pass over the map.
let frontier_key = "";
const frontier = new Set<number>();
function frontier_zones(s: GameState): Set<number> {
  const k = layout_key(s);
  if (k === frontier_key) return frontier;
  frontier.clear();
  const { width: w, height: h } = s.world;
  const zone = s.tiles.zone;
  const cleared = (j: number) => s.zones[zone[j] ?? -1]?.status === "cleared";
  for (let i = 0; i < zone.length; i++) {
    const z = s.zones[zone[i] ?? -1];
    if (!z || z.status === "cleared" || frontier.has(z.id)) continue;
    const x = i % w;
    if ((x > 0 && cleared(i - 1)) || (x < w - 1 && cleared(i + 1))) frontier.add(z.id);
    else if ((i >= w && cleared(i - w)) || (i < (h - 1) * w && cleared(i + w))) frontier.add(z.id);
  }
  frontier_key = k;
  return frontier;
}

// Border edges: [x1, y1, x2, y2] world-pixel segments between watched land and a raiding zone.
let edges_key = "";
let edges: number[] = [];
function border_edges(s: GameState): number[] {
  const k = `${layout_key(s)}|${Math.floor(s.world.tick / 24)}`;
  if (k === edges_key) return edges;
  const w = s.world.width;
  const zone = s.tiles.zone;
  const contacts = border_contacts(s);
  const out: number[] = [];
  for (const [zid, tiles] of contacts)
    for (const i of tiles) {
      const x = i % w;
      const y = (i - x) / w;
      const raider = (j: number) => zone[j] === zid;
      if (x < w - 1 && raider(i + 1))
        out.push((x + 1) * TILE, y * TILE, (x + 1) * TILE, (y + 1) * TILE);
      if (x > 0 && raider(i - 1)) out.push(x * TILE, y * TILE, x * TILE, (y + 1) * TILE);
      if (raider(i + w)) out.push(x * TILE, (y + 1) * TILE, (x + 1) * TILE, (y + 1) * TILE);
      if (raider(i - w)) out.push(x * TILE, y * TILE, (x + 1) * TILE, y * TILE);
    }
  edges = out;
  edges_key = k;
  return edges;
}

function draw_border(ctx: CanvasRenderingContext2D, s: GameState, px: number): void {
  const e = border_edges(s);
  ctx.strokeStyle = BORDER_COLOR;
  ctx.lineWidth = 1.5 * px;
  ctx.beginPath();
  for (let k = 0; k < e.length; k += 4) {
    ctx.moveTo(e[k] ?? 0, e[k + 1] ?? 0);
    ctx.lineTo(e[k + 2] ?? 0, e[k + 3] ?? 0);
  }
  ctx.stroke();
}

function draw_monsters(ctx: CanvasRenderingContext2D, s: GameState, vis: Visible): void {
  const attackable = frontier_zones(s);
  ctx.font = "9px monospace";
  ctx.textAlign = "center";
  for (const z of s.zones) {
    if (z.status === "cleared" || !z.monster_def_id || !on_screen(vis, z.cx, z.cy)) continue;
    const px = (z.cx + 0.5) * TILE;
    const py = (z.cy + 0.5) * TILE;
    ctx.fillStyle = MONSTER_COLOR;
    ctx.beginPath();
    ctx.arc(px, py, 4 + z.danger, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#000";
    ctx.fillText(String(z.danger), px, py + 3);
    const r = 7 + z.danger;
    if (z.status === "clearing") {
      ctx.strokeStyle = "#ffb347";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * z.clear_progress);
      ctx.stroke();
    } else if (attackable.has(z.id)) {
      // White ring = attackable (borders your territory).
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function draw_buildings(ctx: CanvasRenderingContext2D, s: GameState, view: ViewState): void {
  ctx.font = "bold 10px monospace";
  ctx.textAlign = "center";
  for (const b of s.buildings) {
    const d = def(BUILDINGS, b.def_id);
    const px = b.x * TILE + 1;
    const py = b.y * TILE + 1;
    const size = d.size * TILE - 2;
    const col = color_of(BUILDING_COLOR, b.def_id);
    const ruined = b.status === "ruined";
    ctx.globalAlpha = b.status === "constructing" ? 0.55 : ruined ? 0.4 : 1;
    ctx.setLineDash(b.status === "constructing" ? [3, 3] : ruined ? [2, 2] : []);
    ctx.strokeStyle = b.status === "damaged" || ruined ? MONSTER_COLOR : col;
    ctx.lineWidth = b.id === view.selected_building ? 2.5 : 1.5;
    ctx.strokeRect(px, py, size, size);
    ctx.fillStyle = col;
    ctx.fillText(d.name[0] ?? "?", px + size / 2, py + size / 2 + 4);
    if (b.status === "constructing" || b.upgrade_to) {
      ctx.fillRect(px, py + size - 2, size * b.build_progress, 2);
    }
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

/** Small per-id offset so villagers sharing a tile stay distinguishable (render-only). */
function jitter(id: number): [number, number] {
  const a = (id * 2.399) % (Math.PI * 2);
  return [Math.cos(a) * 3, Math.sin(a) * 3];
}

interface Frame {
  vis: Visible;
  /** World pixels per screen pixel, at least 1: keeps marks readable when zoomed out. */
  px: number;
  /** How far through the current tick we are (0–1), for sliding villagers between tiles. */
  alpha: number;
}

const on_screen = (vis: Visible, x: number, y: number, pad = 1): boolean =>
  x >= vis.x0 - pad && x <= vis.x1 + pad && y >= vis.y0 - pad && y <= vis.y1 + pad;

function draw_villagers(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  view: ViewState,
  f: Frame,
): void {
  const heroes = new Set(s.heroes.map((h) => h.villager_id));
  const armed = new Set(s.items.filter((it) => !is_tool(it)).map((it) => it.owner_villager_id));
  for (const v of alive(s)) {
    if (!on_screen(f.vis, v.x, v.y)) continue;
    const [jx, jy] = jitter(v.id);
    const [sx, sy] = shown_pos(s, v, f.alpha);
    const px = (sx + 0.5) * TILE + jx;
    const py = (sy + 0.5) * TILE + jy;
    ctx.fillStyle = color_of(JOB_COLOR, v.emergency_job ?? v.job_id);
    ctx.beginPath();
    ctx.arc(px, py, 3 * Math.min(f.px, 3), 0, Math.PI * 2);
    ctx.fill();
    if (heroes.has(v.id)) {
      ctx.strokeStyle = HERO_COLOR;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (armed.has(v.id)) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(px - 0.75, py - 0.75, 1.5, 1.5);
    }
    if (v.id === view.selected_villager) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function draw_preview(ctx: CanvasRenderingContext2D, view: ViewState): void {
  if (!view.build_def || !view.hover) return;
  const size = def(BUILDINGS, view.build_def).size;
  ctx.fillStyle = view.hover_ok ? "rgba(80, 255, 120, 0.25)" : "rgba(255, 60, 60, 0.3)";
  for (const [x, y] of footprint(view.hover[0], view.hover[1], size))
    ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
}

/** The tile range the camera shows, clamped to the map. */
function visible(s: GameState, cam: Camera, cw: number, ch: number): Visible {
  const { width: w, height: h } = s.world;
  return {
    x0: Math.max(0, Math.floor(cam.x / TILE)),
    y0: Math.max(0, Math.floor(cam.y / TILE)),
    x1: Math.min(w - 1, Math.floor((cam.x + cw / cam.zoom) / TILE)),
    y1: Math.min(h - 1, Math.floor((cam.y + ch / cam.zoom) / TILE)),
  };
}

function draw_far(ctx: CanvasRenderingContext2D, s: GameState, view: ViewState, f: Frame): void {
  draw_overview(ctx, s, view.selected_zone);
  draw_border(ctx, s, f.px);
  draw_monsters(ctx, s, f.vis);
  draw_buildings(ctx, s, view);
  draw_villagers(ctx, s, view, f);
}

function draw_near(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  view: ViewState,
  cam: Camera,
  f: Frame,
  ox: number,
  oy: number,
): void {
  draw_overview(ctx, s, view.selected_zone); // shows through until the ground chunks are painted
  const snow = snow_level(s);
  const now = performance.now();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  draw_ground(ctx, s, cam, ox, oy, snow);
  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, ox, oy);
  draw_scene(ctx, s, cam, {
    vis: f.vis,
    alpha: f.alpha,
    now,
    selected_villager: view.selected_villager,
    selected_building: view.selected_building,
    winter: snow >= WINTER_SPRITES,
    puffs: smoke_puffs(s),
  });
  draw_tint(ctx, s, view.selected_zone);
  draw_border(ctx, s, f.px);
  const fall = snowfall(s);
  if (fall > 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    draw_snowfall(ctx, fall, now, cam.zoom, ox, oy);
    ctx.setTransform(cam.zoom, 0, 0, cam.zoom, ox, oy);
  }
}

export function draw(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  view: ViewState,
  cam: Camera,
  alpha: number,
): void {
  const { width: cw, height: ch } = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, cw, ch);
  const f: Frame = { vis: visible(s, cam, cw, ch), px: Math.max(1, 1 / cam.zoom), alpha };
  // Whole screen pixels for the camera offset keep pixel art from shimmering while panning.
  const ox = Math.round(-cam.x * cam.zoom);
  const oy = Math.round(-cam.y * cam.zoom);
  const near = cam.zoom >= DETAIL_ZOOM;
  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, ox, oy);
  if (near) draw_near(ctx, s, view, cam, f, ox, oy);
  else draw_far(ctx, s, view, f);
  draw_preview(ctx, view);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  draw_light(ctx, s, cam, ox, oy, alpha, near);
}
