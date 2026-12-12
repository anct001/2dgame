#!/usr/bin/env python3
"""Two-way sync bookkeeping between codex/ (in the repo) and the world-codex artifact.

codex/ mirrors the artifact byte for byte (index.html + data/codex.json).
codex/sync.json records the artifact version and file hashes at the last sync.

  codex_sync.py status            -> which side changed since the last sync (exit 0 always)
  codex_sync.py record <version>  -> after a pull or publish: store current hashes + version

Agents compare the recorded version with the artifact's live version (get_artifact) themselves;
this script only knows the local side. See AGENTS.md "World codex sync".
"""

import hashlib
import json
import os
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "codex")
FILES = ["index.html", "data/codex.json"]
RECORD = os.path.join(ROOT, "sync.json")

# Windows consoles default to cp1252, which cannot print the status symbols.
sys.stdout.reconfigure(encoding="utf-8")


def sha(path: str) -> str:
    with open(os.path.join(ROOT, path), "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def load() -> dict:
    with open(RECORD, encoding="utf-8") as f:
        return json.load(f)


def status() -> None:
    rec = load()
    changed = [p for p in FILES if sha(p) != rec["files"].get(p)]
    if changed:
        print(
            f"⚠ codex: local changes not yet published to the artifact: {', '.join(changed)}"
        )
    else:
        print(f"✓ codex in sync with artifact version {rec['version']}")


def record(version: str) -> None:
    rec = load()
    rec["version"] = version
    rec["files"] = {p: sha(p) for p in FILES}
    with open(RECORD, "w", encoding="utf-8") as f:
        json.dump(rec, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"recorded codex sync at artifact version {version}")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "record":
        record(sys.argv[2])
    else:
        status()
