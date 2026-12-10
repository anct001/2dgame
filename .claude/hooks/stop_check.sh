#!/usr/bin/env bash
# Stop: if code changed, run scripts/check.sh. On failure, feed the tail of the output
# back to the agent (exit 2) so it fixes things before claiming "done".
input=$(cat)
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

# Prevent infinite loops: if we already blocked once in this stop cycle, let it stop.
if echo "$input" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi

[ -x scripts/check.sh ] || exit 0

# Only run when source/test/data files changed (skip docs-only turns).
changed=$(git status --porcelain 2>/dev/null | awk '{print $NF}' \
  | grep -E '\.(gd|tscn|tres|py|js|jsx|ts|tsx|lua|cs|c|cpp|h|hpp|rs|json|cfg)$')
[ -z "$changed" ] && exit 0

to=""
command -v timeout >/dev/null && to="timeout 180"
command -v gtimeout >/dev/null && to="gtimeout 180"   # macOS coreutils
out=$($to scripts/check.sh 2>&1)
status=$?
if [ $status -ne 0 ]; then
  echo "[stop_check] scripts/check.sh failed (exit $status). Last 40 lines:" >&2
  echo "$out" | tail -40 >&2
  exit 2
fi
exit 0
