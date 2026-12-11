# STATE

<!-- Agent session memory. Keep under ~40 lines; replace stale content instead of appending. -->

## Goal
- v1 (Layer 1): shipwreck → village, resources, villager needs, dots on black. **Playable.**

## Done
- Agent rules, hooks, check.sh; design brief; data model + ER.
- TS/Vite/Vitest scaffold. Sim: world gen (coast, zones, guaranteed start resources), needs/eating/health/death,
  housing + workplaces, jobs (gather/build/produce), day/night shifts, daily events/regrowth/stage, actions
  (place/repair building, job +/-), save/load (localStorage, versioned). 16 tests.
- Render: dot map, monsters/danger tint, buildings, villagers by job colour, night tint, side panel, event log.
- Balance probe: idle colony stagnates at 8; basic strategy (farm, campfire, tents, storehouse) reaches Village ~day 30–60.

## Next
- Playtest feel; tune numbers in `data/` (winter food, storage caps, survivor arrival rate).
- Zone clearing (soldiers/heroes) so the map can expand — needs user design call.
- Tooltips / villager list; mobile layout.

## Decisions
- Agent docs in English. Sim/render separated; content data-driven; seeded RNG; tick-based time.
- Pathfinding = BFS recomputed per step (no cached paths) so save/load stays deterministic.
- Survivors arrive via event (needs free housing + satisfaction ≥ 55); births belong to the generations layer.

## Open questions (user)
- Expeditions auto vs control · sea monster enemy/god/both · native races · solo/team.
