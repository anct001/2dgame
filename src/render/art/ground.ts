// Ground painting, one chunk of CHUNK×CHUNK tiles at a time (the renderer caches chunks). Each pixel
// looks up its tile through a noise-warped position, so the borders between grass, sand and water
// wander organically without hand-made transition tiles. Water gets waves and foam where it meets
// land, sand darkens where wet, mountains get ridges and cast a shadow on the ground below.
import { hash2, noise2, shade, type RGB } from "./pixels";
import {
  CLAY,
  CLIFF,
  FLOWERS,
  FOAM,
  FOREST_FLOOR,
  FRESH_DEEP,
  FRESH_SHALLOW,
  GRASS,
  GRASS_DRY,
  MOUNTAIN,
  MUD,
  ROCK_GROUND,
  SAND,
  SEA_DEEP,
  SEA_SHALLOW,
  SOIL,
} from "./ramps";
import { ICE, SNOW, snow_px } from "./winter";

export const CHUNK = 16;
export const T = 16;

type Kind = "grass" | "dry" | "forest" | "sand" | "water" | "rock" | "mountain" | "cliff" | "flat";

interface Material {
  ramp: readonly RGB[];
  kind: Kind;
}

const M = {
  grass: { ramp: GRASS, kind: "grass" },
  dry: { ramp: GRASS_DRY, kind: "dry" },
  forest: { ramp: FOREST_FLOOR, kind: "forest" },
  sand: { ramp: SAND, kind: "sand" },
  sea_deep: { ramp: SEA_DEEP, kind: "water" },
  sea: { ramp: SEA_SHALLOW, kind: "water" },
  fresh_deep: { ramp: FRESH_DEEP, kind: "water" },
  fresh: { ramp: FRESH_SHALLOW, kind: "water" },
  rock: { ramp: ROCK_GROUND, kind: "rock" },
  mountain: { ramp: MOUNTAIN, kind: "mountain" },
  cliff: { ramp: CLIFF, kind: "cliff" },
  clay: { ramp: CLAY, kind: "flat" },
  mud: { ramp: MUD, kind: "flat" },
} satisfies Record<string, Material>;

/** The ground under each terrain (things like trees, rocks and animals stand on it). */
const GROUND: Record<string, Material> = {
  "terrain.sea_deep": M.sea_deep,
  "terrain.sea_shallow": M.sea,
  "terrain.fish": M.sea,
  "terrain.seaweed": M.sea,
  "terrain.fresh_deep": M.fresh_deep,
  "terrain.fresh_shallow": M.fresh,
  "terrain.spring": M.fresh,
  "terrain.sand": M.sand,
  "terrain.driftwood": M.sand,
  "terrain.wreck": M.sand,
  "terrain.crab": M.sand,
  "terrain.grass": M.grass,
  "terrain.bush": M.grass,
  "terrain.meadow": M.grass,
  "terrain.deer": M.grass,
  "terrain.rabbit": M.grass,
  "terrain.fowl": M.grass,
  "terrain.rock": M.grass,
  "terrain.ore": M.rock,
  "terrain.forest": M.forest,
  "terrain.soil": M.dry,
  "terrain.clay": M.clay,
  "terrain.mud": M.mud,
  "terrain.bedrock": M.rock,
  "terrain.mountain": M.mountain,
  "terrain.cliff": M.cliff,
  "terrain.cave": M.mountain,
};

export const ground_of = (terrain: string): Material => GROUND[terrain] ?? M.grass;
const HIGH = (k: Kind) => k === "mountain" || k === "cliff";

export interface Terrain {
  terrain: readonly string[];
  w: number;
  h: number;
}

function material_at(t: Terrain, px: number, py: number): Material {
  const tx = Math.max(0, Math.min(t.w - 1, Math.floor(px / T)));
  const ty = Math.max(0, Math.min(t.h - 1, Math.floor(py / T)));
  return ground_of(t.terrain[ty * t.w + tx] ?? "");
}

function water_px(m: Material, gx: number, gy: number, near_land: number): RGB {
  // Surf foams on the sea shore; lakes and streams just catch the light along the bank.
  if (near_land === 1)
    return is_sea(m)
      ? shade(FOAM, hash2(gx, gy, 31) * 0.6 + 0.4)
      : shade(m.ramp, 0.99);
  // Soft swell plus thin, broken wave crests drifting across the water.
  const swell = noise2(gx, gy, 18, 7) * 0.6 + noise2(gx, gy, 7, 8) * 0.4;
  const crest = Math.sin((gy + noise2(gx, gy, 16, 6) * 14) / 3.2 + gx * 0.05);
  let t = 0.2 + swell * 0.5 + (near_land === 2 ? 0.3 : 0);
  if (crest > 0.96 && noise2(gx, gy, 6, 9) > 0.45) t += 0.4;
  return shade(m.ramp, t);
}

// Little ground details, one at most per tile at a hashed spot: d dark, m mid, l light, f flower.
const TUFT = ["l.l.l", "m.m.m", "mdmdm", ".ddd."];
const SPROUT = [".l.", "lml", ".d."];
const BLOOM = [".f.", "fyf", ".m."];

function detail_px(m: Material, gx: number, gy: number): RGB | null {
  const tx = Math.floor(gx / T);
  const ty = Math.floor(gy / T);
  const h = hash2(tx, ty, 41);
  if (h > (m.kind === "forest" ? 0.6 : 0.45)) return null;
  const mask = h < 0.05 && m.kind === "grass" ? BLOOM : h < 0.25 ? TUFT : SPROUT;
  const lx = gx - tx * T - 2 - Math.floor(hash2(tx, ty, 42) * 9);
  const ly = gy - ty * T - 3 - Math.floor(hash2(tx, ty, 43) * 9);
  const c = mask[ly]?.[lx];
  if (!c || c === ".") return null;
  if (c === "f") return FLOWERS[Math.floor(hash2(tx, ty, 44) * 4)]!;
  if (c === "y") return FLOWERS[1]!;
  return shade(m.ramp, c === "d" ? 0.02 : c === "m" ? 0.5 : 0.97);
}

function grass_px(m: Material, gx: number, gy: number, v: number): RGB {
  const det = detail_px(m, gx, gy);
  if (det) return det;
  let ramp = m.ramp;
  // Blades: a dark two-pixel stroke with a light tip above it.
  if (hash2(gx, gy, 5) < 0.05 || hash2(gx, gy + 1, 5) < 0.05) v -= 0.32;
  else if (hash2(gx, gy + 2, 5) < 0.05) v += 0.22;
  if (m.kind === "grass" && hash2(gx, gy, 8) < 0.002) return FLOWERS[Math.floor(hash2(gx, gy, 12) * 4)]!;
  if (m.kind === "dry") {
    const dirt = noise2(gx, gy, 12, 13) + (noise2(gx, gy, 4, 14) - 0.5) * 0.25;
    if (dirt > 0.66) {
      ramp = SOIL;
      v += 0.15;
    } else if (dirt > 0.6) v -= 0.12; // grass fringe around the dirt patch
  }
  return shade(ramp, v);
}

function land_px(t: Terrain, m: Material, gx: number, gy: number, wx: number, wy: number): RGB {
  let v =
    0.42 +
    (noise2(gx, gy, 40, 21) - 0.5) * 0.35 +
    (noise2(gx, gy, 6, 3) - 0.5) * 0.3 +
    (hash2(gx, gy, 4) - 0.5) * 0.14;
  if (m.kind === "mountain") {
    const ridge = 1 - Math.abs(2 * noise2(gx, gy, 11, 7) - 1);
    v = 0.15 + ridge * 0.55 + (hash2(gx, gy, 4) - 0.5) * 0.15;
    if (noise2(gx, gy, 23, 14) > 0.68 && ridge > 0.55) v = 0.99; // snow on the high crests
  } else if (m.kind === "cliff") {
    v = 0.45 + (gx % 4 === 0 ? -0.3 : 0) + (noise2(gx, gy, 3, 15) - 0.5) * 0.3;
  }
  // Mountains and cliffs throw a shadow over the top of the tile below them.
  if (!HIGH(m.kind) && wy % T < 6 && HIGH(material_at(t, wx, wy - T).kind)) v -= 0.3;
  if (m.kind === "grass" || m.kind === "forest" || m.kind === "dry") return grass_px(m, gx, gy, v);
  return shade(m.ramp, v);
}

const SNOW_ON: Partial<Record<Kind, number>> = { grass: 1, dry: 1, forest: 0.9, flat: 1, rock: 1, sand: 0.55, mountain: 1 };
const is_sea = (m: Material) => m.ramp === SEA_SHALLOW || m.ramp === SEA_DEEP;

/** Winter over a painted pixel: snow on land (thinner on sand, darker in mountain shadow), ice on lakes. */
function wintry(t: Terrain, m: Material, gx: number, gy: number, wx: number, wy: number, snow: number, c: RGB): RGB {
  if (m.kind === "water") {
    if (snow < 1 || is_sea(m)) return c;
    const crack = hash2(gx + gy, 0, 61) < 0.02 && noise2(gx, gy, 11, 62) > 0.55;
    return shade(ICE, crack ? 0.05 : 0.35 + noise2(gx, gy, 13, 63) * 0.5);
  }
  const k = SNOW_ON[m.kind];
  if (!k) return c;
  const blade = hash2(gx, gy, 5) < 0.05 || hash2(gx, gy + 1, 5) < 0.05;
  const px = snow_px(gx, gy, snow * k, blade && m.kind !== "sand");
  if (!px) return c;
  const shadowed = wy % T < 6 && HIGH(material_at(t, wx, wy - T).kind);
  return shadowed ? shade(SNOW, 0.25) : px;
}

/**
 * Paints pixel rows [y_from, y_to) of chunk (cx, cy) into `out` (RGBA, CHUNK·T pixels square);
 * `snow` 0..1. Deterministic, so a chunk may be painted in slices over several frames.
 */
export function paint_chunk(
  t: Terrain,
  cx: number,
  cy: number,
  out: Uint8ClampedArray,
  snow = 0,
  y_from = 0,
  y_to = CHUNK * T,
): void {
  const size = CHUNK * T;
  const ox = cx * size;
  const oy = cy * size;
  for (let y = y_from; y < y_to; y++)
    for (let x = 0; x < size; x++) {
      const gx = ox + x;
      const gy = oy + y;
      // Two octaves of warp: borders wander at tile scale and fray at pixel scale.
      const wx = gx + (noise2(gx, gy, 9, 1) - 0.5) * 14 + (noise2(gx, gy, 3, 11) - 0.5) * 4;
      const wy = gy + (noise2(gx, gy, 9, 2) - 0.5) * 14 + (noise2(gx, gy, 3, 12) - 0.5) * 4;
      const m = material_at(t, wx, wy);
      let c: RGB;
      if (m.kind === "water") {
        const land = (dx: number, dy: number) => material_at(t, wx + dx, wy + dy).kind !== "water";
        const near = land(2, 0) || land(-2, 0) || land(0, 2) || land(0, -2) ? 1 : land(5, 0) || land(-5, 0) || land(0, 5) || land(0, -5) ? 2 : 0;
        c = water_px(m, gx, gy, near);
      } else {
        c = land_px(t, m, gx, gy, wx, wy);
        if (m.kind === "sand") {
          const wet = (dx: number, dy: number) => material_at(t, wx + dx, wy + dy).kind === "water";
          if (wet(3, 0) || wet(-3, 0) || wet(0, 3) || wet(0, -3)) c = shade(SAND, 0.1);
        }
      }
      if (snow > 0) c = wintry(t, m, gx, gy, wx, wy, snow, c);
      const o = (y * size + x) * 4;
      out[o] = c[0];
      out[o + 1] = c[1];
      out[o + 2] = c[2];
      out[o + 3] = 255;
    }
}
