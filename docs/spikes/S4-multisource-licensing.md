# Spike S4: Multi-Source Dictionary Licensing & Ingestion Matrix

- **Issue:** [#9](https://github.com/JosephTamras/lishana/issues/9)
- **Date:** 2027-01-02
- **Scope Policy:** Strictly **Eastern Suret / Assyrian Neo-Aramaic (`aii`)** first; **strict open / public-domain licensing only** (CC-BY, CC-BY-SA, CC0/PD, MIT, or explicit written permission).
- **Status:** Research spike only — no ingestion code written, no live Typesense schema or collection changes.
- **Companion ADR:** [ADR-0004 (Proposed): Multi-Source Provenance, Deduplication, and Ingestion Guardrails](../adr/0004-multisource-provenance-and-ingestion.md)

> **Disclaimer:** This document is a technical licensing and sourcing assessment, not formal legal advice. Before redistributing any historical scan or third-party dataset beyond internal prototyping, confirm the exact edition/renewal record (e.g., U.S. Copyright Office / Stanford Copyright Renewal Database) or obtain written permission from the rights holder.

---

## 1. Executive Summary & Go/No-Go Recommendations

### Baseline (`aii` only)
Lishana's current live corpus comes from the **Kaikki.org Assyrian Neo-Aramaic JSONL dump** (extracted from English Wiktionary, `Last-Modified: Oct 30, 2026`):
- **7,331** entries (`lang_code: "aii"` across 100% of records)
- **6,013** unique headwords
- **12,102** senses · **144,859** inflected/variant forms
- **5,547** entries with scholarly `roman` forms · **6,724** with etymology · **7,032** with sounds/IPA · **1,644** with usage examples
- Top POS: `noun` (3,491), `verb` (1,281), `adj` (876), `name` (795), `adv` (213), `intj` (140), `root` (124), `phrase` (88), `num` (87), `prep` (78), `pron` (60), `particle` (33)
- Search eval baseline (`tests/search_eval.py`, n=47): Top-1 **36/47 (76.6%)**, Top-3 **42/47 (89.4%)**

### Verdict Summary (Strict Open/PD + `aii`-First Policy)

| Decision | Sources |
| --- | --- |
| **Keep / Refresh (Baseline)** | Kaikki.org / English Wiktionary (`aii`) — add missing CC BY-SA 4.0 attribution in the UI. |
| **Ingest Candidate (High Value, Public Domain)** | **Maclean (1901)** *(unambiguously PD worldwide; OCR/digitization required)*; **Oraham (1943)** *(1st ed. appears PD in US & likely life+70, verify 1971 renewal record before ingesting; OCR/digitization required)*. |
| **Ingest Candidate (Low Volume / Supplementary)** | **UD_Assyrian-AS** *(CC BY-SA 4.0, 57 sentences / 453 tokens — useful for example sentences & eval/lemmatization, not standalone headwords)*; **Matla-Mar-Audo** *(MIT, proverbs/stories — useful for cultural examples/phrases, not a structured lexicon)*. |
| **Do Not Use (Without Source-Level Verification)** | **PanLex** *(aggregator DB is CC0, but mixes copyrighted/unknown third-party sources unless filtered by open source provenance)*. |
| **Outreach Needed (Do Not Scrape)** | **AssyrianLanguages.org** *(copyrighted by Association Assyrophile de France; aggregates Oraham, Maclean, Bailis Shamun, etc.)*; **Cambridge NENA Database (`nena.ames.cam.ac.uk`)** *(academic copyright, separate MIT Text-Fabric derivatives exist — clarify scope/terms before use)*. |
| **Future Reference Only (Non-`aii` / Incompatible License)** | **Beth Mardutho SEDRA** *(`syc`, **CC BY-NC 4.0** — incompatible with CC BY-SA 4.0 mixing and outside `aii` scope)*; **Kaikki/Wiktionary Classical Syriac (`syc`)**, **Turoyo (`tru`)**, **Chaldean Neo-Aramaic (`cld`)**; **Surayt-Aramaic Online (`tru`, CC BY 4.0)**. |

### Key Strategic Recommendation
1. **Do NOT scrape** `assyrianlanguages.org` or `sedra.bethmardutho.org`.
2. **Immediate quick win (no new license risk):** Add explicit **Wiktionary / Kaikki CC BY-SA 4.0 attribution** to Lishana's UI footer and `/word/[id]` detail view before ingesting any second source (see gap note in Section 4).
3. **Primary `aii` expansion path:** Prioritize structured extraction from **Maclean (1901)** and (after a quick renewal-record check) **Oraham (1943)** — starting from a **small audited pilot slice** (e.g., 100–200 entries) behind an automated OCR-cleanup + human spot-check pipeline and gated by `tests/search_eval.py`.
4. **Parallel low-effort outreach:** Send formal permission/open-dump requests to **Association Assyrophile de France** (`assyrianlanguages.org`), **Bailis Shamun** (via/alongside community channels if modern entries are desired), and **Cambridge NENA / Semitics Lab** for clearly licensed `aii` subsets.
5. **Keep `cld`, `tru`, and `syc` strictly excluded** from Lishana's default `aii` search index until a future ADR explicitly expands dialect/language scope.

---

## 2. Multi-Source Evaluation Matrix

| Source | Language / Dialect | License / Copyright Status | Format / Availability | Approx. Size / Entry Count | Est. Overlap / Gap vs. Kaikki (`aii`, 7,331) | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **Kaikki.org / English Wiktionary (`aii`)** | Eastern Suret / Assyrian Neo-Aramaic (`aii`) | **CC BY-SA 4.0** (Wikimedia migrated from CC BY-SA 3.0 in June 2023; historical dual GFDL 1.3 text). Links: [kaikki.org](https://kaikki.org/), [Wiktionary copyright](https://en.wiktionary.org/wiki/Wiktionary:Copyrights), [Wikimedia June 2023 transition](https://meta.wikimedia.org/wiki/Terms_of_use/Creative_Commons_4.0_Update) | Structured **JSONL** bulk dump via [kaikki.org](https://kaikki.org/dictionary/Assyrian%20Neo-Aramaic/index.html) (`scripts/refresh_kaikki.py`) | **7,331** entries, 6,013 unique headwords, 12,102 senses, 144,859 forms (Oct 30, 2026 local dump) | **100% baseline** (already ingested) | **Ingest Candidate** *(Active baseline; add UI attribution)* |
| **Maclean (1901)** — *A Dictionary of the Dialects of Vernacular Syriac* | Eastern NENA / Vernacular Syriac (`aii` core: Urmia, Mosul Plain, Kurdistan, NW Persia; plus comparative notes from Zakho Jewish, Ṭur ʿAbdin, Maʿlula) | **Public Domain** — published 1901 by Clarendon Press (Oxford); author A. J. Maclean died 1943 (>80 yrs ago, PD in US pre-1929 and life+70 jurisdictions). *Note:* modern commercial reprints (e.g., Gorgias Press) hold new typography/editorial rights only. Links: [Archive.org (Harvard/Google)](https://archive.org/details/adictionarydial00maclgoog), [Archive.org alt](https://archive.org/details/adictionary_maclean), [Syri.ac](https://syri.ac/node/2065) | Scanned PDF, EPUB, ABBYY GZ, raw OCR text (multi-column print, **heavy OCR noise** on Syriac + diacritics). No authoritative clean JSON/XML dump verified yet; [ashur-git/Assyrian-Dictionaries](https://github.com/ashur-git/Assyrian-Dictionaries) tracks community digitization efforts | xxiv + **334 pages** (multi-column); roughly **~8,000–12,000+** headwords/sub-entries *(unverified exact count; pending OCR parse)* | **Medium–high gap fill** for vernacular dialectal variants, 19th-c. idioms, Kurdistan/Hakkari/Urmia regional senses absent from Wiktionary. Filter out non-`aii` comparative notes (`tru`/Western/Jewish) | **Ingest Candidate** *(Pilot OCR + QA required before full ingest)* |
| **Oraham (1943)** — *Oraham's Dictionary of the Stabilized and Enriched Assyrian Language and English* | Standard/literary & vernacular Eastern Assyrian (`aii`, Urmia-influenced standard + coined/classical revivals) | **Likely Public Domain (US)** — published 1943 (Chicago: Consolidated Press) with copyright notice; requires 28th-year renewal in **1971** under 1909 US Copyright Act. Initial search shows no renewal in Stanford Copyright Renewal Database index; author A. J. Oraham (1898–c. 1953, ~73 yrs since death). **Action required:** verify exact 1971 USCO renewal & death date before full redistribution. Links: [Archive.org (`orahamsdictionar0000alex`)](https://archive.org/details/orahamsdictionar0000alex), [Stanford CRD](https://exhibits.stanford.edu/copyrightrenewals) | Scanned book on Internet Archive (PDF/EPUB/ABBYY GZ/OCR text; **verify open download vs. Controlled Digital Lending borrow status**). Multi-column layout (`page` + column `a`/`b`); Syriac OCR quality is historically poor | **~590 pages**, **~21,000** words reported in bibliographic sources | **Very high gap fill** (~3× Kaikki's headword count); strong literary, formal, technical, and 1940s stabilized vocabulary. **Watch out** for archaic/revived classicalisms mixed with spoken `aii` | **Ingest Candidate** *(Conditional on renewal verification + OCR/QA pilot)* |
| **AssyrianLanguages.org** (Sureth Dictionary) | Primarily Eastern Suret (`aii`) with French & English glosses | **Restricted / Copyrighted** — footer asserts `© Association Assyrophile de France`; no CC/open license or bulk download terms published. Aggregates entries from **Oraham (1943)**, **Maclean (1901)**, **Bailis Shamun**, **Yoab Benjamin (Lishani)**, and others. Links: [Sureth portal](https://www.assyrianlanguages.org/sureth/), [Index](https://www.assyrianlanguages.org/sureth/list.php) | Web search/browse HTML only; **no official open API or downloadable dump** | Large aggregated lexicon *(not crawled/measured per policy; commonly cited as the largest online Sureth lookup)* | Likely covers most of Kaikki + Oraham + Maclean + modern Bailis Shamun terms — **high value, but legally blocked without permission** | **Outreach Needed** *(Do NOT scrape)* |
| **Beth Mardutho SEDRA** (Syriac Electronic Data Research Archive) | **Classical Syriac (`syc`)** — *not* Eastern Suret (`aii`) | **CC BY-NC 4.0** (data); embedded library texts keep their own licenses. **Incompatible** with CC BY-SA 4.0 mixing due to NonCommercial (NC) restriction! Explicitly forbids crawling/scraping. Links: [API docs](https://sedra.bethmardutho.org/about/api), [Bulk Downloads](https://sedra.bethmardutho.org/bulk) | Weekly bulk **JSONL.gz** (`words`, `lexemes`, `roots`, `definitions.json`, XSD) + Sedra IV API | **~36,000** lexemes, **~65,000** word forms, **~3,400** roots (`syc`) | Out of `aii` scope; Classical cognates/roots only (risks polluting everyday Suret search with archaic `syc` meanings) | **Future Reference Only** *(Do NOT mix with CC BY-SA `aii`)* |
| **UD_Assyrian-AS** (Uppsala Assyrian Treebank) | Modern Standard Assyrian (`aii`) | **CC BY-SA 4.0** (compatible with Wiktionary/Kaikki). Links: [Universal Dependencies](https://universaldependencies.org/treebanks/aii_as/index.html), [GitHub](https://github.com/UniversalDependencies/UD_Assyrian-AS) | Structured **CoNLL-U** (tokenized, lemmatized, POS, UD syntax) | **57** sentences, **453** tokens | Tiny; not a dictionary source. Useful for supplementary example sentences or tokenizer/morphological eval | **Ingest Candidate** *(Low priority — eval/examples only)* |
| **Matla-Mar-Audo** (Assyrian Digital Language Consortium) | Modern Assyrian / Syriac (`aii` proverbs & literary stories) | **MIT License** (permissive; compatible with CC BY-SA 4.0). Links: [Hugging Face](https://huggingface.co/datasets/Assyrian-Digital-Language-Consortium/Matla-Mar-Audo) | Structured Hugging Face text dataset (proverbs/stories, e.g., *Matla d-Sirbwa w-Shikwana*) | Small–medium text corpus *(exact token count unverified)* | Not a bilingual dictionary; potential future source for idiom/example enrichment or semantic eval pairs | **Ingest Candidate** *(Low priority — examples/corpus only)* |
| **Cambridge NENA Database** (`nena.ames.cam.ac.uk`) & Semitics Lab repos | Diverse **NENA dialects** (Christian & Jewish villages across Iraq, Iran, Turkey; includes Eastern Suret varieties alongside non-`aii` dialects) | **Mixed / Academic Copyright** — main portal displays `© Faculty of Asian & Middle Eastern Studies, University of Cambridge`; related GitHub tooling/Text-Fabric repos use **MIT**; companion Open Book Publishers monographs use **CC BY 4.0 / CC BY-NC 4.0**. Links: [NENA DB](https://nena.ames.cam.ac.uk/), [Cambridge Semitics Lab Text-Fabric](https://github.com/CambridgeSemiticsLab/nena_tf) | Web database + research Text-Fabric corpora (phonetic transcription, glossed narratives, dialect metadata — **not** standard Syriac orthography) | Hundreds of recorded/transcribed texts across dozens of NENA dialects | High linguistic accuracy for spoken dialects, but transcribed in scholarly Latin/IPA rather than vocalized Syriac; verify per-subcorpus license | **Outreach Needed** *(Do NOT scrape web portal)* |
| **PanLex** | Multilingual incl. `aii` (Assyrian Neo-Aramaic) | **CC0 1.0** for PanLex DB/structure, **but aggregated third-party sources carry heterogeneous licenses** (PanLex preserves source provenance metadata). Links: [PanLex](https://panlex.org/), [PanLex License](https://panlex.org/license) | SQL/JSON/CSV dumps & API; translation pairs only (no rich POS/morphology/vocalized forms) | Varies per snapshot *(exact `aii` open-source-only count unverified)* | High risk of license laundering or circular overlap with Wiktionary/Kaikki unless filtered strictly to verified open/PD `source` rows | **Do Not Use** *(Unless filtered strictly by audited open source IDs)* |
| **Kaikki / Wiktionary — Classical Syriac (`syc`)** | Classical Syriac (`syc`) | **CC BY-SA 4.0** (same as `aii` Kaikki). Link: [Category:Classical Syriac lemmas](https://en.wiktionary.org/wiki/Category:Classical_Syriac_lemmas) | Structured JSONL on Kaikki / Wiktionary dumps | **~2,635** lemma entries reported in Wiktionary category *(plus inflected forms)* | Distinct historical language (`syc`), NOT modern Suret (`aii`). Etymology links already appear inside `aii` Kaikki entries | **Future Reference Only** *(Do NOT mix into default `aii` search)* |
| **Kaikki / Wiktionary — Turoyo (`tru`)** | Turoyo / Surayt (`tru`, Central Neo-Aramaic) | **CC BY-SA 4.0**. Link: [Category:Turoyo lemmas](https://en.wiktionary.org/wiki/Category:Turoyo_lemmas) | Wiktionary category / Kaikki *(small/minimal coverage compared to `aii`/`syc`)* | Small *(exact Kaikki dump count not verified)* | Mutually distinct branch (Central vs. Northeastern Neo-Aramaic; different phonology & grammar) | **Future Reference Only** *(Do NOT mix into default `aii` search)* |
| **Kaikki / Wiktionary — Chaldean Neo-Aramaic (`cld`)** | Chaldean Neo-Aramaic (`cld`, NENA closely related to `aii`) | **CC BY-SA 4.0**. Link: [Category:Chaldean Neo-Aramaic](https://en.wiktionary.org/wiki/Category:Chaldean_Neo-Aramaic) | Wiktionary category *(minimal standalone coverage in standard dumps; many terms cross-referenced under `aii`)* | Very small *(exact Kaikki dump count not verified)* | Closest sister variety to `aii`; still excluded from default `aii` search until a future multi-dialect ADR explicitly enables dialect badges & facets | **Future Reference Only** *(Do NOT mix into default `aii` search)* |
| **Surayt-Aramaic Online (SAOP / `surayt.com`)** | Turoyo / Surayt (`tru`) | **CC BY 4.0** (compatible with CC BY-SA 4.0 with attribution). Link: [surayt.com](https://textbook.surayt.com/) | Web portal / XML / HTML pedagogical materials | Course lexicon & dialogues | Wrong language branch (`tru`, Central Neo-Aramaic) for `aii`-first phase | **Future Reference Only** *(Do NOT mix into default `aii` search)* |

---

## 3. Per-Source Technical Notes, OCR Risks & Caveats

### Kaikki / English Wiktionary (`aii`)
- **Attribution requirement:** Because Wikimedia transitioned to **CC BY-SA 4.0** in June 2023, any public deployment displaying Kaikki/Wiktionary definitions must provide:
  1. Credit to **Wiktionary contributors** and **Kaikki.org (Tatu Ylönen / Wiktextract)**
  2. A link to the **CC BY-SA 4.0** license (`https://creativecommons.org/licenses/by-sa/4.0/`)
  3. A link back to the original entry/source URL when practical, and an indication of modifications (e.g., rule-based transliteration via `AIITranslit.py`, term extraction, deduplication)
  4. **ShareAlike rule:** Adapted/merged Wiktionary datasets redistributed externally must remain under CC BY-SA 4.0 (or compatible). **Public Domain (Maclean/Oraham), CC0, MIT, and CC BY 4.0** data can legally be combined with CC BY-SA 4.0 data as long as provenance per sense is preserved and the combined derivative is distributed under CC BY-SA 4.0.
- **Academic citation:** Tatu Ylönen, *Wiktextract: Wiktionary as Machine-Readable Structured Data*, LREC 2022 (requested by Kaikki).
- **Current gap in Lishana UI:** Neither `app/components/HitComponent.tsx` nor `app/word/[id]/page.tsx` currently renders Wiktionary/Kaikki CC BY-SA attribution. Fixing this should happen ahead of or alongside any multi-source ingestion.

### Maclean (1901) — Vernacular Syriac
- **Orthographic & dialect caveats:**
  - Uses East Syriac (*Madnkhaya*) vocalization conventions from late-19th-century Anglican Mission printing in Urmia.
  - Combines **core `aii` vernacular** (Urmia, Salamas, Hakkari, Mosul Plain) with **comparative notes** from Western Syriac/Turoyo (`tru`), Maʿlula (`amw`), and Jewish Neo-Aramaic varieties. An ingestion parser **must tag/filter dialect labels** and exclude non-`aii` sub-notes from default search results.
  - Contains abbreviations (`U.` Urmia, `Tkh.` Tkhuma, `Alq.` Alqosh, `Z.` Zakho, etc.) that need a clean mapping table to Lishana's `dialect_tags` facet.
- **OCR noise risk:** Automated ABBYY/Archive.org OCR on 1901 Syriac diacritics (*zqāpā*, *pṯāḥā*, *zlāmā*, *rukkākhā*/*quššāyā* dots) is **not reliable enough for direct ingestion**. Expect high error rates on vowel points and similar glyphs (e.g., `ܪ`/`ܕ`, `ܟ`/`ܒ`, `ܝ`/`ܢ`). A vision-LLM or custom Syriac OCR + dictionary-format parser + human-sampled QA gate is required.

### Oraham (1943) — Stabilized & Enriched Assyrian
- **Legal double-check (mandatory before full ingest):**
  - Confirm in the **1971 *Catalog of Copyright Entries* / Stanford Copyright Renewal Database** that no renewal was filed for `A. J. Oraham` / *Oraham's Dictionary* (published 1943 in Chicago).
  - Confirm **A. J. Oraham's exact death date** (secondary biographical sources report **c. 1953**, placing 70 years post-mortem at **Jan 1, 2024**; verify via primary record for international peace of mind).
  - Check whether the Archive.org item `orahamsdictionar0000alex` is open bulk download or **Controlled Digital Lending (borrow-only)**; never bypass borrowing controls. Look for public-domain library scans (e.g., unencumbered university/community PDFs) if CDL-restricted.
  - Do **not** pull Oraham's text from `assyrianlanguages.org` — their typed/proofread digital transcription may carry independent compilation/selection/correction rights or Terms of Use restrictions.
- **Lexical caveats:**
  - Explicitly blends spoken vernacular with "stabilized and enriched" literary/revived Classical forms. Tagging `source_id: "oraham-1943"` and `register` / `source_note` per sense ensures users can distinguish modern everyday speech from 1940s literary coinages.
  - Same Syriac OCR challenges as Maclean (1901), plus tighter two-column English+Syriac typesetting.

### Why CC BY-NC 4.0 (SEDRA) Is Strictly Incompatible with Kaikki
- **ShareAlike conflict:** Creative Commons explicitly treats **CC BY-NC** and **CC BY-SA** as **incompatible** for adapted/merged datasets. You cannot impose a NonCommercial restriction on CC BY-SA 4.0 Wiktionary data, nor strip NC from SEDRA data.
- Even if kept in a strictly separate non-merged UI tab, Lishana's approved policy for Spike S4 is **strict open/PD only** (`aii`-first), so SEDRA stays **Future Reference Only / Do Not Mix**.

---

## 4. Recommended Next Steps & Outreach Checklist

### Phase 0 — Compliance Hygiene (No New Sources)
- [ ] Add visible **CC BY-SA 4.0 attribution** to Wiktionary contributors & Kaikki.org (with link to license and original source) in Lishana's footer and `/word/[id]` detail page.
- [ ] Review and accept/revise [ADR-0004](../adr/0004-multisource-provenance-and-ingestion.md) (`@JosephTamras` sign-off required per `AGENTS.md`).

### Phase 1 — Public-Domain Verification & Pilot (`aii` Only)
- [ ] **Oraham (1943) legal check:** Verify 1971 US Copyright Office renewal absence (Stanford CRD / *Catalog of Copyright Entries*), confirm author death year (c. 1953), and confirm an open (non-CDL) scan source.
- [ ] **Maclean (1901) pilot:** Pull ~100–200 sample entries from the Harvard/Archive.org scan (`adictionarydial00maclgoog`), benchmark OCR/vision extraction accuracy on vocalized Syriac + English glosses + dialect abbreviations, and measure true overlap vs. the 7,331 Kaikki entries.
- [ ] **No direct import yet:** Output candidate pilot records as inspectable JSONL with per-sense provenance (`source_id`, `source_license`, `source_version`, `attribution_url`, `source_entry_ref`), never bypassing the `tests/search_eval.py` gate or ADR-0001 alias swap.

### Phase 2 — Outreach Checklist (High-Value Restricted Sources)
- [ ] **Association Assyrophile de France (`assyrianlanguages.org`):**
  - Contact via the Sureth dictionary portal.
  - Ask specifically: (a) Which underlying dictionaries have been digitized into structured form? (b) Are **Maclean (1901)** and **Oraham (1943)** digital transcriptions available under an open license (CC BY / CC BY-SA / PD) with attribution? (c) Would they grant written permission for Lishana (non-commercial? open-source? CC BY-SA compatible?) to ingest modern entries attributed to Bailis Shamun / Yoab Benjamin?
- [ ] **Bailis Shamun / Modern Suret Lexicographers:**
  - Confirm rights and licensing terms for modern digitized glosses if `assyrianlanguages.org` cannot sublicense them independently.
- [ ] **Cambridge NENA / Semitics Lab (`nena_tf`):**
  - Verify per-subcorpus license for open-access `aii` village varieties (e.g., Urmi, Barwar, Qaraqosh) in the MIT-licensed Text-Fabric repo before considering any phonetic/example enrichment.
- [ ] **Beth Mardutho (Future Reference Only):**
  - Only pursue if a future ADR expands Lishana to `syc` etymology/cognates **and** either obtains a CC BY / CC BY-SA license waiver or stores SEDRA strictly isolated from CC BY-SA data.

### Phase 3 — Explicitly Deferred (Future ADR Required)
- Multi-dialect / multi-language expansion (`cld`, `tru`, `syc`) — requires a new `/grill-me` session, UX design for dialect badges/toggles, and an ADR superseding ADR-0004's `aii`-only default scope.
