---
name: balance-check
description: "Find balance outliers, broken progressions, degenerate strategies and economy (faucet/sink) gaps in 2dgame's data/ and codex numbers. Use for 'check game balance', 'is X overpowered', 'does food/wood run dry'."
argument-hint: "[system-name|path-to-data-file]"
---

# Balance Check

Adapted from Claude-Code-Game-Studios (MIT). Read-only until the user picks a fix.

## Rule zero: no data, no verdict

List every input you need and mark it `FOUND` or `ABSENT`. A section whose input is ABSENT is
`NOT ASSESSED — NO DATA` (say what was missing). Never estimate it or fill it from a nearby file.
A value with no stated target is `no stated range — not judged`, not "in range". A scan that found
nothing because there was nothing to scan has verified nothing — say which happened.

## 1. Domain

From `$ARGUMENTS` (whole string): a system (food, wood, housing, military/raids, weapons/heroes,
hunting, farming, tech, repairs…) or a file path. No argument → ask which system.

Domains: **economy** (resource faucets/sinks, stock caps), **combat** (power, monster strength,
raid strength vs defense, injury), **progression** (stage gates, tech, renown → hero), **population**
(needs, births/deaths, satisfaction).

## 2. Read the numbers

- `data/*.json` for the domain (Grep the key first, Read only the range).
- `codex/data/codex.json` via `data/codex_links.json` — **codex numbers override `data/`**
  (`src/sim/codex.ts`). Report the effective value, and note when codex overrides data.
- `src/sim/` only to learn how a number is used (formula), not to dump files.

## 3. Read the targets

`docs/DESIGN.md`, `docs/DATA_MODEL.md`, `docs/design/*.md`, and the balance notes in
`docs/STATE.md` (earlier probe results: e.g. Village by day 30–60, first hero day 35–61). These are
the "expected" values. No target for the domain → Outliers section is NOT ASSESSED.

## 4. Analyse

- Compare each value with its target; outside → Outliers row.
- **Economy:** map every faucet and sink per day; project stock over 30/60/90 days; find loops with
  no sink, stocks nobody gathers, items never worth making.
- **Combat:** power per tier (weapon + hero bonus), soldiers needed per zone, raid deficit per
  danger level; dominant options; unkillable/unwinnable states.
- **Progression:** gaps with no new unlock, sudden spikes, gates that open before the player can
  meet them.
- **Measure, don't guess, when it matters:** the sim is headless and seeded. A throwaway probe
  (scratch Vitest file or script calling `src/sim` for N days over several seeds) beats reasoning.
  Keep probes in a scratch folder outside the repo; don't commit them unless asked.

## 5. Report

```
## Balance Check: [System]
### Data Sources  (files + codex ids read; seeds/days if probed)
### Health: [CRITICAL ISSUES / CONCERNS / NOT ASSESSED / HEALTHY]
### Outliers           | Value | Expected | Actual | Issue |
### Degenerate Strategies
### Progression / Flow  (table or curve description)
### Recommendations    | Priority | Issue | Fix (file:key) | Impact |
### Values Needing Attention
```

Health, worst first: CRITICAL (dominant strategy, stall, loop with no sink) → CONCERNS (tunable
outliers) → NOT ASSESSED (missing data/targets, name which) → HEALTHY (everything judged, clean).

## 6. Next

Ask: fix the top issue now / save to `docs/reports/balance_[system]_[YYYY-MM-DD].md` / stop.
Fixes go in `data/` (or `codex/` — then follow the codex sync rules in AGENTS.md). After a fix,
run `scripts/check.sh` and re-run the relevant probe.
