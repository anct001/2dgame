# DESIGN — compact brief for agents

Source of truth: `docs/design/idea_vi.md` (Vietnamese, full). This file is the short version; read the source only for the section you are working on (grep a heading).

## Pitch
2D fantasy village builder → city over generations. Shipwrecked survivors land on an unknown coast. A **sea monster** (fixed, never roams) guards the ocean: ships stay near shore, so the land is the play world and the monster is the late-game arc / final boss.

## Core loop (one in-game day)
gather (wood, stone, food, herbs) → build (house, storage, workshop, farm) → population & needs (food, shelter, safety, joy) → events (weather, disease, monsters, traders, ruins) → unlocks → repeat at larger scale.
Side loops: expeditions (stat-resolved, no direct control) and story reveals.
Villagers are individuals with job + traits (smith needs coal, healer needs herbs), not just a number.

## Stages
1. Survival (wreck debris = scarce one-shot resource) 2. Village (jobs, smith, storage) 3. Town (market, walls, army) 4. City (districts, tax, law, factions; sea monster must be dealt with).

## Systems (added in layers, only when the previous layer is fun)
- **Zones & land monsters:** map split into zones with danger level; uncleared zones can't be built on; clearing needs soldiers/weapons/heroes; longer border = more defense; deeper = stronger + rarer loot.
- **Time & generations:** seasons/years, life cycle, inherited skills/traits, founders vs native-born, buildings decay, auto-written chronicle, monuments/festivals. City scale: track ~dozens of notable characters, rest as groups.
- **Law:** customs → rules → written law → institutions. ~15–20 laws, each a clear trade-off tied to a group/event; needs enforcers; old laws become obsolete.
- **Factions (2–3 per stage, 4–5 core):** Founders' Guild, Sailors' Guild, Farmers' Guild, Merchants' Guild, Mages' Guild (late). Stats: influence, loyalty, demands. Governments change by reform/coup/revolution. Biggest split: kill / worship / avoid the sea monster.
- **Combat:** strategic only (expeditions, crafted weapons, heroes). Optional late dungeon mode — not before core + art exist.

## v1 = Layer 1 only, dots on black
- Shipwreck start, build village, resources, villager needs, a few dozen dots. No generations/law/factions yet.
- Render: tile grid (colour/char per terrain), villager = dot coloured by job, side panel of numbers, scrolling event log, click a dot for stats. Danger zones = red tiles with monster dots.
- **Hard rule:** simulation knows nothing about colours/sprites; renderer reads state and draws. Every entity has an explicit type so sprites can be mapped later.
- Design the villager data model early (age, job, faction, satisfaction, traits) — every later system reads/writes it.
- Needs a fast-forward control.

## Open questions (do not decide silently — ask the user)
Engine/platform for v1 · expeditions auto vs direct control · sea monster enemy/god/both · native races · solo or team.
