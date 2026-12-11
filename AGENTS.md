# AGENTS.md — 2dgame

Shared rules for every coding agent (Claude Code, Codex, Cursor, Copilot, Gemini…).
Keep this file short: it is loaded into every session. Details live in `docs/`.

## Project
- 2D fantasy village→city builder: shipwreck start, generations, law, factions, sea monster arc. Brief: `docs/DESIGN.md`. Data model / ER: `docs/DATA_MODEL.md`.
- Stack: **TypeScript + Vite + Canvas 2D**, tests with Vitest. `npm run dev` (play), `npm test`, `scripts/check.sh` (lint + typecheck + tests).
  - `src/sim/` pure simulation (no DOM) · `src/render/` canvas + panel (reads state only) · `src/main.ts` glue/input · `data/*.json` content.
- **Current scope:** Layer 1 (wreck, village, needs, dots on black) + zone clearing, border raids, Layer 2 (smith, weapons, heroes). Don't build generations/law/factions/expeditions until asked.
- Design invariants:
  - Simulation is pure data + rules, runs headless, deterministic for a given seed; renderer only reads state.
  - Entities have explicit type ids (`job.smith`, `terrain.forest`, `building.house`; see DATA_MODEL) so sprites map 1:1 later.
  - One central villager record (age, job, faction, satisfaction, traits) shared by all systems.
  - Game content (buildings, costs, needs, events, laws) is data in `data/`, not code branches.
  - Sim advances in discrete ticks independent of frame rate, so fast-forward = more ticks.
- Layout (target):
  - `src/` game code · `assets/` art/audio (binary, never read) · `data/` JSON/CSV game data
  - `tests/` automated tests · `scripts/` dev tooling · `docs/` design + state notes
- Session memory: `docs/STATE.md` — current goal, done, next, decisions. Read it first; update it before ending a task.

## World codex sync (`codex/` ⇄ artifact)
- `codex/` mirrors the artifact "Bách khoa vùng đất mới" byte for byte (`index.html`, `data/codex.json`;
  slug and last synced version in `codex/sync.json`). The game reads `codex/data/codex.json` at load
  (`src/sim/codex.ts`, ids linked in `data/codex_links.json`), so codex numbers win over `data/`.
- Before world-content work: `get_artifact` → if its version ≠ `codex/sync.json` version, pull both files
  (`read_file` paths) into `codex/`, run `scripts/check.sh`, `scripts/codex_sync.py record <version>`, commit.
- After editing `codex/` in the repo: `publish_files` both files to the artifact (shared_live "public"),
  then `scripts/codex_sync.py record <new version>` and commit. `scripts/codex_sync.py` shows local drift.
- Both sides changed: merge per entity key (`kind:id`); ask the user only when the same field differs.
- Never reformat `codex/` (prettier-ignored); keep byte equality with the artifact.

## Workflow
1. **Understand → plan → change → verify.** For changes touching >2 files, write a 3–7 step plan first.
2. **Smallest change that works.** No drive-by refactors, renames, or reformatting of untouched code.
3. **Verify before claiming done:** run `scripts/check.sh` (lint + tests). Report failures honestly with the relevant output lines.
4. **Bugs: root cause first.** Reproduce, state a hypothesis, confirm, then fix. Add a regression test when feasible.
5. Ask only when a decision is genuinely ambiguous (game design, art direction); otherwise pick the sensible default and say so.

## Code rules
- Separate **simulation** (game state, rules) from **presentation** (rendering, audio, input mapping). Logic must be testable headless.
- Use `delta` time for all movement/timers; physics in a fixed timestep.
- No allocations / node lookups / file I/O inside per-frame loops; cache references.
- Tunable numbers (speed, HP, damage, spawn rates) go in `data/` or exported config, not magic numbers.
- Randomness through one seeded RNG so runs are reproducible.
- One responsibility per file; keep files < ~300 lines, functions < ~40 lines.
- Names: `snake_case` files, `PascalCase` types/scenes, `UPPER_SNAKE` constants. Assets: `category_name_variant.ext` (e.g. `enemy_slime_idle.png`).
- Comments explain *why*, not *what*. No commented-out code.

## Context & token discipline
- **Search, don't dump:** use grep/glob to locate, then read only the needed range (offset/limit). Never read a whole large file to find one function.
- **Never open** binaries or generated output: `assets/**` audio/fonts/archives, `.godot/`, `.import/`, `build/`, `dist/`, `export/`, `node_modules/`, lockfiles, `*.min.js`, `*.map`.
- Don't re-read a file you just edited; don't re-run a passing command to "double-check".
- Limit command output: `| head -50`, `| tail -50`, `--quiet`, `-q`. Never `ls -R` / unbounded `tree` / `find` without `-maxdepth`.
- Answers: lead with the result, no restating the request, no long summaries of diffs the user can see.
- Prefer editing existing files over creating new ones. Don't create docs unless asked (except `docs/STATE.md`).

## Git
- Small, focused commits; imperative subject ≤ 72 chars (`Add slime enemy patrol AI`).
- Never commit secrets, build output, or large binaries outside `assets/`.
- Never force-push or rewrite shared history.
