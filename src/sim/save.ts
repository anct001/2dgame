// Save format (docs/DATA_MODEL.md §6). The state is already plain JSON-safe data, so a save is
// the state plus a version check; migrations go in MIGRATIONS when save_version changes.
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
