# CLAUDE.md

@AGENTS.md

## Claude Code specifics
- **Hooks enforce the rules above** (`.claude/hooks/`): reads of binary/generated/huge files are blocked, edited files are auto-formatted and linted, `scripts/check.sh` runs when you stop. If a hook blocks you, follow its message — don't work around it.
- **Delegate broad searches** ("where is X handled?", "list all enemy types") to the `explorer` subagent; it returns conclusions, keeping file dumps out of the main context.
- Large file? `Grep` for the symbol, then `Read` with `offset`/`limit`.
- Long session: before `/compact` or ending, update `docs/STATE.md` (goal, done, next, decisions) so the next session starts from it, not from re-exploring.
- Use `/clear` between unrelated tasks.
