---
name: scope-check
description: "Scope creep check for 2dgame — compares current work against the declared scope in AGENTS.md, docs/DESIGN.md and docs/STATE.md; flags additions, quantifies bloat, recommends cuts. Use for 'any scope creep?'."
argument-hint: "[feature-name | 'layer1' | 'layer2' | since:<date>]"
---

# Scope Check

Adapted from Claude-Code-Game-Studios (MIT). Read-only: writes no files.

## 1. Baseline

- Whole project / layer → the **Current scope** line in `AGENTS.md` plus `docs/DESIGN.md` layers.
- Feature → its section in `docs/DESIGN.md` or `docs/design/*.md`.
- Recent work → `docs/STATE.md` Goal / Next.

Baseline missing → report it and stop. Baseline present but lists no concrete items → verdict
`NOT ASSESSED` (a 0% change against an empty list is not "on track").

## 2. Current state

- `git log --oneline` for the window (`--since=` when given).
- `src/sim/`, `src/render/`, `data/*.json` — features that exist (Grep, don't dump).
- `docs/STATE.md` Done list; TODO/FIXME comments.

Flag especially anything AGENTS.md says not to build yet (generations, law, factions, expeditions).

## 3. Report

```
## Scope Check: [name]   Generated: [date]
### Original Scope       (items from baseline)
### Current Scope        (built or in progress)
### Additions            | Item | Commit | When | Justified? | Effort S/M/L |
### Removals             | Item | Reason | Impact |
### Bloat               original N · current N · added N (+X%) · removed N · net ±X%
### Risk                schedule / quality / integration: Low/Med/High + why
### Recommendations     Cut · Defer · Keep · Needs the user's decision
```

If the verdict is NOT ASSESSED, replace the Bloat numbers with which side could not be read.

## 4. Verdict

≤10% PASS · >10–25% CONCERNS · >25% FAIL · NOT ASSESSED when either side is unreadable
(ranks above PASS, below CONCERNS). Out-of-scope features from AGENTS.md are at least CONCERNS
regardless of percentage.

Rules: quantify ("+35% items", not "feels bigger"); discovered requirements are fine but must be
named; protect the core loop (wreck → village → needs → raids/heroes) over nice-to-haves.
