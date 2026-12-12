---
description: Format changed files, then run lint, typecheck, tests and the codex sync check
---

1. List changed files with `git status --short`.
2. Run `npx prettier --write` on the changed `.ts`, `.json`, `.md` files, skipping anything under `codex/`
   and `docs/design/`.
3. Run `scripts/check.sh`.
4. If a step fails, show the failing lines, find the root cause, fix it and run `scripts/check.sh` again.
   Report the final result as it is; do not claim success on a failing run.
