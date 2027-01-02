# Spike S5: Evaluate Embedding Model Upgrade for 3+ Word Semantic Search

- **Issue:** [#10 — Spike S5: Evaluate embedding model upgrade for 3+ word semantic search](https://github.com/JosephTamras/lishana/issues/10)
- **Date:** 2027-01-02
- **Status:** Complete (Research & Benchmark Protocol — no app code, schema, or live Typesense changes)
- **Dataset audited:** Oct 30, 2026 Kaikki Assyrian Neo-Aramaic JSONL (`7,331` valid entries, read-only)
- **Repo baseline:** `origin/master` (`cc794c2`), Typesense `29.0` (15 GiB host), alias `assyrian_dictionary` → `assyrian_dictionary_20261231_v2`
- **Related ADRs:** [ADR-0001 (Versioned Aliases)](../adr/0001-versioned-typesense-aliases.md), [ADR-0002 (Deterministic IDs)](../adr/0002-deterministic-ids.md), [ADR-0003 (Script- & Length-Aware Search Routing)](../adr/0003-script-aware-search-routing.md)

---

## 1. Executive Summary & Key Findings

Before running a single model benchmark, auditing the current router, eval suite, and Kaikki JSONL uncovered **three root causes** that matter more than swapping the embedding model:

1. **Routing mismatch breaks 3 of the 5 "semantic" eval queries before vector search even runs.**
   - Both [`app/lib/typesense.ts`](../../app/lib/typesense.ts#L143) (`query.split(/\s+/).length >= 3`) and [`tests/search_eval.py`](../../tests/search_eval.py#L128) (`len(query.split()) >= 3`) send **only 3+ word queries** to `glosses_embedding`.
   - Three of the five `"semantic"` queries in `tests/search_eval.py` (`"morning greeting"`, `"female parent"`, `"written pages"`) are **2-word queries**. They **never invoke `glosses_embedding`** — they hit the strict exact-first lexical path (`prefix: false`, `num_typos: 0` on glosses), where **0 of 7,331** entries contain both words.
   - Only `"something to drink"` and `"place to live"` (2/5 = **40.0%**) actually trigger semantic vector search today. **Swapping the embedding model alone cannot fix `"morning greeting"`, `"female parent"`, or `"written pages"`.**
2. **Do NOT embed `categories` or `synonyms` into `glosses_embedding`.**
   - **`synonyms` is 100.0% Syriac script (`4,597 / 4,597` tokens, `0` English).** Adding it to an English-only model injects pure `[UNK]` noise.
   - **`categories` is both noisy and corrupted by Wiktionary page-level homograph leakage.** `6,709 / 7,331` entries (91.5%) carry maintenance strings (`Assyrian Neo-Aramaic entries with incorrect language header`: `6,251`; `Pages with entries`: `5,997`; `Pages with 1 entry`: `4,877`), and **`109` multi-entry homograph groups (`260` entries)** share non-maintenance categories across unrelated words (e.g., `ܝܵܡܵܐ` *"sea"* and `ܝܵܡܹܐ` *"to swear"* both inherit `'Family'` from `ܝܸܡܵܐ` *"mother"*; `ܚܲܡܪܵܐ` *"wine"* inherits `'Animals'`, `'Equids'`, `'Occupations'` from `ܚܡܵܪܵܐ` *"donkey"*).
   - **`topics` covers only `903 / 7,331` entries (12.3%)** and still contains secondary-sense noise (e.g., `ܒܲܝܬܵܐ` *"house"* includes `'astronomy'`, `'journalism'`, `'music'`, `'poetry'`, `'publishing'`, `'writing'`).
   - Instead, **clean the embedded text itself** (strip `alternative form of ...` / Syriac-script cross-references inside `senses.glosses`, affecting `654` entries / 8.9%, and consider sense-level text rather than concatenating unrelated polysemous senses like `ܐܸܡܵܐ` *"mother"* + *"millstone"* + *"colostrum"* + *"boulder"* + *"malignant tumor"*).
3. **Current eval sample (`n=5`) is too small and contains stale expectations to gate a model switch.**
   - Even if a model nailed `"morning greeting"` by returning `ܨܲܦܪܘܼܟ݂ ܒܪܝܼܟ݂ܵܐ` (*"good morning"*) at Rank 1, `tests/search_eval.py` would mark it a **miss** because the expected list is `["ܨܦܪܐ", "ܫܠܡܐ"]` (omitting all 5 actual `"good morning"` interjections in Kaikki).
   - Matching by unvocalized `canonical_form` rather than deterministic SHA-1 ID ([ADR-0002](../adr/0002-deterministic-ids.md)) creates false-positive collisions (e.g., `ܚܡܪܐ` accepts both *"wine"* and *"donkey"*; `ܝܡܐ` accepts *"mother"*, *"sea"*, and *"to swear"*; `ܕܪܐ` accepts *"generation"*, *"to put"*, and *"plural of ܕܵܪܬܵܐ"*).

### Bottom-Line Recommendation

| Decision | Recommendation | Autonomy Tier |
| --- | --- | --- |
| **1. Fix eval suite first** | Expand `semantic` suite from `n=5` to **`n=20` verified 3+ word queries** keyed by SHA-1 `id` (Section 6) before evaluating any model switch. | `autonomy:auto` |
| **2. Do NOT add `categories`/`synonyms` to `embed.from`** | Keep `embed.from` free of raw `categories` and Syriac-only `synonyms`. Test a **cleaned gloss-only representation** (`glosses_clean`, stripping Syriac/form-of boilerplate) and optionally a separate **hybrid 2-word fallback** rather than polluting embeddings. | `autonomy:auto` (eval) / `needs-approval` (schema change) |
| **3. Top local model candidates to A/B test** | Benchmark **`ts/snowflake-arctic-embed-m`** (768-dim, retrieval leader), **`ts/gte-small`** (384-dim, lightweight upgrade), and **`ts/e5-small-v2`** (384-dim, asymmetric `query:`/`passage:` prefixes) against baseline **`ts/all-MiniLM-L12-v2`** in isolated timestamped collections. Verify `ts/bge-base-en-v1.5` / `ts/e5-base-v2` / `ts/gte-base` catalog availability first (Section 4). Keep `openai/text-embedding-3-small` (~\$0.002/re-index) as an optional upper-bound quality reference. | `autonomy:auto` (isolated benchmark) → **`autonomy:needs-approval`** (production schema/model swap) |
| **4. Fix 2-word descriptive query routing** | Separately evaluate a **2-word lexical-with-vector-fallback** rule (only fall back to `glosses_embedding` when lexical `found === 0`, keeping exact 1–2 word lookups untouched at 100% precision) so queries like `"female parent"` and `"written pages"` actually reach semantic search. | `autonomy:auto` (if non-regressing on exact English suite + ADR-0003 note) |

---

## 2. Current State Audit

### 2.1 Embedding Schema (`scripts/typesense-helper.py`)

Lines [232–239](../../scripts/typesense-helper.py#L232-L239) define a single auto-embedded field:

```python
{
    "name": "glosses_embedding",
    "type": "float[]",
    "embed": {
        "from": ["senses.glosses"],
        "model_config": {"model_name": "ts/all-MiniLM-L12-v2"},
    },
}
```

Corpus payload characteristics (measured across all `7,331` transformed Kaikki documents):

| Metric | Value | Implications |
| --- | --- | --- |
| Total transformed docs | `7,331` | Small enough that **vector RAM is negligible** (<60 MiB even at 1536 dims) |
| Total `senses.glosses` entries | `12,154` | `1`-word: `1,984` (16.3%); `2`-word: `2,174` (17.9%); median gloss `4` words (mean `4.96`, p90 `10`, p99 `21`) |
| Concatenated per-doc payload | `385,298` chars (~`96.3k` tokens) | Median `40` chars (`6` words), p90 `106` chars (`17` words), p99 `241` chars (`40` words), max `761` chars (`132` words) |
| Multi-sense entries (`senses_count >= 2`) | `2,818` (**38.4%**) | Concatenating all senses dilutes primary meaning on polysemous words (e.g., `ܐܸܡܵܐ`, `ܒܲܝܬܵܐ`) |
| Entries w/ Syriac script inside `senses.glosses` | `654` (**8.9%**) | Mostly `alternative form of ...`, `verbal noun of ...`, `female equivalent of ...` cross-references |
| Entries w/ ALL form-of/alt-of glosses | `436` (**5.9%**) | Low semantic value; compete with true lexical definitions (`496` / 6.8% have `>=1` such gloss) |
| Raw `senses.glosses` field refs across repo | `app/lib/typesense.ts`, `scripts/typesense-helper.py`, `tests/search_eval.py`, `tests/filters.spec.ts` | Note `tests/filters.spec.ts:334` asserts `query_by.includes('glosses_embedding')` for 3+ word queries |

### 2.2 Query Routing (`app/lib/typesense.ts` & `tests/search_eval.py`)

Both production ([`app/lib/typesense.ts`](../../app/lib/typesense.ts#L137-L147)) and evaluation ([`tests/search_eval.py`](../../tests/search_eval.py#L116-L146)) implement [ADR-0003](../adr/0003-script-aware-search-routing.md) identically:

1. **Syriac script (`U+0700`–`U+074F`):** lexical search on vocalized + `*_unvocalized` headwords/forms.
2. **Non-Syriac, `>= 3` whitespace-delimited words:** pure vector search (`query_by: "glosses_embedding"`). No lexical fallback, no `vector_query` distance threshold, no `sort_by`.
3. **Non-Syriac, `1–2` words:** strict exact-first lexical search on `primary_terms,canonical_phonetic,all_terms,senses.glosses,forms.phonetic,synonyms` with `prefix: "false,true,false,false,true,false"` and `num_typos: "0,1,0,0,1,0"`.

> **Impact on baseline:** Reported baseline in [`docs/CONTEXT.md`](../CONTEXT.md#L25-L33) is **Semantic (3+ words) Top-3: `2/5 (40.0%)`** (up from `0/5 (0.0%)` legacy). Note: live Typesense was **not** queried during this spike per guardrails, so the exact 3 individual misses from the last live run should be printed verbatim in Step 0 of the benchmark protocol (Section 7). However, static inspection of the router and Kaikki JSONL already exposes fatal defects across the 5 queries below.

### 2.3 Structural Audit of All 5 Current Semantic Eval Queries

| # | Query | Words | Path Executed | Target Docs in Kaikki (SHA-1 IDs & exact `senses.glosses`) | Exact Token Matches (All 7,331) | Root Cause / Defect Found |
| ---: | --- | ---: | --- | --- | --- | --- |
| 1 | `"something to drink"` | **3** | `glosses_embedding` | `ܡܲܫܬܝܵܐ` (`0039e9cd96e26a7a`, noun): `["drink, beverage"]`<br>`ܫܬܵܝܬܵܐ` (`37fbcaebb829fb90`, noun): `["instance of drinking; a drink", "manner of drinking", "drink, beverage", "social gathering"]`<br>`ܫܵܬܹܐ` (`9a1d102977fb86b2`, verb): `["to drink", "to drink alcohol", "to smoke ...", "to take a drug ..."]`<br>`ܡܲܝ̈ܵܐ` (`f3d3eabde68db470`, noun): `["water, waters"]`<br>`ܚܲܡܪܵܐ` (`a95165cbf6412eb7`, noun): `["wine (an alcoholic beverage ...)"]` | `something`: 66<br>`to`: 1,941<br>`drink`: 17<br>**ALL 3: `0`** | **Works on vector path**, though expected form `ܚܡܪܐ` also collides with `ܚܡܵܪܵܐ` (*"donkey"*) and `ܫܬܝܬܐ` also collides with `ܫܲܬܵܝܬܵܐ` (*"drinker"*). `ܫܵܬܹܐ` is diluted by smoking/drug senses. |
| 2 | `"place to live"` | **3** | `glosses_embedding` | `ܒܲܝܬܵܐ` (`609794aefb645f62`, noun): `["house, home", "household", "house, mansion, station", "stanza, verse", "room, chamber, cell, place, location, area", ...]` (8 senses!)<br>`ܡܲܥܡܪܵܐ` (`9faf0f9ea5babb8c`, noun): `["abode, dwelling", "sojourning", "habitat"]`<br>`ܡܕ݂ܝܼܢ݇ܬܵܐ` (`2441cbe2f6421347`, noun): `["city (large settlement ...)"]` | `place`: 63<br>`to`: 1,941<br>`live`: 14<br>**ALL 3: `0`** | **Works on vector path**, though `ܒܲܝܬܵܐ` is diluted across 8 senses (incl. *"stanza, verse"* and *"nation/tribe"*), and expected form `ܕܪܐ` maps to `ܕܵܪܵܐ` (*"generation, age"*), `ܕܵܪܹܐ` (*"to put, place"*), and `plural of ܕܵܪܬܵܐ` — **none** mean *"place to live"*. |
| 3 | `"morning greeting"` | **2** | **Lexical (NOT vector!)** | `ܨܲܦܪܵܐ` (`554eff09397fa29e`, noun): `["morning (early part of the day ...)", "morning prayer", "onset, early stage"]`<br>`ܫܠܵܡܵܐ` (`8ad5d221a26e535e`, noun): `["peace, harmony", "well-being", "greeting, salutation, salute", ...]`<br>*Missing from expected:* **5 actual `"good morning"` intj entries**, e.g. `ܨܲܦܪܘܼܟ݂ ܒܪܝܼܟ݂ܵܐ` (`108a03d137bc0afe`), `ܩܲܕܵܡܬܘܼܟ݂ ܒܪܝܼܟ݂ܬܵܐ` (`60c0e80ed0d0c675`), `ܨܲܦܪܵܐ ܒܪܝܼܟ݂ܵܐ` (`93fb6898036db1d0`) | `morning`: 11<br>`greeting`: 16<br>**ALL 2: `0`** | **Triple defect:** (a) Only **2 words** → never touches `glosses_embedding`! (b) `0` docs contain both `"morning"` and `"greeting"`. (c) Expected list omits all **5** real `"good morning"` phrases in Kaikki. |
| 4 | `"female parent"` | **2** | **Lexical (NOT vector!)** | `ܐܸܡܵܐ` (`ade1dab45f953508`, noun): `["mother", "lower millstone ...", "colostrum ...", "boulder ...", "malignant tumor"]` (5 senses!)<br>`ܝܸܡܵܐ` (`c5e41dc6f3adf27c`, noun): `["alternative form of ܐܸܡܵܐ (immā)", "mother; mom, mum, ma"]` | `female`: 124<br>`parent`: 4<br>**ALL 2: `0`** | **Triple defect:** (a) Only **2 words** → never touches `glosses_embedding`! (b) On lexical path, `"parent"` matches `ܐܲܒ݂ܵܐ` (*"father (male parent)"*) and `ܝܵܠܘܿܕ݂ܵܐ` (*"parent, father"*) — **the opposite gender** — while `ܐܸܡܵܐ`/`ܝܸܡܵܐ` lack both `"female"` and `"parent"`. (c) `ܝܸܡܵܐ`'s `senses[0]` is Syriac cross-ref text (`primary_terms = ['alternative form of ܐܸܡܵܐ']`), and `ܐܸܡܵܐ` is diluted by 4 unrelated technical senses. |
| 5 | `"written pages"` | **2** | **Lexical (NOT vector!)** | `ܟܬ݂ܵܒ݂ܵܐ` (`608a253f5393963f`, noun): `["verbal noun of ܟܵܬ݂ܹܒ݂ (kāṯēḇ, “to write”); writing (abstract concept)", "book, writing"]`<br>*Also relevant, omitted from expected:* `ܣܸܦܪܵܐ` (`86c0f99366f2d009`, noun: *"document, scroll | written book"*), `ܦܬ݂ܵܚܵܐ` (`7f899af30cbe17e5`, noun: *"open book; the two pages ..."*) | `written`: 15<br>`pages`: 2<br>**ALL 2: `0`** | **Triple defect:** (a) Only **2 words** → never touches `glosses_embedding`! (b) `ܟܬ݂ܵܒ݂ܵܐ` contains **neither** `"written"` nor `"pages"`, and its `senses[0]` is polluted with Syriac + transliteration boilerplate. (c) `ܣܸܦܪܵܐ` (*"written book"*) is omitted from expected answers. |

---

## 3. Feature Augmentation Analysis: Should We Embed More Fields?

The issue asks whether embedding `senses.glosses + categories + synonyms` would improve natural-language queries. Auditing all `7,331` transformed Kaikki documents gives a clear **NO** for raw `categories` and `synonyms`:

| Candidate Field | Coverage (`n=7,331`) | Verdict | Evidence from Oct 2026 Kaikki Audit |
| --- | ---: | --- | --- |
| **`senses.glosses`** (current) | `7,331` (100.0%) | **Keep — clean first** | Best semantic signal, but `654` entries (8.9%) embed Syriac script / `alternative form of` / `verbal noun of` boilerplate, and `2,818` multi-sense entries (38.4%) concatenate unrelated senses into one vector. |
| **`senses.glosses` (cleaned)** | `7,331` (100.0%) | **Test in A/B** | Strip Syriac characters, scholarly cross-ref prefixes (`alternative form of`, `verbal noun of`, `female equivalent of`), and optionally test `senses[0]` vs all senses or one vector per sense (sub-doc indexing). |
| **`primary_terms` / `all_terms`** | `7,331` (100.0%) | **Redundant / risky** | Strictly derived by stripping parentheticals from `senses.glosses` ([`typesense-helper.py:158-170`](../../scripts/typesense-helper.py#L158-L170)). Drops useful definitional clauses like `"(an alcoholic beverage made by fermenting grape juice)"` and `"(large medical facility)"`! And for `ܝܸܡܵܐ`, `primary_terms` is `['alternative form of ܐܸܡܵܐ']` (worse than full glosses). |
| **`topics`** | `903` (**12.3%**) | **Low ROI / optional test** | Only `160` clean labels (Spike S6), covering 1 in 8 entries. Helps domain-level terms (`anatomy`, `medicine`, `linguistics`), does **nothing** for core words like `ܐܸܡܵܐ` (*mother*), `ܡܲܫܬܝܵܐ` (*beverage*), `ܨܲܦܪܵܐ` (*morning*), `ܟܬ݂ܵܒ݂ܵܐ` (*book*) — all four have `topics: None`. Also inherits minor secondary-sense breadth (`ܒܲܝܬܵܐ` gets `'astronomy'`, `'journalism'`, `'music'`, `'poetry'`, `'publishing'`, `'writing'`). |
| **`synonyms`** | `2,172` (29.6%) | **Do NOT embed** | **`4,597 / 4,597` tokens (100.0%) are Syriac script (`0` English).** Tokenizers for English-only models (`MiniLM`, `e5-small-v2`, `gte-*`, `snowflake-arctic-embed-m`) discard/UNK Syriac tokens, adding zero signal. Even multilingual models don't reliably cover Eastern Neo-Aramaic (`aii`). |
| **`categories` (raw)** | `6,853` (93.5%) | **Strictly DO NOT embed** | **Double corruption:** (1) **`6,709` entries (91.5%)** carry Wiktionary maintenance categories (matching Spike S6's `6,251` `"incorrect language header"`, `5,997` `"Pages with entries"`, `4,877` `"Pages with 1 entry"`). (2) **`1,446 / 2,423`** unique category strings are maintenance/grammar tags; even after regex stripping, strings like `English links with redundant wikilinks` (`66`) remain. (3) **Page-level homograph leakage:** across `1,037` multi-entry Wiktionary pages (`2,355` entries), **`109` groups (`260` entries)** share non-maintenance categories across unrelated homographs! Concrete examples verified in Kaikki:<br>• `ܝܵܡܵܐ` (*"sea"*) and `ܝܵܡܹܐ` (*"to swear"*) inherit **`'Family'`** from `ܝܸܡܵܐ` (*"mother"*).<br>• `ܚܲܡܪܵܐ` (*"wine"*) inherits **`'Animals'`, `'Equids'`, `'Occupations'`** from `ܚܡܵܪܵܐ` (*"donkey"*).<br>• `ܨܲܦܪܵܐ` (*"morning"*) inherits **`'Birds'`, `'Occupations'`** from `ܨܸܦܪܵܐ` (*"sparrow"*).<br>• `ܟܬ݂ܵܒ݂ܵܐ` (*"book, writing"*) inherits **`'Body art'`, `'People'`, `'Occupations'`** from `ܟܲܬܵܒ݂ܵܐ` (*"writer, author"*). |
| **`etymology_text`** | `6,642` (90.6%) | **Do NOT embed** | Contains comparative Semitic glosses and cognates (Arabic, Hebrew, Akkadian, Classical Syriac) that confuse semantic matching for target suret meanings (e.g., `ܨܲܦܪܵܐ` *"morning"* mentions `“yellow”` from Arabic `ʔaṣfar`). |

---

## 4. Embedding Model Comparison (Typesense `29.0`, 7,331 Docs on 15 GiB Host)

### 4.1 Vector Index RAM Math (Surprise: Vectors Are Tiny!)

For **`n = 7,331`** documents using `float32` (`4` bytes/dim), vector storage is minimal on a 15 GiB host. **The real memory cost of local `ts/*` models is the ONNX model weights + inference runtime in RAM (~50–500+ MiB), not the HNSW index.**

| Vector Dimensions | Raw `float32` Matrix | Est. Index w/ HNSW (`~1.35× + 128 B/node`) | Share of 15 GiB Host RAM |
| ---: | ---: | ---: | ---: |
| `384` | `10.7 MiB` | `~15.4 MiB` | `0.1%` |
| `512` | `14.3 MiB` | `~20.2 MiB` | `0.1%` |
| `768` | `21.5 MiB` | `~29.9 MiB` | `0.2%` |
| `1024` | `28.6 MiB` | `~39.6 MiB` | `0.3%` |
| `1536` | `43.0 MiB` | `~58.9 MiB` | `0.4%` |

*(During an alias-swap refresh per [ADR-0001](../adr/0001-versioned-typesense-aliases.md), both old and new collections coexist briefly, doubling only the vector matrix above — still `<120 MiB` worst case.)*

### 4.2 Candidate Model Matrix

> **Catalog verification note:** Built-in `ts/*` models are served via `https://models.typesense.org/public/<model>/` (migrated from Hugging Face `typesense/models`). Several models below are documented directly in Typesense docs; models marked **Verify catalog ID** had conflicting reports in public docs/discussions and **must** be checked via HTTP 200 on `models.typesense.org/public/` (or custom ONNX / OpenAI-compatible hosting) in Step 1 of the benchmark protocol before indexing.

| Model Name | Built-in `ts/` Status | Dims | Params | Est. ONNX Weight Size (RAM) | Asymmetric Prefixes | MTEB Retrieval / STS *(approx.)* | Short-Gloss Definitional Fit | Indexing / Query Latency (CPU, 7,331 short docs) |
| --- | --- | ---: | ---: | --- | --- | --- | --- | --- |
| **`ts/all-MiniLM-L12-v2`** *(current baseline)* | **Confirmed built-in** | `384` | `33.4M` | `~130 MiB` FP32 *(smaller if quantized)* | None (symmetric) | Retr `~42.7–43.7` / STS `~79.8` | Weak on asymmetric queries (`"place to live"` → `"abode, dwelling"`) because it was tuned mainly on symmetric sentence pairs | Very fast (baseline; `<2–5 min` full index, single-digit ms embed/query) |
| **`ts/e5-small-v2`** | **Confirmed built-in** *(also `ts/e5-small`)* | `384` | `33.4M` | `~130 MiB` FP32 / `~45–50 MiB` INT8/FP16 | **`passage: ` / `query: `** *(Typesense auto-handles `ts/e5-*`; configurable via `indexing_prefix` / `query_prefix`)* | Retr `~49.0` / STS `~80.4` | **Strong upgrade at same 384-dim cost** — explicitly trained for asymmetric query→passage retrieval | Very fast (comparable to MiniLM-L12) |
| **`ts/gte-small`** | **Confirmed built-in** | `384` | `~34M` | `~130 MiB` FP32 | None | Retr competitive w/ `e5-small-v2` (beats MiniLM) | Strong lightweight drop-in (no prefix tuning needed) | Very fast (comparable to MiniLM-L12) |
| **`ts/snowflake-arctic-embed-m`** | **Confirmed built-in** | `768` | `~110M` | `~440 MiB` FP32 / `~130 MiB` quant | Query retrieval prefix recommended *(verify `config.json`)* | **Retr `~54.9`** *(strongest BERT-base retrieval score in group)* | **Top local pick** — hard-negative-mined specifically for query-to-short-passage retrieval | Moderate (~2–3× slower than 33M models; still fast for 7,331 × 6-word docs, low tens of ms/query) |
| **`ts/nomic-embed-text-v1.5`** | **Confirmed built-in** | `768` | `~137M` | `~550 MiB` FP32 *(smaller if quant)* | **`search_document: ` / `search_query: `** *(verify auto-prefix in `config.json`)* | Strong MTEB retrieval & Matryoshka | Good, but long-context (8k) architecture adds overhead unused by 6-word glosses | Moderate–Slow on CPU |
| **`ts/multilingual-e5-small`** | **Confirmed built-in** | `384` | `118M` | `~470 MiB` FP32 | **`passage: ` / `query: `** | Lower English retrieval than EN-only `e5-small-v2` | **Unnecessary** while glosses are English-only (adds 3.5× params for 100+ languages; Syriac `aii` still poorly covered) | Slower than `e5-small-v2` |
| **`ts/multilingual-e5-base`** | **Confirmed built-in** | `768` | `278M` | `~1.1 GiB` FP32 | **`passage: ` / `query: `** | Strong multilingual; trails EN-only base on English | Only consider if Lishana expands to Arabic/Kurdish/Turkish/Syriac glosses (`autonomy:needs-approval`) | Slow on CPU |
| **`ts/gte-large` / `ts/e5-large-v2`** | **Confirmed built-in** | `1024` | `~335M` | `~1.3 GiB` FP32 | `gte`: none; `e5`: **`passage: ` / `query: `** | High retrieval (GTE-large top tier of BERT-large) | High quality ceiling locally, but ~10× MiniLM RAM & noticeably higher CPU query latency | Slow on CPU (measure before adopting) |
| **`ts/bge-small-en-v1.5`** / **`ts/bge-base-en-v1.5`** | **Verify catalog ID** *(not confirmed under `ts/`)* | `384` / `768` | `33M` / `109M` | `~130 MiB` / `~430 MiB` FP32 | Optional query instruction (*"Represent this sentence for searching relevant passages: "*) | `bge-base`: Retr `~53.25` / **STS `~82.40`** | **Excellent if available** (or self-hosted as custom ONNX / OpenAI-compatible server); strong on both paraphrase STS and retrieval | Fast / Moderate |
| **`ts/e5-base-v2`** / **`ts/gte-base`** | **Verify catalog ID** *(docs confirm `small` & `large`)* | `768` | `~109M` | `~430 MiB` FP32 | `e5`: **`passage: ` / `query: `**; `gte`: none | `e5-base`: Retr `~50.29` / STS `~81.05` | Good middle ground if present in catalog, though `snowflake-arctic-embed-m` beats `e5-base-v2` on retrieval | Moderate |
| **`openai/text-embedding-3-small`** *(external API)* | **Supported via `openai/`** | `1536` *(truncatable via `num_dim`)* | API | **0 MiB** local model RAM (`59 MiB` HNSW @ 1536) | None | Strong general semantic & paraphrase quality | **Best zero-effort upper bound:** 96.3k tokens × \$0.02/1M = **~\$0.002 per full re-index**. Trade-off: external API key + outbound query latency + third-party dependency | Fast batch (network-bound); tens of ms HTTP per live query |

### 4.3 Asymmetric Prefix Requirement (`indexing_prefix` / `query_prefix`)

In Typesense `29.0`, asymmetric retrieval models **must** distinguish indexed glosses from natural-language user queries:
- For `ts/e5-*` models, Typesense automatically applies `passage: ` at index time and `query: ` at search time (and exposes explicit `indexing_prefix` / `query_prefix` keys inside `model_config` when overriding or configuring custom models).
- For **`ts/nomic-embed-text-v1.5`** and **`ts/snowflake-arctic-embed-m`**, always inspect the downloaded `config.json` in Typesense's model cache (`indexing_prefix` / `query_prefix`) during Step 1 — omitting a required prefix noticeably degrades retrieval accuracy.

---

## 5. Recommended Search Strategy Beyond Just Model Swap

1. **Test 2-word descriptive fallback (fixes the actual 3/5 bug):**
   - Keep **1–2 word queries** exact-first on the fast lexical path (`prefix: false, num_typos: 0` on glosses) so `"dog"`, `"peace"`, `"house"`, `"mother"` stay at Top-1.
   - **Only when a 2-word non-Syriac query returns `found === 0` lexically** (like `"female parent"`, `"written pages"`, `"morning greeting"`), automatically issue a fallback query to `glosses_embedding`!
   - Zero latency penalty on normal 1–2 word dictionary lookups; zero regression risk on the 20-query `en_exact` suite.
2. **Test cleaned gloss embedding text (fixes polysemy & cross-ref noise):**
   - Strip Syriac script and `alternative form of ...` / `verbal noun of ...` / `female equivalent of ...` boilerplate from the text fed to `embed.from` via an optional derived field (e.g., `glosses_for_embed: string[]`) — **non-breaking** while keeping `senses.glosses` intact for display and the deployed frontend.
   - Optionally compare **per-document concatenated `glosses_for_embed`** vs **first-2-senses priority** (prevents `ܐܸܡܵܐ` *"mother"* from being diluted by *"millstone / colostrum / boulder / tumor"*).
3. **Evaluate query latency + cold-start RAM budget:**
   - Target on the 15 GiB host: **`<1 GiB` extra resident RAM** and **`p95 < 150 ms`** for 3+ word semantic queries (local CPU ONNX). This naturally favors **`384`–`768`-dim** models (`ts/e5-small-v2`, `ts/gte-small`, `ts/snowflake-arctic-embed-m`) over `1024`-dim large models unless benchmarks show a dramatic jump.

---

## 6. Proposed Expanded Semantic Eval Benchmark (`n=20`, Verified Kaikki IDs)

`n=5` (with only `2` queries actually hitting vector search!) has a **±20 percentage-point** step size per query — far too noisy to gate a model upgrade. Below are **20 concrete 3+ word natural-language queries**, all verified directly against the Oct 30, 2026 Kaikki JSONL with **0 missing IDs** and keyed by deterministic SHA-1 ID ([ADR-0002](../adr/0002-deterministic-ids.md)) to eliminate homograph false positives.

| # | Category | Query (all `>=3` words) | Verified Acceptable Target(s) — `canonical_form` (`id`, `pos`: primary gloss) |
| ---: | --- | --- | --- |
| 1 | `paraphrase_noun` | `"something to drink"` | `ܡܲܫܬܝܵܐ` (`0039e9cd96e26a7a`, noun: *drink, beverage*); `ܫܬܵܝܬܵܐ` (`37fbcaebb829fb90`, noun: *instance of drinking; a drink*); `ܫܵܬܹܐ` (`9a1d102977fb86b2`, verb: *to drink*); `ܫܬܵܝܵܐ` (`f8f567abb2308477`, noun: *drinking*) |
| 2 | `paraphrase_noun` | `"place to live"` | `ܒܲܝܬܵܐ` (`609794aefb645f62`, noun: *house, home*); `ܡܲܥܡܪܵܐ` (`9faf0f9ea5babb8c`, noun: *abode, dwelling*); `ܕܲܝܪܵܐ` (`041b8c6eeea0d27f`, noun: *monastery, convent; dwelling*) |
| 3 | `greeting_phrase` | `"morning greeting phrase"` | `ܨܲܦܪܘܼܟ݂ ܒܪܝܼܟ݂ܵܐ` (`108a03d137bc0afe`, intj: *good morning*); `ܩܲܕܵܡܬܘܼܟ݂ ܒܪܝܼܟ݂ܬܵܐ` (`60c0e80ed0d0c675`, intj: *good morning*); `ܨܲܦܪܵܐ ܒܪܝܼܟ݂ܵܐ` (`93fb6898036db1d0`, intj: *good morning*); `ܨܲܦܪܘܼܟ݂ ܛܵܒ݂ܵܐ` (`808a7383e670557a`, intj: *good morning*) |
| 4 | `paraphrase_noun` | `"female parent family"` | `ܐܸܡܵܐ` (`ade1dab45f953508`, noun: *mother*); `ܝܸܡܵܐ` (`c5e41dc6f3adf27c`, noun: *mother*) |
| 5 | `paraphrase_noun` | `"written pages bound"` | `ܟܬ݂ܵܒ݂ܵܐ` (`608a253f5393963f`, noun: *book, writing*); also accept `ܣܸܦܪܵܐ` (`86c0f99366f2d009`, noun: *document, scroll; written book*) |
| 6 | `paraphrase_noun` | `"person who heals sick"` | `ܐܵܣܝܵܐ` (`a6bdd5dfcba87f7c`, noun: *medical doctor, physician, healer*); `ܐܵܣܝܼܬܵܐ` (`8ea27b6c3318bfb1`, noun: *female doctor/healer*); `ܕܘܿܟ݂ܬܘܿܪ` (`b50750994b4880d9`, noun: *doctor, physician*); `ܡܐܲܣܝܵܢܵܐ` (`2ed817d360022771`, noun: *healer, curer*) |
| 7 | `paraphrase_noun` | `"person who teaches students"` | `ܡܲܠܦܵܢܵܐ` (`d48dc307653501a2`, noun: *teacher, instructor, educator*); `ܡܲܠܦܵܢܝܼܬ݂ܵܐ` (`b38f2afc176d5906`, noun: *female teacher*); `ܪܲܒܝܼ` (`42e1a1264d435b93`, noun: *professor, teacher*) |
| 8 | `paraphrase_noun` | `"room for cooking food"` | `ܒܹܝܬ݂ ܒܘܼܫܵܠܵܐ` (`342578d83dc4d637`, noun: *kitchen*); `ܡܲܛܒܚܵܐ` (`0772dd5656e848f6`, noun: *kitchen*) |
| 9 | `paraphrase_noun` | `"building for sick people"` | `ܒܹܝܬ݂ ܟܪ̈ܝܼܗܹܐ` (`57fd6c8608897197`, noun: *hospital*) |
| 10 | `paraphrase_noun` | `"place where kids learn"` | `ܡܲܕ݂ܪܲܫܬܵܐ` (`4163b6c2c4776f67`, noun: *school*); `ܒܹܝܬ݂ ܝܘܼܠܦܵܢܵܐ` (`caaf1e6f919b4ee8`, noun: *academy, school*); `ܐܸܣܟܘܿܠܹܐ` (`60d113790cb02ad5`, noun: *lecture hall, school*) |
| 11 | `paraphrase_noun` | `"first meal of day"` | `ܥܪܵܝܬܵܐ` (`108e488f078a5d72`, noun: *breakfast*) |
| 12 | `paraphrase_noun` | `"water falling from clouds"` | `ܡܸܛܪܵܐ` (`63398fa493d1e59e`, noun: *rain*) |
| 13 | `paraphrase_noun` | `"tool used for writing"` | `ܩܲܢܝܵܐ` (`0ad55677921cc18b`, noun: *pen, reed pen*); `ܩܲܢܝܵܐ ܕܐܲܒ݂ܵܪܵܐ` (`c3c2e23e2ca3b15b`, noun: *pencil*); `ܩܢܹܐ ܠܲܡܛܵܐ` (`8c6bbc7e06ef3656`, noun: *marker pen*) |
| 14 | `paraphrase_noun` | `"cold season with snow"` | `ܣܸܬܘܵܐ` (`e9a8959415540943`, noun: *winter*) |
| 15 | `paraphrase_noun` | `"clothes you wear"` | `ܠܒ݂ܘܼܫܵܐ` (`ee5569f3f052094a`, noun: *garment, clothes*); `ܟܘܿܬܝܼܢܵܐ` (`7f10c2ffee42bdea`, noun: *tunic, shirt, coat*) |
| 16 | `paraphrase_verb` | `"move through water"` | `ܣܵܚܹܐ` (`bb79b27a90010d9b`, verb: *to swim*) |
| 17 | `paraphrase_verb` | `"prepare food with heat"` | `ܡܒܲܫܸܠ` (`84aa5e089c093121`, verb: *to cook*); `ܒܵܫܹܠ` (`ce396caac230cc66`, verb: *to be cooked*) |
| 18 | `paraphrase_adj` | `"feeling scared or fearful"` | `ܙܵܕܹܥ` (`f2fc9fa782dc732b`, verb: *to fear, to be scared*) |
| 19 | `paraphrase_adj` | `"feeling joyful and glad"` | `ܚܸܕ݂ܝܵܐ` (`cb1efa5cf799a74a`, adj: *happy, glad, pleased*); `ܚܵܕ݂ܹܐ` (`a714535f625f092e`, verb: *to rejoice; be happy*) |
| 20 | `greeting_phrase` | `"how to say thanks"` | `ܬܲܘܕܝܼ` (`27720534de017727`, intj: *thank you, thanks*); `ܬܲܘܕܝܼ ܪܲܒܵܐ` (`45b6b262d4a3dfc0`, intj: *thank you very much*); `ܗܵܘܹܝܬ ܒܲܣܝܼܡܵܐ` (`71a3ebd738a025e3`, intj: *thank you, thanks*); `ܒܲܣܝܼܡܵܐ` (`c91a50cc5364c934`, intj: *thank you*) |

*(Plus keep the 3 original 2-word queries — `"morning greeting"`, `"female parent"`, `"written pages"` — in a **separate `semantic_2w` bucket** specifically to test any future 2-word lexical-empty fallback rule.)*

---

## 7. Safe Side-by-Side A/B Benchmark Protocol

Strictly respects [ADR-0001](../adr/0001-versioned-typesense-aliases.md): **never** touch the live `assyrian_dictionary` alias or its backing collection during testing.

### Step 0 — Record Current Live Baseline (Read-Only)
1. Confirm active alias target (read-only): `python3 scripts/typesense-helper.py stats`.
2. Capture verbatim Top-3 misses and scores from the active collection:
   ```bash
   python3 tests/search_eval.py --collection assyrian_dictionary --mode tuned
   ```
   *(This records the exact 3 failing queries in the current `2/5` semantic baseline without modifying anything.)*

### Step 1 — Verify Model Availability & Host Headroom
1. Record baseline host RAM (`docker stats --no-stream` and `free -h`) before downloading any new model.
2. Check HTTP `200` for each candidate model config before creating test collections:
   ```bash
   for m in e5-small-v2 gte-small snowflake-arctic-embed-m nomic-embed-text-v1.5 bge-base-en-v1.5 e5-base-v2 gte-base; do
     code=$(curl -s -o /dev/null -w "%{http_code}" "https://models.typesense.org/public/${m}/config.json")
     echo "$m -> HTTP $code"
   done
   ```
   Inspect `indexing_prefix` / `query_prefix` in each `200` model's `config.json`.

### Step 2 — Run Isolated One-Model-at-a-Time Indexing (RAM Safety)
Index **one temporary timestamped collection at a time** (do **not** load 4 large ONNX models concurrently on a 15 GiB host!):
- Naming convention: `assyrian_dictionary_s5_<model_slug>_<YYYYMMDD_HHMMSS>`
- Test matrix (run sequentially; record indexing wall-clock time, import errors, peak container RAM via `docker stats`, and Typesense `search_time_ms` p50/p95 across the 20 queries):
  1. **Control (current):** `ts/all-MiniLM-L12-v2` on `senses.glosses` *(already indexed — read-only!)*
  2. **Variant A (lightweight asymmetric):** `ts/e5-small-v2` on `senses.glosses`
  3. **Variant B (lightweight symmetric):** `ts/gte-small` on `senses.glosses`
  4. **Variant C (recommended base retrieval):** `ts/snowflake-arctic-embed-m` on `senses.glosses` *(+ `bge-base-en-v1.5` if HTTP 200)*
  5. **Variant D (data-cleaning ablation):** Best model from A–C on **`glosses_for_embed`** (Syriac/`alternative form of` stripped; compare all senses vs primary 2 senses)
  6. **Variant E (optional API ceiling):** `openai/text-embedding-3-small` (`num_dim: 1536`, ~$0.002 total) — only if user approves sending Kaikki English glosses to OpenAI API.

### Step 3 — Evaluate & Gate Adoption
Run **both** the existing `n=47` suite (regression check) and the new `n=20` ID-keyed semantic suite against each `assyrian_dictionary_s5_*` collection (strictly read-only).

**Proposed Go/No-Go Bar to Recommend Switching Production Model:**
- **Zero regression** on `en_exact` (`20/20` / current baseline), `syr_unvoc` (`10/10`), `syr_voc` (`4/4`), and `phonetic` (`8/8`).
- **Semantic Top-3 (`n=20`) gain ≥ +15 percentage points** (`+3/20` hits) **or** Top-1 gain ≥ +15 pp over `ts/all-MiniLM-L12-v2`.
- **Resource envelope:** container RAM increase **≤ +1.0 GiB**, **p95 query latency ≤ 150 ms**, and **`0` import errors**.

### Step 4 — Mandatory Cleanup
Delete **every** temporary `assyrian_dictionary_s5_*` collection immediately after saving metrics JSON/CSV (and verify with `typesense-helper.py stats` that `assyrian_dictionary` still points to the untouched live target):
```bash
# Verify target is strictly a temporary s5 collection before DELETE!
curl -s -X DELETE "http://localhost:8108/collections/assyrian_dictionary_s5_<slug>_<ts>" \
  -H "X-TYPESENSE-API-KEY: $TYPESENSE_API_KEY"
```

---

## 8. Draft Follow-Up Work Items

1. **Follow-up A (`autonomy:auto`, zero schema change):** *Expand `tests/search_eval.py` with 20 SHA-1-ID-verified 3+ word semantic queries + separate `semantic_2w` bucket.*
   - Fixes the `"morning greeting"` stale-expectation bug, prevents homograph false positives, and creates a trustworthy gate for future search tuning.
2. **Follow-up B (`autonomy:auto`, zero schema change):** *Run the S5 safe A/B benchmark script (`scripts/bench_s5_embeddings.py` or standalone run) across `ts/all-MiniLM-L12-v2`, `ts/e5-small-v2`, `ts/gte-small`, and `ts/snowflake-arctic-embed-m` on isolated `assyrian_dictionary_s5_*` collections, posting exact Top-1/Top-3, RAM, and latency numbers.*
3. **Follow-up C (`autonomy:auto`, non-regressing router tweak):** *Evaluate 2-word lexical-empty fallback to `glosses_embedding` in `app/lib/typesense.ts` and `tests/search_eval.py` (+ update [ADR-0003](../adr/0003-script-aware-search-routing.md)).*
   - Solves `"female parent"`, `"written pages"`, and `"morning greeting"` directly at query time without risking any 1–2 word exact lookup regressions.
4. **Follow-up D (`autonomy:needs-approval`):** *Production embedding model swap (+ optional `glosses_for_embed` cleaned field).*
   - Requires `@JosephTamras` sign-off before changing `AssyrianSchema` and swapping the live `assyrian_dictionary` alias (especially if adopting `openai/text-embedding-3-small`, which introduces an external API key and outbound dependency).

---

## 9. Sources & Verification Notes

- Repo sources inspected: `AGENTS.md`, `docs/CONTEXT.md`, `docs/GLOSSARY.md`, `docs/adr/0001-versioned-typesense-aliases.md`, `docs/adr/0003-script-aware-search-routing.md`, `docs/spikes/S6-high-impact-features.md`, `app/lib/typesense.ts`, `scripts/typesense-helper.py`, `tests/search_eval.py`.
- Dataset audited (read-only): `scripts/data/kaikki.org-dictionary-AssyrianNeoAramaic.jsonl` (Oct 30, 2026 dump; `7,331` valid transformed docs). Live Typesense and `.env` were **not** accessed.
- External model docs referenced via web search:
  - Typesense built-in embedding models, `ts/*` prefix, `indexing_prefix`/`query_prefix`, and `https://models.typesense.org/public/` mirror: https://typesense.org/docs/guide/semantic-search.html
  - `openai/text-embedding-3-small` pricing (\$0.02/1M input tokens), 1,536 default dims, 8,192 context window, Matryoshka `num_dim` support.
  - MTEB model parameters & retrieval/STS benchmarks for `all-MiniLM-L12-v2`, `e5-small-v2`, `e5-base-v2`, `gte-small`, `gte-large`, `bge-base-en-v1.5`, `snowflake-arctic-embed-m`, `multilingual-e5-small`, `multilingual-e5-base`.
