# STATE

<!-- Agent session memory. Keep under ~40 lines; replace stale content instead of appending. -->

## Goal
- v1 (Layer 1): shipwreck → village, resources, villager needs, dots on black.

## Done
- Agent rules (AGENTS.md, CLAUDE.md), hooks, check.sh.
- Design doc imported: `docs/design/idea_vi.md` (full, VI) + `docs/DESIGN.md` (brief, EN).
- Data model + ER diagrams: `docs/DATA_MODEL.md` (v1 tables + later layers).

## Next
- User decides engine/platform (web, Godot, Python…) → update AGENTS.md + check.sh.
- Define villager/tile/building data model + tick loop (headless, tested).
- Dot renderer + side panel + event log.

## Decisions
- Agent docs in English (fewer tokens).
- Sim/render strictly separated; content data-driven; seeded RNG; tick-based time.
- v1 scope = Layer 1 only.

## Open questions (user)
- Engine · expeditions auto vs control · sea monster enemy/god/both · native races · solo/team.
