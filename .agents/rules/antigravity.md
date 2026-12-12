# Antigravity in 2dgame

`AGENTS.md` (loaded automatically) is the rule book. This file adds what differs for Antigravity.

## No hooks here: do their job yourself

Claude Code runs hooks that format, lint and verify. Antigravity does not, so:

- After editing, run `npx prettier --write <changed files>` (never on `codex/`, `docs/design/`).
- Before saying a task is done, run `scripts/check.sh` (or `/check`) and report its output honestly.
- Never read `node_modules/`, `dist/`, `assets/**` binaries or `package-lock.json`.

## Shared skills

`.agents/skills.json` loads the project skills from `.claude/skills/` (one copy for both agents):
`balance-check`, `playtest-report`, `scope-check`, `quick-design`, `bug-report`, `perf-profile`,
`reverse-document`. Edit them there, never a copy. Good fits for you: `playtest-report` and
`bug-report` after `/playtest`, `scope-check`, `reverse-document`. `balance-check` may read and
report; a fix that needs the multi-seed probe goes to Claude Code via `/handoff`.

## Codex (`codex/`) is read-only for you

`codex/` mirrors the world codex artifact byte for byte, and syncing it needs the artifact tools that only
Claude Code has. Read `codex/data/codex.json` freely, but do not edit `codex/` or `codex/sync.json`. If a
change needs new world content (a creature, plant, interaction), write it down in the hand-off note instead.

## Sharing work with Claude Code

Both agents work on the same git history. Claude Code's cloud sessions push to branch `ccr-69735987-ogc6pm`.

- Start: `git pull` that branch, read `docs/STATE.md`.
- End: small commits with imperative subjects, update `docs/STATE.md` (done / next / decisions), push.
- Never force-push or rewrite history.

## What to use Antigravity for

Play to its strengths and leave the rest to Claude Code:

- **Yes:** playtesting in the built-in browser (`/playtest`), UI/panel layout and readability, canvas
  rendering and visual polish, quick small fixes found while playing.
- **Hand off** (`/handoff`): new simulation systems, balance changes that need the multi-seed probe,
  save-format migrations, anything touching `codex/`.

## Model choice

Use the fastest model for small edits and reading code; switch to the strongest reasoning model for
simulation logic, multi-file plans (>2 files: plan first, per `AGENTS.md`) and bug root-causing.
