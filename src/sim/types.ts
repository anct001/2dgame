// Runtime state and content definitions. Mirrors docs/DATA_MODEL.md (Layer 1).

export type ResMap = Record<string, number>;

// ---------- Content (data/*.json) ----------

export interface TerrainDef {
  id: string;
  walkable: boolean;
  buildable: boolean;
  resource?: string;
  amount?: number;
  regen_per_day?: number;
  depleted_to?: string | null;
}

export interface ResourceDef {
  id: string;
  name: string;
  /** Food: feeds need.food. One unit gives `nutrition` meals and spoils `spoil_per_day` of stock. */
  edible?: boolean;
  nutrition?: number;
  spoil_per_day?: number;
  food_group?: string;
}

export interface BuildingDef {
  id: string;
  name: string;
  size: number;
  cost: ResMap;
  build_days: number;
  placeable?: boolean;
  unlock_stage?: string;
  housing?: number;
  storage?: ResMap;
  job_slots?: Record<string, number>;
  resident_bonus?: ResMap;
  global_bonus?: ResMap;
  /** Border defense added while active (e.g. watchtower). */
  defense?: number;
  /** Spoilage multiplier for goods stored here (granary 0.2 for grain). */
  spoil_mult?: ResMap;
  /** Goods stored here are safe from rats. */
  rat_proof?: boolean;
}

export type JobKind = "gather" | "build" | "produce" | "guard" | "craft";

export interface JobDef {
  id: string;
  name: string;
  kind: JobKind;
  resource?: string;
  rate?: number;
  workplace?: string;
  outputs?: ResMap;
  /** Job done instead while this job's workplace is missing or full (farmers forage). */
  fallback?: string;
  /** Applied to every villager per living worker of this job (e.g. soldiers on guard). */
  global_bonus?: ResMap;
}

export interface NeedDef {
  id: string;
  name: string;
  model: "consume" | "target";
  weight: number;
  decay_per_day?: number;
  critical?: number;
  base_target?: number;
  rate_per_day?: number;
}

export interface TraitDef {
  id: string;
  name: string;
  modifiers: ResMap;
}

export interface EventDef {
  id: string;
  chance: number;
  conditions: {
    min_day?: number;
    max_day?: number;
    seasons?: string[];
    min_pop?: number;
    min_free_housing?: number;
    min_satisfaction?: number;
    once?: boolean;
  };
  effects: {
    stock?: Record<string, [number, number]>;
    need_all?: ResMap;
    health_random?: number;
    building_damage?: number;
    add_villager?: number;
    /** Lose this fraction of each resource not covered by rat-proof storage. */
    stock_loss_unprotected?: ResMap;
  };
  text: string;
  importance: number;
}

export interface ItemDef {
  id: string;
  name: string;
  kind: "weapon";
  cost: ResMap;
  work_ticks: number;
  power: number;
}

export interface MonsterDef {
  id: string;
  name: string;
  power: number;
  hero_title: string;
}

export interface StageDef {
  id: string;
  name: string;
  requires?: { min_pop?: number; buildings?: Record<string, number> };
}

// ---------- Runtime state (saved) ----------

export type Season = string;
export type Stage = string;

export interface World {
  save_version: number;
  seed: number;
  rng_state: number;
  tick: number;
  width: number;
  height: number;
  next_id: number;
  stage: Stage;
  fired_once: string[];
  /** Consecutive days the stores held only one food group (diet monotony). */
  monotony_days: number;
}

/** Columnar tile storage; index = y * width + x. */
export interface Tiles {
  terrain: string[];
  zone: number[];
  building: (number | null)[];
  resource: number[];
}

export type ZoneStatus = "hidden" | "discovered" | "clearing" | "cleared";

export interface Zone {
  id: number;
  danger: number;
  monster_def_id: string | null;
  monster_strength: number;
  status: ZoneStatus;
  cleared_tick: number | null;
  /** 0..1 while status is "clearing". */
  clear_progress: number;
  /** Villager ids sent to clear this zone. */
  squad: number[];
  cx: number;
  cy: number;
}

export type BuildingStatus = "planned" | "constructing" | "active" | "damaged" | "ruined";

export interface Building {
  id: number;
  def_id: string;
  x: number;
  y: number;
  status: BuildingStatus;
  build_progress: number;
  condition: number;
  built_tick: number | null;
}

export interface Skill {
  level: number;
  xp: number;
}

export interface Villager {
  id: number;
  name: string;
  birth_tick: number;
  death_tick: number | null;
  sex: "f" | "m";
  job_id: string | null;
  home_id: number | null;
  workplace_id: number | null;
  x: number;
  y: number;
  health: number;
  origin: "founder" | "native";
  generation: number;
  // Owned 1-n tables (VILLAGER_NEED / _TRAIT / _SKILL) kept nested for locality.
  needs: ResMap;
  traits: string[];
  skills: Record<string, Skill>;
  /** Combat fame from clearing zones and repelling raids; enough makes a hero. */
  renown: number;
}

export type TaskKind = "gather" | "build" | "produce" | "guard" | "craft" | "rest" | "idle";

export interface Task {
  villager_id: number;
  kind: TaskKind;
  target_x: number;
  target_y: number;
  target_building_id: number | null;
  progress: number;
  /** What a smith is forging (craft tasks only). */
  item_def_id: string | null;
}

export interface Item {
  id: number;
  def_id: string;
  /** Multiplier from the smith's skill. */
  quality: number;
  /** null = in the village armory. */
  owner_villager_id: number | null;
  made_tick: number;
}

export interface Hero {
  villager_id: number;
  title: string;
  since_tick: number;
}

export interface LogEntry {
  id: number;
  tick: number;
  event_def_id: string | null;
  text: string;
  importance: number;
  villager_id: number | null;
}

export interface GameState {
  world: World;
  tiles: Tiles;
  zones: Zone[];
  stock: ResMap;
  buildings: Building[];
  villagers: Villager[];
  tasks: Task[];
  items: Item[];
  heroes: Hero[];
  log: LogEntry[];
}
