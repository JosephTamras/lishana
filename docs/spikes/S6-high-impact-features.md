# Spike S6: Research & Propose 5 High-Impact Features for Lishana

- **Issue:** [#19](https://github.com/JosephTamras/lishana/issues/19)
- **Date:** 2027-01-02
- **Dataset audited:** Oct 30, 2026 Kaikki Assyrian Neo-Aramaic JSONL (`7,331` valid entries, `0` skipped for missing senses)
- **Repo baseline:** `origin/master` (`4469b49`), Typesense alias `assyrian_dictionary` → `assyrian_dictionary_20261231_v2`, deterministic SHA-1 IDs ([ADR-0002](../adr/0002-deterministic-ids.md))
- **Status:** Complete (research & proposal only — no app code or Typesense changes)

---

## Executive Summary

Auditing the actual `7,331` Kaikki entries against Lishana's current Next.js UI and `scripts/typesense-helper.py` pipeline surfaced three major insights that shaped our ranking:

1. **High-value structured data is already stored in Typesense documents but poorly rendered (or broken):**
   - `/word/[id]` currently dumps **`7,626` meta-forms** (`no-table-tags`, `aii-conj`, `aii-infl-noun/*`) and **`34,791` raw `error-unrecognized-form` labels** verbatim in a flat `Related Forms` grid.
   - `sounds` carries multi-dialect IPA for **`2,129` entries (29.0%)**, yet `Urmia` (`1,665`) and `Nineveh Plains` (`867`) live in `sounds.note` rather than `sounds.tags`.
2. **All 5 top features require zero breaking Typesense schema changes.** Every field they need (`forms`, `sounds`, `canonical_form`, `roots`, `senses.examples`, `topics`, `etymology_text`) is already returned inside Typesense documents via `documents:search`.
3. **Valuable Kaikki fields are currently dropped at ingest time:** `derived` (`2,201` entries, **30.0%**), `related` (`949` entries, **12.9%**), and structured `etymology_templates` (`6,511` entries, **88.8%**) are not copied by `transform_record()` — making them the strongest bonus candidate to pair with [#6](https://github.com/JosephTamras/lishana/issues/6) (Semitic root explorer).

### Ranked Top-5 Feature Shortlist

| Rank | Feature | User Value | Data Readiness (Oct 2026 dump, `n = 7,331`) | Complexity | Schema Impact | Autonomy Tier |
| ---: | --- | --- | --- | --- | --- | --- |
| **1** | **Interactive verb & noun paradigm tables** *(+ meta-form cleanup)* | Very High — fixes visible garbage labels & delivers `Pealim`-style learning UX | **1,160 / 1,281 verbs (90.6%)** full `aii-conj` tables (avg `50.0` forms); **2,571 / 3,491 nouns (73.6%)** full `aii-infl-noun` tables (avg `19.4` forms); **801 / 876 adj (91.4%)** `>=3` forms | Low–Medium | None for UI *(optional ingest cleanup later, non-breaking)* | `autonomy:auto` *(flag tense labels for native review)* |
| **2** | **Word of the Day & shareable preview cards** (`/word/[id]/opengraph-image`) | High — daily habit + viral sharing in diaspora chats | **1,390 (19.0%)** "Gold" entries (non-phrase + vocalized + IPA + example + etymology — ~3.8 yrs daily); **6,031 (82.3%)** "Silver" entries (no example required) | Medium *(OG Syriac shaping check required)* | None | `autonomy:auto` *(v1 static seed + card; `/grill-me` if adding bots/curation)* |
| **3** | **Syriac script & vowel-diacritic helper** *(word breakdown + mini-guide)* | High — unlocks reading vocalized Suret for heritage speakers | **7,185 (98.0%)** canonical forms vocalized (`8` core marks in `U+0730`–`U+074A` + `U+0308` syame & 5 other combining marks); **0 (0.0%)** raw `word` lemmas vocalized | Low–Medium | None | `autonomy:auto` |
| **4** | **Dialect comparison view** *(Standard / Urmia / Nineveh Plains + minor)* | High — directly answers *"whose Suret is this?"* with authentic non-blended IPA | **7,032 (95.9%)** have IPA; **2,129 (29.0%)** have `>=2` dialect-labeled IPAs (`Standard` `6,859`, `Urmia` `1,665`, `Nineveh Plains` `867`, `Tyari` `57`, `Barwari` `52`); **425 (5.8%)** have all 3 major dialects | Low (entry card) / Medium (global filter) | None for `/word/[id]` *(clean `dialects` facet needs non-breaking ingest)* | Split: `autonomy:auto` for `/word/[id]` card; **`/grill-me`** for global dialect filter/preference |
| **5** | **Quick practice quiz & "Build your streak" mode** *(zero-account `localStorage`)* | High retention — turns passive lookups into active recall | **6,457 (88.1%)** non-phrase vocalized + phonetic; **903 (12.3%)** across `160` topics; **3,691 (50.3%)** rooted (smart distractors); **1,644 (22.4%)** w/ examples (future cloze) | Medium–High | None *(uses ADR-0002 SHA-1 IDs)* | **Needs `/grill-me`** (`autonomy:needs-approval`, shares surface/schema with [#11](https://github.com/JosephTamras/lishana/issues/11)) |

---

## Ecosystem Benchmark

| Platform | Strengths | Gap Lishana Can Own |
| --- | --- | --- |
| **Mamlal / Iqranita / AssyrianPhonetics** (`yonan.org`, Sargis Yonan) | Daily Assyrian Wordle (`Mamlal`) built on Kaikki/Wiktionary data proved strong diaspora habit loops; complementary root flashcards (`Iqranita`) & phonetic utility | Fast full-entry reference dictionary with paradigms, dialect IPA, and root families. Lishana should **complement** `Mamlal` (meaning recall, root/dialect exploration), not clone Wordle. |
| **AssyrianLanguages.org** | Gold-standard historical/dialectal lexicon repository powering many community apps | Modern mobile-first UX, instant diacritic-insensitive + semantic search, shareable per-word links, interactive paradigms. |
| **Syriac.io / Oromoyo.ai** | Consumer AI/TTS tools promoting Syriac | No documented public developer API/pricing for Eastern Suret TTS (tracked in [#18](https://github.com/JosephTamras/lishana/issues/18)). |
| **Learn Assyrian / Learn Assyrian Aramaic (iOS)** | Guided alphabet/vowel lessons, quizzes, native audio, and explicit **"don't blend dialects"** framing | Web-first, zero-install, zero-account reference + micro-practice tied to live dictionary entries. |
| **Pealim / Sefaria / Dicta** *(Semitic best-in-class)* | `Pealim`: grouped verb conjugation matrices + root-radical highlighting. `Sefaria`: interlinked word/text context. `Dicta`: automatic diacritization & lemmatization. | Bringing `Pealim`-style grouped paradigms + clean vocalization breakdowns to Assyrian Neo-Aramaic is completely open white space. |

---

## Dataset Readiness Audit (Oct 30, 2026 Kaikki Dump)

Read-only audit executed against `scripts/data/kaikki.org-dictionary-AssyrianNeoAramaic.jsonl` using `AssyrianSchema.transform_record()` from `scripts/typesense-helper.py`:

- **Total JSONL lines:** `7,331` (`0` skipped for missing senses; `7,331` valid Typesense docs)
- **Top parts of speech:** `noun` `3,491` (47.6%), `verb` `1,281` (17.5%), `adj` `876` (11.9%), `name` `795` (10.8%), `adv` `213` (2.9%), `intj` `140` (1.9%), `root` `124` (1.7%), `phrase` `88` (1.2%), `num` `87` (1.2%), `prep` `78` (1.1%), `pron` `60` (0.8%), other `98` (1.3%)
- **Entry structure:** `phrases` (`is_phrase=true`) `852` (11.6%), `multi-sense` (`senses_count >= 2`) `2,818` (38.4%), `senses.qualifier` `80` (1.1%)

### Feature-by-Feature Coverage Matrix

| Data Dimension | Exact Count | % of 7,331 | Key Breakdown & Caveats |
| --- | ---: | ---: | --- |
| **Semitic roots** (`roots`) | `3,691` | **50.3%** | `1,083` unique roots; `724` have `>=2` entries, `510` have `>=3`, `285` have `>=5`, `55` have `>=10`. Largest families: `ܚ ܘ ܕ` (`30`), `ܫ ܪ ܐ` (`20`), `ܥ ܒ ܪ` (`20`), `ܩ ܕ ܡ` (`18`), `ܩ ܘ ܡ` (`17`), `ܥ ܒ ܕ` (`17`), `ܛ ܘ ܒ` (`17`). |
| **IPA (`sounds.ipa`)** | `7,032` | **95.9%** | `2,212` (30.2%) have `>=2` IPA strings; `6,933` (94.6%) have dialect-labeled IPA; **`2,129` (29.0%)** have `>=2` distinct dialect-labeled IPAs. |
| **Dialect IPA labels** | `6,859` Standard | **93.6%** | `Standard` is in `sounds.tags` (`7,023` rows). Regional dialects live in **`sounds.note`**: `Urmia` (`1,665` entries / 22.7%), `Nineveh Plains` (`867` / 11.8%), `Tyari` (`57` / 0.8%), `Barwari` (`52` / 0.7%), `Bohtan` (`18`), `Bakhdede` (`14`). Overlaps: `Standard + Urmia` alone (`1,145`), `Standard + Nineveh Plains` alone (`371`), **all three `Standard + Urmia + Nineveh Plains` (`425`, 5.8% total; `365` with no other dialects)**. |
| **Forms — All entries** | `7,328` | **100.0%** | `>=3` non-canonical forms: `4,977` (67.9%); `>=5`: `3,841` (52.4%); `>=10`: `3,803` (51.9%); avg `18.8` non-canonical forms/entry. **Noise:** `7,626` meta-forms (`table-tags` `3,813`, `inflection-template` `3,813`), `7,235` `romanization` rows. Only `421` (5.7%) entries carry `alternative`/dialect form tags. |
| **Forms — Verbs (`n=1,281`)** | `1,280` | **99.9%** | `>=3`: `1,200` (93.7%); `>=5`: `1,161` (90.6%); **`>=10`: `1,160` (90.6%)**; avg **`50.0`** non-canonical forms/verb. **Critical caveat:** `34,758` verb form rows carry `error-unrecognized-form` (see detailed breakdown below). |
| **Forms — Nouns (`n=3,491`)** | `3,491` | **100.0%** | `>=3`: `2,773` (79.4%); `>=5`: `2,576` (73.8%); **`>=10`: `2,571` (73.6%)**; avg **`19.4`** non-canonical forms/noun (`possessed-form`, `absolute`, `construct`, `emphatic`, `singular`, `plural`). |
| **Forms — Adjectives (`n=876`)** | `876` | **100.0%** | `>=3`: `801` (91.4%); `>=5`: `14` (1.6%); avg `3.1` non-canonical forms (`feminine`, `plural`, `romanization`). |
| **Examples (`senses.examples`)** | `1,644` | **22.4%** | `3,617` total examples: `3,616` have Syriac `text`, `3,434` have `roman`, `3,444` have `english`/`translation`. |
| **Etymology (`etymology_text`)** | `6,642` | **90.6%** | `6,511` (88.8%) also carry structured `etymology_templates`: `cog` (`4,934`), `aii-root` (`3,682`), `inh` (`1,463`), `inh+` (`973`), `der` (`1,368`), `lbor` (`449`), `bor` (`415`), `bor+` (`373`), `calque` (`172`), `doublet` (`144`). Top source langs: Aramaic `arc` (`2,363` inh + `114` der), Classical Syriac `syc` (`413` lbor + `176` bor + `76` slbor), Proto-Semitic `sem-pro` (`255` der + `63` inh), Akkadian `akk` (`239`), Arabic `ar` (`212` bor + `79` calque + `45` der), Greek `grc` (`207`), Persian `fa` (`102`), Biblical Hebrew `hbo` (`97`), Kurdish `kmr` (`57`), Ottoman Turkish `ota` (`48`), English `en` (`45` calque), Sumerian `sux` (`40`). |
| **Topics (`topics`)** | `903` | **12.3%** | `160` clean semantic topics: `sciences` (`400`), `natural-sciences` (`239`), `lifestyle` (`195`), `medicine` (`174`), `human-sciences` (`146`), `religion` (`128`), `physical-sciences` (`122`), `linguistics` (`114`), `anatomy` (`112`), `mathematics` (`104`), `grammar` (`93`), `Christianity` (`83`), `biblical` (`80`), `engineering` (`73`), `business` (`62`), `astronomy` (`57`), `government` (`55`), `media` (`53`), `politics` (`53`), `computing` (`49`). |
| **Categories (`categories`)** | `6,853` | **93.5%** | `2,423` unique, **heavily polluted by Wiktionary maintenance tags**: `Assyrian Neo-Aramaic entries with incorrect language header` (`6,251`), `Pages with entries` (`5,997`), `Pages with 1 entry` (`4,877`). Do **not** expose raw `categories` as filter chips in [#4](https://github.com/JosephTamras/lishana/issues/4). |
| **Syriac vowel/diacritic marks** | `7,185` | **98.0%** | `canonical_form` has Syriac script for `7,331` (100.0%) and diacritics for `7,185` (98.0%). Raw `word` lemma has **`0` (0.0%)** diacritics. Remaining `146` unvocalized canonicals are mostly short pronouns (`ܗ̇ܘ`, `ܗ̇ܝ`), clitics (`ܘ-`, `ܒ-`), characters (`ܠ`), or roots. |
| **Synonyms / Antonyms** | `2,172` / `435` | **29.6%** / **5.9%** | Indexed & rendered as clickable search links (fixed in #14). |
| **Audio / Usage notes / Homophones** | `0` / `0` / `27` | **0.0%** / **0.0%** / **0.4%** | Confirms [#18](https://github.com/JosephTamras/lishana/issues/18): zero audio exists in Kaikki. |
| **Dropped Kaikki fields** *(not in `transform_record()`)* | `2,201` / `949` | **30.0%** / **12.9%** | `derived` (`2,201` entries, e.g., `ܟܲܠܒܵܐ` → `ܟܲܠܒܘܿܢܵܐ` "puppy", `ܟܲܠܒܵܝܵܐ` "canine", `ܟܲܠܒܘܼܬ݂ܵܐ` "rabies", `ܟܲܠܒܵܐ ܕܡܲܝ̈ܵܐ` "otter") and `related` (`949` entries), plus `inflection_templates` (`3,790`, 51.7%). |

### Exact Combining-Mark Distribution on `canonical_form` (NFD)

| Codepoint | Unicode Name | Occurrences | Linguistic Role in Eastern Suret |
| --- | --- | ---: | --- |
| `U+0735` | `SYRIAC ZQAPHA DOTTED` | `8,842` | Long `/ɑː/` (*zqapa*, two stacked angled dots) |
| `U+0732` | `SYRIAC PTHAHA DOTTED` | `3,501` | Short `/a/` (*ptakha*, dot above + dot below) |
| `U+073C` | `SYRIAC HBASA-ESASA DOTTED` | `2,629` | `/iː/` / `/uː/` (*khevasa / esasa* dot below; paired with `yodh`/`waw`) |
| `U+0742` | `SYRIAC RUKKAKHA` | `2,478` | Soft/fricative dot below `begadkepat` (`ܒ݂` /v,w/, `ܓ݂` /ɣ/, `ܕ݂` /ð/, `ܟ݂` /x/, `ܦ݂` /f/, `ܬ݂` /θ/) |
| `U+0738` | `SYRIAC DOTTED ZLAMA HORIZONTAL` | `1,660` | Short `/ɪ/`–`/ɛ/` (*zlama pshiqa*) |
| `U+0739` | `SYRIAC DOTTED ZLAMA ANGULAR` | `1,542` | Long `/eː/` (*zlama qashya*) |
| `U+073F` | `SYRIAC RWAHA` | `854` | `/oː/` (*rwakha*, dot above `waw`) |
| `U+0308` | `COMBINING DIAERESIS` *(outside `U+0730`–`U+074A`!)* | `273` | **Syame** — plural marker (e.g., `ܒܹܝܬ݂ ܡܲܝ̈ܵܐ`) |
| `U+0747` | `SYRIAC OBLIQUE LINE ABOVE` | `198` | **Talqana** / silent-letter marker (e.g., `ܩܵܕ݇ܡ`, `ܚܲܕ݇ܒ݂ܫܲܒܵܐ`) |
| `U+0330` | `COMBINING TILDE BELOW` | `117` | Modified consonants (e.g., emphatic/affricate) |
| `U+032E` | `COMBINING BREVE BELOW` | `79` | Modified/loanword consonants |
| `U+0307` / `U+0323` / `U+0303` | Dot above / dot below / tilde | `20` / `12` / `4` | Grammatical disambiguation (`ܗ̇ܘ` / `ܗ̇ܝ`) & rare diacritics |

---

## Detailed Evaluation of the Top 5 Features

### 1. Interactive Verb & Noun Paradigm Tables *(Rank #1)*

- **Why it won:** Highest combined learner impact and lowest risk — and it immediately fixes an **active, embarrassing UI defect** on `/word/[id]` where users currently see `no-table-tags`, `aii-conj`, `aii-infl-noun/m`, and `error-unrecognized-form, first-person, masculine, singular` rendered as flat cards across `3,812` entries (`52.0%` of the entire dictionary!).
- **Data reality & critical `aii-conj` discovery:**
  - `1,160` verbs share a remarkably consistent Wiktionary `aii-conj` ordering. Inspecting `ܐܵܟ݂ܹܠ` (`56` forms) confirms what `error-unrecognized-form` hides:
    - **Active / agent noun** (`4` forms: m.sg, m.pl, f.sg, f.pl — e.g., `ܐܵܟ݂ܘܿܠܵܐ` "eater")
    - **Instance noun / nomen vicis** (`2` forms: sg, pl — e.g., `ܐ݇ܟ݂ܵܠܬܵܐ`)
    - **Preterite / past tense** (`12` forms: m 1s–3p, f 1s–3p — labeled `past`)
    - **Non-past / subjunctive (`qaṭel` stem)** (`12` forms: m 1s–3p, f 1s–3p — labeled `error-unrecognized-form`, `2,317` total rows split with resultative)
    - **Resultative participle / stative (`qṭil` stem)** (`12` forms: m 1s–3p, f 1s–3p — e.g., `ܐ݇ܟ݂ܝܼܠܸܢ`, also labeled `error-unrecognized-form`)
    - **Imperative** (`4` forms: m.sg, m.pl, f.sg, f.pl) + **Gerund** + **Noun-from-verb** + **Passive participle** (`4` forms)
  - On **nouns** (`2,571` full `aii-infl-noun` tables, e.g., `ܟܲܠܒܵܐ`, `29` forms): possessed forms (`ܟܲܠܒܝܼ` "my dog" vs `ܟܲܠܒ݂ܝܼ̈` "my dogs") carry **identical tags** (`['first-person', 'possessed-form', 'singular']`) — they are distinguished only by **positional block** (singular-noun block before plural-noun block) and/or `syame` (`U+0308`)!
- **Concrete UX / technical sketch:**
  - Build pure helper `app/lib/paradigms.ts` that:
    1. Filters out `table-tags`, `inflection-template`, `canonical`, and duplicate `romanization` rows.
    2. Groups **verbs** into tabbed/collapsible compact matrices: *Present / Non-past*, *Past (Preterite)*, *Resultative*, *Imperative*, and *Participles & Verbal Nouns* (`m`/`f` × `1s..3p`), showing Syriac + phonetic + scholarly `roman`.
    3. Groups **nouns** into *Core forms (singular / plural / gender)*, *States (emphatic / construct / absolute)*, and *Possessed suffixes (Singular noun vs Plural nouns)*.
    4. Groups **adjectives** into a clean 3-cell strip (`Masculine`, `Feminine`, `Plural`).
    5. Falls back gracefully to a deduplicated pill grid for non-standard forms (`alternative`, `stem`, irregular multi-word verbs like `ܝܵܗ݇ܒ݂ܹܠ ܘܫܵܩܹܠ`).
  - Zero Typesense schema change (`forms` with `tags` is already returned). Optionally add a follow-up non-breaking cleanup in `scripts/typesense-helper.py` to stop indexing `table-tags`/`inflection-template` meta-rows.
- **Overlap:** Complements [#7](https://github.com/JosephTamras/lishana/issues/7) (copy buttons on paradigm cells) and [#6](https://github.com/JosephTamras/lishana/issues/6) (root explorer links).
- **Risks / non-goals:** Do *not* rely purely on tag names without verifying block order or `syame`; do *not* invent synthetic conjugated forms for the `120` verbs missing `aii-conj` tables. Have a native Suret speaker confirm final English tense labels (`Non-past / Present-Subjunctive`, `Resultative`) during PR review.
- **Autonomy:** `autonomy:auto` (non-breaking UI + unit tests on real verb/noun fixtures).

### 2. Word of the Day & Shareable Preview Cards *(Rank #2)*

- **Why it won:** Transforms Lishana from a pull-only lookup tool into a daily community discovery experience. Sharing `/word/[id]` links in WhatsApp, iMessage, Instagram, or Discord currently renders a generic `"Lishana"` metadata card because `app/word/[id]/page.tsx` is a client component with no `generateMetadata` or `opengraph-image`.
- **Data readiness:**
  - **Gold pool** (non-phrase + vocalized + IPA + `>=1` example + etymology): **`1,390 / 7,331` (19.0%)** — enough for **3.8 years** without repeating a word.
  - **Silver pool** (non-phrase + vocalized + IPA + etymology or root): **`6,031 / 7,331` (82.3%)**.
  - **Bronze pool** (non-phrase + vocalized + phonetic): **`6,457 / 7,331` (88.1%)**.
  - Deterministic SHA-1 IDs ([ADR-0002](../adr/0002-deterministic-ids.md)) guarantee shared permalinks stay valid across Kaikki refreshes.
- **Concrete UX / technical sketch:**
  - Split `app/word/[id]/page.tsx` into a thin Server Component wrapper (`generateMetadata` pulling `word` via `fetchWordById` for dynamic `<title>`, `<meta description>`, OpenGraph tags) + existing client view component.
  - Add `app/word/[id]/opengraph-image.tsx` (`1200×630` card: Syriac headword, phonetic, POS/root badge, top English gloss, Lishana wordmark).
  - Add a compact **Word of the Day** card below the example query chips on the centered home page (`/`), picking deterministically by UTC date from a curated static JSON allowlist (avoiding awkward/NSFW/archaic Wiktionary entries or raw inflection glosses).
- **Critical technical caveat (must verify before shipping):** Next.js `ImageResponse` / Satori has **known limitations with RTL cursive script shaping** (Syriac letters can render disconnected or left-to-right without HarfBuzz). Test actual `Noto Sans Syriac Eastern` glyph shaping in `ImageResponse` immediately during implementation; if Satori breaks cursive joining, use either `@napi-rs/canvas` / Resvg+HarfBuzz in a Node Route Handler or render pre-verified SVG/PNG assets with Playwright/Canvas at build time rather than shipping broken Syriac text.
- **Overlap:** Complements `JosephTamras/Mamlal` (daily Assyrian word ritual) and [#7](https://github.com/JosephTamras/lishana/issues/7) (copy/share link button).
- **Risks / non-goals:** Avoid auto-selecting unvetted words (Wiktionary includes vulgar terms, given names, and botanical Latinisms). No push notifications, email digests, or X/Instagram bots in v1.
- **Autonomy:** `autonomy:auto` for `generateMetadata` + Word of the Day home card + tested OG image route (if adding editorial curation workflows or social bots, run `/grill-me` first).

### 3. Syriac Script & Vowel-Diacritic Helper *(Rank #3)*

- **Why it won:** One of the biggest real-world barriers for Assyrian diaspora learners is that they *speak* Suret fluently at home but cannot decode **Eastern vowel diacritics** (`zqapha`, `pthaha`, `zlama`, `rukkakha`, `syame`). Because **`98.0%`** of Lishana's canonical headwords are vocalized while **`0.0%`** of raw `word` lemmas are vocalized, Lishana is uniquely positioned to teach reading in-place.
- **Concrete UX / technical sketch:**
  - **On `/word/[id]`:** Add a subtle **"Show vowels / Break down letters"** toggle (or expandable drawer) next to the headword that:
    - Toggles vocalized vs unvocalized Syriac side-by-side (`ܟܲܠܒܵܐ` ↔ `ܟܠܒܐ`) so learners build unvocalized reading confidence.
    - Decomposes the headword right-to-left into letter tiles showing each base consonant, its attached vowel/pronunciation mark (name, Unicode badge, sound hint), and silent-letter markers (`U+0747`).
  - **Standalone `/guide/script` page:** Compact interactive reference chart of the 22 Syriac letters + the **11 diacritics actually used in the Kaikki dump** (the 8 `U+0730`–`U+074A` marks plus `U+0308` syame, `U+0330`, `U+032E`), each linking to live example searches (`/?q=...`).
  - Zero schema or ingest changes — pure TypeScript Unicode NFD decomposition on the client.
- **Data caveats:** Include `U+0308` (`COMBINING DIAERESIS` / *syame*, `273` occurrences) and `U+0330`/`U+032E` alongside `U+0730`–`U+074A`, and handle silent-letter `U+0747` (`198` occurrences, e.g., `ܩܵܕ݇ܡ`). Do not blindly assume 1-to-1 correspondence between a diacritic tile and `AIITranslit` English syllables without clearly labeling it as a letter-and-mark breakdown.
- **Overlap:** Pairs cleanly with [#7](https://github.com/JosephTamras/lishana/issues/7) (virtual Syriac keyboard) and [#8](https://github.com/JosephTamras/lishana/issues/8) (Spike S3: `AIITranslit` accuracy audit — any phonetic rule fixes found there automatically improve the helper).
- **Risks / non-goals:** Keep Eastern (Madnkhaya) Suret scope strictly focused; do not mix Serto/Western vowel marks (`U+0730`, `U+0733`, etc.) in v1.
- **Autonomy:** `autonomy:auto`.

### 4. Dialect Comparison View *(Rank #4)*

- **Why it won:** Dialect identity is deeply meaningful to Assyrian learners — *"Standard"* Wiktionary IPA often differs sharply from spoken Urmian or Nineveh Plains Suret (e.g., `ܟܲܠܒܵܐ`: Standard `[kal.bɑː]` vs Nineveh Plains `[kal.bɑː]` vs Tyari `[kæl.bɑː]` vs Urmia `[t͡ʃæl.bɑː]` / `[t͡ʃæl.vɑː]`; `ܐܸܡܵܐ`: Standard `[ˈʔɪm.mɑː]` vs Urmia `[jɪmma]`; `ܩܵܕ݂ܹܡ`: Standard `[qɑːðeːm]` vs Urmia `[qɑːdɪmː]`). Showing dialects side-by-side without blending them earns immediate community trust.
- **Data readiness & shape caveat:**
  - `2,129 / 7,331` (**29.0%**) entries have `>=2` distinct dialect-labeled IPA entries.
  - `425 / 7,331` (**5.8%**) include **all three major dialects** (`Standard`, `Urmia`, `Nineveh Plains`); `1,145` have `Standard + Urmia` only; `371` have `Standard + Nineveh Plains` only.
  - **Parser caveat:** `Standard` is stored in `sounds.tags`, whereas `Urmia`, `Nineveh Plains`, `Tyari`, `Barwari`, `Bohtan`, and `Bakhdede` are stored in **`sounds.note`**. Also, the faceted `dialect_tags` field mixes grammatical labels (`plural`, `singular`, `masculine`, `feminine`) with dialects.
  - Only `421 / 7,331` (**5.7%**) entries have dialect/alternative-tagged `forms` (mostly `alternative`), so v1 should be framed honestly as **Dialect Pronunciation (IPA) Comparison**, not dialect-parallel spelling tables.
- **Concrete UX / technical sketch:**
  - **Phase 1 (`autonomy:auto`, zero schema change):** Replace the flat chip row in `/word/[id]`'s Pronunciation section with a clean **Dialect Comparison Table/Grid** grouped by normalized region (`Standard`, `Urmia`, `Nineveh Plains`, `Tyari`, `Barwari`, other), keeping `singular`/`plural` sub-labels distinct and showing an explicit subtle footnote when only `Standard` IPA is available. Add copy buttons for each IPA string (aligns with [#7](https://github.com/JosephTamras/lishana/issues/7)).
  - **Phase 2 (`status:needs-grill`):** Optional global dialect preference/filter on search + clean `dialects` facet field in `scripts/typesense-helper.py` (excluding grammatical tags) + canonical dialect terminology added to `docs/GLOSSARY.md`.
- **Overlap:** Aligns with [#4](https://github.com/JosephTamras/lishana/issues/4) (facet filters), [#7](https://github.com/JosephTamras/lishana/issues/7) (copy IPA), and [#18](https://github.com/JosephTamras/lishana/issues/18) (Option D interim pronunciation UX).
- **Risks / non-goals:** Per `AGENTS.md`, expanding scope to *other languages* (Chaldean `cld`, Turoyo `tru`, Classical Syriac `syc`) or elevating one dialect as "default" globally requires `autonomy:needs-approval` + `/grill-me`.
- **Autonomy:** **Phase 1 (`/word/[id]` IPA table):** `autonomy:auto`. **Phase 2 (global dialect preference/facet):** `autonomy:needs-approval` (`status:needs-grill`).

### 5. Quick Practice Quiz & "Build Your Streak" Mode *(Rank #5)*

- **Why it won:** Zero-account daily practice keeps learners coming back between lookups and gives immediate value to the **deterministic SHA-1 IDs** adopted in [ADR-0002](../adr/0002-deterministic-ids.md).
- **Data readiness:**
  - `6,457 / 7,331` (**88.1%**) single-word vocalized entries with phonetic transliteration.
  - `903 / 7,331` (**12.3%**) entries tagged across `160` clean semantic `topics` for themed 5-question decks (e.g., `anatomy`, `medicine`, `religion`, `astronomy`, `computing`, `lifestyle`).
  - `3,691 / 7,331` (**50.3%**) rooted entries enable tricky "same-root" distractors in advanced mode, and `1,644` (**22.4%**) entries with `3,617` examples enable future fill-in-the-blank drills.
- **Concrete UX / technical sketch:**
  - Add `/practice` (linked subtly from home & Word of the Day) offering a 60-second **5-question session** (Syriac → English or Phonetic → English), persisted entirely in `localStorage` (`{ streak, lastCompletedDate, seenWordIds, savedWordIds }`) sharing the exact storage contract planned in [#11](https://github.com/JosephTamras/lishana/issues/11).
  - Pull questions from a curated core deck or `topics` filter (`is_phrase:=false`), avoiding raw `form-of`/`alt-of` senses (`430` + `160` sense tags!) as quiz prompts.
  - Include a subtle *"Want a daily Syriac Wordle? Try Mamlal"* ecosystem link instead of rebuilding Wordle.
- **Overlap:** Heavily overlaps with **[#11](https://github.com/JosephTamras/lishana/issues/11)** (saved words, recent lookups, flashcards, zero-result analytics). Must be designed **together** in one `/grill-me` session so Lishana doesn't ship two competing `localStorage` schemas or learning routes.
- **Risks / non-goals:** New product surface; risk of poor quiz quality if obscure Wiktionary glosses or `form-of` entries leak into random draws; no accounts, cloud sync, or leaderboards in v1.
- **Autonomy:** **Needs `/grill-me`** (`autonomy:needs-approval`, `status:needs-grill`).

---

## Notable Candidates Considered & Deferred

| Candidate | Data Signal | Verdict |
| --- | --- | --- |
| **Derived / Related Word Families + Structured Etymology Lineage** *(surfaced by this audit!)* | **`derived`: `2,201 / 7,331` (30.0%)**, **`related`: `949` (12.9%)**, **`etymology_templates`: `6,511` (88.8%)** — currently **dropped** in `transform_record()`. E.g., `ܟܲܠܒܵܐ` links to `ܟܲܠܒܘܿܢܵܐ` ("puppy"), `ܟܲܠܒܵܝܵܐ` ("canine"), `ܟܲܠܒܘܼܬ݂ܵܐ` ("rabies"), `ܟܲܠܒܵܐ ܕܡܲܝ̈ܵܐ` ("otter"); etymology tags distinguish native Aramaic (`2,363`) vs Classical Syriac (`665`), Akkadian (`239`), Arabic (`336`), Greek (`207`), Persian (`102`), Kurdish (`57`), Sumerian (`40`). | **Strongest bonus candidate — defer & fold into [#6](https://github.com/JosephTamras/lishana/issues/6) `/grill-me`.** Fills the gap for the `49.7%` of entries *without* a Semitic root tag. Requires an additive `transform_record()` update + alias-swapped refresh (no breaking schema change). |
| **Register & Transitivity Badges** (`transitive`, `intransitive`, `figuratively`, `formal`, `colloquial`, `slang`) | Present in `senses.tags` (`transitive` `700`, `intransitive` `360`, `figuratively` `160`, `formal` `91`, `literary` `89`, `colloquial` `77`, `slang` `62`, `dialectal` `139`). | **Tiny quick win** — bundle as a small polish PR alongside Feature #1 (paradigm tables) or [#4](https://github.com/JosephTamras/lishana/issues/4). |
| **Multi-source Dictionary Expansion & Cross-Language Search** (`syc`, `cld`, `tru`, Oraham, Maclean, AssyrianLanguages.org) | Tracked in [#9](https://github.com/JosephTamras/lishana/issues/9) (Spike S4). | **Deferred** until licensing & deduplication matrix is complete (`autonomy:needs-approval`). |
| **Embedding Model Upgrade for 3+ Word Semantic Search** | Tracked in [#10](https://github.com/JosephTamras/lishana/issues/10) (Spike S5); current `ts/all-MiniLM-L12-v2` scores `2/5 (40%)` on semantic queries. | **Separate spike** — orthogonal to learner-facing UX features here. |
| **Assyrian TTS / Pronunciation Audio** | Tracked in [#18](https://github.com/JosephTamras/lishana/issues/18); `0 / 7,331` Kaikki audio; MMS-TTS models return HTTP 401. | **Blocked on audio sourcing**; Feature #4 (dialect IPA table) + [#7](https://github.com/JosephTamras/lishana/issues/7) (copy buttons) provide the honest interim UX. |

---

## Recommended Build Order

1. **Quick Wins (`autonomy:auto`, zero schema change — ship first):**
   - **Feature #1:** Interactive verb & noun paradigm tables *(eliminates `no-table-tags` / `error-unrecognized-form` bug immediately)*.
   - **Feature #4 (Phase 1):** Dialect-grouped IPA comparison table on `/word/[id]` *(cleanly reads both `sounds.tags` and `sounds.note`)*.
   - *(Parallel existing ready/backlog issues: [#4](https://github.com/JosephTamras/lishana/issues/4) POS + clean `topics` filter chips — skipping raw `categories`; [#7](https://github.com/JosephTamras/lishana/issues/7) virtual Syriac keyboard + copy buttons; [#8](https://github.com/JosephTamras/lishana/issues/8) `AIITranslit` accuracy audit.)*
2. **Medium Builds (`autonomy:auto`, zero schema change — ship second):**
   - **Feature #3:** Syriac script & vowel-diacritic breakdown toggle + `/guide/script` mini-guide.
   - **Feature #2:** `generateMetadata` + Word of the Day card + tested `/word/[id]/opengraph-image` *(verify HarfBuzz/cursive shaping first!)*.
3. **Needs `/grill-me` (`autonomy:needs-approval` — align before coding):**
   - **Feature #5 + [#11](https://github.com/JosephTamras/lishana/issues/11):** Unified zero-account learning spec (saved words, flashcards, daily streak quiz, shared `localStorage` schema, `Mamlal` cross-link, analytics scope).
   - **Bonus ingest enhancement + [#6](https://github.com/JosephTamras/lishana/issues/6):** Semitic root explorer (`/root/[root]`) *plus* surfacing dropped Kaikki `derived`/`related` lists and etymology origin badges.
   - **Feature #4 (Phase 2):** Global dialect preference/filtering and clean `dialects` facet field in `scripts/typesense-helper.py`.

---

## Draft Follow-Up GitHub Issues (Not Yet Filed)

> Ready for owner review — per spike guardrails, none of these issues have been created automatically.

### Draft A — Grouped verb & noun paradigm tables on `/word/[id]`
- **Suggested labels:** `type:feature`, `autonomy:auto`, `status:ready`
- **Summary:** Replace the flat `Related Forms` grid on `/word/[id]` with structured paradigm tables for `aii-conj` verbs (`1,160` entries) and `aii-infl-noun` nouns (`2,571` entries), stripping `table-tags` (`3,813`) and `inflection-template` (`3,813`) meta-rows and mapping positional `error-unrecognized-form` verb blocks (`34,758` rows) to readable labels (Non-past / Resultative / Active Noun / Instance Noun) plus singular-vs-plural noun possessed blocks.
- **Acceptance criteria:** Zero `no-table-tags`, `aii-conj`, or `error-unrecognized-form` strings visible in UI; unit tests covering `ܐܵܟ݂ܹܠ`, `ܗܵܘܹܐ`, `ܟܲܠܒܵܐ`, and an adjective; Playwright check on mobile + desktop; native-speaker label sanity check noted in PR.

### Draft B — Dialect-grouped IPA comparison view on `/word/[id]` (Phase 1)
- **Suggested labels:** `type:feature`, `autonomy:auto`, `status:ready`
- **Summary:** Group `sounds` with `ipa` into a clean regional table (`Standard`, `Urmia`, `Nineveh Plains`, `Tyari`, `Barwari`, etc.), normalizing tags from both `sounds.tags` and `sounds.note` while keeping `singular`/`plural` qualifiers visible.
- **Acceptance criteria:** `ܟܲܠܒܵܐ`, `ܐܸܡܵܐ`, and `ܩܵܕ݂ܹܡ` render distinct regional rows; entries with only `Standard` IPA stay compact; unit tests for dialect grouping parser.

### Draft C — Syriac script & vowel-diacritic breakdown helper + `/guide/script`
- **Suggested labels:** `type:feature`, `autonomy:auto`, `status:backlog`
- **Summary:** Add a vocalized ↔ unvocalized toggle and letter-by-letter Eastern diacritic breakdown on `/word/[id]` covering `U+0730`–`U+074A` plus `U+0308` (*syame*), `U+0330`, `U+032E`, and `U+0747` (*talqana*), paired with a `/guide/script` reference page linked to live example searches.
- **Acceptance criteria:** Correctly decomposes combining marks in NFD; zero TypeScript/lint/build warnings; mobile RTL tap targets `>=44px`.

### Draft D — Word of the Day home card, `generateMetadata`, & shareable OG cards
- **Suggested labels:** `type:feature`, `autonomy:auto`, `status:backlog`
- **Summary:** Add server-side `generateMetadata` on `/word/[id]`, a deterministic UTC-date **Word of the Day** card on `/` drawn from a vetted allowlist of "Gold" entries (`1,390` candidates), and `/word/[id]/opengraph-image` — with an explicit early spike check verifying Eastern Syriac cursive shaping in Next.js `ImageResponse` (or using a HarfBuzz-backed renderer fallback).
- **Acceptance criteria:** Shared `/word/[id]` links display word headword, phonetic, and top gloss in OG metadata; rendered OG image passes visual cursive-shaping inspection (no disconnected letters or floating vowels).

### Draft E — Surface dropped Kaikki `derived`/`related` words & etymology origin tags *(pairs with #6)*
- **Suggested labels:** `type:feature`, `autonomy:needs-approval`, `status:needs-grill`
- **Summary:** Extend `transform_record()` (additive, alias-swapped per [ADR-0001](../adr/0001-versioned-typesense-aliases.md)) to retain `derived` (`2,201` entries, 30.0%), `related` (`949` entries, 12.9%), and structured source-language tags from `etymology_templates` (`6,511` entries, 88.8%), and design unified word-family UX alongside [#6](https://github.com/JosephTamras/lishana/issues/6) (`/root/[root]`).

### Draft F — Unified zero-account streak quiz & saved words *(expand/merge with #11)*
- **Suggested labels:** `type:feature`, `autonomy:needs-approval`, `status:needs-grill`
- **Summary:** Fold Feature #5 (5-question quick quiz + `localStorage` daily streak, filtering out `form-of`/`alt-of` senses and linking out to `Mamlal`) into the existing [#11](https://github.com/JosephTamras/lishana/issues/11) `/grill-me` design session so saved words, flashcards, and streak practice share one clean client storage schema.

### Cross-reference note for existing open issue [#4](https://github.com/JosephTamras/lishana/issues/4)
- Use `pos` + `topics` (`160` clean topics across `903` entries) for filter chips — **exclude** raw `categories` (`6,251` entries carry Wiktionary maintenance strings like `Assyrian Neo-Aramaic entries with incorrect language header`).
