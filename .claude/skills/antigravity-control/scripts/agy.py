#!/usr/bin/env python3
"""Drive the local Antigravity app from the command line (its ConversationService API).

  agy.py health                         -> is the app running?
  agy.py list [N]                       -> recent conversations (id, state, title)
  agy.py new --title T [--model M] [--report PATH] PROMPT   -> start a conversation in this repo
  agy.py get ID                         -> one conversation's state
  agy.py wait ID [--timeout SEC]        -> block until it is idle, print final state

The app writes its address + CSRF token to ~/.gemini/antigravity/daemon/hub_*.json while it runs.
Conversations started here run outside any Antigravity project (cwd = its install folder), so
`new` prefixes the prompt with the repo path and the rules to read.
"""

import argparse
import glob
import json
import os
import sys
import time
import urllib.request

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
DAEMON = os.path.expanduser("~/.gemini/antigravity/daemon")
SERVICE = "product.v1.ConversationService"

sys.stdout.reconfigure(encoding="utf-8")


def find_server() -> tuple[str, str]:
    """Newest hub file whose server answers /healthz."""
    files = sorted(glob.glob(os.path.join(DAEMON, "hub_*.json")), key=os.path.getmtime, reverse=True)
    for path in files:
        try:
            with open(path, encoding="utf-8") as f:
                hub = json.load(f)
            addr = f"127.0.0.1:{hub['httpPort']}"
            with urllib.request.urlopen(f"http://{addr}/healthz", timeout=3) as r:
                if json.load(r).get("status") == "ok":
                    return addr, hub["csrfToken"]
        except (OSError, ValueError, KeyError):
            continue
    sys.exit("Antigravity is not running (no live server in ~/.gemini/antigravity/daemon). Open the app.")


def call(method: str, body: dict) -> dict:
    addr, token = find_server()
    req = urllib.request.Request(
        f"http://{addr}/{SERVICE}/{method}",
        data=json.dumps(body).encode(),
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-antigravity-csrf-token": token,
        },
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def brief(c: dict) -> str:
    st = c.get("state", {})
    title = c.get("annotations", {}).get("title") or st.get("summary", "")
    return f"{c['id']}  {st.get('runState', '?').replace('RUN_STATE_', '')}  {title}"


def preamble(report: str | None) -> str:
    lines = [
        f"You are working in the 2dgame repository at {REPO}. Use absolute paths under it;",
        "your own working directory is not the repo. First read AGENTS.md and",
        ".agents/rules/antigravity.md there and follow them.",
    ]
    if report:
        lines.append(f"When you finish, write a short report of what you did and found to {report}.")
    return " ".join(lines) + "\n\nTask:\n"


def main() -> None:
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("health")
    ls = sub.add_parser("list")
    ls.add_argument("n", nargs="?", type=int, default=10)
    new = sub.add_parser("new")
    new.add_argument("--title", required=True)
    new.add_argument("--model", default="flash")
    new.add_argument("--report")
    new.add_argument("prompt")
    get = sub.add_parser("get")
    get.add_argument("id")
    wait = sub.add_parser("wait")
    wait.add_argument("id")
    wait.add_argument("--timeout", type=int, default=1800)
    a = p.parse_args()

    if a.cmd == "health":
        print("ok", find_server()[0])
    elif a.cmd == "list":
        for c in call("ListConversations", {"pageSize": a.n}).get("conversations", []):
            print(brief(c))
    elif a.cmd == "new":
        body = {
            "title": a.title,
            "model": a.model,
            "tags": ["claude-code"],
            "prompt": [{"text": preamble(a.report) + a.prompt}],
        }
        print(brief(call("CreateConversation", body)["conversation"]))
    elif a.cmd == "get":
        print(brief(call("GetConversation", {"conversationId": a.id})))
    elif a.cmd == "wait":
        end = time.time() + a.timeout
        while True:
            c = call("GetConversation", {"conversationId": a.id})
            if c.get("state", {}).get("runState") == "RUN_STATE_IDLE" or time.time() > end:
                print(brief(c))
                return
            time.sleep(10)


if __name__ == "__main__":
    main()
