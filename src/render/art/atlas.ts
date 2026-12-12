// Turns generated sprites into canvases once and hands them out by key. Also decides which sprite
// stands on a tile (tree kind and colour, bush with how many berries left…), from the tile's
// position only, so the same tile always looks the same.
import { BUILDINGS, def } from "../../sim/content";
import { hash2, noise2, with_shadow, type Sprite } from "./pixels";
import { SHADOW_A } from "./ramps";
import * as B from "./buildings";
import { cabin } from "./cabin";
import { monster, villager, type Look } from "./people";
import * as P from "./trees";
import * as G from "./things";
import * as W from "./winter";
import { flipped } from "./pixels";

export interface Art {
  s: Sprite;
  c: HTMLCanvasElement;
}

const cache = new Map<string, Art>();

function to_canvas(s: Sprite): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = s.w;
  c.height = s.h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(s.w, s.h);
  img.data.set(s.data);
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Cached sprite by key; `shadow` puts it on a drop shadow (not for flat things like water plants). */
export function art(key: string, make: () => Sprite, shadow = true): Art {
  let a = cache.get(key);
  if (!a) {
    const s = shadow ? with_shadow(make(), SHADOW_A) : make();
    a = { s, c: to_canvas(s) };
    cache.set(key, a);
  }
  return a;
}

const PINES = 6;
const LEAFY = 6;

/** The summer sprite, or in winter the same sprite with snow settled on top. */
const snowy = (key: string, make: () => Sprite, winter: boolean): Art =>
  winter ? art(`${key}w`, () => W.snow_cover(make(), 2)) : art(key, make);

/**
 * The sprite for whatever stands on tile (x, y), or null for bare ground. `full` is 0..1 of its
 * stock; `winter` swaps in snowy sprites and bare broadleaf trees.
 */
export function tile_art(terrain: string, x: number, y: number, full: number, winter = false): Art | null {
  const h = hash2(x, y, 77);
  const v = Math.floor(h * 1000);
  switch (terrain) {
    case "terrain.forest": {
      const i = v % PINES;
      if (h < 0.45) return art(`pine${i}${winter ? "w" : ""}`, () => P.pine(i, winter));
      if (winter) return art(`bare${v % LEAFY}`, () => W.bare(v % LEAFY));
      // Broad patches of autumn colour among the evergreens, as a wood looks in the fall.
      const autumn = noise2(x, y, 7, 3);
      const colour = autumn > 0.68 ? 3 : autumn > 0.55 ? 2 : 0;
      return art(`leafy${colour}_${v % LEAFY}`, () => P.leafy(v % LEAFY + colour * 31, colour));
    }
    case "terrain.bush": {
      const n = Math.ceil(Math.max(0, Math.min(1, full)) * 5);
      return snowy(`bush${v % 3}_${n}`, () => P.bush(v % 3, n), winter);
    }
    case "terrain.seaweed":
      return art(`weed${v % 3}`, () => P.seaweed(v % 3), false);
    case "terrain.meadow":
      return winter ? null : art(`flowers${v % 3}`, () => P.flowers(v % 3), false);
    case "terrain.rock":
      return snowy(`rock${v % 4}`, () => G.boulder(v % 4), winter);
    case "terrain.ore":
      return snowy(`ore${v % 3}`, () => G.boulder(v % 3 + 9, true), winter);
    case "terrain.driftwood":
      return snowy(`drift${v % 3}`, () => G.driftwood(v % 3), winter);
    case "terrain.wreck":
      return snowy(`debris${v % 3}`, () => G.debris(v % 3), winter);
    case "terrain.deer":
      return art(`deer${v % 2}`, () => G.deer(v % 2));
    case "terrain.rabbit":
      return art("rabbit", G.rabbit);
    case "terrain.fowl":
      return art("fowl", G.fowl);
    case "terrain.crab":
      return art("crab", G.crab);
    case "terrain.fish":
      return art("fish", G.fish, false);
    case "terrain.cave":
      return snowy("cave", G.cave, winter);
    default:
      return null;
  }
}

const SPECIAL: Record<string, () => Sprite> = {
  "building.wreck_camp": B.wreck_camp,
  "building.tent": B.tent,
  "building.campfire": B.campfire,
  "building.root_cellar": B.root_cellar,
  "building.watchtower": B.watchtower,
  "building.charcoal_kiln": B.kiln,
};

/** A building's sprite (standing on its footprint's bottom row), snowed on in winter. */
export function building_art(def_id: string, frame: number, winter = false): Art | null {
  if (def_id === "building.farm") return null; // fields are drawn flat, crop by crop
  const special = SPECIAL[def_id];
  if (special) return snowy(def_id, special, winter);
  const w = winter ? "w" : "";
  if (def_id === "building.mill") return art(`${def_id}${frame % 2}${w}`, () => B.windmill(frame % 2, winter));
  return art(`${def_id}${w}`, () => cabin(def_id, def(BUILDINGS, def_id).size, winter));
}

export const flame_art = (frame: number): Art => art(`flame${frame % 3}`, () => B.flame(frame % 3), false);
export const crop_art = (crop: string, stage: number): Art =>
  art(`crop_${crop}_${stage}`, () => B.crop(crop, stage), false);
export const monster_art = (danger: number): Art => art(`monster${danger}`, () => monster(danger, danger));
export const stump_art = (): Art => art("stump", P.stump);

/** A villager's sprite; `left` mirrors it. */
export function villager_art(look: Look, shirt_key: string, left: boolean): Art {
  const key = `v${shirt_key}_${look.skin}_${look.hair}_${look.frame}_${look.armed ? 1 : 0}${look.hero ? 1 : 0}`;
  const right = art(key, () => villager(look));
  return left ? art(`${key}L`, () => flipped(right.s)) : right;
}
