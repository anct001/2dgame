// Tiny HTML helpers shared by the panel modules.
import { RESOURCES, def } from "../sim/content";
import type { ResMap } from "../sim/types";

export const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const n0 = (v: number) => Math.floor(v).toString();
export const n1 = (v: number) => (Math.round(v * 10) / 10).toString();
export const dot = (col: string) => `<span class="dot" style="background:${col}"></span>`;
export const bar = (v: number) =>
  `<span class="bar"><span style="width:${Math.round(v)}%;background:${v < 30 ? "#e55" : v < 60 ? "#eb5" : "#5c7"}"></span></span>`;

/** "6 wood, 2 stone" (or "free"). */
export const cost_text = (c: ResMap) =>
  Object.entries(c)
    .map(([r, n]) => `${n} ${def(RESOURCES, r).name.toLowerCase()}`)
    .join(", ") || "free";
