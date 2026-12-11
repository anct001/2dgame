// Canvas renderer: reads GameState, draws dots. Never mutates the state.
import { BUILDINGS, TERRAIN, def } from "../sim/content";
import { alive, footprint, idx } from "../sim/queries";
import { is_work_hour } from "../sim/time";
import { is_frontier } from "../sim/systems/military";
import type { GameState } from "../sim/types";
import {
  BUILDING_COLOR,
  CLEARING_TINT,
  SELECTED_ZONE_TINT,
  DANGER_TINT,
  JOB_COLOR,
  MONSTER_COLOR,
  NIGHT_TINT,
  TERRAIN_COLOR,
  color_of,
} from "./palette";

export const TILE = 14;

export interface ViewState {
  selected_villager: number | null;
  selected_building: number | null;
  selected_zone: number | null;
  build_def: string | null;
  hover: [number, number] | null;
  hover_ok: boolean;
}

function draw_terrain(ctx: CanvasRenderingContext2D, s: GameState, view: ViewState): void {
  const { width: w, height: h } = s.world;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = idx(s, x, y);
      const t = s.tiles.terrain[i] ?? "terrain.grass";
      const d = def(TERRAIN, t);
      const zone = s.zones[s.tiles.zone[i] ?? 0];
      if (zone && zone.status !== "cleared") {
        ctx.fillStyle = zone.status === "clearing" ? CLEARING_TINT : DANGER_TINT;
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
      if (zone && zone.id === view.selected_zone) {
        ctx.fillStyle = SELECTED_ZONE_TINT;
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
      // Resource tiles shrink as they are harvested.
      const full = d.amount ? Math.max(0.25, (s.tiles.resource[i] ?? 0) / d.amount) : 0.6;
      ctx.fillStyle = color_of(TERRAIN_COLOR, t);
      ctx.beginPath();
      ctx.arc(
        (x + 0.5) * TILE,
        (y + 0.5) * TILE,
        (d.resource ? 3 : 1.6) * full + 0.6,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
}

// Frontier status only changes when the sim advances, so recompute once per tick, not per frame.
let frontier_tick = -1;
let frontier_state: GameState | null = null;
const frontier = new Set<number>();
function frontier_zones(s: GameState): Set<number> {
  if (frontier_tick !== s.world.tick || frontier_state !== s) {
    frontier.clear();
    for (const z of s.zones) if (z.status !== "cleared" && is_frontier(s, z.id)) frontier.add(z.id);
    frontier_tick = s.world.tick;
    frontier_state = s;
  }
  return frontier;
}

function draw_monsters(ctx: CanvasRenderingContext2D, s: GameState): void {
  const attackable = frontier_zones(s);
  ctx.font = "9px monospace";
  ctx.textAlign = "center";
  for (const z of s.zones) {
    if (z.status === "cleared" || !z.monster_def_id) continue;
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
    ctx.globalAlpha = b.status === "constructing" ? 0.55 : 1;
    ctx.setLineDash(b.status === "constructing" ? [3, 3] : []);
    ctx.strokeStyle = b.status === "damaged" ? MONSTER_COLOR : col;
    ctx.lineWidth = b.id === view.selected_building ? 2.5 : 1.5;
    ctx.strokeRect(px, py, size, size);
    ctx.fillStyle = col;
    ctx.fillText(d.name[0] ?? "?", px + size / 2, py + size / 2 + 4);
    if (b.status === "constructing") {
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

function draw_villagers(ctx: CanvasRenderingContext2D, s: GameState, view: ViewState): void {
  for (const v of alive(s)) {
    const [jx, jy] = jitter(v.id);
    const px = (v.x + 0.5) * TILE + jx;
    const py = (v.y + 0.5) * TILE + jy;
    ctx.fillStyle = color_of(JOB_COLOR, v.job_id);
    ctx.beginPath();
    ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fill();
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

export function draw(ctx: CanvasRenderingContext2D, s: GameState, view: ViewState): void {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  draw_terrain(ctx, s, view);
  draw_monsters(ctx, s);
  draw_buildings(ctx, s, view);
  draw_villagers(ctx, s, view);
  if (!is_work_hour(s.world.tick)) {
    ctx.fillStyle = NIGHT_TINT;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  draw_preview(ctx, view);
}

export function tile_at(canvas: HTMLCanvasElement, ev: MouseEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  const sx = canvas.width / r.width;
  return [
    Math.floor(((ev.clientX - r.left) * sx) / TILE),
    Math.floor(((ev.clientY - r.top) * sx) / TILE),
  ];
}
