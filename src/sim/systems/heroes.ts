// Heroes: soldiers earn renown in combat; past the threshold they become a named hero with a
// power bonus, and living heroes lift the whole village's joy (legends to tell by the fire).
import { CONFIG, MONSTERS, def } from "../content";
import { alive, log_event } from "../queries";
import type { GameState, Villager } from "../types";

const H = CONFIG.heroes;

function title_for(v: Villager, monster_def_id: string | null): string {
  const epithet = monster_def_id ? def(MONSTERS, monster_def_id).hero_title : "the Brave";
  return `${v.name} ${epithet}`;
}

/**
 * Share a fight's glory: the first fighter (the leader) earns `lead` per danger, the rest `member`.
 * Callers pass fighters already ranked strongest-first, so renown piles onto one future hero.
 */
export function share_glory(
  s: GameState,
  ranked: Villager[],
  danger: number,
  lead: number,
  member: number,
  monster_def_id: string | null,
): void {
  ranked.forEach((v, k) => grant_renown(s, v, danger * (k === 0 ? lead : member), monster_def_id));
}

/** Add renown; promote to hero the first time the threshold is crossed. */
export function grant_renown(
  s: GameState,
  v: Villager,
  amount: number,
  monster_def_id: string | null,
): void {
  v.renown += amount;
  if (v.renown < H.renown_to_hero || s.heroes.some((h) => h.villager_id === v.id)) return;
  const title = title_for(v, monster_def_id);
  s.heroes.push({ villager_id: v.id, title, since_tick: s.world.tick });
  log_event(s, `${title} is hailed as a hero of the village!`, 3, null, v.id);
}

export function hero_title(s: GameState, villager_id: number): string | null {
  return s.heroes.find((h) => h.villager_id === villager_id)?.title ?? null;
}

/** Joy bonus from living heroes, capped. */
export function hero_joy_bonus(s: GameState): number {
  const living = new Set(alive(s).map((v) => v.id));
  const n = s.heroes.filter((h) => living.has(h.villager_id)).length;
  return Math.min(H.joy_bonus_cap, n * H.joy_bonus_each);
}
