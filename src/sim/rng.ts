import type { World } from "./types";

// mulberry32: tiny, fast, and its whole state is one uint32 we can save.
export function next_float(world: World): number {
  let t = (world.rng_state = (world.rng_state + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Integer in [min, max] inclusive. */
export function next_int(world: World, min: number, max: number): number {
  return min + Math.floor(next_float(world) * (max - min + 1));
}

export function pick<T>(world: World, items: readonly T[]): T {
  if (items.length === 0) throw new Error("pick() on empty list");
  return items[Math.floor(next_float(world) * items.length)] as T;
}

export function chance(world: World, p: number): boolean {
  return next_float(world) < p;
}
