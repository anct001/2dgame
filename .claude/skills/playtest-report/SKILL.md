---
name: playtest-report
description: "Blank playtest report template for 2dgame, or turn raw playtest notes into structured findings routed to design, balance, bug and polish. Use after playing a build."
argument-hint: "[new | analyze <path-to-notes>]"
---

# Playtest Report

Adapted from Claude-Code-Game-Studios (MIT).

## 1. Mode

`new` → output the template and stop (nothing saved). `analyze <path>` → fill it from the notes
(notes may also be pasted in chat). No argument → ask which.

## 2. Template

```markdown
# Playtest Report
## Session
- Date · Build (commit) · Seed · Days played / speed · Tester · Session type (first / returning / targeted)
## Test focus
## First 5 minutes
- Understood the goal (survive the wreck, grow the village)? · Understood the controls/panel? · Feeling · Notes
## Flow
### Worked well
### Pain points (High/Med/Low)
### Confusion (what, where, why)
### Delight
## Bugs
| # | Description | Severity | Reproducible | Seed/day |
## Systems
### [needs / food / jobs / building / raids / soldiers & heroes / armory / repairs …]
- Purpose understood? · Engaging? · Suggestions
## Numbers (if available)
- Population curve · Deaths and causes · Stage reached by day · Raids won/lost · Heroes · Stocks that ran dry
## Overall
- Play again? · Difficulty (easy/right/hard) · Pacing (slow/good/fast)
## Top 3 priorities
```

## 3. Analyze mode

Read the notes; cross-check against `docs/DESIGN.md` and `docs/STATE.md` (Grep headings, read
ranges). Flag observations that contradict design intent. Defects (crash, softlock, NaN stock,
stuck villager) go in **Bugs**, not Pain points. Never invent numbers the notes don't contain —
write `not recorded`.

## 4. Route findings

- **Design** (fun, confusion, intent conflicts) → propose a change to `docs/DESIGN.md` or `/quick-design`.
- **Balance** (numbers feel wrong) → `/balance-check [system]`.
- **Bugs** → `/bug-report`.
- **Polish** → list for later; add to `docs/STATE.md` Next only if the user agrees.

## 5. Save

Ask: "May I write this to `docs/reports/playtest_[YYYY-MM-DD]_[tester].md`?" Write only on yes.
