---
name: lishana-pm
description: >-
  Runbook for managing Lishana (`JosephTamras/lishana`) as an always-on Product
  Manager and autonomous PR worker using GitHub Issues, isolated git worktrees,
  and `scripts/lishana_bot.py`.
---

# Lishana PM & Bot Runbook

Follow `AGENTS.md`, `docs/CONTEXT.md`, `docs/GLOSSARY.md`, and `docs/adr/` first.

## Key Commands
- Check bot status and queued issues:
  ```bash
  python3 scripts/lishana_bot.py --mode status
  ```
- Preview the next autonomous issue pickup (no changes):
  ```bash
  python3 scripts/lishana_bot.py --mode worker --dry-run
  ```
- Preview the Weekly PM Digest:
  ```bash
  python3 scripts/lishana_bot.py --mode digest --dry-run
  ```

## Operating Model
- **Worker cadence:** every 4 hours (`0 */4 * * *`) — picks up at most 1 open issue labeled both `autonomy:auto` and `status:ready` (skipping `type:uat` digests), works in an isolated worktree under `../lishana-worktrees/issue-<N>` on branch `bot/issue-<N>`, opens a PR linked with `Closes #N`, and **never** auto-merges.
- **Weekly PM Digest:** Mondays at 09:00 (`0 9 * * 1`) — idempotent once per ISO week, labeled `type:uat` and `documentation` (intentionally without `status:ready`).
- **Owner escalation:** Tag `@JosephTamras` only for `status:blocked-on-you`, `status:needs-grill`, regressions, or critical/high advisories.
