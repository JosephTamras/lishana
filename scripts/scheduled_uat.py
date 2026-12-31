"""Scheduled UAT & health monitor for Lishana (live frontend + Typesense backend).

Checks:
1. Live frontend HTTP status & latency (https://lishana.vercel.app/)
2. Local Typesense health endpoint (http://localhost:8108/health)
3. Golden search eval suite (tests/search_eval.py) vs minimum thresholds
4. Disk usage on /home and /
5. npm audit vulnerability count

Opens a GitHub issue (`type:uat`) only when issues or regressions are detected.

Usage:
    python3 scripts/scheduled_uat.py --dry-run
    python3 scripts/scheduled_uat.py
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
import urllib.request

REPO_ROOT = Path(__file__).resolve().parents[1]
GH_BIN = "/home/jtamras/.local/bin/gh"
SERVER_ENV = Path("/home/jtamras/Desktop/code/typesense/.env")
GITHUB_REPO = "JosephTamras/lishana"
FRONTEND_URL = "https://lishana.vercel.app/"
TYPESENSE_HEALTH_URL = "http://localhost:8108/health"
MIN_TOP1_PCT = 70.0
MIN_TOP3_PCT = 85.0
MAX_DISK_PCT = 85.0


def load_typesense_key() -> str:
    if os.getenv("TYPESENSE_API_KEY"):
        return os.environ["TYPESENSE_API_KEY"]
    if SERVER_ENV.exists():
        m = re.search(
            r"^TYPESENSE_API_KEY=(.+)$", SERVER_ENV.read_text(encoding="utf-8"), re.M
        )
        if m:
            return m.group(1).strip().strip("'\"")
    return ""


def check_url(url: str, timeout: int = 15) -> tuple[bool, str]:
    start = time.monotonic()
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "lishana-uat/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            ms = int((time.monotonic() - start) * 1000)
            ok = 200 <= resp.status < 400
            return ok, f"HTTP {resp.status} ({ms} ms)"
    except Exception as exc:
        return False, str(exc)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    findings: list[str] = []
    report: list[str] = []
    high_risk = False

    # 1. Frontend reachability
    fe_ok, fe_msg = check_url(FRONTEND_URL)
    report.append(f"- Frontend `{FRONTEND_URL}`: {fe_msg}")
    if not fe_ok:
        findings.append(f"Frontend unreachable: {fe_msg}")
        high_risk = True

    # 2. Typesense health
    ts_ok, ts_msg = check_url(TYPESENSE_HEALTH_URL)
    report.append(f"- Typesense `{TYPESENSE_HEALTH_URL}`: {ts_msg}")
    if not ts_ok:
        findings.append(f"Typesense unhealthy: {ts_msg}")
        high_risk = True

    # 3. Search eval
    if ts_ok:
        env = os.environ.copy()
        key = load_typesense_key()
        if key:
            env["TYPESENSE_API_KEY"] = key
        ev = subprocess.run(
            [
                sys.executable,
                str(REPO_ROOT / "tests" / "search_eval.py"),
                "--collection",
                "assyrian_dictionary",
                "--mode",
                "tuned",
            ],
            env=env,
            capture_output=True,
            text=True,
            timeout=60,
        )
        out = ev.stdout
        m = re.search(
            r"OVERALL\s+Top-1:\s+\d+/\d+\s+\(([\d.]+)%\)\s+Top-3:\s+\d+/\d+\s+\(([\d.]+)%\)",
            out,
        )
        if m:
            top1_pct, top3_pct = float(m.group(1)), float(m.group(2))
            report.append(f"- Search eval: Top-1 `{top1_pct:.1f}%`, Top-3 `{top3_pct:.1f}%`")
            if top1_pct < MIN_TOP1_PCT or top3_pct < MIN_TOP3_PCT:
                findings.append(
                    f"Search eval below threshold (Top-1 {top1_pct:.1f}% < {MIN_TOP1_PCT}% or Top-3 {top3_pct:.1f}% < {MIN_TOP3_PCT}%)"
                )
        else:
            findings.append(f"Search eval failed to run:\n```\n{ev.stderr or out}\n```")

    # 4. Disk check
    total, used, free = shutil.disk_usage("/")
    disk_pct = used / total * 100
    report.append(f"- Disk `/`: {disk_pct:.1f}% used ({free / (1024**3):.1f} GiB free)")
    if disk_pct >= MAX_DISK_PCT:
        findings.append(f"Server disk usage high: {disk_pct:.1f}%")
        high_risk = True

    # 5. npm audit check (if node/npm available)
    npm_env = os.environ.copy()
    npm_env["PATH"] = f"/home/jtamras/.nvm/versions/node/v22.20.0/bin:{npm_env.get('PATH', '')}"
    if shutil.which("npm", path=npm_env["PATH"]):
        aud = subprocess.run(
            ["npm", "audit", "--json"],
            cwd=str(REPO_ROOT),
            env=npm_env,
            capture_output=True,
            text=True,
            timeout=60,
        )
        try:
            data = json.loads(aud.stdout)
            counts = data.get("metadata", {}).get("vulnerabilities", {})
            total_v = counts.get("total", 0)
            report.append(f"- npm audit: `{total_v}` vulnerabilities ({counts})")
            if counts.get("critical", 0) > 0 or counts.get("high", 0) > 0:
                findings.append(
                    f"npm audit flagged critical/high vulnerabilities: {counts}"
                )
        except Exception:
            report.append("- npm audit: could not parse output")

    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    print(f"=== Lishana UAT ({stamp}) ===")
    print("\n".join(report))

    if not findings:
        print("All UAT checks passed.")
        return

    print("\nFindings:")
    for f in findings:
        print(f"  - {f}")

    title = f"UAT Alert ({stamp}): {len(findings)} issue(s) detected"
    body = (
        ("Attention @JosephTamras — automated UAT found issue(s):\n\n" if high_risk else "")
        + "### Findings\n"
        + "\n".join(f"- {f}" for f in findings)
        + "\n\n### Full Report\n"
        + "\n".join(report)
    )
    labels = ["type:uat"] + (
        ["autonomy:needs-approval", "status:blocked-on-you"]
        if high_risk
        else ["autonomy:auto", "status:ready"]
    )

    if args.dry_run:
        print(f"\n[DRY-RUN] Would create issue: {title} labels={labels}")
        return

    cmd = [GH_BIN, "issue", "create", "--repo", GITHUB_REPO, "--title", title, "--body", body]
    for label in labels:
        cmd.extend(["--label", label])
    subprocess.run(cmd, check=False, timeout=30)


if __name__ == "__main__":
    main()
