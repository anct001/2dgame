// A crop field in the detailed view: tilled soil with furrows, a fence if it has one, and rows of
// plants whose height follows the field's stage (sprout → grown → ripe).
import type { Building } from "../sim/types";
import { crop_art } from "./art/atlas";
import { TILE } from "./camera";

const SUMMER = {
  fallow: "#6e5a3a",
  worked: "#5e4028",
  furrow: "#3f2918",
  crest: "#7a5636",
  weed: "#6f9a3a",
  fence: "#7d5434",
};
const ROW_PX = 5;
const COL_PX = 5;

function crop_stage(growth: number, ripe: boolean): number {
  if (ripe) return 3;
  return growth < 0.33 ? 0 : growth < 0.66 ? 1 : 2;
}

const WINTER = { ...SUMMER, fallow: "#dfe7f0", worked: "#cfd9e6", furrow: "#a3b3c8", crest: "#f1f5f9", weed: "#b9c6d4" };

export function draw_field(ctx: CanvasRenderingContext2D, b: Building, size: number, winter: boolean): void {
  const SOIL = winter ? WINTER : SUMMER;
  const f = b.field;
  if (!f) return;
  const x0 = b.x * TILE;
  const y0 = b.y * TILE;
  const side = size * TILE;
  ctx.fillStyle = f.stage === "fallow" ? SOIL.fallow : SOIL.worked;
  ctx.fillRect(x0 + 2, y0 + 2, side - 4, side - 4);
  // Ridged furrows (dark trough, light crest); a fallow field only shows faint old rows and weeds.
  for (let y = y0 + 5; y < y0 + side - 3; y += ROW_PX) {
    ctx.fillStyle = SOIL.furrow;
    ctx.fillRect(x0 + 3, y, side - 6, 1);
    ctx.fillStyle = f.stage === "fallow" ? SOIL.weed : SOIL.crest;
    if (f.stage === "fallow") for (let x = x0 + 4 + (y % 3); x < x0 + side - 4; x += 7) ctx.fillRect(x, y - 1, 1, 1);
    else ctx.fillRect(x0 + 3, y - 2, side - 6, 1);
  }
  if (f.fenced) {
    ctx.strokeStyle = SOIL.fence;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, side - 1, side - 1);
  }
  if ((f.stage !== "growing" && f.stage !== "ripe") || !f.crop_id) return;
  const a = crop_art(f.crop_id, crop_stage(f.growth, f.stage === "ripe"));
  for (let y = y0 + 5; y < y0 + side - 3; y += ROW_PX)
    for (let x = x0 + 4; x < x0 + side - 4; x += COL_PX) ctx.drawImage(a.c, x - a.s.ax, y - a.s.ay);
}
