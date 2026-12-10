#!/usr/bin/env python3
"""PostToolUse for Edit/Write: auto-format the touched file, then lint it.

- Formatting is silent (saves the agent from spending tokens on style).
- Lint errors are fed back (exit 2), truncated to MAX_LINES so they stay cheap.
- Tools that are not installed are skipped; this hook never fails the session.
"""

import json
import os
import shutil
import subprocess
import sys

MAX_LINES = 25
TIMEOUT = 30


def local_bin(root: str, name: str):
    p = os.path.join(root, "node_modules", ".bin", name)
    return p if os.path.exists(p) else None


def have(cmd: str):
    return shutil.which(cmd)


def run(args, cwd):
    try:
        r = subprocess.run(
            args, cwd=cwd, capture_output=True, text=True, timeout=TIMEOUT, check=False
        )
        return r.returncode, (r.stdout + r.stderr).strip()
    except (OSError, subprocess.TimeoutExpired):
        return 0, ""


def tools_for(path: str, root: str):
    """Return (formatter_cmd | None, linter_cmd | None) for a file."""
    ext = os.path.splitext(path)[1].lower()
    if ext == ".gd":
        fmt = ["gdformat", path] if have("gdformat") else None
        lint = ["gdlint", path] if have("gdlint") else None
        return fmt, lint
    if ext == ".py":
        if have("ruff"):
            return ["ruff", "format", "-q", path], ["ruff", "check", "-q", path]
        return (["black", "-q", path] if have("black") else None), None
    if ext in (".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"):
        prettier, eslint = local_bin(root, "prettier"), local_bin(root, "eslint")
        return (
            [prettier, "--write", "--log-level", "warn", path] if prettier else None,
            [eslint, "--quiet", "-f", "unix", path] if eslint else None,
        )
    if ext in (".json", ".css", ".html", ".md", ".yaml", ".yml"):
        prettier = local_bin(root, "prettier")
        return (
            [prettier, "--write", "--log-level", "warn", path] if prettier else None
        ), None
    if ext == ".lua":
        return (["stylua", path] if have("stylua") else None), None
    if ext in (".c", ".h", ".cpp", ".hpp", ".cc"):
        return (["clang-format", "-i", path] if have("clang-format") else None), None
    if ext == ".rs":
        return (["rustfmt", "-q", path] if have("rustfmt") else None), None
    if ext == ".cs":
        return (
            None,
            None,
        )  # dotnet format is too slow per edit; run it in scripts/check.sh
    return None, None


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except ValueError:
        sys.exit(0)
    ti = data.get("tool_input") or {}
    path = ti.get("file_path") or ti.get("notebook_path") or ""
    root = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
    if not path or not os.path.isfile(path):
        sys.exit(0)
    real_root = os.path.realpath(root)
    if os.path.commonpath([os.path.realpath(path), real_root]) != real_root:
        sys.exit(0)  # only format/lint files inside this project

    fmt, lint = tools_for(path, root)
    if fmt:
        run(fmt, root)
    if lint:
        code, out = run(lint, root)
        if code != 0 and out:
            lines = out.splitlines()
            extra = len(lines) - MAX_LINES
            shown = "\n".join(lines[:MAX_LINES])
            if extra > 0:
                shown += f"\n… {extra} more lines"
            print(f"[lint] {os.path.relpath(path, root)}:\n{shown}", file=sys.stderr)
            sys.exit(2)
    sys.exit(0)


if __name__ == "__main__":
    main()
