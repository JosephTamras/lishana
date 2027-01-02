"""Always-on Lishana Project Manager & autonomous PR worker.

Runs safely from cron or manually on the Lishana server:
- `worker`: picks up at most 1 open issue labeled both `autonomy:auto` and
  `status:ready` (skipping `type:uat` digests), creates an isolated git worktree,
  runs `agy --print --mode auto`, verifies a PR was opened (never auto-merges),
  and updates labels cleanly.
- `digest`: gathers live frontend, Typesense, search-eval, disk, npm audit, and
  GitHub backlog metrics and posts one idempotent Weekly PM Digest issue per
  ISO week (labeled `type:uat`, `documentation`).
- `status`: prints current lock/state, open PRs, and queued ready issues.

Usage:
    python3 scripts/lishana_bot.py --mode status
    python3 scripts/lishana_bot.py --mode worker --dry-run
    python3 scripts/lishana_bot.py --mode digest --dry-run
    python3 scripts/lishana_bot.py --mode worker
    python3 scripts/lishana_bot.py --mode digest
"""

from __future__ import annotations

import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
from typing import Any, Iterator
import urllib.request

REPO_ROOT = Path(__file__).resolve().parents[1]
WORKTREES_DIR = REPO_ROOT.parent / "lishana-worktrees"
LOGS_DIR = REPO_ROOT / "logs"
LOCK_PATH = LOGS_DIR / "lishana_bot.lock"
STATE_PATH = LOGS_DIR / "bot_state.json"

GITHUB_REPO = "JosephTamras/lishana"
GH_BIN = "/home/jtamras/.local/bin/gh"
AGY_BIN = "/home/jtamras/.local/bin/agy"
NODE_BIN = "/home/jtamras/.nvm/versions/node/v22.20.0/bin"
SERVER_ENV = Path("/home/jtamras/Desktop/code/typesense/.env")

FRONTEND_URL = "https://lishana.vercel.app/"
TYPESENSE_HEALTH_URL = "http://localhost:8108/health"
TYPESENSE_BASE_URL = "http://localhost:8108"
ALIAS_NAME = "assyrian_dictionary"

MAX_OPEN_PRS = 2
MAX_RETRIES = 2
AGY_TIMEOUT = "25m"
AGY_SUBPROCESS_TIMEOUT_SEC = 27 * 60


def log(msg: str) -> None:
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    print(f"[{ts}] {msg}", flush=True)


def runtime_env(include_typesense_key: bool = False) -> dict[str, str]:
    env = os.environ.copy()
    path_parts = [NODE_BIN, "/home/jtamras/.local/bin", env.get("PATH", "/usr/bin:/bin")]
    env["PATH"] = ":".join(p for p in path_parts if p)
    if include_typesense_key and not env.get("TYPESENSE_API_KEY"):
        key = load_typesense_key()
        if key:
            env["TYPESENSE_API_KEY"] = key
    return env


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


def load_state() -> dict[str, Any]:
    if STATE_PATH.exists():
        try:
            return json.loads(STATE_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"retries": {}, "last_run": {}, "auth_alert_posted": False}


def save_state(state: dict[str, Any]) -> None:
    LOGS_DIR.mkdir(parents=True, exist_ok=True)
    tmp = STATE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    tmp.replace(STATE_PATH)


@contextmanager
def file_lock(timeout_nonblock: bool = True) -> Iterator[None]:
    LOGS_DIR.mkdir(parents=True, exist_ok=True)
    with LOCK_PATH.open("w", encoding="utf-8") as fh:
        flags = fcntl.LOCK_EX | (fcntl.LOCK_NB if timeout_nonblock else 0)
        try:
            fcntl.flock(fh.fileno(), flags)
        except BlockingIOError:
            log("Another lishana_bot run holds the lock; exiting.")
            sys.exit(0)
        fh.write(f"{os.getpid()}\n")
        fh.flush()
        try:
            yield
        finally:
            fcntl.flock(fh.fileno(), fcntl.LOCK_UN)


def run_cmd(
    args: list[str],
    *,
    cwd: Path | None = None,
    env: dict[str, str] | None = None,
    timeout: int = 60,
    check: bool = False,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args,
        cwd=str(cwd) if cwd else None,
        env=env if env is not None else runtime_env(),
        capture_output=True,
        text=True,
        timeout=timeout,
        check=check,
    )


def gh_json(args: list[str]) -> Any:
    res = run_cmd([GH_BIN, *args, "--repo", GITHUB_REPO], timeout=45, check=True)
    return json.loads(res.stdout) if res.stdout.strip() else []


def list_open_issues() -> list[dict[str, Any]]:
    return gh_json(
        [
            "issue",
            "list",
            "--state",
            "open",
            "--limit",
            "100",
            "--json",
            "number,title,body,labels,createdAt,updatedAt,url",
        ]
    )


def list_all_digest_titles() -> list[str]:
    issues = gh_json(
        [
            "issue",
            "list",
            "--state",
            "all",
            "--limit",
            "50",
            "--search",
            '"Weekly PM Digest" in:title',
            "--json",
            "title",
        ]
    )
    return [i.get("title", "") for i in issues]


def list_open_prs() -> list[dict[str, Any]]:
    return gh_json(
        [
            "pr",
            "list",
            "--state",
            "open",
            "--limit",
            "50",
            "--json",
            "number,title,body,headRefName,url,isDraft",
        ]
    )


def label_names(issue: dict[str, Any]) -> set[str]:
    return {lbl["name"] for lbl in issue.get("labels", [])}


def is_eligible_issue(issue: dict[str, Any], open_prs: list[dict[str, Any]]) -> bool:
    labels = label_names(issue)
    if "autonomy:auto" not in labels or "status:ready" not in labels:
        return False
    blocked_labels = {
        "autonomy:needs-approval",
        "status:blocked-on-you",
        "status:needs-grill",
        "status:in-progress",
        "type:uat",
    }
    if labels & blocked_labels:
        return False
    if issue.get("title", "").startswith("Weekly PM Digest"):
        return False
    num = issue["number"]
    branch = f"bot/issue-{num}"
    issue_re = re.compile(rf"\b(?:closes|fixes|resolves)\s+#{num}\b", re.I)
    for pr in open_prs:
        if pr.get("headRefName") == branch:
            return False
        if issue_re.search(pr.get("body") or ""):
            return False
    return True


def update_issue_labels(
    number: int, *, add: list[str] | None = None, remove: list[str] | None = None
) -> None:
    args = [GH_BIN, "issue", "edit", str(number), "--repo", GITHUB_REPO]
    for lbl in add or []:
        args.extend(["--add-label", lbl])
    for lbl in remove or []:
        args.extend(["--remove-label", lbl])
    run_cmd(args, timeout=30, check=True)


def comment_on_issue(number: int, body: str) -> None:
    run_cmd(
        [GH_BIN, "issue", "comment", str(number), "--repo", GITHUB_REPO, "--body", body],
        timeout=30,
        check=True,
    )


def create_issue(title: str, body: str, labels: list[str]) -> str:
    args = [GH_BIN, "issue", "create", "--repo", GITHUB_REPO, "--title", title, "--body", body]
    for lbl in labels:
        args.extend(["--label", lbl])
    res = run_cmd(args, timeout=45, check=True)
    return res.stdout.strip()


def build_worker_prompt(issue: dict[str, Any], branch: str) -> str:
    num = issue["number"]
    title = issue["title"]
    labels = sorted(label_names(issue))
    body = (issue.get("body") or "").strip()
    is_spike = "type:spike" in labels
    extra_instructions = (
        "This is a `type:spike` issue. Produce a concise, well-evidenced research report "
        "(either in a PR adding a markdown note under `docs/` or as a thorough comment on "
        f"issue #{num} with concrete recommendations and proposed follow-up issues). If you "
        "only post a research comment, note clearly in your final summary that no PR was needed."
        if is_spike
        else "Implement the issue minimally and cleanly on the current branch, run all relevant "
        "checks, commit, push branch `"
        + branch
        + "`, and open a GitHub PR with `Closes #"
        + str(num)
        + "` using `/home/jtamras/.local/bin/gh pr create`."
    )
    return (
        f"You are the autonomous Lishana Bot operating on `{GITHUB_REPO}` inside an isolated "
        f"git worktree on branch `{branch}`.\n\n"
        "First read `AGENTS.md`, `docs/CONTEXT.md`, `docs/GLOSSARY.md`, and `docs/adr/`.\n\n"
        f"## Assigned Issue #{num}: {title}\n"
        f"Labels: {', '.join(labels)}\n\n"
        f"{body}\n\n"
        "## Instructions\n"
        f"- {extra_instructions}\n"
        "- Node 22 (`node`, `npm`, `npx`) is on `PATH`; `gh` is `/home/jtamras/.local/bin/gh`.\n"
        "- For frontend/TS/UI changes, verify `npx tsc --noEmit`, `npm run lint`, and `npm run build`.\n"
        "- For search/data/ranking changes, also run `python3 tests/search_eval.py --collection assyrian_dictionary --mode tuned` (loading `TYPESENSE_API_KEY` from `/home/jtamras/Desktop/code/typesense/.env` without ever printing it).\n\n"
        "## Hard Guardrails (DO NOT VIOLATE)\n"
        "- NEVER merge any PR or push to `master`.\n"
        "- NEVER commit API keys, tokens, or `.env*` files.\n"
        "- NEVER wipe or overwrite the live `assyrian_dictionary` collection directly (ADR-0001).\n"
        "- NEVER delete `/home/jtamras/Desktop/code/typesense/backup_*.jsonl`.\n"
        "- If requirements are ambiguous, high-risk, or need `@JosephTamras`'s approval, STOP "
        f"without writing speculative code: comment on issue #{num} tagging `@JosephTamras` "
        "with options + recommendation and swap `status:in-progress` to `status:needs-grill` or "
        "`status:blocked-on-you`.\n"
    )


def prepare_worktree(issue_num: int) -> tuple[Path, str]:
    branch = f"bot/issue-{issue_num}"
    wt_path = WORKTREES_DIR / f"issue-{issue_num}"
    WORKTREES_DIR.mkdir(parents=True, exist_ok=True)
    run_cmd(["git", "fetch", "origin", "master"], cwd=REPO_ROOT, timeout=60, check=True)
    if wt_path.exists():
        run_cmd(
            ["git", "worktree", "remove", "--force", str(wt_path)],
            cwd=REPO_ROOT,
            timeout=60,
        )
    # Create/reset bot branch at origin/master only if no remote branch exists.
    remote_check = run_cmd(
        ["git", "ls-remote", "--heads", "origin", branch], cwd=REPO_ROOT, timeout=30
    )
    if remote_check.stdout.strip():
        run_cmd(["git", "fetch", "origin", branch], cwd=REPO_ROOT, timeout=60, check=True)
        run_cmd(
            ["git", "worktree", "add", "-B", branch, str(wt_path), f"origin/{branch}"],
            cwd=REPO_ROOT,
            timeout=60,
            check=True,
        )
    else:
        run_cmd(
            ["git", "worktree", "add", "-B", branch, str(wt_path), "origin/master"],
            cwd=REPO_ROOT,
            timeout=60,
            check=True,
        )
    # Reuse node_modules via symlink to keep worktree creation fast and light on disk.
    src_nm = REPO_ROOT / "node_modules"
    dst_nm = wt_path / "node_modules"
    if src_nm.exists() and not dst_nm.exists():
        dst_nm.symlink_to(src_nm)
    return wt_path, branch


def cleanup_worktree(wt_path: Path) -> None:
    dst_nm = wt_path / "node_modules"
    if dst_nm.is_symlink():
        dst_nm.unlink()
    if wt_path.exists():
        run_cmd(
            ["git", "worktree", "remove", "--force", str(wt_path)],
            cwd=REPO_ROOT,
            timeout=60,
        )


def find_pr_for_issue(issue_num: int, branch: str) -> dict[str, Any] | None:
    prs = list_open_prs()
    issue_re = re.compile(rf"\b(?:closes|fixes|resolves)\s+#{issue_num}\b", re.I)
    for pr in prs:
        if pr.get("headRefName") == branch or issue_re.search(pr.get("body") or ""):
            return pr
    return None


def run_worker(args: argparse.Namespace) -> None:
    state = load_state()
    open_prs = list_open_prs()
    open_issues = list_open_issues()
    eligible = [i for i in open_issues if is_eligible_issue(i, open_prs)]
    eligible.sort(key=lambda i: i["number"])

    if args.issue is not None:
        eligible = [i for i in eligible if i["number"] == args.issue]

    log(f"Worker tick: open_prs={len(open_prs)} eligible_ready={len(eligible)}")
    if len(open_prs) >= MAX_OPEN_PRS:
        log(f"At open PR cap ({len(open_prs)}/{MAX_OPEN_PRS}); waiting for review.")
        return
    if not eligible:
        log("No eligible autonomy:auto + status:ready issues to pick up.")
        return

    issue = eligible[0]
    num = issue["number"]
    branch = f"bot/issue-{num}"
    prompt = build_worker_prompt(issue, branch)

    if args.dry_run:
        log(f"[DRY-RUN] Would pick up #{num}: {issue['title']}")
        log(f"[DRY-RUN] Worktree: {WORKTREES_DIR / f'issue-{num}'} on branch {branch}")
        log(f"[DRY-RUN] Command: {AGY_BIN} --mode auto --print-timeout {AGY_TIMEOUT} --print=<prompt>")
        print("\n--- PROMPT PREVIEW ---\n" + prompt)
        return

    wt_path: Path | None = None
    claimed = False
    try:
        update_issue_labels(num, add=["status:in-progress"], remove=["status:ready"])
        claimed = True
        wt_path, branch = prepare_worktree(num)
        log(f"Running agy on #{num} in {wt_path} ({branch})")

        res = run_cmd(
            [AGY_BIN, "--mode", "auto", "--print-timeout", AGY_TIMEOUT, f"--print={prompt}"],
            cwd=wt_path,
            env=runtime_env(include_typesense_key=True),
            timeout=AGY_SUBPROCESS_TIMEOUT_SEC,
        )
        combined = f"{res.stdout}\n{res.stderr}".strip()
        tail = "\n".join(combined.splitlines()[-40:])
        log(f"agy exited with code {res.returncode} for #{num}")
        if tail:
            log(f"agy tail:\n{tail}")

        # Auth failure: do not burn retries and do not spam GitHub on every cron tick.
        if res.returncode != 0 and "authentication required" in combined.lower():
            log("agy CLI requires authentication (`agy login` or `agy server restart`).")
            update_issue_labels(num, add=["status:ready"], remove=["status:in-progress"])
            claimed = False
            if not state.get("auth_alert_posted"):
                create_issue(
                    "Lishana Bot paused: `agy` CLI needs one-time login",
                    (
                        "@JosephTamras — the scheduled `lishana_bot.py` worker is enabled, "
                        "but headless `agy --print` returned `authentication required`.\n\n"
                        "### Action Needed\n"
                        "Run `agy login` (or `agy server restart` after closing active sessions) "
                        "on `jtamras-server`, then close this issue. The worker will resume "
                        "picking up `autonomy:auto` + `status:ready` issues automatically.\n"
                    ),
                    ["type:uat", "autonomy:needs-approval", "status:blocked-on-you"],
                )
                state["auth_alert_posted"] = True
            state.setdefault("last_run", {})["worker"] = {
                "at": datetime.now(timezone.utc).isoformat(),
                "status": "auth_required",
                "issue": num,
            }
            save_state(state)
            return

        # Successful auth resets alert flag.
        state["auth_alert_posted"] = False

        # Re-read issue labels in case the agent intentionally escalated to needs-grill/blocked.
        latest_issue = gh_json(["issue", "view", str(num), "--json", "labels,state"])
        latest_labels = label_names(latest_issue)
        escalated = bool(latest_labels & {"status:blocked-on-you", "status:needs-grill"})
        pr = find_pr_for_issue(num, branch)

        if pr:
            log(f"PR opened for #{num}: {pr['url']}")
            state.get("retries", {}).pop(str(num), None)
            outcome = f"pr_opened:{pr['number']}"
        elif escalated or latest_issue.get("state") == "CLOSED":
            log(f"Issue #{num} escalated or closed by agent ({sorted(latest_labels)}).")
            state.get("retries", {}).pop(str(num), None)
            outcome = "escalated_or_closed"
        elif res.returncode == 0:
            log(f"Issue #{num} completed with exit 0 (no PR; likely spike/comment).")
            state.get("retries", {}).pop(str(num), None)
            outcome = "completed_no_pr"
        else:
            retries = int(state.setdefault("retries", {}).get(str(num), 0)) + 1
            state["retries"][str(num)] = retries
            if retries >= MAX_RETRIES:
                log(f"Issue #{num} failed {retries} times; marking status:blocked-on-you.")
                update_issue_labels(
                    num, add=["status:blocked-on-you"], remove=["status:in-progress"]
                )
                comment_on_issue(
                    num,
                    f"@JosephTamras — Lishana Bot failed on this issue {retries} times "
                    f"(exit code `{res.returncode}`). Leaving it paused in `status:blocked-on-you`.\n\n"
                    f"```\n{tail[-1500:]}\n```",
                )
                outcome = "blocked_after_retries"
            else:
                log(f"Issue #{num} failed (attempt {retries}/{MAX_RETRIES}); returning to status:ready.")
                update_issue_labels(num, add=["status:ready"], remove=["status:in-progress"])
                outcome = f"retry_{retries}"
            claimed = False

        state.setdefault("last_run", {})["worker"] = {
            "at": datetime.now(timezone.utc).isoformat(),
            "status": outcome,
            "issue": num,
        }
        save_state(state)
    except subprocess.TimeoutExpired:
        log(f"agy timed out after {AGY_SUBPROCESS_TIMEOUT_SEC}s on #{num}.")
        if claimed:
            update_issue_labels(num, add=["status:ready"], remove=["status:in-progress"])
        retries = int(state.setdefault("retries", {}).get(str(num), 0)) + 1
        state["retries"][str(num)] = retries
        state.setdefault("last_run", {})["worker"] = {
            "at": datetime.now(timezone.utc).isoformat(),
            "status": "timeout",
            "issue": num,
        }
        save_state(state)
    except Exception as exc:
        log(f"Worker error on #{num}: {exc}")
        if claimed:
            try:
                update_issue_labels(num, add=["status:ready"], remove=["status:in-progress"])
            except Exception:
                pass
        raise
    finally:
        if wt_path is not None:
            cleanup_worktree(wt_path)


def check_url(url: str, timeout: int = 15) -> tuple[bool, str]:
    start = time.monotonic()
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "lishana-bot/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            ms = int((time.monotonic() - start) * 1000)
            return 200 <= resp.status < 400, f"HTTP {resp.status} ({ms} ms)"
    except Exception as exc:
        return False, str(exc)


def fetch_alias_info() -> str:
    key = load_typesense_key()
    if not key:
        return "Unavailable (no TYPESENSE_API_KEY)"
    try:
        def get_json(path: str) -> Any:
            req = urllib.request.Request(
                f"{TYPESENSE_BASE_URL}{path}", headers={"X-TYPESENSE-API-KEY": key}
            )
            return json.loads(urllib.request.urlopen(req, timeout=10).read())

        aliases = get_json("/aliases").get("aliases", [])
        target = next((a["collection_name"] for a in aliases if a["name"] == ALIAS_NAME), None)
        if not target:
            return f"Alias `{ALIAS_NAME}` not found"
        col = get_json(f"/collections/{target}")
        return f"`{ALIAS_NAME}` → `{target}` (**{col.get('num_documents', '?')} docs**)"
    except Exception as exc:
        return f"Unavailable ({exc})"


def run_search_eval_summary() -> str:
    res = run_cmd(
        [
            sys.executable,
            str(REPO_ROOT / "tests" / "search_eval.py"),
            "--collection",
            ALIAS_NAME,
            "--mode",
            "tuned",
        ],
        env=runtime_env(include_typesense_key=True),
        timeout=90,
    )
    if res.returncode != 0:
        return f"Failed to run: `{(res.stderr or res.stdout).strip()[:300]}`"
    lines = [
        ln.strip()
        for ln in res.stdout.splitlines()
        if ln.strip().startswith(("OVERALL", "en_exact", "syr_unvoc", "syr_voc", "phonetic", "semantic"))
    ]
    return "\n".join(f"- `{ln}`" for ln in lines) if lines else "Completed (unparsed output)"


def run_npm_audit_summary() -> str:
    res = run_cmd(["npm", "audit", "--json"], cwd=REPO_ROOT, timeout=60)
    try:
        counts = json.loads(res.stdout).get("metadata", {}).get("vulnerabilities", {})
        return f"`{counts.get('total', 0)}` total ({counts})"
    except Exception:
        return "Unavailable"


def run_digest(args: argparse.Namespace) -> None:
    now = datetime.now(timezone.utc)
    iso_year, iso_week, _ = now.isocalendar()
    week_tag = f"{iso_year}-W{iso_week:02d}"
    title = f"Weekly PM Digest ({week_tag})"

    if not args.force:
        existing = list_all_digest_titles()
        if any(week_tag in t for t in existing):
            log(f"Weekly PM Digest for {week_tag} already exists; skipping.")
            return

    fe_ok, fe_msg = check_url(FRONTEND_URL)
    ts_ok, ts_msg = check_url(TYPESENSE_HEALTH_URL)
    alias_info = fetch_alias_info() if ts_ok else "Typesense unhealthy"
    eval_summary = run_search_eval_summary() if ts_ok else "Skipped (Typesense unhealthy)"
    total, used, free = shutil.disk_usage("/")
    disk_pct = used / total * 100
    audit_summary = run_npm_audit_summary()

    open_prs = list_open_prs()
    open_issues = [
        i for i in list_open_issues() if not i.get("title", "").startswith("Weekly PM Digest")
    ]
    ready_auto = [
        i
        for i in open_issues
        if "autonomy:auto" in label_names(i) and "status:ready" in label_names(i)
    ]
    in_progress = [i for i in open_issues if "status:in-progress" in label_names(i)]
    needs_owner = [
        i
        for i in open_issues
        if label_names(i) & {"status:blocked-on-you", "status:needs-grill"}
    ]
    # Surface blocked-on-you first, then needs-grill.
    needs_owner.sort(
        key=lambda i: (0 if "status:blocked-on-you" in label_names(i) else 1, i["number"])
    )

    state = load_state()
    auth_note = (
        "\n> **Bot Alert:** `agy --print` reported `authentication required` on its last "
        "worker tick. Run `agy login` (or `agy server restart`) on `jtamras-server` to resume "
        "automated PR pickup.\n"
        if state.get("auth_alert_posted")
        else ""
    )

    lines = [
        f"Automated Weekly PM Digest for `{week_tag}` (generated by `scripts/lishana_bot.py`).",
        auth_note,
        "### 1. Live Health & Search Metrics",
        "| Check | Status | Details |",
        "| --- | --- | --- |",
        f"| Frontend `{FRONTEND_URL}` | {'Healthy' if fe_ok else 'DOWN'} | {fe_msg} |",
        f"| Typesense `{TYPESENSE_HEALTH_URL}` | {'Healthy' if ts_ok else 'DOWN'} | {ts_msg} |",
        f"| Active alias | — | {alias_info} |",
        f"| Disk `/` | {'OK' if disk_pct < 85 else 'HIGH'} | {disk_pct:.1f}% used ({free / (1024**3):.1f} GiB free) |",
        f"| `npm audit` | — | {audit_summary} |",
        f"| Open PRs | — | **{len(open_prs)}** |",
        "",
        "**Search eval (`tests/search_eval.py --mode tuned`):**",
        eval_summary,
        "",
        "### 2. Autonomous Queue (`autonomy:auto` + `status:ready`)",
    ]
    if ready_auto:
        for i in sorted(ready_auto, key=lambda x: x["number"]):
            lines.append(f"- **#{i['number']}** — {i['title']}")
    else:
        lines.append("- *(No issues currently queued in `status:ready`.)*")

    if in_progress:
        lines.append("")
        lines.append("**In progress:**")
        for i in sorted(in_progress, key=lambda x: x["number"]):
            lines.append(f"- **#{i['number']}** — {i['title']}")

    if open_prs:
        lines.append("")
        lines.append("**Open PRs waiting for review:**")
        for pr in open_prs:
            lines.append(f"- **PR #{pr['number']}** — {pr['title']} ({pr['url']})")

    lines.append("")
    lines.append("### 3. Top Items Needing @JosephTamras")
    if needs_owner:
        for i in needs_owner[:3]:
            tag = (
                "status:blocked-on-you"
                if "status:blocked-on-you" in label_names(i)
                else "status:needs-grill"
            )
            lines.append(f"- **#{i['number']}** (`{tag}`) — {i['title']}")
        if len(needs_owner) > 3:
            rest = ", ".join(f"#{i['number']}" for i in needs_owner[3:])
            lines.append(f"- *(Also awaiting review/grill: {rest})*")
    else:
        lines.append("- *(Nothing currently blocked on you!)*")

    body = "\n".join(lines).strip() + "\n"
    labels = ["type:uat", "documentation"]

    if args.dry_run:
        log(f"[DRY-RUN] Would create digest issue: {title} labels={labels}")
        print("\n" + body)
        return

    url = create_issue(title, body, labels)
    log(f"Created digest issue: {url}")
    state.setdefault("last_run", {})["digest"] = {
        "at": now.isoformat(),
        "week": week_tag,
        "url": url,
    }
    save_state(state)


def run_status() -> None:
    state = load_state()
    open_prs = list_open_prs()
    open_issues = list_open_issues()
    eligible = [i for i in open_issues if is_eligible_issue(i, open_prs)]
    eligible.sort(key=lambda i: i["number"])
    print("=== Lishana Bot Status ===")
    print(f"Open PRs: {len(open_prs)} (cap: {MAX_OPEN_PRS})")
    for pr in open_prs:
        print(f"  - PR #{pr['number']}: {pr['title']} [{pr['headRefName']}]")
    print(f"Queued autonomy:auto + status:ready: {len(eligible)}")
    for i in eligible:
        print(f"  - #{i['number']}: {i['title']}")
    print(f"Auth alert active: {state.get('auth_alert_posted', False)}")
    print(f"Retries: {state.get('retries', {})}")
    print(f"Last runs: {json.dumps(state.get('last_run', {}), indent=2)}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Always-on Lishana PM & PR bot")
    parser.add_argument("--mode", choices=["worker", "digest", "status"], required=True)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--issue", type=int, help="Target a specific ready issue (worker mode)")
    parser.add_argument("--force", action="store_true", help="Post digest even if week exists")
    args = parser.parse_args()

    if args.mode == "status":
        run_status()
        return

    with file_lock():
        if args.mode == "worker":
            run_worker(args)
        elif args.mode == "digest":
            run_digest(args)


if __name__ == "__main__":
    main()
