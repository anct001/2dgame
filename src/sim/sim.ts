// Tick orchestrator. Order matches docs/DATA_MODEL.md §5.
import { armory_system } from "./systems/armory";
import { daily_system } from "./systems/daily";
import { emergency_system } from "./emergency";
import { housing_system } from "./systems/housing";
import { military_system } from "./systems/military";
import { needs_system } from "./systems/needs";
import { tools_system } from "./systems/tools";
import { research_system } from "./tech";
import { work_system } from "./systems/work";
import type { GameState } from "./types";

export function step(s: GameState): void {
  s.world.tick++;
  needs_system(s);
  emergency_system(s);
  housing_system(s);
  armory_system(s);
  tools_system(s);
  work_system(s);
  research_system(s);
  military_system(s);
  daily_system(s);
}

export function run(s: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(s);
}

export { new_game } from "./world_gen";
