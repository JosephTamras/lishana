# ADR-0001: Versioned Typesense Collections and Atomic Aliases

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Previously, `scripts/typesense-helper.py` always ran `ensure_collections(..., overwrite=True)` directly against the live `assyrian_dictionary` collection — even for the `test` action. Any failed import, bad upstream Kaikki dump, or accidental command could take down or wipe the live dictionary.

## Decision
1. Always index into a new timestamped collection (`assyrian_dictionary_YYYYMMDD_HHMMSS`).
2. Keep `assyrian_dictionary` as a **Typesense collection alias** pointing to the active verified collection.
3. Only swap the alias after `0` import errors and a non-regressing `tests/search_eval.py` run.
4. Keep `test` and `stats` strictly read-only.
5. Keep the scoped frontend search-only API key bound to the alias name `assyrian_dictionary`, so frontend deployments require zero config changes on data refreshes.

## Consequences
- Zero downtime during refreshes and instant rollback via `typesense-helper.py alias`.
- Slight extra RAM/disk while both old and new collections exist during a refresh; old collections are cleaned up only after verification (or explicit approval).
