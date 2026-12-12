# STATE

<!-- Agent session memory. Keep under ~40 lines; replace stale content instead of appending. -->

## Goal

- v1 (Layer 1): shipwreck → village, resources, villager needs, dots on black. **Playable.**

## Done

- Agent rules, hooks, check.sh; design brief; data model + ER.
- `docs/world_structure.xlsx`: world overview (map size/layout, terrain stats over 20 seeds, monsters by danger,
  mechanics, seed-1 map as coloured cells). Regenerate by hand if map/monster data changes.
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

- Balance pass (wood + heroes): probes showed wood is never short with ≥1 woodcutter (caps by ~day 45); the
  "wood ran dry" case was zero woodcutters. Added hints instead of new numbers: ⚠ on stock nobody gathers when
  < 25% cap, "Smith waiting for: X" in Armory. Heroes: raid renown now scales with danger and goes mostly to the
  strongest guard; ties go to the more renowned (glory concentrates). First hero day 35–61 on 8/8 seeds,
  1–3 heroes by day 90 (was 0 on most seeds). 46 tests.

- Repairs: condition 0 → `ruined` (stops working; residents/workers/storage lost), damaged still works.
  `src/sim/repairs.ts` (damage ladder + log reminder, repair cost 33%/66%, queue ruined-first), Repairs panel at
  top with per-building + "Repair all affordable", ruined drawn faded/dashed red. Probe: ruins rare (1 of 6 seeds
  by day 90 without repairs; that seed fell to pop 7 vs 12). 50 tests.

- Wood surplus → firewood (`systems/firewood.ts`, `config.firewood`): each villager burns 0.1 wood/day in autumn,
  0.4 in winter (stockpile first; note the seasonal yield, winter ×0.35, applies only to food, not wood); wreck debris burns when wood is gone. No fuel =
  cold: shelter target −30, no health regen, −2 health/day, one log line per season. Panel: "Firewood: burning
  X/day · winter needs ~N (have M)", red when short outside spring; "full" on a stock that is capped while still
  gathered (reassign hint). Probe (pop 12): wood no longer sits at cap all year; year-1 winter empties the pile. 56 tests.

- Winter famine (seed 1): root cause was a raid ruining the only farm before winter — farmers kept the job with no
  workplace and produced nothing — plus a camp food cap (80) too small to stockpile a winter. Fix: `job_def.fallback`
  (farmer → forager while no farm room; back to the farm when repaired), camp food cap 120, Jobs panel shows
  "N forager"/"N idle" for workers without a workplace. Probe 8 seeds × 120 days: 0 deaths (seed 1 was 23);
  seed 1 still ends winter 1 at 0 food, seed 4 stays tight. 58 tests.

- Re-measure after famine fix (8 seeds × 120 days, scripted "smith" play + repairs): 0 deaths everywhere.
  Heroes: first d35–55, 2–3 by d90, none added d90–120. Raids 7–15 per run, mostly repelled; seed 1 weak
  (10 breaches / 15 raids, 4 ruins). Firewood: winter 1 empties wood on 3 seeds but debris covers it
  (cold < 1 day, seed 1 only); year 3 wood near cap only on the 2 strongest seeds.
  **Finding:** all 11 zones are cleared by day 65–83 on every seed → no border, no raids, no renown,
  soldiers idle for the rest of the game. Late-game military needs new content (design decision pending).

- Hover tooltip: `src/render/villager_card.ts` shared by tooltip and selection panel (identity, job/acting job, task,
  health, needs, weapon/power/renown, home/work, traits, skills).
- Re-infestation (user picked option 1, `systems/reinfest.ts`, `config.reinfest`): a cleared zone with no building
  on it, 15+ days after clearing, has a 4%/day chance to get monsters back at danger +1 (cap 5, monster tier from
  danger). Settled zones (any building tile) are held for good. Zone panel says when monsters may return; Border
  panel counts unsettled cleared zones. Probe 6 seeds × 180 days: raids after day 60 went from 0 to 4–22 per
  30 days, heroes 2–3 → 4 (= all soldiers in the scripted play), 0 deaths, breaches unchanged. 62 tests.

- Hover tooltip on villagers (`render/villager_card.ts`): stats, needs, weapon, power, renown, home/work, skills.

- Food P1 (`src/sim/food.ts`, `config.food`): `res.food` split into `res.berries` (foraged, nutrition 1.0, spoils
  6%/day, group fruit) and `res.grain` (farm, 0.8, 0.5%/day, starch). Eating takes the most perishable first.
  Spoilage daily; goods fill the best store first (granary grain ×0.2, root cellar berries ×0.25), overflow spoils
  at base rate. `event.rats` eats 10% of grain not in a granary (from day 20). Diet: +8/+12 joy for 3/4 food
  groups, −5 after 10 days on ≤1 group. Panel "Food: N meals (~D days) · spoiling · diet". Save v4 (`res.food` →
  berries). Camp grain cap 150 (=120 meals, parity with the old food cap), storehouse 180. Probe 8 seeds × 120
  days: 0 starvation (seed 2 starved 17 before the cap fix: two raids stole 48 meals at the start of winter),
  winter-1 low 33–79 meals; granary roughly doubles year-2/3 stocks. 68 tests.

- Food P2 (`src/sim/farming.ts`, `data/crops.json`, `config.farming`): the farm is now a crop field (still 3×3,
  `building.farm` with `field: true`): fallow → plow (2 worker-days) → sow (1) → grows daily by season (spring 1,
  summer 1.2, autumn 0.8, winter 0; hardy barley 0.5) → ripe → harvest (2). Farmers work only when the field needs
  hands (incl. a 4 h daily tend, +10% growth) and forage otherwise. Crops: wheat, barley, turnip, cabbage, beans
  (+fertility); new `res.vegetables`, `res.legumes`. Yield = base × fertility × weather × (1 + 0.1 × skill).
  Harvest only goes in as fast as storage has room; a ripe crop rots 10%/day and is lost after 5 days. "Auto" plan
  picks a crop that ripens before winter, avoids repeating the last crop, sows beans below 85% fertility, and the
  quickest crop when stores are under 8 days. Weather events: drought, pests, early frost, bumper harvest
  (`growing_fields`, `once_per_year` conditions). Field panel: status, fertility, plan buttons. Wreck now
  starts with 60 grain (first harvest is ~day 16–26, not continuous). Save v5. Probe 8 seeds × 120 days, basic
  play (1 field, 2 farmers, rest soldiers): 0 starvation, pop 12, winter-1 low 38–209 meals. Flax deferred (no
  fibre use yet). 76 tests.

- Food P3, tools (`src/sim/systems/tools.ts`, tools in `data/items.json`, `config.tools`): one tool slot per
  villager. Tier 1 (stone/wood, ×1.25, 150 work hours) from the new Carpentry (`building.workshop`, Carpenter job);
  tier 2 (iron, ×1.5, 300 h) from the Smithy after weapons. Families: axe, pick (quarrier+miner), hoe & sickle
  (farmer: faster field work and a bigger harvest), hammer & saw (builder), basket (forager), flint knife
  (herbalist). Tools wear 1/hour of matching work and break at 0 (log only when no spare). Auto-equip: best
  free tool to the most skilled matching worker. Workshops make missing tools (one per worker + 1 spare), then
  upgrades; tools never spend the last 15 wood (`tools.reserve`). Panel "Tools" (equipped/workers, spares,
  worn, carpentry waiting for); villager card shows the tool. Weapon code now filters to weapons.
  Fix found by the probe: repairs paid in wreck debris could never be paid once debris burned as firewood, so a
  ruined farm stayed ruined forever; repair costs now swap debris for wood (`repair.substitute`). Probe 8 seeds ×
  120 days, with/without Carpentry: 0 starvation, pop 12; 6–7 of 7 tool users equipped by day 80 (iron mostly,
  smith makes ~10 iron tools); carpenter busy only 6–23% of work hours. Steel/coal (tier 3) and armour deferred.
  83 tests.

- Food P4, progress (`src/sim/tech.ts`, `src/sim/tech_effects.ts`, `data/techs.json`, `config.research`):
  techniques unlock themselves daily from activity counters (Farming: 30 berries gathered → fields; Carpentry:
  60 wood → Carpentry; Stonework: 60 stone → root cellar + Study hall; Crop rotation: 3 harvests incl. beans →
  beans +0.05 fertility, pests ×0.5; Skilled crafting: 10 tools → +25% tool durability). Research is bought
  with knowledge from Scholars at the Study hall (1/work hour × skill) and idle elders ≥55 (0.25/h); one chosen
  research at a time, unspent knowledge is banked. Research: Irrigation (fields within 2 tiles of water +25%,
  drought immune), Pottery (all spoilage ×0.7), Improved granary (+100 grain, spoil ×0.1), Steelmaking (needs
  20 smithy pieces; Charcoal kiln + Charcoal burner 3 wood → 1 coal; steel tools ×1.8, 500 h). `produce` jobs
  can now consume inputs. Buildings/items carry `unlock_tech`; build menu shows "🔒 <reason>". Knowledge panel:
  known, learning %, research bar, knowledge/day, research buttons. Save v6 (old saves know Farming, Carpentry,
  Stonework). Probe 8 seeds × 120 days (carpentry + study hall, scholar taken from the quarrier): 0 starvation,
  pop 12, first technique day 3–4, first research day 53–85 (gate "before day 60" met on 1/8: study hall waits
  for wood in the scripted play), year-3 food 241–422 vs 200–303 without research. Taking the scholar from the
  soldiers instead caused raids to collapse seed 5. Fishing/hunting/domestication/milling/baking/smoking techs
  wait for P6–P7. 92 tests.

- World codex (user's "Bách khoa vùng đất mới" artifact) mirrored in `codex/`; it **wins on conflict**.
  Only approved (non-draft) entities and the interactions ("Tác động") that map onto existing systems were
  applied. Season = 15 days (year 60); crop growth spring ×1.5 / summer 1 / autumn 0.7 / winter 0 for every
  plant (hardy barley no longer grows in winter); berry bush 12 (3×4 picks), regrows only in summer, refilled
  mid-summer; herb meadow 2, +0.2/day spring–autumn; tree 20 wood, boulder (rock) 20 stone, ore vein 20.
  Gather rates from codex ticks: forager 1.5/h, herbalist 0.333; axe halves chop time (i23) so hand woodcutter
  0.3125 and tier-1 axe/pick ×2 (iron 2.4, steel 2.9); quarrier/miner hand = half codex pick rate (0.2, 0.0625).
  Spoilage from `spoil_ticks` as mean life: berries 1/3 per day, herbs 0.1 per day. Storm: exactly once each
  autumn (`per_season: 1`), leaves 3–8 driftwood (2 wood) on sand; drought `per_season: 0.2` in summer.
  Our own numbers retuned to survive the longer winter: start stock berries 10 / grain 120, crop yields ×1.5.
  Probe 8 seeds × 180 days with an early granary: 0 starvation, pop 12; without a granary the wheat rots and
  seeds starve in winter 1 (the rot log says "build storage"). 96 tests.

- Codex sync: `codex/` = byte copy of the artifact (page + `data/codex.json`), `codex/sync.json` = slug, last
  synced version, file hashes; `scripts/codex_sync.py` (status / record) runs in check.sh and the session
  snapshot. Workflow in AGENTS.md "World codex sync". The game reads codex numbers at load
  (`src/sim/codex.ts` + `data/codex_links.json`): seasons, terrain amounts/regrowth/refill, gather rates,
  i23 tool speed, spoilage, storm/drought — edit the codex and the game follows. Linked draft entries
  (the six climate entries) are used anyway and listed in `CODEX_DRAFTS` until approved on the page.
- Codex items 3+4: 4–8 shipwreck pieces (12 debris each, never return) on the sand nearest camp; start
  debris 0, `event.wreck_salvage` removed; new Salvager job (0.3/h, one founder instead of a forager) falls
  back to foraging once the wreck is gone. 4–8 fish schools on water next to sand (walkable shallows, 12
  fish, +4/day all year); Fisher job (0.333/h) needs a Fishing rod (Carpentry, 2 wood, 240 h) and forages
  without one. Fish: protein, spoils 1/2 per day (root cellar ×0.25). Gather jobs with `fallback` fall back
  when nothing is left or a `requires_tool` job has no tool. Probe 8 seeds × 180 days: 0 starvation; fishers
  bring in 320–410 fish. Schools don't swim yet (codex: radius 6). 100 tests.
- Codex item 2, hardness vs tool power: terrain `hardness` from the codex (chop/cut/mine only: forest 3,
  rock 6, ore vein = weakest listed tool, pickaxe 6; picked things 0), items `tool_power` (Axe 4, Pickaxe 6,
  Iron pick 9 from the codex; Iron axe 6, Steel axe 8, Steel pick 10 ours), hands `tools.hand_power` 2.
  Gathering skips tiles harder than the villager's power; woodcutter/quarrier/miner fall back to foraging
  without the tool (driftwood needs none). Bootstrapping per codex ("ship scrap makes the first tools"):
  new Toolmaker job at the wreck camp (1 slot, founder instead of the quarrier) makes Axe (1 wood + 1 debris)
  and Pickaxe (1 wood + 2 debris), `first_tool` so the wood reserve doesn't block them; falls back to
  salvaging when nothing is wanted. Flint from the codex recipes is left out (draft item). Fixed: a craftsman
  switching to the fallback job mid-piece lost the paid materials (regression test). Tools panel says what is
  missing. Probe 8 seeds × 180 days: axes on day 1; 0 starvation when the granary is built before other
  projects (stone now waits for a pickaxe, so a granary started together with smithy/study hall came after
  the wheat and seeds starved). 104 tests.

- Codex world gen (`src/sim/world_map.ts` pipeline, `data/worldgen.json` ours, rules from the codex): elevation
  (`world_height.ts`: rises west→east, ridges counted from codex mountain per_map, clusters < codex min 40
  sunk; codex elevation bands) → water (`world_water.ts`: sea flooded from the edge, priority-flood drainage,
  lakes in hollows with a wadeable rim, springs on high ground near mountains, rivers down to sea/lake) →
  land (`world_land.ts`: moisture from water distance + height; sand/cliff/bedrock/grass/soil by codex widths
  and slopes) → spawn (`world_spawn.ts`: every codex spawn rule in the links `spawn` list — habitat, near,
  pattern, rarity) → landing + codex checks (`world_checks.ts`: rivers reach water, sand by the sea,
  mountain groups, caves by mountain/cliff, wood/fresh water/food and no monsters within 20 of the landing).
  A failing map is re-rolled (max 12, best kept); seeds 1–20 pass all checks. terrain.water split into sea and
  fresh; `start_zone_radius` 13→20 (codex landing check); save v7 (old water → shallow sea). Fresh water
  interactions (`water_cycle.ts`): i15 fields within 4 of a stream grow ×1.25; i08 after 3 drought days
  streams > 6 tiles from a spring dry to mud, and fill again when the drought ends (no rain in the game yet).
  Irrigation now counts only fresh water. Probe 8 seeds × 180 days: same as the old map (2 deaths on 1 seed
  both before and after). 109 tests.
  Deviations: rivers are shallow and wadeable so they don't cut the map;
  drafts used anyway: hill, cliff, cave, spring, oak, pine, copper, climate.

- Codex move cost: terrain `move_cost` from the codex (grass/soil 1, clay 1.2, bedrock 1.3, sand 1.5, mud 2.5,
  shallow sea/fresh 3; mountain, cliff, deep water impassable). Resource cover has no codex cost and walks like
  the ground it leaves (driftwood/wreck 1.5 as sand, forest/rock/ore 1 as grass); spring and fish schools 3 (ours,
  in water). `pathfind.ts` is now Dijkstra (nearest goal = cheapest to reach; reused buffers, no per-call
  allocation); villagers and marching soldiers bank one tick per tick in `move_progress` and step once it covers
  the next tile's cost. Diagonal = straight (one step per tile). Measured: waiting on rough ground is only 1–3% of
  villager time, sim ~35% slower. Probe 32 seeds × 180 days (scripted one-farm strategy): starvation on 6 seeds,
  2 total wipe-outs (old BFS: 2 seeds, none; new search with all costs 1: 3 seeds, 1 wipe-out). Most of the gap
  is chaos (any change reshuffles events), but the colony's death spiral (one farm + rats + raids + fever) is
  real and pre-existing (old code also wipes out seed 7 with a second farm). 115 tests.

- Death spiral fix (`src/sim/famine.ts`, `config.famine`, `border.per_deficit.food_stolen_max_share`). Food ledger
  per season on the bad seeds showed: winter has no income (bushes fruit in summer only, no harvest), so the
  stores must carry ~15–25 days; raids stole up to 40% of a starving store; nobody reacted (smith, scholar, miner
  kept working while the village starved). Added: famine instinct — below 5 days of food, every job outside
  `exempt_jobs` (farmer, forager, fisher, herbalist, soldier, woodcutter) acts as forager until 10 days (log on
  both; a smith mid-piece finishes it); a raid takes at most 15% of the food; panel "Until spring: needs ~N meals
  (have M)" from autumn + famine line; log warning at the start of autumn when the stores are short. Save v8
  (`world.famine`). Probe 32 seeds × 180 days: 53 deaths on 6 seeds (2 wipe-outs) → 13 on 1 seed (1 wipe-out;
  old BFS map: 3 on 2). The remaining one (seed 7) is planning: the scripted player never adds storage or a
  second farm, beans rotted for lack of storage and winter 2 started at 181 meals for 12. Foraging does not help
  in winter/early spring (empty bushes); fish do — the scripted player builds no rods. 116 tests.

- Famine fishing (`famine_seeker` in `famine.ts`, `tools.ts`, `config.famine.fish_job/reserve_rods_per_school`):
  in a famine, food seekers (non-exempt workers and foragers) fish when they hold a rod and a school has fish,
  else forage. Spare rods go to seekers with empty hands after real fishers (a held job tool is never taken);
  borrowed rods return when the famine ends. Workshops keep one rod per fish school on the map even with no
  fisher (in a famine the carpenter forages too). Fixed: `can_gather` accepted any tool for `requires_tool`.
  Seed 7 trace: with 2 rods, 2 fishers caught ~6/day vs schools regrowing 16/day (rods were the bottleneck).
  Probe 32 seeds × 180 days: 13 deaths on 1 seed (wipe-out) → 5 on 1 seed, no wipe-outs. 118 tests.

- Hunting (codex draft creatures deer, rabbit, wildfowl, crab; danger 0, `tools: []`): each animal is one
  resource tile (`terrain.deer/rabbit/fowl/crab`, never removed) placed by its codex spawn rule (herd pattern,
  habitat, near oak / berry bush) at `worldgen.creature_scale` 0.3 of the plant coverage; meat per animal from
  the codex drops (deer 4, others 1); `res.meat` (protein, codex spoil 48 ticks = 0.5/day, stored like fish).
  Breeding is ours (the codex gives animals no growth): regrow over 5–20 days in spring/summer (crab also autumn),
  none in winter. New `job.hunter` (gather 0.25/tick, ours; falls back to forager). Famine order: fish (rod) →
  hunt → forage. Left out: hide/feather drops, wolves/bears as prey (they are zone monsters), i12 deer leaving
  cut forests, i19 wolves limiting deer, animals moving. Probe 32 seeds:
  0 deaths (was 5 on 1 seed); famine hunting brought 0–39 meat per run, so most of that gain is chaos — hunting
  is a small top-up, mainly in famines. 127 tests.

- Field pests (`src/sim/field_pests.ts`, `config.farming.rabbits`, `event.field_rats`): codex i20 — when a crop
  ripens, live rabbits within 6 tiles (reach is ours; the codex gives none) of an unfenced field cut the harvest
  ×0.8 (codex value, read at load); hunting them out also removes the threat. Fence = field button, 6 wood (ours),
  paid at once (`build_fence`); the field panel shows "Rabbits nearby: harvest ×0.8" or "Fenced". Rats in fields
  are ours (no codex entry): event, summer/autumn, 3%/day, one growing field ×0.85; fences don't stop them. Save
  v9 (`field.fenced`). `cost_text` moved to `render/html.ts`. Probe 32 seeds without fences: 8 deaths on 3
  seeds; with the scripted player fencing every field: 0 deaths, village ~day 30. 128 tests.

- P5 housing tiers (`src/sim/housing_tiers.ts`, `data/buildings.json`): Tent → **Hut** (Carpentry, 3 beds, firewood
  ×0.9, healing +5%, upgrade 10 wood) and House (×0.8, +10%) → **Stone house** (village + Stonework, 6 beds, ×0.6,
  +15%, upgrade 20 wood + 30 stone). Upgrade in place keeps the footprint (validated): pay at once, builders work it
  like a site (`Building.upgrade_to`, `build_progress` from 0), residents stay. Firewood is summed per villager by
  home (homeless ×1); regen bonus in needs. Selection card shows residents, tier effects, next tier + Upgrade
  button. Hut and stone house can also be built new. Townhouse left out (no iron resource yet). Probe 32 seeds
  (fencing player): 0 deaths either way; upgrading player averages 3 upgraded homes, pop 15 vs 12, village
  day 31 vs 30; firewood never ran out in either. 132 tests.

- Livestock (`src/sim/livestock.ts`, `config.livestock`): codex wildfowl is `tameable` ("raise from the village
  stage"); goats are not in the codex, so only hens. Technique **Taming** (15 meat gathered; ours) + village stage
  unlock the **Coop** (2×2, 20 wood, 6 hens, stores 40 eggs). Job **Herder** (kind `herd`): catches live wild fowl
  (`terrain.fowl`, the wild tile loses 1 like a hunt) until the coop is full, else tends it all shift; falls back
  to foraging with no hens and no reachable fowl. Daily: hens tended yesterday lay 0.67 egg each (design: 3 hens →
  2 eggs); winter ×0.5 and 0.2 grain/hen/day, no grain → a hen starves. `res.eggs` (protein, spoils 15%/day).
  Herder is famine-exempt. Coop card: hens, eggs/day, winter feed. Probe 32 seeds (player hunts from day 15,
  builds a coop + herder when unlocked): 29/32 fill 6 hens, 250–520 eggs by day 180; 3 seeds have no wild fowl in
  cleared zones; 0 deaths. Manure / fertiliser left out (it came from goats in the design). 136 tests.

- P7 processing (`src/sim/systems/produce.ts`): research **Milling** (Farming, 60) → Quern house (1×1, miller: 1 grain
  → 1 flour/h, stops at 40 flour since flour is inedible), **Baking** (Milling, 80) → Bakery (baker: 1 flour + 0.1
  wood → 1 bread/h), **Smoking** (50) → Smokehouse (smoker: 0.1 wood + 1 fish *or* meat, whichever is more
  plentiful → 1 smoked food/h). Bread 1.4 meals, spoils 2%/day; smoked food 1.3, 0.2%/day (design numbers; the
  codex has no processing). A workshop hour runs only with inputs on hand and room for the output; processed goods
  ignore the season yield multiplier; a workshop worker with nothing to do forages. Baker and smoker are
  famine-exempt; granary also stores 100 flour. `eaten.<res>` counters per food. Selection card shows the recipe
  and what holds it up. Root-caused in the probe: an unlimited miller ground 250 grain into idle flour and starved
  a village (11 dead) → `stock_target`. Probe 32 seeds (research processing first, staff all three): where a baker
  works, bread + smoked food are 33–59% of winter-2 meals (~45% median; design target 50% not reached because
  berries and vegetables rot faster and are eaten first); smoked food stays small because fresh fish is eaten
  first. 4 deaths on 1 seed (raids, the scripted player pulled soldiers to staff workshops). 141 tests.

- Food balance (`/balance-check food`; probe 32 seeds × 180 days, player: 1 fenced farm, 3 farmers, repairs, guards,
  no granary/fishing): 82% of wheat crops rotted in the field — a crop is ~460 grain, the grain stores had ~290
  room when it ripened. (`harvest.*` counters skip rotted crops, so they hid it.) `hungry_days` was not the cause
  (8 → 4 or 2 changed nothing). Fix: auto fields sow only a crop whose expected harvest fits the free storage
  (`free_room` in `farming.ts`, minus what other growing fields will bring in); fixed plans unchanged. Result:
  famine seeds 28 → 17, lowest stores median 1 → 4 days, deaths 10 (2 seeds) → 8 (1 seed). When no crop fits
  (e.g. vegetables full after a turnip harvest), auto sows the crop that brings in the most meals per field-day
  that the room can take (`most_meals_per_day`; barley often beats wheat: same kept grain, 4 days sooner). Then:
  0 deaths, no seed ends winter 1 at 0 food, meals eaten +5%. Crops still rot in that case — by design. 143 tests.

- Foraging target (`job_def.stock_target_days`, forager 2): foragers (and everyone foraging as a fallback) stop
  picking once berries cover 2 days of the village's eating; ignored in a famine. Berries left on the bushes
  last into the seasons without regrowth. Probe 32 seeds × 180 days, off → 4 → 2 days: famine seeds 17 → 13 → 12,
  lowest stores median 4 → 5 → 6 days, berries gathered 1391 → 1266 with more eaten (801 → 830), spoiled meals
  −12% (39% → 36% of all food). 0 deaths in all three. 144 tests.

- Food probe, fuller player (32 seeds × 180 days): + granary, root cellar, 2nd storehouse, workshop + 1 fisher,
  study hall researching pottery → smoking → better granary; only 1 soldier while staff is short. vs basic player:
  famine seeds 12 → 6 (all early, max 15 days), stores at end of winter 1 median 107 → 291 meals and growing
  (winter 3: 980), spoiled 36% → 29%, 0 deaths in both. Food is no longer the limit once stores exist; berries are
  still 56% of meals eaten. Pop stayed 8 in both: survivors join only with a free bed and satisfaction ≥ 55, and
  both probe players built beds only for the current pop — so Village (pop 12) was never tested.
  Rerun keeping 2 spare beds: pop 8 → median 34 by day 180 (26–46, all from survivors at 20%/day), Village on
  all 32 seeds (day 14–74, median 28; target 30–60), satisfaction 61–70. Food scales: 3678 meals eaten/seed,
  spoiled 22%, fish 12% of meals. But winter 1 is the squeeze: 2 seeds (8, 12) hit 0 stores, 3 deaths each on
  days 63–64 (pop grew faster than the stores). No design target for growth rate — not judged.

- Big map + story layout (384×240, was 64×40): wreck on a western beach → sand → coastal plain → hills → mountain
  ranges in the east. Height = `worldgen.base.profile` (piecewise west→east) + wobble/noise/detail scaled by
  `map_scale` (√(area / reference 64×40)); ranges ×√k in count and ×k in length; lakes capped (`lake.max_tiles`×k);
  regional rain (`moisture.rain`) so plains are grass with dry patches. Zones ~1 per `map.zone_tiles` on a jittered
  grid; danger 0 within `map.safe_depth` of the sea (coastal, cleared, never re-infested), then 1→5 with depth.
  Resource richness grows with depth (`worldgen.richness`: coast 0.35 → deep 1.6; shore habitats always 1).
  Raids only reach tiles within `map.raid_reach` of a building. Gen ~1–2 s; spawn uses lazy weighted picks.
- Shore food + ship stores: `terrain.seaweed` / `res.seaweed` (year-round, codex plant:seaweed), `job.beachcomber`
  (forager's fallback), ≥ `seaweed_near_landing` seaweed tiles near the camp; start stock + 60 `res.preserved`
  (ship rations), wood 15.
- Villagers fend for themselves (`src/sim/emergency.ts`, `systems/acting.ts`): gather jobs fall down their
  fallback chain when nothing is in reach or their stock target is met (woodcutter → forager → beachcomber);
  stock targets are ignored while stores < famine `leave_days`; famine food = the most meals per hour among
  `famine.food_jobs` that can work (forage > fish with a rod > seaweed > bare-handed hunting). A waiting site with
  no builder, or tools wanted with no toolmaker, gets one stand-in (`villager.emergency_job`) from
  `emergency.stand_in_from`; the player's job resumes when it is over.
  Idle probe (no orders, 16 seeds × 240 days): before → all died (days 23–56 on the old map, 99–171 on the new
  one); after → 16/16 alive, 0 deaths, worst seeds spend ~100 days in famine but never starve.
- Render for the big map: camera (`src/render/camera.ts`: wheel zoom at cursor, drag/arrows/WASD pan, Home/C =
  camp), only visible tiles drawn, cached 1-px-per-tile overview + zone tints (rebuilt per day/zone change),
  dots batched per colour; villagers slide between tiles at display rate (`src/render/motion.ts`; sim stays 4
  ticks/s). ~240 fps in the pane.
- Pathfinding: A* for fixed targets, bounded Dijkstra (`gather_reach`×3) for nearest resource;
  `resource_index.ts` lists resource tiles per work pass. Unit tests run on the reference map
  (`tests/setup_small_map.ts`); `tests/big_map.test.ts` covers the game size (layout, danger gradient, seaweed,
  idle colony survives two winters). 160 tests.

- Fuller-player probe on the 384×240 map (16 seeds × 180 days, 2 spare beds; same script as the 64×40 run):
  0 deaths (was 6 on 2 seeds), 0 famine seeds (was 14), lowest stores median 18 days (was 5), winter-1 end median
  488 meals (was 212, none at 0), Village day 14–41 (median 24), pop median 34. But farming barely pays now:
  vegetables eaten 306/seed (was 1508), turnip harvests 5 (was 8.4), smoked food made 2 (was 9.9); berries
  (2541) and seaweed (388) carry the diet, spoiled 29% (was 22%).
  Cause: the big map has more berries; foragers kept 2 days of fresh berries picked all year, the village ate
  them first (perishables first), so vegetables/grain sat at capacity and new crops rotted in the field.
  Fix: `famine.plenty_days` (30) — no fresh gathering (stock_target_days jobs) while the stores already feed
  everyone that long. Rerun: vegetables eaten 306 → 2018/seed, turnip harvests 5 → 9.6, smoked food 2 → 18,
  spoiled 29% → 17%, 0 deaths, 0 famine seeds, winter-1 end median 369 meals. Idle colony: 16/16 alive at day 180.
- Spare-beds probe on the big map (32 seeds × 180 days, fuller player + 2 spare beds): 0 deaths (was 6 on the
  64×40 map), 0 famine seeds (was 14), pop median 37 (24–52, was 34), Village day 13–41 (median 23, was 28),
  winter-1 end median 380 meals (none at 0; was 212 with 2 at 0), lowest stores median 18 days (was 5), spoiled
  16% (was 22%), vegetables 53% of meals eaten.
- Parallel probe runner: `npm run probe -- scripts/probes/idle.ts --seeds 1-32 --days 240 [--jobs N] [--out f]`
  plays seeds in worker threads (Vite `runnerImport` loads the TS sim); a probe exports `run(seed, {days})`.
  16 idle seeds × 180 days: ~37 s vs ~150 s sequential, same rows (deterministic).
- Pixel-art graphics (user asked for the look of a cozy pixel-art survival game video: dense mixed forest with
  autumn colours, chibi people, warm palette). All art is generated in code, our own palette
  (`src/render/art/`: `pixels` sprite buffers/noise, `ramps` palette, `ground` per-pixel ground painting with
  warped borders, surf, wet sand, grass blades/tufts, mountain shadows; `trees`, `things`, `cabin` (front-gable
  3/4 houses), `buildings`, `people`; `atlas` caches canvases and picks a tile's sprite from its position).
  Render: `ground_layer` caches 16×16-tile chunks (~17 ms each, painted over frames nearest-first, overview shows
  through meanwhile); `scene_layer` draws tile objects, buildings, villagers (walk frames, facing), monsters row by
  row; `field_view` furrows + crops by stage; `light_layer` dawn/dusk wash, night with firelight pools. Zoom < 0.6
  keeps the overview with dots/outlines. TILE 14 → 16, max zoom 4, start view ≈ 60 tiles across (min zoom 0.8).
  ~240 fps in the pane at the start view. Dev page `scripts/art_preview.html` (seed/days/zoom/dx/dy/hour) plays
  the fuller probe player and draws the camp. `tests/art.test.ts` (determinism, non-empty sprites, sky).
- Winter look + chimney smoke (render-only, `src/render/weather.ts`, `art/winter.ts`): snow cover settles over
  winter days 0–2 (⅓ → ⅔ → full) and melts over spring days 0–2; ground chunks repaint per level (snow drifts
  with blue hollows, thinner on sand, darker in mountain shadow; lakes freeze, the sea doesn't). From ⅔ cover
  sprites switch to winter: snowy pines (same shape), bare broadleaf trees, snow-capped rocks/bushes/tents/
  wreck, snowy roofs with icicles, snowy fields; meadow flowers vanish. Snow falls on ~65% of winter days
  (screen flakes fixed to the world, with a faint shadow so they show over snow). Smoke puffs rise from active
  chimneys (house, stone house, smithy, bakery, smokehouse; more puffs in winter) and campfires, drawn above
  everything. Chunks now paint in 16-row slices within the 6 ms frame budget (snowy chunk ~33 ms in all, so no
  hitch when the snow level changes). Cabins inset 1 px so the outline frames the roof.

## Next

- Food/farming plan `docs/design/food_farming_tech.md` approved with the recommended answers: diet variety yes;
  both research tracks (learn-by-doing techniques + knowledge points); tool durability yes; livestock, fishing and
  hunting later; fields stay 3×3 buildings. P1–P7 done (whole plan).

- Codex items not applied yet (need new systems — ask the user which first): moving fish schools; per-tile harvest uses; draft entities
  (oak/pine, wolf/bear, flint, copper/tin/iron/coal, mushrooms, grapes…) and their interactions.
- Playtest feel; tune numbers in `data/` (winter food, storage caps, survivor arrival rate, military costs).
- Forests never regrow (fine within 120 days).
- Expeditions (send heroes beyond the frontier); hero death/legacy once generations exist.
- Tooltips / villager list; mobile layout.
- Art next: autumn/spring ground tints, animated water, wreck camp detail, monster species
  sprites (wolf pack / boar / troll), hand-drawn PNG pipeline if the user commissions art.

## Decisions

- `codex/data/codex.json` (world codex) is the authority for world content; the game reads it at load.
  Draft codex entries are suggestions; used only when linked in `data/codex_links.json` (reported).
- Antigravity (user's machine) shares the repo: `.agents/rules/antigravity.md` + workflows `/check`, `/playtest`,
  `/handoff`; it treats `codex/` as read-only and hands simulation/balance/codex work to Claude Code via STATE.md.
  It loads the project skills from `.claude/skills/` via `.agents/skills.json` (one copy for both agents).
  Its `agentapi new-conversation` (in `~/.gemini/antigravity/bin`) only works while the Antigravity app runs.
- Agent docs in English. Sim/render separated; content data-driven; seeded RNG; tick-based time.
- Pathfinding = A* / bounded Dijkstra on codex move_cost, recomputed per step (no cached paths) so save/load stays
  deterministic.
- Map 384×240 (user choice). Codex counts per map (mountain `per_map`, groups) are read as per reference map
  (64×40) and scaled by area in code — the codex itself is unchanged (deviation noted; ask before editing it).
- Smooth movement is render-only interpolation (user choice); the sim tick rate is unchanged.
- Graphics: cozy pixel art generated in code as placeholders (user choice) — inspired by the reference video's
  style only, no copied art; hand-drawn PNGs can later replace the generators behind `art/atlas.ts` keys. Start
  view zoomed out to show the whole camp area (user choice).
- Emergencies are handled by villagers themselves (user choice): stand-in jobs, not new player orders.
- Zone clearing is deterministic (no dice): enough soldiers => success; price = idle workers + health.
- Raids: dice decide _whether_ a raid comes; the outcome is pure stats (defense vs strength).
- Smith crafts only while armory < soldiers + spare, or for upgrades to the top weapon (no hoarding of spears).
- Heroes are emergent from renown, not hired; title = name + monster epithet.
- Survivors arrive via event (needs free housing + satisfaction ≥ 55); births belong to the generations layer.

## Open questions (user)

- Expeditions auto vs control · sea monster enemy/god/both · native races · solo/team.
