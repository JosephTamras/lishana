# ADR-0004: Multi-Source Provenance, Deduplication, and Ingestion Guardrails

- **Status:** Proposed
- **Date:** 2027-01-02
- **Related:** [Spike S4](../spikes/S4-multisource-licensing.md) · [ADR-0001](0001-versioned-typesense-aliases.md) · [ADR-0002](0002-deterministic-ids.md) · [ADR-0003](0003-script-aware-search-routing.md) · [Issue #9](https://github.com/JosephTamras/lishana/issues/9)

> **Approval Note:** Per `AGENTS.md`, adding external dictionary sources and expanding languages/dialects are `autonomy:needs-approval` actions. No ingestion code or Typesense schema migration should begin until `@JosephTamras` reviews and changes this ADR's status to `Accepted`.

## Context
Lishana currently indexes a single source — the Kaikki.org Assyrian Neo-Aramaic (`aii`) JSONL dump (7,331 entries, 12,102 senses, CC BY-SA 4.0). To grow coverage responsibly without introducing copyright risk, OCR noise, license incompatibilities, broken `/word/[id]` URLs, or search regressions, [Spike S4](../spikes/S4-multisource-licensing.md) evaluated candidate non-Kaikki sources under two approved constraints:

1. **Strictly Eastern Suret (`aii`) first** — `cld` (Chaldean), `tru` (Turoyo), and `syc` (Classical Syriac) remain excluded from default search.
2. **Strict open / public-domain licensing only** — CC BY, CC BY-SA, CC0/Public Domain, MIT, or explicit written permission. No scraping restricted sites (`assyrianlanguages.org`, SEDRA web portal) and no mixing **CC BY-NC** with **CC BY-SA 4.0**.

Currently, Lishana's Typesense schema stores `senses` without provenance fields, and the UI (`app/components/HitComponent.tsx`, `app/word/[id]/page.tsx`) does not display license or source attribution.

## Decision Drivers
- **Legal compliance & license hygiene:** Every sense displayed in Lishana (or exported later) must carry verifiable source & license provenance so CC BY-SA 4.0 attribution and ShareAlike obligations are provably met and CC BY-NC data can never silently contaminate open data.
- **URL stability (ADR-0002):** Existing shareable `/word/[id]` links for all 7,331 Kaikki entries must remain unchanged when new sources merge into or sit alongside them.
- **Zero-downtime & backward compatibility (ADR-0001):** New provenance fields must be optional in Typesense so the deployed Vercel frontend keeps working seamlessly across alias swaps.
- **Search quality protection (ADR-0003):** OCR noise or archaic/literary glosses from historical dictionaries (Maclean 1901, Oraham 1943) must not degrade Top-1/Top-3 eval accuracy on `tests/search_eval.py`.
- **Clean dialect isolation:** Non-`aii` data (`cld`, `tru`, `syc`) must not leak into default `aii` search results.

## Proposed Decision

### 1. Scope Boundary (`aii` Only)
- Default ingestion and default Typesense search (`assyrian_dictionary` alias) remain **strictly `lang_code: "aii"` (Eastern Suret / Assyrian Neo-Aramaic)**.
- **Chaldean (`cld`), Turoyo (`tru`), and Classical Syriac (`syc`)** remain **excluded** from the default index and search router until a future accepted ADR explicitly expands multi-language/multi-dialect scope.
- Comparative notes inside public-domain Eastern dictionaries (e.g., Maclean 1901 references to Turoyo/Maʿlula/Jewish varieties) must be filtered out or stored only as non-indexed metadata — never promoted to default `aii` headwords.

### 2. Per-Sense & Record-Level Provenance Schema
Extend `AssyrianSchema` in `scripts/typesense-helper.py` with **optional, backward-compatible** fields (keeping existing `senses.glosses` structure intact for the deployed frontend and `ts/all-MiniLM-L12-v2` embeddings):

**Per-sense fields (inside each object in `senses[]`):**
- `source_id` (`string`): Stable canonical registry key (e.g., `"kaikki-aii"`, `"maclean-1901"`, `"oraham-1943"`).
- `source_license` (`string`): SPDX identifier or explicit status (e.g., `"CC-BY-SA-4.0"`, `"PDM-1.0"`, `"CC0-1.0"`, `"MIT"`). Reject `"CC-BY-NC-*"`, `"ALL-RIGHTS-RESERVED"`, or `"UNKNOWN"` at build time unless an explicit exception flag is backed by a separate non-merged index and written approval.
- `source_version` (`string`): Dump date, edition, or commit identifier (e.g., `"2026-10-30"`, `"1901-clarendon-1e"`, `"1943-consolidated-1e"`).
- `attribution_url` (`string`): Verifiable entry/source URL (e.g., Wiktionary page URL, Archive.org scan item URL + page anchor).
- `source_entry_ref` (`string`, optional): Source-specific locator (e.g., Kaikki `sense.id`, `"p.142b"` for Oraham, `"p.88a"` for Maclean).
- `confidence` (`string`, optional): `"curated"` | `"structured"` | `"ocr_verified"` | `"ocr_draft"` (draft OCR entries must **not** enter production aliases).

**Record-level summary & filter fields:**
- `lang_code` (`string`, facet, optional during transition, default `"aii"`): Always `"aii"` for records in `assyrian_dictionary`.
- `source_ids` (`string[]`, facet, optional): Deduplicated union of `source_id` values present across the record's senses/forms (e.g., `["kaikki-aii", "maclean-1901"]`).
- `source_licenses` (`string[]`, facet, optional): Deduplicated union of `source_license` values on the record.
- `primary_source_id` (`string`, facet, optional): Anchor source that defines the document's primary canonical display and deterministic ID.

### 3. Source Allowlist & License Gate
Maintain a declarative source registry file (e.g., `scripts/sources_registry.json`, checked into git) listing each approved `source_id`, `lang_code`, `spdx_license`, `sa_compatible` (`bool`), `attribution_text`, `attribution_url`, and `approved_by_adr`.
- Ingestion refuses any record whose `source_id` is absent from the registry, whose `lang_code != "aii"`, or whose license is **not** marked `sa_compatible: true` (preventing accidental CC BY-NC / restricted data mixing with CC BY-SA 4.0 Wiktionary content).

### 4. Deduplication Key Strategy (Preserving ADR-0002 IDs)
To combine multiple `aii` sources without breaking any existing `/word/[id]` URL:

1. **Preserve ADR-0002 IDs for Kaikki-anchored documents:**
   Whenever a merged document contains a Kaikki entry as its anchor (`primary_source_id == "kaikki-aii"`), its document `id` **must** remain the exact ADR-0002 formula:
   ```python
   sha1(f"{word}|{pos}|{etymology_number}|{first_sense_id}").hexdigest()[:16]
   ```
2. **Deterministic IDs for non-Kaikki net-new lemmas:**
   If a lemma from an approved secondary source (e.g., `maclean-1901`, `oraham-1943`) does not match an existing Kaikki entry, compute a deterministic 16-hex SHA-1 ID namespaced by source:
   ```python
   sha1(f"{source_id}|{lang_code}|{word_unvocalized}|{pos}|{source_entry_ref}").hexdigest()[:16]
   ```
3. **Deduplication / merge key (separate from `id`):**
   Compute a normalized matching key:
   ```text
   exact_key   = f"{lang_code}|{vocalized_nfc}|{pos_norm}"
   loose_key   = f"{lang_code}|{strip_syriac_diacritics(word)}|{pos_norm}"
   ```
   - **Auto-merge senses** only on `exact_key` match (vocalized Syriac + normalized POS), preserving Kaikki senses first (`senses[0]` order preserved so `primary_terms` ranking isn't perturbed by older/literary glosses).
   - **Loose-key matches** (unvocalized consonant match only, e.g., potential homographs or vowelization differences across 1901/1943/modern orthography) must **not** blindly merge: emit them to a review report (`merge_candidates.jsonl`) or keep them as separate linked documents until reviewed.
   - **Sense-level deduplication:** Within a merged entry, suppress duplicate glosses only when normalized gloss text is identical; otherwise retain the sense with its own `source_id` / `attribution_url` so distinct historical or dialectal nuances stay transparent.
   - **Collision guard:** Ingestion fails loudly if two distinct merged documents produce the same `id` (mirroring ADR-0002's 7,331/7,331 uniqueness check).

### 5. Attribution & UI Display Requirements
Before or alongside deploying any multi-source collection:
1. **Site footer / About link:** Always attribute **Wiktionary contributors** and **Kaikki.org (Wiktextract)** under **CC BY-SA 4.0** (with clickable license URL and note on Lishana's transliteration/search adaptations), plus list all active `source_id` entries from the registry.
2. **Word detail page (`/word/[id]`):** Display compact per-sense or grouped source badges (e.g., `Wiktionary · CC BY-SA 4.0`, `Maclean 1901 · Public Domain`) linking directly to `attribution_url`.
3. **Search cards (`HitComponent`):** Keep cards uncluttered; an optional subtle source badge is sufficient when a record comes solely from a non-Kaikki historical source (e.g., `Maclean 1901`), avoiding visual noise on Kaikki entries.
4. **External redistribution:** If Lishana ever exports its combined JSONL dataset publicly, distribute it under **CC BY-SA 4.0** with full per-sense provenance preserved (ShareAlike compliance).

### 6. Alias-Swap Safety (ADR-0001) & Eval Gate
All multi-source builds must strictly follow ADR-0001:
1. Index into a fresh timestamped collection (e.g., `assyrian_dictionary_YYYYMMDD_HHMMSS`). Never overwrite the live `assyrian_dictionary` alias target in place.
2. Enforce build invariants before eval:
   - `0` import errors
   - `0` duplicate document IDs
   - `100%` of documents match an allowlisted `source_id` with `lang_code == "aii"` and `sa_compatible == true`
   - `100%` of existing Kaikki document IDs are preserved if `primary_source_id == "kaikki-aii"`
3. Run `python3 tests/search_eval.py --collection <candidate_collection> --mode tuned` and compare against the live alias target. **Block alias swap on any Top-1 or Top-3 regression** (and check ranking stability on exact English/phonetic/Syriac queries — secondary historical glosses must not crowd out modern `primary_terms`).
4. Only after passing checks, atomically swap `assyrian_dictionary` to the candidate collection while keeping the prior collection intact for instant rollback.

### 7. Ranking Safeguard for Secondary Sources
When secondary historical sources are eventually ingested, keep Kaikki's modern senses ordered before historical senses during merge, or add an optional `source_tier` boost / tie-breaker so modern everyday `aii` meanings outrank archaic/1940s literary coinages in `primary_terms` and `sort_by`. Exact ranking weights will be tuned against `tests/search_eval.py` in the ingestion PR.

## Consequences

### Positive
- Zero license contamination risk; provable per-sense CC BY-SA 4.0 + Public Domain attribution.
- 100% backward compatibility with ADR-0001 (alias swaps), ADR-0002 (existing `/word/[id]` URLs), and ADR-0003 (script-aware routing).
- Clear guardrail keeping `cld`, `tru`, and `syc` isolated until intentionally scoped by a future ADR.
- Ready-to-implement blueprint for a small **Maclean (1901)** or verified **Oraham (1943)** pilot without modifying live production data.

### Negative / Trade-offs
- Slightly larger Typesense document payloads due to per-sense provenance strings (`source_id`, `source_license`, `source_version`, `attribution_url`).
- Conservative `exact_key`-only auto-merging means some orthographically divergent entries (1901/1943 vs. modern Wiktionary vowelization) will initially require review or appear as separate entries until reviewed.
- Excluding CC BY-NC sources (SEDRA) and unpermitted aggregators (`assyrianlanguages.org`) slows short-term headword count growth in exchange for legal clarity and long-term sustainability.

## Open Questions (Before Moving to `Accepted`)
1. Should `confidence: "ocr_verified"` require 100% human review, or is automated cross-check + stratified manual sampling (e.g., ≥98% accuracy on a 200-entry sample) acceptable for a historical PD pilot?
2. On `/word/[id]`, should non-Kaikki historical senses appear inline with Wiktionary senses (with small source pills) or inside a collapsible "Historical / Additional sources" section?
3. When a `maclean-1901` or `oraham-1943` lemma matches an existing Kaikki entry only via `loose_key` (unvocalized match), should it stay hidden in `merge_candidates.jsonl` or be indexed as a separate card tagged with its source?
