---
description: Leave work for Claude Code in a state it can pick up without re-exploring
---

1. Run `/check`. Commit what passes in small commits; do not commit failing work.
2. In `docs/STATE.md`, under "Next", add one entry per open item: what is wanted, why, the files involved,
   and what you already tried or measured. Mark it "For Claude Code:" when it needs simulation work,
   the balance probe or codex changes.
3. Commit the `docs/STATE.md` change and push the branch.
4. Tell the user the one line to paste into Claude Code: "Read docs/STATE.md and do the 'For Claude Code' items."
