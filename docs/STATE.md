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

- Layer 2: Miner (ore tiles), Smithy + Smith crafts `data/items.json` weapons (spear, iron sword; pays on start,
  quality from smith skill). Soldiers auto-equip best free weapon. Power = 1 + weapon + hero bonus drives zone
  clearing and border defense. Renown from clears (lead takes most) / repelled raids → titled Hero (+power,
  village joy). Armory panel, villager weapon/power/renown, gold ring for heroes. Save v3. 43 tests.

## Next
- Playtest feel; tune numbers in `data/` (winter food, storage caps, survivor arrival rate, military costs).
- Playtest Layer 2: wood ran dry by day 45 on seed 2 (smithy + spears compete with building); heroes rare (0–3 by day 60).
- Expeditions (send heroes beyond the frontier); hero death/legacy once generations exist.
- Tooltips / villager list; mobile layout.

## Decisions
- Agent docs in English. Sim/render separated; content data-driven; seeded RNG; tick-based time.
- Pathfinding = BFS recomputed per step (no cached paths) so save/load stays deterministic.
- Zone clearing is deterministic (no dice): enough soldiers => success; price = idle workers + health.
- Raids: dice decide *whether* a raid comes; the outcome is pure stats (defense vs strength).
- Smith crafts only while armory < soldiers + spare, or for upgrades to the top weapon (no hoarding of spears).
- Heroes are emergent from renown, not hired; title = name + monster epithet.
- Survivors arrive via event (needs free housing + satisfaction ≥ 55); births belong to the generations layer.

## Open questions (user)
- Expeditions auto vs control · sea monster enemy/god/both · native races · solo/team.
