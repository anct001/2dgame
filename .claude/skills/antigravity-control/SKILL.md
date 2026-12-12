---
name: antigravity-control
description: "Start and monitor work in the user's local Antigravity app from Claude Code (playtest in its browser, UI polish, a second agent on a side task). Use when the user asks to hand work to Antigravity, drive or check Antigravity, or run /playtest there."
---

# Antigravity control (Claude Code only)

Antigravity is a second agent on the user's machine sharing this repo (`.agents/rules/antigravity.md`).
Drive it with `scripts/agy.py` (stdlib Python; run it from the repo root):

```
python3 .claude/skills/antigravity-control/scripts/agy.py health
python3 .claude/skills/antigravity-control/scripts/agy.py list 5
python3 .claude/skills/antigravity-control/scripts/agy.py new --title "Playtest day 1-30" \
    --report docs/reports/agy_playtest_[date].md "Run the /playtest workflow ..."
python3 .claude/skills/antigravity-control/scripts/agy.py wait <id> --timeout 1800   # run in background
```

`health` fails → the app is closed: ask the user to open it; never start it yourself.

## How it works

- The app writes its local address and CSRF token to `~/.gemini/antigravity/daemon/hub_*.json`; the
  script finds the live one. Never print the token.
- A conversation started this way runs **outside any Antigravity project**, with the Antigravity
  install folder as its working directory. `new` therefore prefixes the prompt with the repo path and
  tells it to read `AGENTS.md` and `.agents/rules/antigravity.md`.
- The API returns state only (running/idle, summary), not the agent's messages. Get results through
  files: pass `--report <path>` and read that file after `wait`, plus `git log` / `git status`.
- Antigravity may stop for permission prompts; the user approves them in the app.

## What to send it

Good fits (its strengths per the rule file): `/playtest` in its built-in browser, panel/UI readability
and canvas polish, quick UI fixes found while playing. Keep simulation, balance probes, save
migrations and `codex/` work here.

Write the task so it stands alone: goal, files, what done looks like, "do not commit" or "commit
and push" explicitly, and where to write the report.

## Rules

- Only send tasks the user asked for; say in chat what you sent and the conversation id.
- Don't run two agents on the same files at once: while Antigravity edits, don't touch those files.
- Before using its output, check the report and the diff; its claims are not proof.
- Model: `flash` for reading and small edits, `pro` for multi-file work (`--model pro`).
