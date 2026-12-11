#!/usr/bin/env bash
# SessionStart: inject a compact snapshot so the agent doesn't spend tokens re-exploring.
# Everything printed to stdout is added to the agent's context — keep it small.
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

echo "## Session snapshot"
if git rev-parse --git-dir >/dev/null 2>&1; then
  echo "branch: $(git branch --show-current 2>/dev/null)"
  changes=$(git status --short 2>/dev/null)
  if [ -n "$changes" ]; then
    echo "uncommitted ($(echo "$changes" | wc -l) files):"
    echo "$changes" | head -15
  fi
  log=$(git log --oneline -n 5 2>/dev/null)
  [ -n "$log" ] && { echo "recent commits:"; echo "$log"; }
fi

echo "top-level: $(ls -1 | grep -vE '^(node_modules|build|dist|export)$' | head -20 | tr '\n' ' ')"

if [ -f scripts/codex_sync.py ]; then
  echo
  echo "## World codex: $(python3 scripts/codex_sync.py 2>/dev/null)"
  echo "Before world-content work: compare codex/sync.json version with the artifact (get_artifact); see AGENTS.md."
fi

if [ -f docs/STATE.md ]; then
  echo
  echo "## docs/STATE.md"
  grep -v '^<!--' docs/STATE.md | head -40
fi
exit 0
