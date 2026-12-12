// Pixel-art generators are pure (no DOM): same input, same pixels; sprites are non-empty and anchored.
import { describe, expect, it } from "vitest";
import { CHUNK, T, paint_chunk } from "../src/render/art/ground";
import { cabin } from "../src/render/art/cabin";
import { monster, villager } from "../src/render/art/people";
import { alpha_at, hex, type Sprite } from "../src/render/art/pixels";
import { boulder } from "../src/render/art/things";
import { bush, leafy, pine } from "../src/render/art/trees";
import { sky_at } from "../src/render/light_layer";
import { snow_level } from "../src/render/weather";
import { SNOW, bare, snow_cover } from "../src/render/art/winter";
import { CONFIG } from "../src/sim/content";
import { new_game } from "../src/sim/sim";

function opaque(s: Sprite): number {
  let n = 0;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (alpha_at(s, x, y)) n++;
  return n;
}

describe("pixel art", () => {
  it("sprites are deterministic, non-empty and anchored inside themselves", () => {
    const makers: (() => Sprite)[] = [
      () => pine(3),
      () => leafy(4, 3),
      () => bush(1, 5),
      () => boulder(2, true),
      () => cabin("building.house", 2),
      () => cabin("building.hut", 1),
      () => villager({ shirt: hex("#ff6b8a"), skin: 1, hair: 2, frame: 1, armed: true, hero: true }),
      () => monster(5, 5),
    ];
    for (const make of makers) {
      const a = make();
      expect(a.data).toEqual(make().data);
      expect(opaque(a)).toBeGreaterThan(a.w * a.h * 0.15);
      expect(a.ax).toBeGreaterThanOrEqual(0);
      expect(a.ax).toBeLessThan(a.w);
      expect(a.ay).toBe(a.h - 1);
    }
  });

  it("cabins rise above their footprint and fill its width", () => {
    const c = cabin("building.stone_house", 2);
    expect(c.w).toBe(2 * T);
    expect(c.h).toBeGreaterThan(2 * T);
  });

  it("ground chunks paint the same opaque pixels every time", () => {
    const s = new_game(1);
    const t = { terrain: s.tiles.terrain, w: s.world.width, h: s.world.height };
    const size = CHUNK * T;
    const a = new Uint8ClampedArray(size * size * 4);
    const b = new Uint8ClampedArray(size * size * 4);
    paint_chunk(t, 1, 1, a);
    paint_chunk(t, 1, 1, b);
    expect(a).toEqual(b);
    for (let i = 3; i < a.length; i += 4) expect(a[i]).toBe(255);
  });

  it("the sky is clear at noon and dark at midnight", () => {
    expect(sky_at(12)[3]).toBe(0);
    expect(sky_at(0)[3]).toBeGreaterThan(0.4);
    expect(sky_at(19)[3]).toBeGreaterThan(0);
  });

  it("snow settles over the first days of winter and melts early in spring", () => {
    const s = new_game(1);
    const at = (season: number, day: number): number => {
      s.world.tick = (season * CONFIG.time.days_per_season + day) * CONFIG.time.ticks_per_day;
      return snow_level(s);
    };
    expect(at(1, 5)).toBe(0); // summer
    expect(at(3, 0)).toBeCloseTo(1 / 3);
    expect(at(3, 6)).toBe(1);
    expect(at(4, 0)).toBeCloseTo(2 / 3); // next spring
    expect(at(4, 3)).toBe(0);
  });

  it("winter sprites keep their summer shape and gain snow on top", () => {
    const whites = (sp: Sprite): number => {
      let n = 0;
      for (let i = 0; i < sp.data.length; i += 4)
        if (sp.data[i + 3] && sp.data[i]! >= SNOW[2]![0] && sp.data[i + 2]! >= SNOW[2]![2]) n++;
      return n;
    };
    const mask = (sp: Sprite) => sp.data.filter((_, i) => i % 4 === 3);
    expect(mask(pine(2, true))).toEqual(mask(pine(2)));
    expect(whites(pine(2, true))).toBeGreaterThan(whites(pine(2)));
    const roof = cabin("building.house", 2, true);
    expect([roof.w, roof.h]).toEqual([cabin("building.house", 2).w, cabin("building.house", 2).h]);
    expect(whites(roof)).toBeGreaterThan(40);
    expect(whites(snow_cover(boulder(1), 2))).toBeGreaterThan(5);
    expect(opaque(bare(3))).toBeGreaterThan(30);
  });

  it("snowy ground differs from summer ground and paints the same in slices", () => {
    const s = new_game(1);
    const t = { terrain: s.tiles.terrain, w: s.world.width, h: s.world.height };
    const size = CHUNK * T;
    const summer = new Uint8ClampedArray(size * size * 4);
    const whole = new Uint8ClampedArray(size * size * 4);
    const sliced = new Uint8ClampedArray(size * size * 4);
    paint_chunk(t, 1, 1, summer, 0);
    paint_chunk(t, 1, 1, whole, 1);
    for (let y = 0; y < size; y += 16) paint_chunk(t, 1, 1, sliced, 1, y, y + 16);
    expect(sliced).toEqual(whole);
    expect(whole).not.toEqual(summer);
  });
});
