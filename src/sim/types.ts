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
  /** Seasons in which the resource regrows (default: all but winter). */
  regen_seasons?: string[];
  /** Tool power needed to gather here (codex hardness for chop/cut/mine); hands have `tools.hand_power`. */
  hardness?: number;
  /** Refilled to `amount` on this day of this season (e.g. bushes fruit mid-summer). */
  refill?: { season: string; day_of_season: number };
  depleted_to?: string | null;
  /** Ticks to step onto this tile (codex move_cost; default 1). */
  move_cost?: number;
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
  /** Technique or research needed before it can be built. */
  unlock_tech?: string;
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
  /** A crop field: has a planting lifecycle worked by its job slots. */
  field?: boolean;
  /** Housing tier upgraded in place (tent → hut, house → stone house): next def, its cost and days. */
  upgrades_to?: string;
  upgrade_cost?: ResMap;
  upgrade_days?: number;
  /** Firewood each resident burns (stone house 0.6) and extra health regen for residents. */
  firewood_mult?: number;
  health_regen_bonus?: number;
  /** Livestock pen: most hens it holds (coop). */
  flock_cap?: number;
}

export type JobKind =
  | "gather"
  | "build"
  | "produce"
  | "guard"
  | "craft"
  | "farm"
  | "research"
  | "herd";

export interface JobDef {
  id: string;
  name: string;
  kind: JobKind;
  resource?: string;
  rate?: number;
  workplace?: string;
  /** Consumed per work hour by `produce` jobs (charcoal burner: wood). */
  inputs?: ResMap;
  /** Also consumed per hour: one of these, whichever is most plentiful (smoker: fish or meat). */
  input_any?: ResMap;
  /** Stop once this much output is in store (miller: flour is inedible, so grind only what bakers use). */
  stock_target?: number;
  /**
   * Gather jobs: stop once the store holds this many days of the village's eating (berries spoil
   * fast, so picking past it only rots them and strips the bushes). Ignored in a famine.
   */
  stock_target_days?: number;
  outputs?: ResMap;
  /** Job done instead while this job's workplace is missing or full (farmers forage). */
  /** Gather only with a tool of this job equipped (codex: fishing needs a rod or net). */
  requires_tool?: boolean;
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
    /** At most once per in-game year. */
    once_per_year?: boolean;
    /** Only while at least one field has a crop growing. */
    growing_fields?: boolean;
    /** Expected occurrences per season; ≥1 means exactly once on a random day. Replaces `chance`. */
    per_season?: number;
  };
  effects: {
    stock?: Record<string, [number, number]>;
    need_all?: ResMap;
    health_random?: number;
    building_damage?: number;
    add_villager?: number;
    /** Lose this fraction of each resource not covered by rat-proof storage. */
    stock_loss_unprotected?: ResMap;
    /** Multiply the coming harvest of one / all growing fields. */
    field_yield?: { mult: number; scope: "one" | "all"; spare_frost_safe?: boolean };
    /** Crops grow slower for this many days. */
    drought_days?: number;
    /** Turn `count` random tiles of terrain `on` into terrain `id` (storms leave driftwood). */
    spawn_terrain?: { id: string; on: string; count: [number, number] };
  };
  text: string;
  importance: number;
}

export interface ItemDef {
  id: string;
  name: string;
  kind: "weapon" | "tool";
  cost: ResMap;
  work_ticks: number;
  /** Combat power (weapons). */
  power?: number;
  /** Building whose craftsman makes it (smithy, workshop). */
  workshop: string;
  /** Tools: jobs that use it, work speed multiplier, work hours before it breaks, tier. */
  jobs?: string[];
  /** Technique or research needed before it can be made. */
  unlock_tech?: string;
  work_mult?: number;
  durability?: number;
  tier?: number;
  /** Tools: strength against hardness (codex tool_power). */
  tool_power?: number;
  /** Made from wreck scrap before any wood comes in, so it ignores the tools' wood reserve. */
  first_tool?: boolean;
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
  /** Days of drought left (crops grow slower). */
  drought_days: number;
  /** Days the drought has lasted; after a few (codex i08) far streams dry to mud (`dried`) until it ends. */
  drought_run: number;
  /** Stores below a few days of food: non-food workers forage (`famine.ts`). */
  famine: boolean;
  dried: number[];
  /** Last day each event fired, for once-per-year events. */
  last_fired: Record<string, number>;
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
  /** Coastal plain near the landing: never had monsters and never gets them back. */
  coastal?: boolean;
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
  /** Crop field state, for buildings whose def has `field: true`. */
  field?: Field;
  /** Def id it is being upgraded to; builders work it like a site while residents stay. */
  upgrade_to?: string;
  /** Livestock in a pen (def has `flock_cap`). */
  flock?: Flock;
}

export interface Flock {
  hens: number;
  /** Day a herder last tended the flock; untended hens don't lay. */
  tended_day: number;
}

export interface CropDef {
  id: string;
  name: string;
  output: string;
  sow_seasons: string[];
  grow_days: number;
  yield: number;
  /** Change to the field's fertility per harvest (beans restore it). */
  fertility: number;
  /** Keeps growing in winter, at a reduced rate. */
  hardy?: boolean;
  /** Not hurt by early frost. */
  frost_safe?: boolean;
}

export type FieldStage = "fallow" | "plowed" | "growing" | "ripe";

export interface Field {
  /** Crop id the player chose, or "auto" (rotation picked by the sim). */
  plan: string;
  stage: FieldStage;
  crop_id: string | null;
  /** 0..1 while growing. */
  growth: number;
  fertility: number;
  /** Labour hours done in the current stage (plow / sow / tend). */
  work: number;
  /** Weather/pest multiplier on the coming harvest. */
  yield_mult: number;
  /** Crop left to bring in once ripe. */
  ripe_amount: number;
  /** Amount harvested per labour hour (fixed when the crop ripens). */
  harvest_rate: number;
  ripe_days: number;
  tended_day: number;
  last_crop: string | null;
  /** Fenced against rabbits (codex i20). */
  fenced: boolean;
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
  /** Stand-in job taken up in an emergency (emergency.ts); the player's `job_id` resumes after. */
  emergency_job?: string;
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
  /** Walking ticks banked toward the next tile (its move_cost); absent = 0. */
  move_progress?: number;
}

export type TaskKind =
  | "gather"
  | "build"
  | "produce"
  | "guard"
  | "craft"
  | "farm"
  | "research"
  | "herd"
  | "rest"
  | "idle";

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
  /** Tools: work hours left before it breaks. */
  durability?: number;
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
  progress: Progress;
}

export interface TechEffects {
  /** Extra fertility change per harvest of these crops. */
  crop_fertility?: ResMap;
  /** Multiplies the daily chance of these events. */
  event_chance?: ResMap;
  drought_immune?: boolean;
  /** Harvest bonus for fields with water nearby. */
  near_water_yield?: number;
  /** Multiplies spoilage everywhere. */
  spoil_mult_all?: number;
  /** Extra storage per building type and resource. */
  building_storage?: Record<string, ResMap>;
  /** Replaces the spoil multiplier per building type and resource. */
  building_spoil?: Record<string, ResMap>;
  /** Extra share of durability on newly made tools. */
  tool_durability?: number;
}

export interface TechDef {
  id: string;
  name: string;
  /** technique: unlocks itself when its counters are reached; research: bought with knowledge. */
  kind: "technique" | "research";
  requires?: string[];
  /** Activity counters that must be reached (`gathered.res.wood`, `harvests`, `made.tool`...). */
  counters?: ResMap;
  /** Knowledge points (research). */
  points?: number;
  /** Log line on discovery; `{name}` is a villager. */
  text: string;
  effects: TechEffects;
}

export interface Progress {
  counters: ResMap;
  unlocked: string[];
  /** Research being studied, or null (knowledge then waits in the bank). */
  research: string | null;
  /** Points put into each research so far. */
  research_points: ResMap;
  /** Knowledge not yet spent on a research. */
  knowledge: number;
}
