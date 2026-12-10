#!/usr/bin/env python3
"""PreToolUse guard for Read/Grep/Glob: keep binary, generated and huge files out of context.

Exit 2 = block the tool call; stderr is shown to the agent as the reason.
"""

import json
import os
import sys

HEAVY_DIRS = (
    "node_modules",
    ".godot",
    ".import",
    "build",
    "dist",
    "export",
    "exports",
    ".venv",
    "venv",
    "__pycache__",
    "Library",
    "Temp",
    "obj",
    "bin",
    "target",
    ".git",
)
BINARY_EXT = {
    # audio / video
    ".wav",
    ".ogg",
    ".mp3",
    ".flac",
    ".mp4",
    ".webm",
    # fonts / archives / art sources
    ".ttf",
    ".otf",
    ".woff",
    ".woff2",
    ".zip",
    ".7z",
    ".rar",
    ".gz",
    ".psd",
    ".aseprite",
    ".ase",
    ".kra",
    ".xcf",
    ".blend",
    # compiled / engine binaries
    ".pck",
    ".exe",
    ".dll",
    ".so",
    ".dylib",
    ".wasm",
    ".class",
    ".pyc",
    ".res",
    ".scn",
    ".ctex",
    ".stex",
}
GENERATED_SUFFIX = (".min.js", ".min.css", ".map", ".import")
LOCKFILES = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "poetry.lock",
    "Cargo.lock",
    "uv.lock",
    "bun.lockb",
}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp"}
MAX_IMAGE_BYTES = 300 * 1024  # sprite sheets above this cost many tokens
MAX_TEXT_BYTES = 120 * 1024  # whole-file read limit without offset/limit
MAX_TEXT_LINES = 800


def block(msg: str) -> None:
    print(f"[guard_read] {msg}", file=sys.stderr)
    sys.exit(2)


def parts_of(path: str):
    return os.path.normpath(path).replace("\\", "/").split("/")


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except ValueError:
        sys.exit(0)
    tool = data.get("tool_name", "")
    ti = data.get("tool_input", {}) or {}

    if tool in ("Grep", "Glob"):
        target = ti.get("path") or ""
        if target and any(p in HEAVY_DIRS for p in parts_of(target)):
            block(
                f"Searching inside generated/vendor dir '{target}' wastes context. "
                "Search src/, data/, tests/ instead."
            )
        sys.exit(0)

    if tool != "Read":
        sys.exit(0)

    path = ti.get("file_path") or ""
    if not path:
        sys.exit(0)
    name = os.path.basename(path)
    ext = os.path.splitext(name)[1].lower()

    if any(p in HEAVY_DIRS for p in parts_of(path)[:-1]):
        block(f"'{path}' is in a generated/vendor directory. Read the source instead.")
    if ext in BINARY_EXT:
        block(
            f"'{name}' is a binary asset; its contents are useless as text. "
            "Refer to it by path, or inspect metadata with a shell command."
        )
    if name.endswith(GENERATED_SUFFIX) or name in LOCKFILES:
        block(
            f"'{name}' is generated/lock data. Grep it for the specific entry if needed."
        )
    if name == ".env" or name.startswith(".env."):
        block(
            "Secrets file: do not read. Ask the user for the specific non-secret value."
        )

    try:
        size = os.path.getsize(path)
    except OSError:
        sys.exit(0)  # let Read report missing files itself

    if ext in IMAGE_EXT:
        if size > MAX_IMAGE_BYTES:
            block(
                f"Image '{name}' is {size // 1024} KB; viewing it costs many tokens. "
                "Only view it if the user asked you to look at this art."
            )
        sys.exit(0)

    has_range = ti.get("offset") is not None or ti.get("limit") is not None
    if has_range:
        sys.exit(0)
    if size > MAX_TEXT_BYTES:
        block(
            f"'{name}' is {size // 1024} KB. Grep for the symbol you need, "
            "then Read with offset/limit."
        )
    try:
        with open(path, "rb") as f:
            lines = sum(1 for _ in f)
    except OSError:
        sys.exit(0)
    if lines > MAX_TEXT_LINES:
        block(
            f"'{name}' has {lines} lines. Grep for the symbol you need, "
            "then Read with offset/limit (e.g. limit=200)."
        )
    sys.exit(0)


if __name__ == "__main__":
    main()
