"""Keep the ready queue short enough to act on, so fresh good jobs get the room.

Three rules, in order (each retired job is `skipped` with a reason; "restore <id>" puts it back with
tracker.py update <id> --status ready):
  1. no-action-21d   ready for 21+ days with no action;
  2. posting-21d     the posting itself is 21+ days old (early applicants get read; old postings rarely reply);
  3. queue-full      more than `ready_cap` (preferences.yaml) ready jobs: the lowest-ranked extras, using the queue's own
                     ranking (fit, +8 posted in the last 3 days, +4 this week).
Prints what it retired, for the briefing.

Usage: python scripts/retire_stale.py [--dry-run]
"""
import json
import subprocess
import sys
from datetime import date
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_kits import freshness  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DAYS = 21
BOOST = {"new": 8, "week": 4}   # same ranking as the queue (extension/popup.js, scripts/inbox.py)


def ready_since(j):
    days = [h["date"] for h in j.get("history", []) if "-> ready" in h.get("event", "") or h.get("event") == "added as ready"]
    return date.fromisoformat(days[-1]) if days else None


def rank(j):
    return (j.get("fit_score") or 0) + BOOST.get(freshness(j)["urgency"], 0)


def main(dry):
    jobs = json.loads((ROOT / "tracker" / "applications.json").read_text(encoding="utf-8"))
    prefs = yaml.safe_load((ROOT / "profile" / "preferences.yaml").read_text(encoding="utf-8")) or {}
    cap = prefs.get("ready_cap") or 40
    today = date.today()
    ready = [j for j in jobs if j["status"] == "ready"]
    out = {}
    for j in ready:
        if ready_since(j) and (today - ready_since(j)).days >= DAYS:
            out[j["id"]] = ("no-action-21d", f"No action for {DAYS}+ days in the queue")
        elif (freshness(j)["age"] or 0) > DAYS and j.get("posted"):
            out[j["id"]] = ("posting-21d", f"Posting is {freshness(j)['age']} days old")
    left = sorted((j for j in ready if j["id"] not in out), key=rank, reverse=True)
    for j in left[cap:]:
        out[j["id"]] = ("queue-full", f"Queue over {cap}: lowest-ranked (fit {j.get('fit_score')})")
    for jid, (reason, note) in out.items():
        print(f"retired ({reason}): {jid}")
        if not dry:
            subprocess.run([sys.executable, str(ROOT / "scripts" / "tracker.py"), "update", jid, "--status", "skipped",
                            "--set", f"skip_reason={reason}", "--note", note], cwd=ROOT, check=True, capture_output=True)
    print(f"{len(out)} retired, {len(ready) - len(out)} ready left (cap {cap})")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main("--dry-run" in sys.argv)
