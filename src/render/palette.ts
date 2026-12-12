// type id -> colour. The only place that knows what things look like; swapping dots for
// sprites later means replacing this map, not touching src/sim.

export const TERRAIN_COLOR: Record<string, string> = {
  "terrain.sea_deep": "#0d2440",
  "terrain.sea_shallow": "#1d4f78",
  "terrain.fresh_deep": "#2a6fa8",
  "terrain.fresh_shallow": "#4f9fd6",
  "terrain.spring": "#8fd3ff",
  "terrain.soil": "#4a3f2a",
  "terrain.clay": "#9a6a4a",
  "terrain.mud": "#5a4a35",
  "terrain.bedrock": "#5d6370",
  "terrain.mountain": "#b8bcc6",
  "terrain.cliff": "#7a7f8a",
  "terrain.cave": "#2a2230",
  "terrain.sand": "#8a7a52",
  "terrain.driftwood": "#a8814a",
  "terrain.wreck": "#6b4a2e",
  "terrain.fish": "#2f6f9a",
  "terrain.seaweed": "#3f8f6a",
  "terrain.deer": "#c08a52",
  "terrain.rabbit": "#d8c8a8",
  "terrain.fowl": "#c9a04a",
  "terrain.crab": "#e0603a",
  "terrain.grass": "#2c4a2a",
  "terrain.bush": "#b0425a",
  "terrain.forest": "#2f8a3c",
  "terrain.rock": "#8a8f99",
  "terrain.meadow": "#9b6fd0",
  "terrain.ore": "#d0873f",
};

export const JOB_COLOR: Record<string, string> = {
  "job.forager": "#ff6b8a",
  "job.beachcomber": "#5fd6a8",
  "job.woodcutter": "#7dd36f",
  "job.quarrier": "#c8ccd4",
  "job.herbalist": "#c79bff",
  "job.builder": "#ffb347",
  "job.farmer": "#ffe066",
  "job.soldier": "#5ad1ff",
  "job.miner": "#e0954a",
  "job.smith": "#ff5d3a",
  "job.carpenter": "#b98b5e",
  "job.toolmaker": "#8c6a4a",
  "job.scholar": "#8fb8ff",
  "job.charcoal_burner": "#555b66",
  "job.salvager": "#a07850",
  "job.fisher": "#4fa3d9",
  "job.hunter": "#b5651d",
  "job.herder": "#d9c26f",
  "job.miller": "#e8dcc0",
  "job.baker": "#d8a15a",
  "job.smoker": "#9a7b6b",
  idle: "#6f7782",
};

export const BUILDING_COLOR: Record<string, string> = {
  "building.wreck_camp": "#d9a066",
  "building.tent": "#c2b280",
  "building.hut": "#cfa874",
  "building.campfire": "#ff7b39",
  "building.storage": "#a0785a",
  "building.granary": "#e3c75b",
  "building.root_cellar": "#8d6e63",
  "building.farm": "#e3c75b",
  "building.smithy": "#ff5d3a",
  "building.workshop": "#b98b5e",
  "building.study_hall": "#8fb8ff",
  "building.charcoal_kiln": "#555b66",
  "building.house": "#e6d3b3",
  "building.stone_house": "#b8bcc6",
  "building.watchtower": "#7fb2ff",
  "building.coop": "#d9c26f",
  "building.mill": "#e8dcc0",
  "building.bakery": "#d8a15a",
  "building.smokehouse": "#9a7b6b",
};

export const RESOURCE_COLOR: Record<string, string> = {
  "res.berries": JOB_COLOR["job.forager"] ?? "#fff",
  "res.grain": JOB_COLOR["job.farmer"] ?? "#fff",
  "res.vegetables": "#7fcf6a",
  "res.legumes": "#c9a46b",
  "res.coal": "#555b66",
  "res.fish": JOB_COLOR["job.fisher"] ?? "#fff",
  "res.seaweed": JOB_COLOR["job.beachcomber"] ?? "#fff",
  "res.meat": JOB_COLOR["job.hunter"] ?? "#fff",
  "res.eggs": "#f3ead2",
  "res.flour": "#f5f0e6",
  "res.bread": "#d8a15a",
  "res.preserved": "#9a7b6b",
  "res.wood": JOB_COLOR["job.woodcutter"] ?? "#fff",
  "res.stone": JOB_COLOR["job.quarrier"] ?? "#fff",
  "res.herbs": JOB_COLOR["job.herbalist"] ?? "#fff",
  "res.ore": JOB_COLOR["job.miner"] ?? "#fff",
  "res.wreck_debris": BUILDING_COLOR["building.wreck_camp"] ?? "#fff",
};

export const MONSTER_COLOR = "#ff3b3b";
export const HERO_COLOR = "#ffd24a";
export const BORDER_COLOR = "rgba(255, 90, 90, 0.75)";
export const DANGER_TINT = "rgba(255, 40, 40, 0.13)";
export const CLEARING_TINT = "rgba(255, 150, 40, 0.18)";
export const SELECTED_ZONE_TINT = "rgba(255, 255, 255, 0.07)";
export const NIGHT_TINT = "rgba(0, 0, 30, 0.35)";

export const color_of = (map: Record<string, string>, id: string | null) =>
  map[id ?? "idle"] ?? "#ffffff";
