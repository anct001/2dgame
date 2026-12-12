// The game's own pixel-art palette: warm, saturated nature tones with autumn accents. Ramps run
// darkest → lightest; generators pick a step from the light direction plus a little noise.
import { ramp } from "./pixels";

export const OUTLINE = ramp("#1a1c22")[0]!;
export const SHADOW_A = 70; // alpha of drop shadows under trees, buildings and people

export const GRASS = ramp("#3d6326", "#4c7a2c", "#5d8f33", "#73a33b", "#8cb646");
export const GRASS_DRY = ramp("#4f6a26", "#62802c", "#789434", "#8fa63e", "#a6b84c");
export const FOREST_FLOOR = ramp("#2c4a22", "#375a27", "#456b2d", "#557c34");
export const SOIL = ramp("#6a4a2c", "#7d5934", "#91693d", "#a67b48");
export const CLAY = ramp("#7a4a34", "#94593d", "#ad6c4a", "#c48159");
export const MUD = ramp("#3e3226", "#4d3e2e", "#5c4a37", "#6b5641");
export const SAND = ramp("#b89a5c", "#cdb06a", "#dcc27c", "#e8d394", "#f2e3b0");
export const ROCK_GROUND = ramp("#4f5458", "#61666a", "#74797c", "#898d8f");
export const MOUNTAIN = ramp("#3d4048", "#4f535c", "#646872", "#7b8089", "#979ca4", "#dfe4e8");
export const CLIFF = ramp("#2e2f35", "#3c3e45", "#4c4f57", "#5e6169");
export const SEA_DEEP = ramp("#143a5e", "#184670", "#1d5280", "#235d8e");
export const SEA_SHALLOW = ramp("#22688e", "#2a7aa0", "#3590b3", "#47a6c2");
export const FRESH_DEEP = ramp("#1d4f73", "#245d84", "#2c6c94");
export const FRESH_SHALLOW = ramp("#337f9f", "#3e92b0", "#4fa6c0", "#66b9cc");
export const FOAM = ramp("#bfe3ea", "#e6f6f8");

export const PINE = ramp("#173a33", "#1f4d40", "#28624d", "#357a5b", "#4a936a");
export const LEAF_GREEN = ramp("#24481f", "#2f5e26", "#3f762e", "#55913a", "#76ad48");
export const LEAF_YELLOW = ramp("#5a5a1c", "#7d7a22", "#a39c2c", "#c8bd3c", "#e3d75a");
export const LEAF_ORANGE = ramp("#6e2f14", "#96421a", "#c0591f", "#e07a2a", "#f3a040");
export const TRUNK = ramp("#3b2618", "#523522", "#6b472d");
export const BERRY = ramp("#7a1630", "#b0283f", "#e04a58");
export const FLOWERS = ramp("#f2e6c8", "#f0c24a", "#c992e8", "#e87a9a");

export const STONE = ramp("#3f3e44", "#56545a", "#6e6b70", "#8a8689", "#a9a4a4", "#c4bfbb");
export const ORE = ramp("#8a4a1c", "#c26a24", "#e8943a");
export const WOOD = ramp("#4a2e1a", "#63402a", "#7d5434", "#976a42", "#b4854f");
export const CANVAS = ramp("#8f8160", "#aa9a72", "#c4b488", "#ddd0a4");
export const THATCH = ramp("#6e5424", "#8c6c2e", "#a9853a", "#c49f4a");
export const STONE_WALL = ramp("#5a5c62", "#6f7279", "#878a90", "#a2a4a8");
export const ROOF_RED = ramp("#5a2420", "#7a3028", "#9a4032", "#b5523e");
export const ROOF_BLUE = ramp("#22344e", "#2e4664", "#3c5a7c", "#4d6e92");
export const FIRE = ramp("#c2361a", "#f06a1e", "#ffb238", "#fff0a0");

export const SKIN = [ramp("#c98b62", "#e0a77c"), ramp("#a8693f", "#c4845a"), ramp("#6e4428", "#8a5a38")];
export const HAIR = ramp("#2a1d16", "#5a3a20", "#a0662c", "#d8b25a", "#7a7a80");
export const MONSTER = [
  ramp("#4a2a1a", "#6e3e24", "#94562e"),
  ramp("#5a2a20", "#83392a", "#ab4c34"),
  ramp("#5e1e2a", "#8a2a38", "#b23c48"),
  ramp("#4a1e48", "#6c2c66", "#8f3e86"),
  ramp("#2e1a48", "#44266a", "#5e388e"),
];
