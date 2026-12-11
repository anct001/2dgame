#!/usr/bin/env bash
# Single verification entry point for humans, agents and CI.
# Auto-detects the stack; prints little on success, the failing part on error.
# Replace the detection with explicit commands once the engine is chosen.
set -u
cd "$(dirname "$0")/.." || exit 1
fail=0
ran=0

step() {  # step <label> <cmd...>
  local label=$1; shift
  ran=1
  local out
  if ! out=$("$@" 2>&1); then
    echo "✗ $label"
    echo "$out" | tail -30
    fail=1
  else
    echo "✓ $label"
  fi
}

# Godot (GDScript)
if [ -f project.godot ]; then
  command -v gdlint >/dev/null && step "gdlint" gdlint src tests
  if command -v godot >/dev/null && [ -d addons/gut ]; then
    step "GUT tests" godot --headless -s addons/gut/gut_cmdln.gd -gdir=res://tests -gexit
  fi
fi

# Web (JS/TS: Phaser, PixiJS, Kaboom…)
if [ -f package.json ]; then
  has() { node -e "process.exit(require('./package.json').scripts?.['$1']?0:1)" 2>/dev/null; }
  has lint && step "npm lint" npm run -s lint
  has typecheck && step "typecheck" npm run -s typecheck
  has test && step "npm test" npm test --silent
fi

# Python (pygame, arcade…)
if [ -f pyproject.toml ] || [ -f requirements.txt ]; then
  command -v ruff >/dev/null && step "ruff" ruff check -q .
  [ -d tests ] && command -v pytest >/dev/null && step "pytest" pytest -q -x --no-header
fi

# Rust (Bevy, macroquad…)
if [ -f Cargo.toml ]; then
  step "cargo check" cargo check -q
  step "cargo test" cargo test -q
fi

# World codex mirror: warn (never fail) when local edits are not yet published to the artifact.
[ -f scripts/codex_sync.py ] && python3 scripts/codex_sync.py

[ $ran -eq 0 ] && echo "check.sh: no stack detected yet — nothing to verify."
exit $fail
