# Project skills

Adapted from [Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios)
(commit `abc0de7`, MIT, see `LICENSE-claude-code-game-studios`). The originals depend on that
framework's `project.yaml`, `design/gdd/`, `production/` and hook scripts; these copies keep the
procedure and point at this repo instead (`data/`, `codex/`, `docs/`, `src/sim/`, `tests/`).

| Skill | Use |
|---|---|
| `/balance-check [system\|data file]` | Outliers, degenerate strategies, faucet/sink gaps in `data/` + codex |
| `/playtest-report [new\|analyze <notes>]` | Playtest template, or notes → structured findings |
| `/scope-check [feature]` | Current work vs `docs/DESIGN.md` / AGENTS.md scope |
| `/quick-design <change>` | Small spec for a tuning/tweak/addition |
| `/bug-report <desc>\|analyze <path>\|verify <id>\|close <id>` | Bug files in `docs/bugs/` |
| `/perf-profile [system\|full]` | Static hot-path review of tick/render loops |
| `/reverse-document <design\|architecture> <path>` | Doc for code that has none |

Reports are written only after asking, and filenames follow the repo's `snake_case` rule.
Antigravity loads the same folder through `.agents/skills.json`, so keep the skills tool-neutral.
