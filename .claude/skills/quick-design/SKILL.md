---
name: quick-design
description: "Lightweight design spec for a small 2dgame change — tuning numbers, a behaviour tweak, a small addition, or a tiny standalone system — before implementing it. Use when a change is too small for a DESIGN.md section but deserves a written rationale."
argument-hint: "<short description of the change>"
---

# Quick Design

Adapted from Claude-Code-Game-Studios (MIT). Output: `docs/design/spec_[snake_name].md`.

## 1. Classify

- **Tuning** — numbers only (`data/*.json` or codex), no new behaviour.
- **Tweak** — small behaviour change, no new states/systems.
- **Addition** — small mechanic on an existing system, 1–2 new states/interactions.
- **New small system** — standalone, under ~a week, no existing design section.

Too big (cross-system rules change, new layer, anything AGENTS.md says not to build yet) → stop and
say it needs a `docs/DESIGN.md` section / the user's decision. No argument → ask for the change.
State the class and why; let the user correct it.

## 2. Context scan

- `docs/DESIGN.md`, `docs/design/*.md` — the section this touches (Grep headings, read ranges).
- `docs/DATA_MODEL.md` — type ids and fields involved (`job.*`, `building.*`, …).
- Prior `docs/design/spec_*.md` on the same system — name each, agreeing or conflicting.
- Tuning: the exact `data/` file and key, and whether `codex/` overrides it (`data/codex_links.json`).

Report what you found before drafting.

## 3. Draft

**Tuning**
```markdown
# Spec: [title]
Type: Tuning · System: [x] · Ref: [doc §] · Date: [today]
| Parameter (file:key) | Old | New | Why |
## Acceptance
- [ ] value read from [file:key] · [ ] observable effect in [context] · [ ] no regression in [x]
```

**Tweak / Addition**
```markdown
# Spec: [title]
Type · System · Ref · Date
## Summary (1–2 sentences)
## Motivation (player problem it solves)
## Delta — current rule (quote doc or describe code at file:line) → new rule, precise enough to implement
## New states / parameters (with ranges; numbers go in data/, not code)
## Affected systems | System | Impact | Action |
## Acceptance (testable, incl. a headless test in tests/ and one no-regression line)
## Design doc update needed? (which section, what text)
```

**New small system** — Overview · Core rules · Tuning knobs table (default, range, lives in
`data/[file].json`) · Type ids per DATA_MODEL · Acceptance · Save-version impact (does it need a
save migration?).

## 4. Approve and file

Show the full draft; ask approve / revise / too big. On approve, ask to write
`docs/design/spec_[name].md`. A required `docs/DESIGN.md` or `docs/DATA_MODEL.md` edit is asked
separately, showing old vs new text.

Then: implement with a test first, run `scripts/check.sh`, update `docs/STATE.md`.
