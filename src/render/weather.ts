// Seasonal look, render-only (the sim's winter is food and firewood; this is just the picture):
// how much snow lies (it settles over the first days of winter and melts early in spring),
// falling snow on some winter days, and smoke puffs rising from chimneys and campfires.
import { calendar } from "../sim/time";
import type { GameState } from "../sim/types";
import { hash2 } from "./art/pixels";

/** Snow cover 0..1 by day of season: winter builds it up, spring melts it. Steps of a third. */
const SETTLE = [1 / 3, 2 / 3, 1];
const MELT = [2 / 3, 1 / 3, 0];
const SNOW_DAYS = 0.65; // share of winter days with snow falling
const FLAKE_AREA = 5000; // screen pixels per flake in a full snowfall
const SMOKE_MS = 2800; // one puff's rise

export function snow_level(s: GameState): number {
  const c = calendar(s.world.tick);
  if (c.season === "winter") return SETTLE[c.day_of_season] ?? 1;
  if (c.season === "spring") return MELT[c.day_of_season] ?? 0;
  return 0;
}

/** 0..1: how hard it is snowing now (some winter days are clear). */
export function snowfall(s: GameState): number {
  const c = calendar(s.world.tick);
  if (c.season !== "winter" || hash2(c.day, s.world.seed, 71) > SNOW_DAYS) return 0;
  return 0.5 + hash2(c.day, s.world.seed, 72) * 0.5;
}

const wrap = (v: number, m: number): number => ((v % m) + m) % m;

/** Falling flakes in screen pixels, fixed to the world so they pan with it; (ox, oy) = world origin. */
export function draw_snowfall(
  ctx: CanvasRenderingContext2D,
  amount: number,
  now: number,
  zoom: number,
  ox: number,
  oy: number,
): void {
  const { width: cw, height: ch } = ctx.canvas;
  const n = Math.round(((cw * ch) / FLAKE_AREA) * amount);
  const t = now / 1000;
  const px = Math.max(1, Math.round(zoom));
  for (let i = 0; i < n; i++) {
    const speed = (18 + hash2(i, 2, 73) * 26) * Math.max(1, zoom);
    const big = hash2(i, 4, 73) < 0.25 ? 1 : 0;
    ctx.globalAlpha = 0.55 + hash2(i, 5, 73) * 0.4;
    const x = wrap(hash2(i, 1, 73) * cw + ox * 0.9 + Math.sin(t * 1.3 + i) * 5 * zoom + t * 6 * zoom, cw);
    const y = wrap(hash2(i, 3, 73) * ch + oy * 0.9 + t * speed, ch);
    const size = px + big * px;
    // A faint blue-grey shadow keeps white flakes visible over white snow.
    ctx.fillStyle = "#7d8ea8";
    ctx.fillRect(Math.round(x) + px, Math.round(y) + px, size, size);
    ctx.fillStyle = "#f8fbff";
    ctx.fillRect(Math.round(x), Math.round(y), size, size);
  }
  ctx.globalAlpha = 1;
}

/** Puffs drifting up and right from (x, y), world pixels; `seed` desyncs neighbouring chimneys. */
export function draw_smoke(ctx: CanvasRenderingContext2D, x: number, y: number, now: number, seed: number, puffs: number) {
  const base = now / SMOKE_MS + hash2(seed, 0, 74);
  for (let k = 0; k < puffs; k++) {
    const p = wrap(base + k / puffs, 1);
    const size = Math.round(2 + p * 4);
    // Dark grey as it leaves the stack, paling as it spreads (readable over snow and over grass).
    ctx.fillStyle = p < 0.35 ? "#6e6e76" : p < 0.7 ? "#9a9aa2" : "#c4c4ca";
    ctx.globalAlpha = 0.8 * (1 - p * 0.85);
    const sx = x + Math.sin(p * 4 + seed) * 1.5 + p * p * 9;
    const sy = y - 1 - p * 20;
    ctx.fillRect(Math.round(sx - size / 2), Math.round(sy - size / 2), size, size);
  }
  ctx.globalAlpha = 1;
}

/** Puffs per chimney: more in the cold, when every hearth is lit. */
export const smoke_puffs = (s: GameState): number => (snow_level(s) > 0 ? 6 : 4);
