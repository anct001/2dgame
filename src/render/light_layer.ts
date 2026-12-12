// Time of day: a warm wash at dawn and dusk, deep blue at night. In the detailed view the night
// has pools of firelight around campfires, the wreck camp and lived-in homes. Screen pixels.
import { BUILDINGS, CONFIG, def } from "../sim/content";
import type { GameState } from "../sim/types";
import { TILE, type Camera } from "./camera";

type Sky = [number, number, number, number]; // r, g, b, alpha

/** [hour, sky] keyframes over one day; the sky between them is interpolated. */
const SKY: [number, Sky][] = [
  [0, [16, 22, 58, 0.55]],
  [4.5, [16, 22, 58, 0.55]],
  [5.5, [90, 60, 110, 0.32]],
  [6.5, [255, 150, 90, 0.16]],
  [8, [255, 220, 160, 0]],
  [17, [255, 200, 140, 0]],
  [18.5, [255, 140, 60, 0.16]],
  [19.5, [170, 80, 100, 0.3]],
  [21, [16, 22, 58, 0.55]],
  [24, [16, 22, 58, 0.55]],
];

/** Light radius in tiles by building; homes glow only a little (window light). */
const LIGHTS: Record<string, number> = {
  "building.campfire": 5,
  "building.wreck_camp": 3.5,
  "building.smithy": 3,
  "building.bakery": 2.5,
  "building.charcoal_kiln": 2.5,
  "building.tent": 1.6,
  "building.hut": 2,
  "building.house": 2.4,
  "building.stone_house": 2.4,
};

export function sky_at(hour: number): Sky {
  for (let k = 1; k < SKY.length; k++) {
    const [h1, b] = SKY[k]!;
    const [h0, a] = SKY[k - 1]!;
    if (hour > h1) continue;
    const t = (hour - h0) / (h1 - h0 || 1);
    return [0, 1, 2, 3].map((i) => a[i]! + (b[i]! - a[i]!) * t) as Sky;
  }
  return SKY[0]![1];
}

let light: HTMLCanvasElement | null = null;

function lit_night(ctx: CanvasRenderingContext2D, s: GameState, cam: Camera, ox: number, oy: number, css: string) {
  const { width: cw, height: ch } = ctx.canvas;
  light ??= document.createElement("canvas");
  if (light.width !== cw || light.height !== ch) {
    light.width = cw;
    light.height = ch;
  }
  const l = light.getContext("2d")!;
  l.globalCompositeOperation = "source-over";
  l.clearRect(0, 0, cw, ch);
  l.fillStyle = css;
  l.fillRect(0, 0, cw, ch);
  l.globalCompositeOperation = "destination-out";
  const z = cam.zoom;
  for (const b of s.buildings) {
    const r_tiles = LIGHTS[b.def_id];
    if (!r_tiles || b.status !== "active") continue;
    const size = def(BUILDINGS, b.def_id).size;
    const x = (b.x + size / 2) * TILE * z + ox;
    const y = (b.y + size / 2) * TILE * z + oy;
    const r = r_tiles * TILE * z;
    if (x < -r || y < -r || x > cw + r || y > ch + r) continue;
    const g = l.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(0,0,0,0.95)");
    g.addColorStop(0.5, "rgba(0,0,0,0.6)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    l.fillStyle = g;
    l.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.drawImage(light, 0, 0);
}

/** Draws over the finished frame, in screen pixels; (ox, oy) is where world pixel 0 lands. */
export function draw_light(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  cam: Camera,
  ox: number,
  oy: number,
  alpha: number,
  detail: boolean,
): void {
  const tpd = CONFIG.time.ticks_per_day;
  const hour = (((s.world.tick % tpd) + alpha) * 24) / tpd;
  const [r, g, b, a] = sky_at(hour);
  if (a < 0.01) return;
  const css = `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;
  if (detail && a > 0.2) return lit_night(ctx, s, cam, ox, oy, css);
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}
