// Detailed view: sprites drawn row by row, back to front, so a tree in front hides the villager
// behind it and a house's roof rises over the tiles above its footprint. Reads state only; the
// per-tile sprite choice is cached and refreshed only when the tile's terrain or stock changes.
import { BUILDINGS, TERRAIN, def } from "../sim/content";
import { alive } from "../sim/queries";
import { is_tool } from "../sim/systems/tools";
import type { Building, GameState, Villager } from "../sim/types";
import { building_art, flame_art, monster_art, tile_art, villager_art, type Art } from "./art/atlas";
import { hash2, hex } from "./art/pixels";
import { TILE, type Camera } from "./camera";
import { shown_pos } from "./motion";
import { JOB_COLOR, MONSTER_COLOR, color_of } from "./palette";
import { draw_field } from "./field_view";
import { draw_smoke } from "./weather";
import { chimney_at } from "./art/cabin";
import type { Visible } from "./terrain_layer";

/** Rows below the view still drawn: tall sprites standing there reach up into it. */
const TALL_ROWS = 3;
const STEP_MS = 125; // walking frame length: two steps per tile at 4 ticks a second

export interface SceneFrame {
  vis: Visible;
  alpha: number;
  now: number;
  selected_villager: number | null;
  selected_building: number | null;
  /** Snowy sprites (winter, once the snow has settled). */
  winter: boolean;
  /** Smoke puffs per chimney. */
  puffs: number;
}

/** Smoke sources this frame: x, y (world px), seed, puffs. */
const smoke: number[] = [];
const AMOUNT = new Map([...TERRAIN.values()].map((d) => [d.id, d.amount ?? 0]));
const terrain_ids = new Map<string, number>();
let owner: GameState | null = null;
let t_sig = new Int32Array(0);
let t_art: (Art | null)[] = [];

function tile_sprite(s: GameState, i: number, x: number, y: number, winter: boolean): Art | null {
  if (owner !== s) {
    owner = s;
    t_sig = new Int32Array(s.tiles.terrain.length).fill(-1);
    t_art = new Array<Art | null>(s.tiles.terrain.length).fill(null);
  }
  const t = s.tiles.terrain[i] ?? "";
  let id = terrain_ids.get(t);
  if (id === undefined) terrain_ids.set(t, (id = terrain_ids.size + 1));
  const amount = AMOUNT.get(t) ?? 0;
  const full = amount ? Math.max(0, Math.min(1, (s.tiles.resource[i] ?? 0) / amount)) : 1;
  const sig = (id * 8 + Math.ceil(full * 5)) * 2 + (winter ? 1 : 0);
  if (t_sig[i] !== sig) {
    t_sig[i] = sig;
    t_art[i] = tile_art(t, x, y, full, winter);
  }
  return t_art[i] ?? null;
}

function draw_tile_row(ctx: CanvasRenderingContext2D, s: GameState, y: number, x0: number, x1: number, winter: boolean) {
  const w = s.world.width;
  for (let x = x0; x <= x1; x++) {
    const a = tile_sprite(s, y * w + x, x, y, winter);
    if (!a) continue;
    const jx = Math.round((hash2(x, y, 5) - 0.5) * 4);
    const jy = Math.round((hash2(x, y, 6) - 0.5) * 3);
    ctx.drawImage(a.c, x * TILE + TILE / 2 - a.s.ax + jx, (y + 1) * TILE - 2 - a.s.ay + jy);
  }
}

function draw_building(ctx: CanvasRenderingContext2D, b: Building, f: SceneFrame): void {
  const size = def(BUILDINGS, b.def_id).size;
  const a = building_art(b.def_id, Math.floor(f.now / 260), f.winter);
  const x = b.x * TILE;
  const bottom = (b.y + size) * TILE;
  if (a) {
    ctx.globalAlpha = b.status === "ruined" ? 0.4 : b.status === "constructing" || b.status === "planned" ? 0.55 : 1;
    const top = bottom - 1 - a.s.ay;
    ctx.drawImage(a.c, x + (size * TILE - a.s.w) / 2, top);
    ctx.globalAlpha = 1;
    if (b.def_id === "building.campfire" && b.status === "active") {
      const fl = flame_art(Math.floor(f.now / 110));
      ctx.drawImage(fl.c, x + TILE / 2 - fl.s.ax, bottom - 5 - fl.s.ay);
      smoke.push(x + TILE / 2, bottom - 15, b.id, 3);
    }
    const ch = b.status === "active" ? chimney_at(b.def_id, size) : null;
    if (ch) smoke.push(x + (size * TILE - a.s.w) / 2 + ch[0], top + ch[1], b.id, f.puffs);
    if (b.status === "damaged" || b.status === "ruined") {
      ctx.fillStyle = MONSTER_COLOR;
      ctx.fillRect(x + size * TILE - 5, top + 3, 3, 3);
    }
  }
  if (b.status === "constructing" || b.upgrade_to) {
    ctx.fillStyle = "#ffb347";
    ctx.fillRect(x, bottom + 1, size * TILE * b.build_progress, 2);
  }
  if (b.id === f.selected_building) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.strokeRect(x + 0.5, b.y * TILE + 0.5, size * TILE - 1, size * TILE - 1);
    ctx.setLineDash([]);
  }
}

interface Shown {
  v: Villager;
  x: number;
  y: number;
  moving: boolean;
}

const pool: Shown[] = [];
const v_rows: Shown[][] = [];
const b_rows: Building[][] = [];
const facing_left = new Map<number, boolean>();
const job_ids = new Map<string, number>();
const v_cache = new Map<number, Art>();
const heroes = new Set<number>();
const armed = new Set<number>();

function villager_sprite(v: Villager, job: string, frame: number, left: boolean): Art {
  let j = job_ids.get(job);
  if (j === undefined) job_ids.set(job, (j = job_ids.size));
  const skin = v.id % 3;
  const hair = Math.floor(hash2(v.id, 0, 3) * 5);
  const arm = armed.has(v.id);
  const hero = heroes.has(v.id);
  const key = ((((j * 3 + skin) * 5 + hair) * 2 + frame) * 4 + (arm ? 2 : 0) + (hero ? 1 : 0)) * 2 + (left ? 1 : 0);
  let a = v_cache.get(key);
  if (!a) {
    const look = { shirt: hex(color_of(JOB_COLOR, job)), skin, hair, frame, armed: arm, hero };
    a = villager_art(look, job, left);
    v_cache.set(key, a);
  }
  return a;
}

function draw_villager(ctx: CanvasRenderingContext2D, p: Shown, f: SceneFrame): void {
  const v = p.v;
  const ang = (v.id * 2.399) % (Math.PI * 2);
  const frame = p.moving ? Math.floor(f.now / STEP_MS) % 2 : 0;
  const a = villager_sprite(v, v.emergency_job ?? v.job_id ?? "idle", frame, facing_left.get(v.id) ?? false);
  const fx = (p.x + 0.5) * TILE + Math.round(Math.cos(ang) * 3);
  const fy = (p.y + 1) * TILE - 3 + Math.round(Math.sin(ang) * 2);
  if (v.id === f.selected_villager) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 6, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.drawImage(a.c, Math.round(fx - a.s.ax), Math.round(fy - a.s.ay - frame));
}

function bucket(s: GameState, f: SceneFrame, y_end: number): void {
  const { vis, alpha } = f;
  for (let y = vis.y0; y <= y_end; y++) {
    (v_rows[y] ??= []).length = 0;
    (b_rows[y] ??= []).length = 0;
  }
  for (const b of s.buildings) {
    const size = def(BUILDINGS, b.def_id).size;
    const row = b.y + size - 1;
    if (row < vis.y0 || row > y_end || b.x + size < vis.x0 - 1 || b.x > vis.x1 + 1) continue;
    b_rows[row]?.push(b);
  }
  let n = 0;
  for (const v of alive(s)) {
    if (v.x < vis.x0 - 1 || v.x > vis.x1 + 1 || v.y < vis.y0 - 1 || v.y > y_end + 1) continue;
    const [sx, sy] = shown_pos(s, v, alpha);
    const row = Math.round(sy);
    if (row < vis.y0 || row > y_end) continue;
    const p = (pool[n++] ??= { v, x: 0, y: 0, moving: false });
    p.v = v;
    p.x = sx;
    p.y = sy;
    p.moving = sx !== v.x || sy !== v.y;
    if (sx !== v.x) facing_left.set(v.id, sx > v.x);
    v_rows[row]?.push(p);
  }
}

function draw_monster_row(ctx: CanvasRenderingContext2D, s: GameState, y: number, f: SceneFrame) {
  for (const z of s.zones) {
    if (z.cy !== y || z.status === "cleared" || !z.monster_def_id) continue;
    if (z.cx < f.vis.x0 - 2 || z.cx > f.vis.x1 + 2) continue;
    const a = monster_art(z.danger);
    const fx = (z.cx + 0.5) * TILE;
    const fy = (z.cy + 1) * TILE - 2;
    ctx.drawImage(a.c, fx - a.s.ax, fy - a.s.ay);
    if (z.status === "clearing") {
      ctx.strokeStyle = "#ffb347";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx, fy - a.s.ay / 2, a.s.w * 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * z.clear_progress);
      ctx.stroke();
    }
    ctx.font = "bold 8px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#1a1c22";
    ctx.fillText(`☠${z.danger}`, fx + 1, fy - a.s.ay - 1);
    ctx.fillStyle = "#ffd84a";
    ctx.fillText(`☠${z.danger}`, fx, fy - a.s.ay - 2);
  }
}

/** Draws in world pixels (the caller has applied the camera transform). */
export function draw_scene(ctx: CanvasRenderingContext2D, s: GameState, cam: Camera, f: SceneFrame): void {
  const { vis } = f;
  const y_end = Math.min(s.world.height - 1, vis.y1 + TALL_ROWS);
  const x0 = Math.max(0, vis.x0 - 1);
  const x1 = Math.min(s.world.width - 1, vis.x1 + 1);
  heroes.clear();
  for (const h of s.heroes) heroes.add(h.villager_id);
  armed.clear();
  for (const it of s.items) if (!is_tool(it) && it.owner_villager_id !== null) armed.add(it.owner_villager_id);
  ctx.imageSmoothingEnabled = cam.zoom < 1;
  for (const b of s.buildings) if (b.field) draw_field(ctx, b, def(BUILDINGS, b.def_id).size, f.winter);
  smoke.length = 0;
  bucket(s, f, y_end);
  for (let y = vis.y0; y <= y_end; y++) {
    draw_tile_row(ctx, s, y, x0, x1, f.winter);
    for (const b of b_rows[y] ?? []) draw_building(ctx, b, f);
    for (const p of v_rows[y] ?? []) draw_villager(ctx, p, f);
    draw_monster_row(ctx, s, y, f);
  }
  // Smoke last: it drifts over roofs and treetops.
  for (let k = 0; k < smoke.length; k += 4)
    draw_smoke(ctx, smoke[k] ?? 0, smoke[k + 1] ?? 0, f.now, smoke[k + 2] ?? 0, smoke[k + 3] ?? 0);
}
