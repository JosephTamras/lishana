# ADR-0003: Script- and Length-Aware Search Routing

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
A single naive hybrid `query_by` mixing `senses.glosses`, `canonical_form`, `canonical_phonetic`, and `glosses_embedding` produced poor live results:
- Unvocalized Syriac (`ܟܠܒܐ`, `ܫܠܡܐ`) scored **0/10 (0%)** because indexed forms contained vowel diacritics.
- Exact English queries (`peace`, `dog`) were outranked by longer glosses and semantic neighbors.
- Multi-word descriptive queries (`"something to drink"`) were drowned out by literal stopword matches (`"something"`).

## Decision
Route queries in `app/lib/typesense.ts` based on script and length:
1. **Syriac script (`U+0700`–`U+074F`):** lexical search across vocalized and `*_unvocalized` headwords/forms with `sort_by: _text_match:desc,is_phrase:asc,senses_count:desc`.
2. **Short English/phonetic (1–2 words):** exact-first lexical search across `primary_terms`, `canonical_phonetic`, `all_terms`, `senses.glosses`, `forms.phonetic`, and `synonyms` with `prefix: false` on gloss fields and `num_typos: 0` on gloss fields (`1` on phonetic).
3. **Descriptive English (3+ words):** pure semantic vector search on `glosses_embedding` (`ts/all-MiniLM-L12-v2`).

Also configure InstantSearch's history router with `cleanUrlOnDispose: false, writeDelay: 0` to prevent delayed URL writes from cancelling Next.js App Router navigation to `/word/[id]`.

## Consequences
- Eval suite jumped from Top-1 `48.9%` → **`76.6%`**, Top-3 `63.8%` → **`89.4%`**, and unvocalized Syriac `0%` → **`100%`**.
- Future embedding model upgrades (Spike S5) or multi-language indexes can be plugged into the same router cleanly.
