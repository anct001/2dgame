// Ground under the sprites: painted chunk by chunk (art/ground.ts) into cached canvases. A chunk is
// repainted when its terrain or the snow changes. Painting runs a few ms per frame in slices of
// rows (one chunk takes 20–35 ms in all), nearest to the screen centre first; until a chunk is
// ready its old picture, or the overview image below, shows through.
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

function signature(s: GameState, cx: number, cy: number, snow: number): number {
  const w = s.world.width;
  let h = 17 + Math.round(snow * 3) * 7919; // a new snow level repaints the chunk
  for (let y = cy * CHUNK; y < Math.min(s.world.height, (cy + 1) * CHUNK); y++)
    for (let x = cx * CHUNK; x < Math.min(w, (cx + 1) * CHUNK); x++) {
      const t = s.tiles.terrain[y * w + x] ?? "";
      let id = ids.get(t);
      if (id === undefined) ids.set(t, (id = ids.size + 1));
      h = (Math.imul(h, 31) + id) | 0;
    }
  return h;
}

const SIZE = CHUNK * T;
const SLICE_ROWS = 16; // rows painted between budget checks (~2 ms)

/** The chunk being painted, carried across frames until all its rows are done. */
interface Job {
  key: number;
  sig: number;
  row: number;
}
let job: Job | null = null;
let buf: ImageData | null = null;

function commit(key: number, sig: number): void {
  const old = chunks.get(key);
  const c = old?.c ?? document.createElement("canvas");
  c.width = SIZE;
  c.height = SIZE;
  c.getContext("2d")!.putImageData(buf!, 0, 0);
  chunks.set(key, { c, sig, used: frame });
}

/** Paints from the to-do list (nearest first) for up to BUDGET_MS; returns chunks still waiting. */
function paint_some(s: GameState, todo: [number, number, number][], snow: number): number {
  if (job && !todo.some(([k, g]) => k === job!.key && g === job!.sig)) job = null;
  buf ??= new ImageData(SIZE, SIZE);
  const t = { terrain: s.tiles.terrain, w: s.world.width, h: s.world.height };
  const t0 = performance.now();
  let next = 0;
  let done = 0;
  while (performance.now() - t0 < BUDGET_MS) {
    if (!job) {
      let item = todo[next++];
      while (item && chunks.get(item[0])?.sig === item[1]) item = todo[next++]; // finished this frame
      if (!item) break;
      job = { key: item[0], sig: item[1], row: 0 };
    }
    const to = Math.min(SIZE, job.row + SLICE_ROWS);
    paint_chunk(t, job.key % 4096, Math.floor(job.key / 4096), buf.data, snow, job.row, to);
    job.row = to;
    if (to < SIZE) continue;
    commit(job.key, job.sig);
    job = null;
    done++;
  }
  return todo.length - done;
}

function evict(): void {
  if (chunks.size <= MAX_CHUNKS) return;
  const old = [...chunks.entries()].sort((a, b) => a[1].used - b[1].used);
  for (const [k] of old.slice(0, chunks.size - MAX_CHUNKS)) chunks.delete(k);
}

/**
 * Draws the visible ground in screen pixels; (ox, oy) is the screen offset of world pixel 0.
 * `snow` 0..1 is the snow cover. Returns how many visible chunks are still waiting to be painted.
 */
export function draw_ground(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  cam: Camera,
  ox: number,
  oy: number,
  snow: number,
): number {
  if (owner !== s) {
    chunks.clear();
    job = null;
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
      const sig = signature(s, cx, cy, snow);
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
  const left = paint_some(s, todo, snow);
  evict();
  return left;
}
