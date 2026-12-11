// Save format (docs/DATA_MODEL.md §6). The state is already plain JSON-safe data, so a save is
// the state plus a version check; migrations go in MIGRATIONS when save_version changes.
import { BUILDINGS } from "./content";
import { new_field } from "./farming";
import { new_progress } from "./tech_effects";

const OLD_SAVE_TECHS = ["tech.farming", "tech.carpentry", "tech.stonework"];
import { SAVE_VERSION } from "./world_gen";
import type { GameState } from "./types";

type Migration = (raw: Record<string, unknown>) => void;
const MIGRATIONS: Record<number, Migration> = {
  // v2: zone clearing (squads + progress).
  1: (raw) => {
    for (const z of (raw.zones as Record<string, unknown>[] | undefined) ?? []) {
      z.clear_progress ??= z.status === "cleared" ? 1 : 0;
      z.squad ??= [];
    }
  },
  // v3: smithing + heroes.
  2: (raw) => {
    raw.items ??= [];
    raw.heroes ??= [];
    for (const v of (raw.villagers as Record<string, unknown>[] | undefined) ?? []) v.renown ??= 0;
    for (const t of (raw.tasks as Record<string, unknown>[] | undefined) ?? [])
      t.item_def_id ??= null;
  },
  // v4: food types. Old generic food becomes berries; diet monotony starts fresh.
  3: (raw) => {
    const stock = (raw.stock ?? {}) as Record<string, number>;
    if ("res.food" in stock) {
      stock["res.berries"] = (stock["res.berries"] ?? 0) + (stock["res.food"] ?? 0);
      delete stock["res.food"];
    }
    const world = raw.world as Record<string, unknown>;
    world.monotony_days ??= 0;
  },
  // v5: crop fields. Existing farms become fallow fields on auto rotation.
  4: (raw) => {
    for (const b of (raw.buildings as Record<string, unknown>[] | undefined) ?? [])
      if (BUILDINGS.get(b.def_id as string)?.field) b.field ??= new_field();
    const world = raw.world as Record<string, unknown>;
    world.drought_days ??= 0;
    world.last_fired ??= {};
  },
  // v6: techniques + research. What old saves could already build stays known.
  5: (raw) => {
    raw.progress ??= { ...new_progress(), unlocked: [...OLD_SAVE_TECHS] };
  },
  // v7: codex world gen split water into sea and fresh. Old maps only had coastal sea.
  6: (raw) => {
    const tiles = raw.tiles as { terrain: string[] } | undefined;
    if (tiles) tiles.terrain = tiles.terrain.map((t) => (t === "terrain.water" ? "terrain.sea_shallow" : t));
    const world = raw.world as Record<string, unknown>;
    world.drought_run ??= 0;
    world.dried ??= [];
  },
  // v8: famine instinct.
  7: (raw) => {
    (raw.world as Record<string, unknown>).famine ??= false;
  },
  // v9: field fences (codex i20, rabbits).
  8: (raw) => {
    for (const b of (raw.buildings as Record<string, unknown>[] | undefined) ?? [])
      if (b.field) (b.field as Record<string, unknown>).fenced ??= false;
  },
};

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

export function deserialize(text: string): GameState {
  const raw = JSON.parse(text) as { world?: { save_version?: number } } & Record<string, unknown>;
  let version = raw.world?.save_version;
  if (typeof version !== "number") throw new Error("Not a save file.");
  if (version > SAVE_VERSION) throw new Error(`Save is from a newer version (${version}).`);
  while (version < SAVE_VERSION) {
    const migrate = MIGRATIONS[version];
    if (!migrate) throw new Error(`No migration from save version ${version}.`);
    migrate(raw);
    version++;
  }
  const s = raw as unknown as GameState;
  s.world.save_version = SAVE_VERSION;
  return s;
}
