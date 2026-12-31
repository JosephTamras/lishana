"""Scheduled Kaikki dictionary refresh with eval gating and GitHub reporting.

Checks Kaikki for a newer Assyrian Neo-Aramaic JSONL dump. If found:
1. Downloads & validates the JSONL into scripts/data/.
2. Scores the currently active `assyrian_dictionary` alias with tests/search_eval.py.
3. Builds a new timestamped Typesense collection (0-downtime).
4. Scores the new collection with tests/search_eval.py.
5. Swaps the alias ONLY if 0 import errors AND Top-1/Top-3 do not regress.
6. Opens a GitHub issue reporting the result (approval-needed if held/failed).

Usage:
    python3 scripts/scheduled_dictionary_refresh.py --dry-run
    python3 scripts/scheduled_dictionary_refresh.py
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from typing import Dict, Tuple

REPO_ROOT = Path(__file__).resolve().parents[1]
GH_BIN = "/home/jtamras/.local/bin/gh"
SERVER_ENV = Path("/home/jtamras/Desktop/code/typesense/.env")
VENV_PYTHON = Path("/home/jtamras/Desktop/code/typesense/scripts/my-venv/bin/python")
ALIAS_NAME = "assyrian_dictionary"
GITHUB_REPO = "JosephTamras/lishana"


def load_typesense_key() -> str:
    if os.getenv("TYPESENSE_API_KEY"):
        return os.environ["TYPESENSE_API_KEY"]
    if SERVER_ENV.exists():
        m = re.search(
            r"^TYPESENSE_API_KEY=(.+)$", SERVER_ENV.read_text(encoding="utf-8"), re.M
        )
        if m:
            return m.group(1).strip().strip("'\"")
    raise RuntimeError("TYPESENSE_API_KEY not found in environment or server .env")


def run_eval_scores(collection: str, env: Dict[str, str]) -> Tuple[int, int, int, str]:
    proc = subprocess.run(
        [
            sys.executable,
            str(REPO_ROOT / "tests" / "search_eval.py"),
            "--collection",
            collection,
            "--mode",
            "tuned",
        ],
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
    )
    output = proc.stdout + ("\n" + proc.stderr if proc.stderr else "")
    m = re.search(r"OVERALL\s+Top-1:\s+(\d+)/(\d+).*?Top-3:\s+(\d+)/(\d+)", output)
    if not m:
        raise RuntimeError(f"Failed to parse search_eval output for {collection}:\n{output}")
    return int(m.group(1)), int(m.group(3)), int(m.group(2)), output.strip()


def open_github_issue(title: str, body: str, labels: list[str], dry_run: bool) -> None:
    if dry_run:
        print(f"[DRY-RUN] Would create issue: {title} labels={labels}\n{body}\n")
        return
    cmd = [GH_BIN, "issue", "create", "--repo", GITHUB_REPO, "--title", title, "--body", body]
    for label in labels:
        cmd.extend(["--label", label])
    subprocess.run(cmd, check=False, timeout=30)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not mutate or file issues")
    parser.add_argument("--force", action="store_true", help="Rebuild even if Kaikki ETag matches")
    args = parser.parse_args()

    # 1. Check Kaikki freshness
    check_proc = subprocess.run(
        [sys.executable, str(REPO_ROOT / "scripts" / "refresh_kaikki.py"), "--check"],
        capture_output=True,
        text=True,
        timeout=45,
    )
    if check_proc.returncode != 0:
        open_github_issue(
            "Dictionary refresh check failed",
            f"Automated Kaikki freshness check failed.\n\n```\n{check_proc.stderr or check_proc.stdout}\n```",
            ["type:dictionary", "autonomy:needs-approval", "status:blocked-on-you"],
            args.dry_run,
        )
        raise SystemExit(1)

    info = json.loads(check_proc.stdout)
    if not info.get("update_available") and not args.force:
        print(f"No Kaikki update available (remote={info.get('remote')}). Exiting cleanly.")
        return

    if args.dry_run:
        print(f"[DRY-RUN] Kaikki update detected: {json.dumps(info, indent=2)}")
        return

    env = os.environ.copy()
    env["TYPESENSE_API_KEY"] = load_typesense_key()
    env["TYPESENSE_HOST"] = "localhost"
    env["TYPESENSE_PORT"] = "8108"
    env["TYPESENSE_PROTOCOL"] = "http"

    py_bin = str(VENV_PYTHON if VENV_PYTHON.exists() else sys.executable)

    # 2. Download & validate
    dl = subprocess.run(
        [sys.executable, str(REPO_ROOT / "scripts" / "refresh_kaikki.py"), "--download"]
        + (["--force"] if args.force else []),
        capture_output=True,
        text=True,
        timeout=180,
    )
    if dl.returncode != 0:
        open_github_issue(
            "Dictionary download/validation failed",
            f"Kaikki download or validation failed.\n\n```\n{dl.stderr}\n{dl.stdout}\n```",
            ["type:dictionary", "autonomy:needs-approval", "status:blocked-on-you"],
            args.dry_run,
        )
        raise SystemExit(1)

    # 3. Baseline score on current alias
    old_top1, old_top3, old_n, old_out = run_eval_scores(ALIAS_NAME, env)

    # 4. Build versioned collection
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    new_coll = f"{ALIAS_NAME}_{ts}"
    imp = subprocess.run(
        [
            py_bin,
            str(REPO_ROOT / "scripts" / "typesense-helper.py"),
            "update",
            "--collection",
            new_coll,
            "--batch-size",
            "100",
        ],
        env=env,
        capture_output=True,
        text=True,
        timeout=600,
    )
    if imp.returncode != 0 or "0 errors" not in imp.stderr + imp.stdout:
        open_github_issue(
            f"Dictionary import failed for {new_coll}",
            f"Refused to swap `{ALIAS_NAME}`.\n\n```\n{(imp.stdout + imp.stderr)[-2500:]}\n```",
            ["type:dictionary", "autonomy:needs-approval", "status:blocked-on-you"],
            args.dry_run,
        )
        raise SystemExit(1)

    # 5. Eval new collection & gate alias swap
    new_top1, new_top3, new_n, new_out = run_eval_scores(new_coll, env)
    regressed = (new_top1 < old_top1) or (new_top3 < old_top3)

    if regressed:
        open_github_issue(
            f"Kaikki refresh held due to eval regression ({new_coll})",
            (
                f"@JosephTamras — new collection `{new_coll}` built cleanly, "
                f"but search eval regressed. Live alias `{ALIAS_NAME}` was **not** swapped.\n\n"
                f"- Old: Top-1 `{old_top1}/{old_n}`, Top-3 `{old_top3}/{old_n}`\n"
                f"- New: Top-1 `{new_top1}/{new_n}`, Top-3 `{new_top3}/{new_n}`\n\n"
                f"```text\n{new_out}\n```"
            ),
            ["type:dictionary", "autonomy:needs-approval", "status:blocked-on-you"],
            args.dry_run,
        )
        raise SystemExit(2)

    swap = subprocess.run(
        [
            py_bin,
            str(REPO_ROOT / "scripts" / "typesense-helper.py"),
            "alias",
            "--alias",
            ALIAS_NAME,
            "--collection",
            new_coll,
        ],
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
    )
    if swap.returncode != 0:
        open_github_issue(
            f"Alias swap failed for {new_coll}",
            f"```\n{swap.stdout}\n{swap.stderr}\n```",
            ["type:dictionary", "autonomy:needs-approval", "status:blocked-on-you"],
            args.dry_run,
        )
        raise SystemExit(1)

    open_github_issue(
        f"Dictionary refreshed: {new_coll}",
        (
            f"Auto-swapped `{ALIAS_NAME}` → `{new_coll}` (0 import errors, no eval regression).\n\n"
            f"- Previous: Top-1 `{old_top1}/{old_n}`, Top-3 `{old_top3}/{old_n}`\n"
            f"- New: Top-1 `{new_top1}/{new_n}`, Top-3 `{new_top3}/{new_n}`\n\n"
            f"```text\n{new_out}\n```\n\n"
            f"Note: Update `scripts/data/kaikki.org-dictionary-AssyrianNeoAramaic.jsonl` in git when convenient."
        ),
        ["type:dictionary", "autonomy:auto", "status:ready"],
        args.dry_run,
    )


if __name__ == "__main__":
    main()
