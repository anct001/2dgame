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

- Zone clearing (simple stats): Soldier job (guards give +safety, capped); send ≥ monster_strength soldiers to a
  frontier zone; fixed duration + health cost; retreat if squad drops below strength. Save v2 + migration. 24 tests.

- Border pressure: bordering monster zones raid daily (chance ∝ contact tiles, after 5 grace days);
  strength = danger×2 vs defense = guards×2 + watchtowers; deficit => fixed injury/food/safety/building damage.
  Red border line on map, Border panel (length, risk/day, defense vs strongest). 31 tests.

## Next
- Playtest feel; tune numbers in `data/` (winter food, storage caps, survivor arrival rate, military costs).
- Expeditions/heroes, weapons from a smith (Layer 2) to make soldiers stronger than 1 guard = 2 defense.
- Tooltips / villager list; mobile layout.

## Decisions
- Agent docs in English. Sim/render separated; content data-driven; seeded RNG; tick-based time.
- Pathfinding = BFS recomputed per step (no cached paths) so save/load stays deterministic.
- Zone clearing is deterministic (no dice): enough soldiers => success; price = idle workers + health.
- Raids: dice decide *whether* a raid comes; the outcome is pure stats (defense vs strength).
- Survivors arrive via event (needs free housing + satisfaction ≥ 55); births belong to the generations layer.

## Open questions (user)
- Expeditions auto vs control · sea monster enemy/god/both · native races · solo/team.
