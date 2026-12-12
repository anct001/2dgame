// Terrain for a big map. Zone tints (and, zoomed out, the whole terrain) come from cached images at
// one pixel per tile, scaled up crisp; they are rebuilt when the day, the zones or the selection
// change. Zoomed in, each visible tile also gets its dot (resource dots shrink as harvested),
// batched into one path per colour.
import { CONFIG, TERRAIN, def } from "../sim/content";
import type { GameState } from "../sim/types";
import { TILE, type Camera } from "./camera";
import {
  CLEARING_TINT,
  DANGER_TINT,
  SELECTED_ZONE_TINT,
  TERRAIN_COLOR,
  color_of,
} from "./palette";

/** Below this zoom the dots are too small to read: show the overview image instead. */
export const DOT_ZOOM = 0.6;
const OVERVIEW_DIM = 0.75;

export interface Visible {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

type RGBA = [number, number, number, number];
const parsed = new Map<string, RGBA>();
function rgba(css: string): RGBA {
  const hit = parsed.get(css);
  if (hit) return hit;
  let c: RGBA = [0, 0, 0, 1];
  const m = /rgba?\(([^)]+)\)/.exec(css);
  if (m) {
    const [r, g, b, a] = (m[1] ?? "").split(",").map(Number);
    c = [r ?? 0, g ?? 0, b ?? 0, a ?? 1];
  } else if (css.startsWith("#")) {
    const h = css.length === 4 ? [...css.slice(1)].map((d) => d + d).join("") : css.slice(1);
    c = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)).concat(1) as RGBA;
  }
  parsed.set(css, c);
  return c;
}

function tint_of(s: GameState, i: number, selected: number | null): RGBA | null {
  const zone = s.zones[s.tiles.zone[i] ?? 0];
  if (!zone) return null;
  if (zone.id === selected) return rgba(SELECTED_ZONE_TINT);
  if (zone.status === "cleared") return null;
  return rgba(zone.status === "clearing" ? CLEARING_TINT : DANGER_TINT);
}

let key = "";
let tint_img: HTMLCanvasElement | null = null;
let overview_img: HTMLCanvasElement | null = null;

function cache_key(s: GameState, selected: number | null): string {
  let cleared = 0;
  let clearing = 0;
  for (const z of s.zones) {
    if (z.status === "cleared") cleared++;
    else if (z.status === "clearing") clearing++;
  }
  const day = Math.floor(s.world.tick / CONFIG.time.ticks_per_day);
  return `${s.world.seed}|${day}|${cleared}|${clearing}|${selected}|${s.world.width}`;
}

function paint(img: HTMLCanvasElement, data: Uint8ClampedArray, w: number, h: number): void {
  img.width = w;
  img.height = h;
  const ctx = img.getContext("2d")!;
  const out = ctx.createImageData(w, h);
  out.data.set(data);
  ctx.putImageData(out, 0, 0);
}

function rebuild(s: GameState, selected: number | null): void {
  const { width: w, height: h } = s.world;
  const tint = new Uint8ClampedArray(w * h * 4);
  const over = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const [r, g, b] = rgba(color_of(TERRAIN_COLOR, s.tiles.terrain[i] ?? "terrain.grass"));
    const t = tint_of(s, i, selected);
    const a = t ? t[3] : 0;
    const o = i * 4;
    if (t) {
      tint[o] = t[0];
      tint[o + 1] = t[1];
      tint[o + 2] = t[2];
      tint[o + 3] = Math.round(a * 255);
    }
    over[o] = (r * (1 - a) + (t?.[0] ?? 0) * a) * OVERVIEW_DIM;
    over[o + 1] = (g * (1 - a) + (t?.[1] ?? 0) * a) * OVERVIEW_DIM;
    over[o + 2] = (b * (1 - a) + (t?.[2] ?? 0) * a) * OVERVIEW_DIM;
    over[o + 3] = 255;
  }
  tint_img ??= document.createElement("canvas");
  overview_img ??= document.createElement("canvas");
  paint(tint_img, tint, w, h);
  paint(overview_img, over, w, h);
}

const batches = new Map<string, number[]>();

function draw_dots(ctx: CanvasRenderingContext2D, s: GameState, vis: Visible): void {
  for (const list of batches.values()) list.length = 0;
  const w = s.world.width;
  for (let y = vis.y0; y <= vis.y1; y++)
    for (let x = vis.x0; x <= vis.x1; x++) {
      const i = y * w + x;
      const t = s.tiles.terrain[i] ?? "terrain.grass";
      const d = def(TERRAIN, t);
      const full = d.amount ? Math.max(0.25, (s.tiles.resource[i] ?? 0) / d.amount) : 0.6;
      const col = color_of(TERRAIN_COLOR, t);
      let list = batches.get(col);
      if (!list) batches.set(col, (list = []));
      list.push((x + 0.5) * TILE, (y + 0.5) * TILE, (d.resource ? 3 : 1.6) * full + 0.6);
    }
  for (const [col, list] of batches) {
    if (!list.length) continue;
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let k = 0; k < list.length; k += 3) {
      const x = list[k] ?? 0;
      const y = list[k + 1] ?? 0;
      const r = list[k + 2] ?? 0;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

/** Draws in world pixels: the caller has already applied the camera transform. */
export function draw_terrain(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  selected: number | null,
  cam: Camera,
  vis: Visible,
): void {
  const k = cache_key(s, selected);
  if (k !== key || !tint_img || !overview_img) {
    rebuild(s, selected);
    key = k;
  }
  const { width: w, height: h } = s.world;
  ctx.imageSmoothingEnabled = false;
  const dots = cam.zoom >= DOT_ZOOM;
  ctx.drawImage(dots ? tint_img! : overview_img!, 0, 0, w * TILE, h * TILE);
  if (dots) draw_dots(ctx, s, vis);
}
