# ADR-0002: Deterministic SHA-1 Document IDs

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Previously, Typesense auto-generated sequential numeric IDs (`0`, `1`, `2`, ...) on every import. Every dictionary refresh reshuffled IDs, breaking shareable `/word/[id]` links and future bookmarks/flashcards.

## Decision
Compute each document's `id` deterministically in `scripts/typesense-helper.py`:
```python
sha1(f"{word}|{pos}|{etymology_number}|{first_sense_id}").hexdigest()[:16]
```
Verified unique across 7,331 / 7,331 entries in the Oct 30, 2026 Kaikki dump.

On `/word/[id]`, fetch entries using `GET /documents/search?q=*&query_by=word&filter_by=id:=${id}` so lookups work for 100% of documents with the existing search-only API key (`documents:search`).

## Consequences
- Shareable `/word/[id]` URLs remain stable across Kaikki refreshes.
- No extra Typesense API key permissions (`documents:get`) are required in the browser.
