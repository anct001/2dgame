#!/usr/bin/env python3
"""PreToolUse guard for Bash: block destructive commands and context-flooding output.

Exit 2 = block; stderr is shown to the agent.
"""

import json
import re
import sys

DANGEROUS = [
    (
        r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f?\s+(/|~|\$HOME|\.)(\s|$)",
        "recursive delete of /, ~ or the repo root",
    ),
    (
        r"\bgit\s+push\b.*(--force\b|-f\b)(?!-with-lease)",
        "force push (use --force-with-lease only if the user asked)",
    ),
    (r"\bgit\s+reset\s+--hard\b", "git reset --hard discards work; ask the user first"),
    (
        r"\bgit\s+clean\s+-[a-zA-Z]*f",
        "git clean -f deletes untracked files; ask the user first",
    ),
    (r"\bgit\s+checkout\s+--\s+\.", "discarding all local changes; ask the user first"),
]

NOISY = [
    (
        r"\bls\s+(-[a-zA-Z]*R|--recursive)",
        "ls -R floods context. Use Glob, or `find <dir> -maxdepth 2`.",
    ),
    (
        r"\btree\b(?!.*-L\s*\d)",
        "unbounded tree floods context. Use `tree -L 2 -I 'node_modules|build|.godot'`.",
    ),
    (
        r"\bfind\s+(\.|/)(\s|$)(?!.*-maxdepth)(?!.*-prune)(?!.*-name)(?!.*-path)",
        "unbounded find floods context. Add -maxdepth/-name, or use Glob.",
    ),
    (
        r"\bcat\s+[^|;&>\n]*(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|Cargo\.lock|\.min\.js|\.map)\b",
        "dumping lock/generated files wastes tokens. grep for the entry you need.",
    ),
    (
        r"\b(cat|less|more|head|tail|strings|xxd)\s+[^|;&>\n]*\.(wav|ogg|mp3|ttf|otf|psd|aseprite|pck|zip|png|jpg)\b",
        "binary asset dumped as text is useless. Use `file` or `identify` for metadata.",
    ),
    (
        r"\bgit\s+log\b(?!.*(-n\s*\d|-\d+|--oneline|--max-count))",
        "unbounded git log. Use `git log --oneline -n 20`.",
    ),
]


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except ValueError:
        sys.exit(0)
    cmd = (data.get("tool_input") or {}).get("command", "")
    if not cmd:
        sys.exit(0)
    for pattern, why in DANGEROUS:
        if re.search(pattern, cmd):
            print(f"[guard_bash] Blocked: {why}.", file=sys.stderr)
            sys.exit(2)
    for pattern, why in NOISY:
        if re.search(pattern, cmd):
            print(f"[guard_bash] {why}", file=sys.stderr)
            sys.exit(2)
    sys.exit(0)


if __name__ == "__main__":
    main()
