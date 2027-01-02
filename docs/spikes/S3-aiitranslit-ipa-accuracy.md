# Spike S3: `AIITranslit.py` Accuracy vs. Kaikki Dialect-Tagged IPA

*Issue: [JosephTamras/lishana#8](https://github.com/JosephTamras/lishana/issues/8) · Date: 2027-01-02 · Source dump: Kaikki `Last-Modified: Oct 30, 2026` (7,331 entries, 10,253 IPA transcriptions)*

## 1. Executive Summary

We audited [`scripts/AIITranslit.py`](../../scripts/AIITranslit.py) against all dialect-tagged IPA transcriptions in the local Oct 30, 2026 Kaikki Assyrian Neo-Aramaic JSONL dump using the reproducible script [`scripts/audit_aiitranslit_ipa.py`](../../scripts/audit_aiitranslit_ipa.py).

> **Note on corpus size:** Issue #8 estimated "11k+ entries"; the actual Oct 30, 2026 dump contains **7,331 dictionary entries** (7,032 with ≥1 IPA), yielding **10,253 total `(entry, dialect, ipa)` pairs** (**10,194 lemma pairs** after excluding 59 inflected/non-lemma tags such as `plural`, `letter`, `name`, `masculine`, `feminine`).

### Headline Metrics (Tier 2 — Convention-Normalized, Lemma Pairs)

| Subset | `n` | `latin` Exact | `latin` Avg ED | `latin` CER | `phonetic` Exact | `phonetic` Avg ED | `phonetic` CER |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Overall (all lemma pairs)** | 10,194 | **54.4%** (5,545) | 0.760 | 11.94% | **49.6%** (5,059) | 0.821 | 12.89% |
| **Standard** | 7,006 | **72.8%** (5,097) | 0.340 | 5.05% | **64.7%** (4,536) | 0.454 | 6.76% |
| **Urmia** | 1,750 | **4.6%** (81) | 1.911 | 33.50% | **9.8%** (171) | 1.752 | 30.72% |
| **Nineveh Plains** | 1,004 | **22.3%** (224) | 1.432 | 25.32% | **20.8%** (209) | 1.512 | 26.73% |
| **Untagged** | 147 | **60.5%** (89) | 0.571 | 11.57% | **61.9%** (91) | 0.565 | 11.43% |
| **Tyari** | 72 | **30.6%** (22) | 1.194 | 20.24% | **29.2%** (21) | 1.306 | 22.12% |
| **Barwari** | 62 | **11.3%** (7) | 1.758 | 34.28% | **11.3%** (7) | 1.774 | 34.59% |
| **Other dialects** | 153 | **16.3%** (25) | 2.033 | 42.96% | **15.7%** (24) | 2.092 | 44.20% |

*Including the 59 non-lemma IPA pairs (`n = 10,253`), overall Tier 2 exact match is **54.1%** (5,550) for `latin` (CER 12.08%) and **49.4%** (5,064) for `phonetic` (CER 13.04%).*

### Key Takeaways

1. **`AIITranslit.py` is already strong for Standard Assyrian (`latin` CER 5.05%; 83.8% exact match when degeminated)**, and nearly all remaining Standard errors stem from a small set of concrete, fixable bugs in gemination, `ḇ` (`v` vs `w`), `ṣ`/`ṭ`, medial `ʾ`, and missing loanword diacritics (`ܒ̮`, `ܙ̰`).
2. **`phonetic` silently mixes Standard and Urmian phonology**, causing Standard accuracy to **drop by 8.1 percentage points** (72.8% → 64.7%) while Urmia **rises by +5.2 pp** (4.6% → 9.8%). Specifically, `phoneticReplacements` converts `ḇ → v` and `ḏ → d` (Urmian), while leaving `ṯ → th`, `ḡ → gh`, `k → k`, and `g → g` (Standard). Meanwhile, lines 252–279 hardcode Urmian verb conjugation overrides (`eConj`, `rConj`).
3. **A single rule-based string cannot faithfully represent Standard, Urmia, and Nineveh Plains simultaneously.** Urmian exhibits pervasive velar palatalization (`k → t͡ʃ`, `g → d͡ʒ`), interdental stopping (`θ → t`, `ð → d`), `w → v`, pharyngeal loss (`ʕ → ∅/ʔ`), and word-level pharyngealization synharmony (`ˤ`). Nineveh Plains diverges heavily on vowel shifts (`e → i`, `ay → eː`), `aw → oː`, and `ʕ` loss/glottalization.
4. **Several unambiguous implementation bugs hurt real production cards today**, notably unmapped `ܒ̮` (`U+0712 U+032E`, 25 entries such as `ܠܵܛܒ̮ܝܼܵܐ` → `laṭb̮eeya`), unmapped `ܙ̰` (`U+0719 U+0330`), unmapped `'ṭ'` in `phoneticReplacements` (822 lemma occurrences outputting literal Unicode `ṭ`), accidental geminate deletion on line 463 (`šš`, `yy`, `ḥḥ`, `čč`), and missing gemination before `o` (line 325 runs before line 361) and after `u`.

---

## 2. Methodology & Normalization Caveats

### Input Selection
To measure what Lishana actually serves in production, `select_canonical_form()` mirrors [`scripts/typesense-helper.py`](../../scripts/typesense-helper.py): it picks the first form in `record["forms"]` tagged `"canonical"`, falling back to `record["word"]` (139 entries lack a canonical form). Non-lemma `sounds` entries tagged with any of `plural`, `feminine`, `masculine`, `letter`, or `name` (59 pairs) are excluded from the primary lemma metrics because their IPA represents an inflected form rather than the headword.

### Dialect Bucketing
Kaikki encodes dialect via `tags` (`"Standard"`) and free-text `note` (`"Urmia"`, `"Nineveh Plains"`, `"Tyari"`, `"Barwari"`, etc., 77 distinct strings):
- `Standard`: `"Standard"` in `tags` with no dialect `note` (7,006 lemma pairs)
- `Urmia`: `note ∈ {"Urmia", "Urmian"}` (1,750)
- `Nineveh Plains`: `note == "Nineveh Plains"` (1,004)
- `Tyari`: `Tyari`, `Upper Tyari`, `Lower Tyari`, `Tyare`, `Ko-Tyare`, etc. (72)
- `Barwari`: `Barwari`, `Barwar`, `Barwar, Nineveh Plains`, `Barwar, Diyana-Zariwaw` (62)
- `Untagged`: no `note` and no `"Standard"` tag (147)
- `Other`: Bohtan (19), Bakhdede (17), Ashiret / Ashiret+NP (20), Diyana-Zariwaw (8), Hertevin (6), etc. (153)

### Shared Comparison Alphabet & Normalization Tiers
`AIITranslit.py` outputs two strings: scholarly-ish `latin` and English-friendly `phonetic`. Neither is strict IPA, so both are mapped into a shared broad-segmental alphabet before computing Levenshtein edit distance and Character Error Rate (`total_edits / total_ref_chars`):

- **Formatting & prosody stripped in all tiers:** brackets `[ ]`/`/ /`, primary/secondary stress `ˈ`/`ˌ`, length `ː`, syllable dot `.`, combining tie `͡`, liaison `‿` (mapped to space), superscript modifiers `̝`/`ʰ`, and punctuation.
- **IPA phone mapping:** `tʃ → č`, `dʒ → j` (via private-use sentinel so it is not re-mapped by palatal glide `j → y`), `tˤ → ṭ`, `sˤ → ṣ`, remaining synharmony `ˤ` dropped; `ɑ/ɒ/ä/æ/ā/ʌ → a`, `ɪ → i`, `ʊ → u`, `ɛ → e`, `ʃ → š`, `ʒ → ž`, `θ → ṯ`, `ð → ḏ`, `ɣ → ḡ`, `ʕ → ʿ`, `ʔ → ʾ`, `ɡ → g`, `ɾ → r`, `ɫ → l`, `j → y`, `ħ → ḥ`, `c → k`, `ç → x`, `ŋ → n`.
- **`latin` mapping:** `ā → a`, `ē → e`, `ī/ì → i`, `ḵ → x`. **Critically, `ḇ` is kept distinct from both `v` and `w`** so the alignment distinguishes `ḇ → w` (Standard) from `ḇ → v` (Urmia).
- **`phonetic` mapping:** `sh → š`, `zh → ž`, `ch → č`, `th → ṯ`, `kh → x`, `gh → ḡ`, `ee → i`, `oo → u`, `` ` `` → `ʿ`, `'` → `ʾ`, and contextual word-final/pre-guttural `eh → e` and `[ʿʾ]ah → [ʿʾ]a` (matching `AIITranslit.py` lines 483–490 so medial `h` in words like `nahra` → `[nah.rɑː]` is preserved).

Three progressive tiers isolate **convention differences** from **true transliteration errors**:

| Tier | Additional Rules | Purpose |
| --- | --- | --- |
| **Tier 1 (Strict segmental)** | Keeps word-initial `ʾ`, epenthetic `ə`, `ħ`/`ḥ` vs `x`, and geminates | Rawest fair segmental comparison |
| **Tier 2 (Convention-normalized — headline)** | Drops word-initial `ʾ` (1,037 entries), drops epenthetic `ə` (unwritten in Syriac), merges `ħ`/`ḥ`/`ḵ → x` (Standard merges `ܚ` & `ܟ݂`) | Primary accuracy measure |
| **Tier 3 (Degeminated)** | Collapses consecutive identical consonants (`CC → C`) | Isolates non-gemination errors |

### Caveats
- **Standard `[ħ]` vs `[x]`:** `ħ` occurs in 100 Standard entries (1.4%), 63 Nineveh Plains entries (6.3%), and 0 Urmian entries. Merging `ħ`/`ḥ → x` in Tier 2 hides this minor Standard/NP nuance intentionally so it does not dominate error counts.
- **Synharmony (`ˤ`):** Urmian marks word-level emphasis spread on vowels and non-emphatic consonants (213 lemma pairs). Stripping non-`t`/`s` `ˤ` prevents punishing `AIITranslit.py` for lacking prosodic emphasis notation, so Urmian accuracy would be even lower in strict phonetic scoring.
- **Wiktionary noise:** A small tail of high-ED items (`ED ≥ 5`) reflects Kaikki/Wiktionary mismatches rather than transliterator bugs — e.g., `ܡܵܘܪܝܼܛܵܢܵܝܵܐ` (`mawriṭanaya` vs `[liwːˈrɑːjɑː]`), `ܟܝܼܠܘܿ` (`kilo` vs `[kiːloːmiːtˤrɑː]`), and `ܡܒܲܗܪܸܢ` (`mbahrin` vs `[mpalheː]`).
- **`latin` vs `phonetic` artifact:** In `phonetic`, `ṣ → s` loses the emphatic dot while `ṭ` is unmapped (so `ṭ` happens to "match" IPA `ṭ` in our scorer, inflating `phonetic` slightly relative to `latin` in Tier 1 while still rendering an inconsistent Unicode glyph to English readers).

---

## 3. Quantitative Breakdown by Dialect & Edit Distance

### Progression Across Normalization Tiers (Lemma Pairs, `n = 10,194`)

| Mode / Tier | Exact Match | Avg ED | CER | Edit Distance Histogram (`0 / 1 / 2 / 3 / 4 / 5+`) |
| --- | ---: | ---: | ---: | --- |
| `latin` Tier 1 | 3,539 (34.7%) | 1.139 | 17.14% | 3,539 / 3,542 / 1,924 / 776 / 266 / 147 |
| `latin` Tier 2 | **5,545 (54.4%)** | **0.760** | **11.94%** | 5,545 / 2,680 / 1,237 / 481 / 161 / 90 |
| `latin` Tier 3 | 6,414 (62.9%) | 0.631 | 10.23% | 6,414 / 2,054 / 1,102 / 432 / 122 / 70 |
| `phonetic` Tier 1 | 3,693 (36.2%) | 1.084 | 16.31% | 3,693 / 3,578 / 1,872 / 696 / 232 / 123 |
| `phonetic` Tier 2 | **5,059 (49.6%)** | **0.821** | **12.89%** | 5,059 / 3,031 / 1,372 / 485 / 158 / 89 |
| `phonetic` Tier 3 | 5,865 (57.5%) | 0.691 | 11.19% | 5,865 / 2,534 / 1,180 / 428 / 116 / 71 |

### By Dialect — `latin` Tier 1 / Tier 2 / Tier 3

| Dialect | `n` | Tier 1 Exact (CER) | Tier 2 Exact (CER) | Tier 3 Exact (CER) | Tier 2 Histogram (`0 / 1 / 2 / 3 / 4 / 5+`) |
| --- | ---: | ---: | ---: | ---: | --- |
| **Standard** | 7,006 | 46.0% (11.00%) | **72.8% (5.05%)** | **83.8% (3.19%)** | 5,097 / 1,527 / 321 / 45 / 8 / 8 |
| **Urmia** | 1,750 | 2.3% (36.85%) | **4.6% (33.50%)** | 5.6% (32.26%) | 81 / 655 / 576 / 298 / 92 / 48 |
| **Nineveh Plains** | 1,004 | 16.4% (28.50%) | **22.3% (25.32%)** | 27.3% (23.31%) | 224 / 368 / 262 / 90 / 38 / 22 |
| **Tyari** | 72 | 22.2% (24.60%) | **30.6% (20.24%)** | 41.7% (16.95%) | 22 / 27 / 13 / 7 / 3 / 0 |
| **Barwari** | 62 | 4.8% (36.23%) | **11.3% (34.28%)** | 14.5% (33.33%) | 7 / 26 / 15 / 8 / 3 / 3 |
| **Untagged** | 147 | 48.3% (15.10%) | **60.5% (11.57%)** | 70.1% (9.40%) | 89 / 42 / 10 / 4 / 1 / 1 |
| **Other** | 153 | 11.8% (46.40%) | **16.3% (42.96%)** | 17.6% (42.19%) | 25 / 35 / 40 / 29 / 16 / 8 |

### By Dialect — `phonetic` Tier 2 vs Tier 3

| Dialect | `n` | Tier 2 Exact (CER) | Tier 3 Exact (CER) | Delta vs `latin` T2 |
| --- | ---: | ---: | ---: | ---: |
| **Standard** | 7,006 | **64.7% (6.76%)** | 74.9% (4.93%) | **−8.1 pp** |
| **Urmia** | 1,750 | **9.8% (30.72%)** | 11.1% (29.41%) | **+5.2 pp** |
| **Nineveh Plains** | 1,004 | **20.8% (26.73%)** | 25.3% (24.72%) | −1.5 pp |
| **Tyari** | 72 | **29.2% (22.12%)** | 37.5% (18.85%) | −1.4 pp |
| **Barwari** | 62 | **11.3% (34.59%)** | 14.5% (33.65%) | 0.0 pp |
| **Untagged** | 147 | **61.9% (11.43%)** | 71.4% (9.26%) | +1.4 pp |
| **Other** | 153 | **15.7% (44.20%)** | 17.0% (43.18%) | −0.6 pp |

Notice how cleanly **Standard** concentrates near `ED = 0–1`: **94.5%** (6,624 / 7,006) of Standard entries in `latin` Tier 2 are within edit distance 1, and **776** Standard mismatches (11.1% of all Standard pairs!) are **purely gemination differences** (721 under-doubled by `AIITranslit`, 52 over-doubled).

---

## 4. Top 15 Systematic Error Patterns

Below are the 15 highest-impact error patterns across the corpus, combining character-alignment frequencies with root-cause lines in [`scripts/AIITranslit.py`](../../scripts/AIITranslit.py).

| # | Pattern | Type | Frequency | Examples (`Syriac → latin / phonetic` vs `IPA [Dialect]`) | Root Cause (`AIITranslit.py`) |
| --- | --- | --- | ---: | --- | --- |
| 1 | **`ḇ` (`ܒ݂`) → `w` (Standard/NP) vs `v` (Urmia)** | Mixed dialect / bug | **529** `ḇ→w` (459 Std, 46 NP); **198** `ḇ→v` (155 Urm, 41 Std); **47** `w→v` (Urm) | `ܟܲܠܵܒ݂ܵܐ → kallāḇā / kallava` vs `[kallɑːwɑː]` (Std), `[t͡ʃæl.lɑːvɑː]` (Urm); `ܣܲܒ݂ܪܵܐ → sawrā / sawra` vs `[sav.rɑː]` (Urm) | L120 maps all remaining `ḇ → v` (Urmian), while L452 converts `aḇC → awC` (Standard). Intervocalic `ḇ` is `[w]` in 193 Std pairs vs `[v]` in 15 Std pairs, and `[v]` in 71 Urm pairs vs `[w]` in 8. |
| 2 | **Unmapped `ṭ` (`U+1E6D`) & lossy `ṣ` (`U+1E63`) in `phonetic`** | Bug / inconsistency | **822** leftover `ṭ` in `phonetic`; **400** `s→ṣ` (Std `phonetic`) | `ܝܲܫܛܵܐ → yašṭā / yashṭa` vs `[jaʃ.tˤɑː]`; `ܚܒ݂ܵܨܵܐ → ḥḇāṣā / khvasa` vs `[xəwɑːsˤɑː]` | L115 comments out `# 'ṭ': 't'`, while L116 maps `'ṣ': 's'`. Users see literal `ṭ` alongside flattened `s` for emphatic `ṣ`. |
| 3 | **Under-doubling / gemination mismatches (incl. `o`, `u`, & L463 collapse)** | Bug | **776** Std pure-gemination mismatches (721 under, 52 over) | `ܚܘܼܒܵܐ → ḥubā` vs `[ˈxub.bɑː]`; `ܕܘܼܡܵܪܵܐ → dumārā` vs `[dummɑːrɑː]`; `ܣܲܠܘܿܦܝܼܬ݂ܵܐ → salopīṯā` vs `[sal.loːpiːθɑ]`; `ܚܲܫܵܐ → ḥašā` vs `[xaʃʃɑː]`; `ܒܘܼܝܵܐܵܐ → buyāʾā` vs `[bujjɑːʔɑː]` | L325 converts `WAW+RWAHA → o` **before** L361's doubling regex (`diacriticVowels`), so doubling before `o` never fires. L361 only doubles after `i`/`a` (not `u`). L463 (`([ʿʾāšyḥhčžj])\1+ → \1`) unconditionally collapses geminate `šš`, `yy`, `ḥḥ`, `čč`. |
| 4 | **`a` deletion / vowel reduction & contraction** | Dialect + over-doubling | **467** `del 'a'` (214 Urm, 141 NP, 73 Std) | `ܐܲܠܵܗܵܐ → allāhā` vs `[ʔɑːlɑː]` (NP), `[ʔaːlɑː]` (Urm); `ܚܲܘܒܵܐ → ḥawbā` vs `[ˈxoːbɑː]` (Urm); `ܚܲܢܵܢܵܐ → ḥannānā` vs `[xənɑːnɑː]` (Std) | Dialectal monophthongization (`aw → oː`) and contraction (`allāhā → ālā`), plus Standard/NP `ə` reduction not reflected in vocalized orthography. |
| 5 | **`e → i` raising (`ZLAMA_ANGULAR`)** | Dialect / lexical | **374** `e→i` (204 Urm, 80 NP, 73 Std) | `ܩܵܕ݂ܹܡ → qāḏēm` vs `[qɑːdɪmː]` (Urm), `[qɑːðɪmː]` (NP); `ܚܹܐܪܘܼܬ݂ܵܐ → ḥēruṯā` vs `[xiːruːtɑː]` (Urm) | Closed-syllable/unstressed raising of historical `/eː/` → `[ɪ/i]` in Urmian and Nineveh Plains verbs (`qāḏēm`, `šāmēʿ`) and some Standard loanwords. |
| 6 | **Interdental stopping: `ṯ` (`ܬ݂`) → `t` and `ḏ` (`ܕ݂`) → `d`** | Dialect + mixed `phonetic` | **315** `ṯ→t` (279 Urm, 19 Std, 8 NP); **172** `ḏ→d` (150 Urm, 13 NP, 7 Std); **387** `d→ḏ` (Std `phonetic`) | `ܟܲܠܒܬ݂ܵܐ → kalbṯā / kalbtha` vs `[t͡ʃɑːlɪp.tɑː]` (Urm); `ܩܵܕ݂ܹܡ → qāḏēm / qadem` vs `[qɑːðeːm]` (Std), `[qɑːdɪmː]` (Urm) | Urmia stops both interdentals (`θ→t`, `ð→d`). In `phoneticReplacements`, L121 keeps `ṯ → th` (Standard) while L122 flattens `ḏ → d` (Urmian), hurting 387 Standard entries. |
| 7 | **Pharyngeal `ʿ` (`ܥ`) deletion or glottalization (`ʿ → ∅/ʾ`)** | Dialect | **274** `del 'ʿ'` (172 Urm, 69 NP); **94** `ʿ→ʾ` (65 NP) | `ܥܪܘܼܒ݂ܬܵܐ → ʿrutā` vs `[ʔrʊvː.ta]` (Urm), `[ʔruːta]` (NP); `ܝܕ݂ܵܥܬܵܐ → ḏāʿtā` vs `[ʔiːðaʔta]` (NP); `ܫܵܡܹܥ → šāmēʿ` vs `[ʃɑm.meʔ]` (Urm) | Urmia and Nineveh Plains merge or delete historical `[ʕ]`, whereas Standard keeps `[ʕ]` (`[zəʕoːr]`). |
| 8 | **Urmian velar palatalization: `k → č` and `g → j`** | Dialect | **203** `k→č` (202 Urm); **181** `g→j` (173 Urm) | `ܟܲܠܒܵܐ → kalbā` vs `[t͡ʃæl.bɑː]` (Urm); `ܡܲܪܓܵܢܝܼܬ݂ܵܐ → margānīṯā` vs `[mar.d͡ʒɑːˈniːtɑː]` (Urm) | Productive Urmian front-vowel palatalization of `/k/` → `[t͡ʃ]` and `/g/` → `[d͡ʒ]`. `AIITranslit.py` only emits `k`/`g`. |
| 9 | **Diphthong monophthongization: `aw → oː` and `ay → eː`** | Dialect | **176** `w→o` (86 Urm, 56 NP); **149** `y→e` (56 Urm, 45 NP) | `ܚܲܘܒܵܐ → ḥawbā` vs `[ˈxoːbɑː]` (Urm); `ܛܲܝܪܵܐ → ṭayrā` vs `[tˤeːrɑː]` (NP); `ܥܪܵܝܬܵܐ → ʿrāytā` vs `[ʔreːtɑː]` (Urm) | Historical diphthongs remain `[aw]/[aj]` in Standard (`[ˈxɑw.bɑː]`) but coalesce to `[oː]/[eː]` in Urmia and Nineveh Plains. |
| 10 | **Vowel lowering/raising: `o → u` (`RWAHA`)** | Dialect | **126** `o→u` (91 Urm, 23 NP) | `ܙܥܘܿܪ → zʿor` vs `[sˤurː]` (Urm); `ܐܸܣܛܘܿܡܟܵܐ → isṭomkā` vs `[ʔɪstˤumt͡ʃɑː]` (Urm); `ܝܲܪܘܿܩܵܐ → yaroqā` vs `[jaruːqa]` (NP) | Urmian/NP frequently raise written `ܘܿ` (`o`) to `[u/ʊ]`. |
| 11 | **Stripped medial glottal stop `ʾ` after `ē/ī/ā`** | Bug | **97** `ins 'ʾ'` (80 Std) | `ܚܹܐܪܘܼܬ݂ܵܐ → ḥēruṯā` vs `[xeːʔruːθɑː]`; `ܟܹܐܦܵܐ → kēpā` vs `[keːʔpɑː]`; `ܥܹܐܕ݂ܵܐ → ʿēḏā` vs `[ʕeːʔðɑː]` | L437 (`([ēīā])ʾ([letter]) → \1\2`) unconditionally deletes medial `ʾ`, erasing phonemic `[ʔ]` in Standard Assyrian. |
| 12 | **Dropped word-initial `h` in `ܗ̇ܝ#` and stripped initial `y` (`ܝ`)** | Bug | **60** `ins 'h'` (Std `phonetic`); initial `y` stripped across `ܝ` + C words | `ܗ̇ܝ → aya` vs `[hɑjː]`; `ܝܕ݂ܵܥܬܵܐ → ḏāʿtā` vs `[jəðɑːjtɑː]`; `ܝܗܘܼܕ݂ܵܝܵܐ → huḏāyā` vs `[jəhuːðaːjaː]`; `ܝܠܝܼܕ݂ܵܐ → līḏā` vs `[jəliːðaː]` | L159 (`ܗ̇ܝ# → aya#`) drops initial `h` on demonstrative `ܗ̇ܝ`. L411 (`#{YUDH}{lettersCapture} → #\1`) strips initial `y` before any consonant (including nouns/adjectives, not just verbs). |
| 13 | **Unmapped loanword `ܒ̮` (`U+0712 U+032E`, `/v/`)** | Bug | **25** lemma pairs (raw combining mark leaks!) | `ܐܲܒ̮ܘܼܟܵܕ݂ܘܿ → ab̮ukāḏo / ab̮ukado` vs `[ʔavukkɑːðoː]`; `ܠܵܛܒ̮ܝܼܵܐ → lāṭb̮īyā / laṭb̮eeya` vs `[ˈlɑːtˤviːjɑː]`; `ܡܘܿܠܕܘܿܒ̮ܵܐ → moldob̮ā / moldob̮a` vs `[mol.doːvaː]` | L290 maps `ܦ̮` (`U+0726 U+032E`) → `f`, but omits `ܒ̮` (`U+0712 U+032E`) → `v`. |
| 14 | **Unmapped Garshuni `ܙ̰` (`U+0719 U+0330`, `/ʒ/`) & out-of-order tilde** | Bug | **3** lemma pairs | `ܐܘܼܪܡܝܼܙ̰ܢܵܝܵܐ → urmiz̰nāyā / urmiz̰naya` vs `[ʔurmiːʒnɑːjɑː]`; `ܡܓܲܫܸ̃ܢ → mgašĩn / mgashĩn` vs `[məɡaʒʒɪn]` | L282–288 map `ܙ̃`, `ܟ̃`/`ܟ̰`, `ܓ̰`, `ܫ̃`/`ܫ̰`, but omit `ܙ̰` (tilde below) and do not handle vowel-intervening tilde diacritics (likely Wiktionary typo in `ܡܓܲܫܸ̃ܢ`). |
| 15 | **Leaked internal sentinel `ì` (`U+00EC`) in `latin`** | Bug | **11** multi-word phrase entries | `ܕܵܐܟ݂ܝܼ ܝܘܸܬ ؟ → dāḵī ìwet ?` (`ph`: `dakhee-wet ?`); `ܠܵܐ ܝܠܹܗ ܚܲܕ݇ ܡܸܢܕܝܼ → lā ìlēh ḥa mindī` (`ph`: `la-leh kha mindee`) | L170–181 replace enclitic copulas with `#ì...#`, which is cleaned in `phonetic` (L514–523) but never stripped from `latin` (L477 only strips `#`). |

### Additional Minor Findings
- **Hardcoded Urmian verb rules in `AIITranslit.py` (L252–279):** `# urmian pronunciation for g-stem imperatives` (`eConj`) and `# in urmian, verbs ending in ܪ follow a past tense contraction` (`rConj`) apply unconditionally to *all* words regardless of dialect.
- **Over-doubling in Urmia:** `del 'm' → ∅` (62 Urmia pairs, e.g., `ܓܲܡܵܠܵܐ → gammālā` vs `[d͡ʒamɑːlɑː]`) shows L361's doubling rule mismatches Urmian degemination.

---

## 5. Recommendation: Dialect-Specific Phonetic Output

### Architectural Recommendation
**Do not try to force one string to satisfy Standard, Urmia, and Nineveh Plains.** The data proves Standard Assyrian matches `AIITranslit.py`'s base orthography well (**72.8% exact / 5.05% CER** in `latin`, **83.8% / 3.19% CER** degeminated), while Urmia (4.6%) and Nineveh Plains (22.3%) diverge systematically via distinct, well-understood phonological rules.

Instead, pursue a **two-track approach**:

1. **Immediate (`autonomy:auto`):** Make **Standard Assyrian** the single, internally consistent default output of `AIITranslit.py`:
   - Add missing diacritic mappings (`ܒ̮ → v`, `ܙ̰ → ž`).
   - Clean sentinel `ì` out of `latin` output (e.g., `ì → i` or `ʾi` / `""` matching enclitic convention).
   - Resolve `phoneticReplacements` inconsistencies: decide explicitly whether `ṭ` stays `ṭ` or becomes `t` (matching `ṣ → s`!), and align `ḇ → w` (or keep `v` behind a dialect flag) and `ḏ → th`/`dh` instead of silently mixing Urmian `v`/`d` into Standard.
   - Fix gemination ordering (`WAW+RWAHA → o` vs L361, `u` doubling, and narrow L463 so genuine geminates `šš`/`yy` are not erased).
   - Revisit L437 (medial `ʾ` deletion after `ē/ī/ā`), L411 (initial `y` stripping), and L159 (`ܗ̇ܝ# → aya#`).
   - *Guardrail:* Gate any `AIITranslit.py` change on `tests/test_aiitranslit.py`, re-running `audit_aiitranslit_ipa.py` (must improve Standard CER without regressing `tests/search_eval.py`!), because changing `canonical_phonetic` affects search indexing and user-facing cards.

2. **Strategic (`autonomy:needs-approval`):** Design **optional dialect-aware pronunciation** in Lishana:
   - Keep **Standard** as the primary generated `phonetic` / `latin` (and search index key), since it has the best orthographic fidelity and matches **68.7%** (7,006 / 10,194) of Kaikki IPA entries.
   - **Prefer displaying Kaikki's real dialect-tagged `sounds.ipa`** directly on dictionary cards (already indexed in `doc["sounds"]`!) alongside a human-friendly dialect pill (`Standard`, `Urmia`, `Nineveh Plains`), rather than inventing synthetic rule-based Urmian/NP guesses where lexical exceptions abound (`zʿor → [sˤurː]`, `allāhā → [ʔɑːlɑː]`, synharmony `ˤ`).
   - **Optionally** add a `dialect="standard" | "urmian" | "nineveh_plains"` parameter to `AIITranslit(text, dialect="standard")` *only* for entries lacking Kaikki IPA or for generating secondary phonetic search aliases — starting by moving the existing L120/L122/L252–279 Urmian rules behind `dialect="urmian"`.

---

## 6. Prioritized Follow-Up Issues

| Priority | Proposed Issue | Label | Expected Impact |
| --- | --- | --- | --- |
| **P1** | Fix unambiguous `AIITranslit.py` diacritic & sentinel bugs (`ܒ̮ → v`, `ܙ̰ → ž`, strip `ì` in `latin`, `ܗ̇ܝ# → haya#`) | `autonomy:auto` | Fixes ~100 broken/garbled cards with zero dialect controversy |
| **P1** | Fix `phoneticReplacements` consistency (`ṭ` vs `t` / `ṣ` vs `s`, and `ḏ` / `ḇ` Standard alignment) + evaluate `search_eval.py` | `autonomy:auto` | Recovers most of the 8.1 pp `latin`→`phonetic` gap on Standard (64.7% → ~72%) |
| **P2** | Fix gemination rules (move `o` before L361 or match `o` directly, add `u` doubling, stop L463 collapsing `šš`/`yy`) | `autonomy:auto` | Addresses up to 721 Standard under-doubling mismatches (CER 5.05% → ~3.2% upper bound) |
| **P2** | Audit & tighten L437 (medial `ʾ` after `ē/ī/ā`) and L411 (word-initial `ܝ` deletion) | `autonomy:auto` | Fixes 80+ Standard medial glottal drops and initial-`y` drops |
| **P3** | Design dialect-tagged pronunciation UI (Standard / Urmia / Nineveh Plains badges using Kaikki `sounds.ipa` + optional `AIITranslit(..., dialect=...)`) | `autonomy:needs-approval` | Serves Urmia (1,750 IPA) & Nineveh Plains (1,004 IPA) speakers accurately without polluting Standard search |

---

## 7. Reproduction

```bash
# Run the full audit against the local Kaikki JSONL
python3 scripts/audit_aiitranslit_ipa.py \
  --input /path/to/kaikki.org-dictionary-AssyrianNeoAramaic.jsonl \
  --json-out /tmp/aiitranslit_audit.json

# Run the AIITranslit unit test suite
python3 -m unittest tests/test_aiitranslit.py -v
```
