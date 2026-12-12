// Ground under the sprites: painted chunk by chunk (art/ground.ts) into cached canvases. A chunk is
// repainted when its terrain changes. Painting is spread over frames (a few ms each, nearest to
// the screen centre first); until a chunk is ready, the overview image below shows through.
import type { GameState } from "../sim/types";
import { CHUNK, T, paint_chunk } from "./art/ground";
import type { Camera } from "./camera";

interface Chunk {
  c: HTMLCanvasElement;
  sig: number;
  used: number;
}

const BUDGET_MS = 6;
const MAX_CHUNKS = 240;
const chunks = new Map<number, Chunk>();
const ids = new Map<string, number>();
let owner: GameState | null = null;
let frame = 0;

function signature(s: GameState, cx: number, cy: number): number {
  const w = s.world.width;
  let h = 17;
  for (let y = cy * CHUNK; y < Math.min(s.world.height, (cy + 1) * CHUNK); y++)
    for (let x = cx * CHUNK; x < Math.min(w, (cx + 1) * CHUNK); x++) {
      const t = s.tiles.terrain[y * w + x] ?? "";
      let id = ids.get(t);
      if (id === undefined) ids.set(t, (id = ids.size + 1));
      h = (Math.imul(h, 31) + id) | 0;
    }
  return h;
}

function paint(s: GameState, cx: number, cy: number, into?: HTMLCanvasElement): HTMLCanvasElement {
  const size = CHUNK * T;
  const c = into ?? document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  paint_chunk({ terrain: s.tiles.terrain, w: s.world.width, h: s.world.height }, cx, cy, img.data);
  ctx.putImageData(img, 0, 0);
  return c;
}

function evict(): void {
  if (chunks.size <= MAX_CHUNKS) return;
  const old = [...chunks.entries()].sort((a, b) => a[1].used - b[1].used);
  for (const [k] of old.slice(0, chunks.size - MAX_CHUNKS)) chunks.delete(k);
}

/**
 * Draws the visible ground in screen pixels; (ox, oy) is the screen offset of world pixel 0.
 * Returns how many visible chunks are still waiting to be painted.
 */
export function draw_ground(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  cam: Camera,
  ox: number,
  oy: number,
): number {
  if (owner !== s) {
    chunks.clear();
    owner = s;
  }
  frame++;
  const z = cam.zoom;
  const span = CHUNK * T;
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const cx0 = Math.max(0, Math.floor(-ox / z / span));
  const cy0 = Math.max(0, Math.floor(-oy / z / span));
  const cx1 = Math.min(Math.ceil(s.world.width / CHUNK) - 1, Math.floor((cw - ox) / z / span));
  const cy1 = Math.min(Math.ceil(s.world.height / CHUNK) - 1, Math.floor((ch - oy) / z / span));
  const todo: [number, number, number][] = [];
  ctx.imageSmoothingEnabled = z < 1;
  for (let cy = cy0; cy <= cy1; cy++)
    for (let cx = cx0; cx <= cx1; cx++) {
      const key = cy * 4096 + cx;
      const c = chunks.get(key);
      const sig = signature(s, cx, cy);
      if (!c || c.sig !== sig) {
        const mid_x = ((cx + 0.5) * span * z + ox - cw / 2) ** 2;
        const mid_y = ((cy + 0.5) * span * z + oy - ch / 2) ** 2;
        todo.push([key, sig, mid_x + mid_y]);
      }
      if (!c) continue;
      c.used = frame;
      const x0 = Math.round(cx * span * z + ox);
      const y0 = Math.round(cy * span * z + oy);
      const x1 = Math.round((cx + 1) * span * z + ox);
      const y1 = Math.round((cy + 1) * span * z + oy);
      ctx.drawImage(c.c, x0, y0, x1 - x0, y1 - y0);
    }
  todo.sort((a, b) => a[2] - b[2]);
  const t0 = performance.now();
  let left = todo.length;
  for (const [key, sig] of todo) {
    if (left < todo.length && performance.now() - t0 > BUDGET_MS) break;
    const cx = key % 4096;
    const cy = Math.floor(key / 4096);
    const old = chunks.get(key);
    chunks.set(key, { c: paint(s, cx, cy, old?.c), sig, used: frame });
    left--;
  }
  evict();
  return left;
}
