// Villagers (small chibi figures: job colour on the shirt, skin and hair vary per person, two
// walking frames) and zone monsters (a hunched beast that grows and darkens with danger).
import { blob, hex, lit, outline, put, rng, shade, sprite, type RGB, type Sprite } from "./pixels";
import { HAIR, MONSTER, OUTLINE, SKIN } from "./ramps";

export interface Look {
  shirt: RGB;
  skin: number;
  hair: number;
  frame: number;
  armed?: boolean;
  hero?: boolean;
}

const PANTS = [hex("#2c2a35"), hex("#3d3a48")];
const SPEAR = hex("#cfd3d8");
const GOLD = hex("#f2c94c");

const darker = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** A villager 10×15 px, facing right. */
export function villager(l: Look): Sprite {
  const s = sprite(10, 15, 5, 14);
  const skin = SKIN[l.skin % SKIN.length]!;
  const hair = HAIR[l.hair % HAIR.length]!;
  // Head with hair cap and an eye.
  blob(5, 4, 3.2, 3.2, (x, y, nx, ny) => put(s, x, y, shade(skin, lit(nx, ny) + 0.3)));
  for (let x = 2; x <= 7; x++) for (let y = 1; y <= (x < 4 ? 4 : 2); y++) put(s, x, y, hair);
  put(s, 6, 4, hex("#1a1418"));
  // Shirt, arms.
  for (let y = 8; y <= 11; y++)
    for (let x = 3; x <= 6; x++) put(s, x, y, x === 3 || y === 11 ? darker(l.shirt, 0.72) : l.shirt);
  put(s, 2, 9, darker(l.shirt, 0.6));
  put(s, 7, 9, darker(l.shirt, 0.85));
  put(s, 7, 10, skin[1]!);
  // Legs: the two frames swap stride.
  const legs = l.frame % 2 === 0 ? [[3, 4], [6, 6]] : [[4, 3], [5, 7]];
  for (const [top, bottom] of legs) {
    put(s, top!, 12, PANTS[0]!);
    put(s, bottom!, 13, PANTS[1]!);
    put(s, bottom!, 14, darker(PANTS[0]!, 0.7));
  }
  if (l.armed) for (let y = 4; y < 13; y++) put(s, 8, y, SPEAR);
  if (l.hero) for (let x = 3; x <= 7; x++) put(s, x, 0, GOLD);
  outline(s, OUTLINE, 230);
  return s;
}

/** The monster that holds a zone: bigger, darker and horned as danger rises (1..5). */
export function monster(danger: number, seed: number): Sprite {
  const d = Math.max(1, Math.min(5, danger));
  const r = rng(seed * 7 + d);
  const pal = MONSTER[d - 1]!;
  const w = 12 + d * 3;
  const h = 10 + d * 2;
  const s = sprite(w, h, Math.floor(w / 2), h - 1);
  blob(w / 2, h * 0.55, w / 2 - 1, h * 0.4, (x, y, nx, ny) => put(s, x, y, shade(pal, lit(nx, ny) + (r() - 0.5) * 0.2)));
  for (const lx of [w * 0.3, w * 0.65]) for (let y = Math.floor(h * 0.8); y < h; y++) put(s, lx, y, pal[0]!);
  const ex = Math.floor(w * 0.68);
  const ey = Math.floor(h * 0.4);
  put(s, ex, ey, hex("#ffd84a"));
  put(s, ex + 2, ey, hex("#ffd84a"));
  if (d >= 3)
    for (let k = 0; k < 3; k++) {
      put(s, ex - 1 - k, ey - 3 - k, hex("#e8e0cc"));
      put(s, ex + 3 + k, ey - 3 - k, hex("#e8e0cc"));
    }
  outline(s, OUTLINE, 230);
  return s;
}
