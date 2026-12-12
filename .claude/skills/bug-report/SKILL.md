---
name: bug-report
description: "Structured 2dgame bug report from a description, static bug hunt in a file, or verify/close a filed bug. Files live in docs/bugs/. Use when the user reports or wants to track a bug."
argument-hint: "<description> | analyze <path> | verify <BUG-ID> | close <BUG-ID>"
---

# Bug Report

Adapted from Claude-Code-Game-Studios (MIT). Drafts only: never file issues in other repos.
Fixing a bug follows AGENTS.md (root cause first, regression test) — this skill records it.

## Modes

No keyword → **describe** · `analyze <path>` → **analyze** · `verify <id>` · `close <id>`.
No argument → ask for a description.

## Describe

Parse what broke, when, how to reproduce, expected. Grep `src/` for the likely system. Fill:

```markdown
# BUG-[NNNN]: [title]
Severity: S1-Critical / S2-High / S3-Medium / S4-Low · Priority: P1 now / P2 soon / P3 backlog / P4 won't fix
Status: Open · Reported: [date] · Reporter: [name the user gives, else —]
## Classification
Category: Sim / Render / UI / Save / Performance / Crash · System: [file whose code must change] · Frequency · Regression?
## Environment
Commit · Seed · Day/tick · Speed · Save version · Browser
## Reproduce
Preconditions · steps · Expected · Actual
## Technical context
Likely files (file:line) · related systems · possible root cause (hypothesis, not a claim)
## Evidence
Console output · event log lines · screenshot description
## Notes
```

The sim is deterministic per seed: a seed + day + action list is the best repro. Suggest a failing
Vitest case in `tests/` as the repro when feasible.

## Analyze

Read the file(s); look for off-by-one, unhandled empty/zero cases, NaN/negative stocks, state not
cleared on death/ruin, RNG used outside the seeded RNG, per-frame allocations, save fields missing
from migration. One report per real finding, with trigger scenario and suggested fix.

## Verify

Find `docs/bugs/BUG-*.md` by number (any padding). Missing → stop. Then: check the root-cause code
path changed; run the related test (`npx vitest run tests/[x].test.ts`) and `scripts/check.sh`;
grep for the same pattern elsewhere. For render/UI bugs or when no test covers it, ask the user
whether they played the repro on a build with the fix (which commit).

Verdict: **VERIFIED FIXED** (test passed and/or user confirmed on named commit — a changed code
path alone never counts) · **STILL PRESENT** · **CANNOT VERIFY** (say what's missing). Ask before
updating Status and adding `Verified by:`.

## Close

Only from `Verified Fixed`. Show and ask, then append:
`## Closure` Closed date · Resolution · Fix commit · Verified by · Regression test · Status: Closed.

## Save

ID = highest `docs/bugs/BUG-*.md` + 1, four digits (`BUG-0001` first). Ask "May I write
`docs/bugs/BUG-[NNNN].md`?" (name every file when several). Write only on yes.
