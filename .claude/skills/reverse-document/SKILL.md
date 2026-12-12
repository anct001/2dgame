---
name: reverse-document
description: "Writes a missing design or architecture doc for existing 2dgame code (a sim system, data file or render module), separating what the code does from confirmed intent. Use when a system was built without a design note."
argument-hint: "<design|architecture> <path>  (e.g. 'design src/sim/famine.ts', 'architecture src/sim/save.ts')"
---

# Reverse Documentation

Adapted from Claude-Code-Game-Studios (MIT). Prefer extending `docs/DESIGN.md` /
`docs/DATA_MODEL.md` over new files (AGENTS.md); a new file only for a system big enough to warrant
it, and only after asking.

## 1. Arguments

`design <path>` → design note (mechanics, rules, numbers, intent).
`architecture <path>` → decision record (pattern, trade-offs, constraints).

## 2. Analyse

Design: mechanics, rules, formulas, tuning values (and their `data/` / codex source), state
transitions, edge cases handled, systems it touches, type ids (DATA_MODEL).
Architecture: pattern, data flow (sim → state → render), determinism/RNG use, save format and
migrations, coupling, performance traits, constraints.

Also read existing coverage in `docs/DESIGN.md`, `docs/design/`, `docs/STATE.md` decisions and the
related tests in `tests/` — tests often state intent better than code.

## 3. Sufficiency check

Count mechanics, formulas and tuning values found. All zero, or < ~20 lines of real code → stop:
there is nothing to infer from; offer `/quick-design` to capture the design by asking instead.
Partial counts are documented as partial (`Formulas: none found in the source`), never padded.

## 4. Present findings and ask about intent

```
I've analysed [path]:
MECHANICS: … (or "none found in the source")
FORMULAS: … 
VALUES: … (file:key, codex override?)
UNCLEAR INTENT:
1. [x] — pacing or strategic depth?
2. [y] — core pillar or support?
3. [z] scaling — intended or needs tuning?
```

Wait for answers. Unanswered items go into the document as
`INTENT UNKNOWN — inferred from implementation, not confirmed`. Code shows what, never why.

## 5. Draft

Design note: Overview · Rules (as implemented) · Formulas · Tuning values (where they live) ·
Edge cases (handled / not handled) · Dependencies · Open questions · Follow-ups.
Architecture: Context · Decision · Alternatives (only if known or confirmed) · Consequences.

Put this banner under the title:

```markdown
> **Reverse-documented from implementation** — from `[path]` on `[date]` at commit `[sha]`.
> Records what the code does; items marked INTENT UNKNOWN were inferred, not confirmed.
> Where doc and code disagree, do not assume the doc is the requirement.
```

## 6. Approve and write

Show key sections, list additions you made and incomplete sections, ask where to write (default:
a new section in `docs/DESIGN.md`, or `docs/design/[system].md`). Write only on yes. Keep the banner
until the user removes it. Then suggest follow-ups (`/balance-check`, missing tests, edge cases).
