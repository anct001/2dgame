---
name: perf-profile
description: "Performance review of 2dgame's sim tick and Canvas render loop — finds hot-path costs, allocations and O(n²) scans, measures against budgets when set, ranks fixes. Use when the game stutters, fast-forward is slow, or before scaling the map/population."
argument-hint: "[system-name | 'full']"
---

# Performance Profile

Adapted from Claude-Code-Game-Studios (MIT).

## Rule zero

Mark every input FOUND/ABSENT. A metric with no budget is `NOT ASSESSED`, never "OK" against a
placeholder. Static reading finds candidates; only measurement confirms them — label which is which.

## 1. Scope

A system (pathfinding, jobs, raids, rendering, save…) or `full`.

## 2. Budgets

Look in `data/config.json`, `docs/DESIGN.md`, `docs/STATE.md`, AGENTS.md. Typical ones to ask the
user for if absent: frame time (16.67 ms at 60 fps), ticks per second at max fast-forward, max
map size / population, save size and load time. Unset → NOT ASSESSED.

## 3. Analyse

**Sim (`src/sim/`, per tick):** loops over all villagers × all tiles/buildings; repeated lookups
that could be cached (`queries.ts`); pathfinding calls per tick (`pathfind.ts`, `heap.ts`) and
whether results are reused; allocations (arrays/objects/closures, spread, `map/filter` chains) in
tick code; string building in hot paths; work done every tick that only changes daily
(`ticks_per_day`).

**Render (`src/render/`, per frame):** redrawing the whole static map each frame instead of an
offscreen cached layer; per-tile `fillStyle` changes and string colour building; DOM updates of
the side panel every frame instead of on change; `requestAnimationFrame` loop running sim ticks
in a way that scales badly with speed (`src/main.ts` `tick_frame`).

**I/O:** save/load JSON size, localStorage writes frequency.

AGENTS.md already forbids allocations, node lookups and I/O in per-frame loops — treat violations
as findings with file:line.

**Measure when possible:** a scratch Vitest/bench that runs N ticks on a fixed seed and reports
ms/tick (sim is headless), or the browser's Performance panel via `npm run dev`. Keep scratch code
out of the repo unless asked.

## 4. Report

```
## Performance Profile: [scope]   Generated: [date]
### Budgets        | Metric | Budget | Measured / estimated | OK / WARNING / OVER / NOT ASSESSED |
### Hotspots       | # | file:line | Issue | Impact (measured/estimated) | Effort S/M/L |
### Recommendations (priority order: location, expected gain, risk, approach)
### Quick wins (< 1 h)
### Needs runtime measurement
```

Ask before writing to `docs/reports/perf_[scope]_[YYYY-MM-DD].md`; keep NOT ASSESSED sections in
the file. For M/L items ask: fix now / reduce scope (`/scope-check`) / defer / architecture
decision (`engineering:architecture`).

Rules: never optimise without measuring; every recommendation carries an estimated impact; keep the
sim deterministic (same seed → same result) through any optimisation, and re-run `scripts/check.sh`.
