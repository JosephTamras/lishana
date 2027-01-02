# Spike S7 — IPA-to-TTS Feasibility for Assyrian Neo-Aramaic (Suret)

- **Issue:** [#18 — Add Assyrian Neo-Aramaic (Suret) text-to-speech / pronunciation audio](https://github.com/JosephTamras/lishana/issues/18)
- **Status:** Complete (Feasibility Spike — no app code, live Typesense changes, or audio generation infra yet)
- **Date:** 2027-01-02
- **Related ADR:** [ADR-0005: IPA-Driven TTS Architecture (Proposed)](../adr/0005-ipa-driven-tts-architecture.md)
- **Dataset Audited:** Local Kaikki Assyrian Neo-Aramaic dump (`Last-Modified: Fri, 30 Oct 2026 22:57:16 GMT`, 7,331 entries, read-only)

---

## 1. Executive Summary & Recommendation

Because Kaikki contains **0 audio recordings**, Meta's `facebook/mms-tts-aii` / `syc` / `tru` checkpoints return **HTTP 401**, browsers ship no native `aii`/`syr` Web Speech voice, and authentic native-speaker recordings are unlikely at scale soon, **feeding Kaikki's IPA transcriptions directly into a phoneme-capable TTS engine** is the most viable primary path for Lishana — following the public precedent set by [sharrukin.io](https://www.sharrukin.io/assyrian-dictionary/).

### Recommended Path
1. **Primary engine candidates for a 27-word A/B listening prototype:**
   - **Cloud #1 — Azure AI Speech (`ar-IQ-BasselNeural` / `ar-IQ-RanaNeural`)** using SSML `<phoneme alphabet="ipa">`: Iraqi Arabic shares the closest phoneme inventory to Eastern Suret (including `p`, `t͡ʃ`, `ɡ`, `q`, `ħ`, `ʕ`, `x`, `ɣ`, `θ`, `ð`, `tˤ`, `sˤ`, `ʔ`, `ʃ`, `ʒ`, `eː`, `oː`). One-time synthesis of all 8,989 deduplicated IPAs fits near/inside the F0 free tier (500k billed chars/mo) or costs **~\$0–\$9** total.
   - **Cloud #2 — Amazon Polly Neural (`ar-AE`, `Hala` / `Zayd`)** using SSML `<phoneme alphabet="ipa">`: explicitly documents `ʕ`, `ħ`, `θ`, `ð`, `q`, `sˤ`, `tˤ`, `dˤ`, `x`, `ɣ`, `ʔ`, `p`, `d͡ʒ`, `ʃ`. SSML tags are **not billed** by Polly, so all 10,253 pairs (~88k bare IPA chars) are **\$0 within the 1M-char/mo free tier** (or **~\$1.41–\$1.60** paid). Test carefully for `eː`/`oː`/`t͡ʃ`/`ɡ`/`v`/`ʒ` approximation.
   - **Self-hosted #3 — Piper (`ar_JO-kareem-medium` ONNX)** bypassing eSpeak G2P with direct `phoneme_id_map` injection: **55 of 61** distinct Kaikki characters map 1-to-1 verbatim (the other 6 are strip/normalize punctuation or 23 rare vowel variants). Zero API cost and full offline reproducibility, though naturalness/emphasis accuracy and the source dataset license (`AliMokhammad/arabicttstrain`) must be verified before production use.
2. **Do NOT use:**
   - **Google Cloud TTS (`ar-XA`)**: Arabic is not officially supported for SSML `<phoneme>` tag overrides.
   - **Kokoro-82M (out of the box)**: Its default 178-token vocabulary omits `ħ`, `ʕ`, and `ˤ` (requires fine-tuning/embedding expansion).
   - **Browser Web Speech API fallback**: Never pass Syriac script to Arabic/English voices — it produces misleading pronunciation.
   - **eSpeak NG formant voice as primary UX**: Robotic quality; keep only as a potential debug/phoneme verification reference.
3. **Delivery & storage architecture:** **Pre-generated static Opus (+ MP3 fallback or mono MP3 32–48 kbps) audio files** stored in **Cloudflare R2** (10 GB/mo free, **\$0 egress forever**), served with a **versioned JSON manifest** keyed by **deterministic SHA-1 word ID ([ADR-0002](../adr/0002-deterministic-ids.md)) + normalized dialect tag**, deduplicated by normalized IPA hash so identical pronunciations are synthesized and stored once (~44–62 MB total for the entire dictionary). **Zero breaking Typesense schema changes.**
4. **Dialect default & disclosure:** **Standard Eastern Suret** default, with optional dialect selector/badges (`Urmia`, `Nineveh Plains`, etc.) from day 1, and an explicit UI disclosure badge: **"IPA-synthesized"** (not a native recording).

---

## 2. Precedent: How `sharrukin.io` Approaches Assyrian Pronunciation

Publicly observable behavior and documentation for [sharrukin.io](https://www.sharrukin.io) (and its companion Assyrian Phonetic Tool):
- Compiles thousands of Assyrian Neo-Aramaic entries derived from Wiktionary/Kaikki dumps, displaying dialect-labeled IPA transcriptions (`Standard`, `Nineveh Plains`, etc.).
- Maps IPA/phonetic transcriptions directly to speech synthesis audio (with configurable speed/pitch controls and script toggling across Eastern/Classical/Western Syriac), requiring vocalized input or IPA rather than unvocalized abjad text.
- **Architectural upside:** Because pronunciation flows from Wiktionary/Kaikki IPA → TTS rather than static hand-recorded lists, upstream Wiktionary IPA fixes automatically improve synthesized audio on the next refresh.
- **What is NOT publicly verified:** The exact underlying TTS model/provider, voice ID, post-processing pipeline, and caching layer used by `sharrukin.io` are not publicly documented. We do not speculate or probe undocumented endpoints; Lishana should evaluate engines strictly on our own Kaikki phoneme inventory and native-speaker listening tests.

---

## 3. Kaikki Oct 2026 IPA Dataset & Phoneme Inventory Audit

Audited read-only from `scripts/data/kaikki.org-dictionary-AssyrianNeoAramaic.jsonl` (never committed; `etag: "6ae520cc-2d0e5b9"`, `47,244,729` bytes, `Last-Modified: Fri, 30 Oct 2026 22:57:16 GMT`).

### 3.1 Coverage & Sizing Metrics

| Metric | Value | Notes |
| --- | ---: | --- |
| Total dictionary entries | **7,331** | Verified unique SHA-1 IDs (ADR-0002) |
| Entries with `sounds[]` / IPA | **7,032 (95.9%)** | Only 299 entries lack IPA (incl. 124/124 `root` entries) |
| Entries with audio recordings | **0 (0.0%)** | `sound_keys`: `ipa` (10,253), `tags` (7,072), `note` (3,047), `homophone` (31) |
| Entries with `Standard` IPA | **6,859 (97.5% of IPA entries)** | 173 entries have non-Standard IPA only |
| Entries with multiple IPA entries | **2,227 (31.7% of IPA entries)** | Multi-dialect or grammatical variants |
| Total IPA sound objects | **10,253** | 125 entries contain duplicate exact IPAs |
| Unique `(doc_id, dialect_label)` pairs | **9,809** | 388 pairs have >1 IPA (+444 extra rows) |
| Unique raw IPA strings | **9,007** | **12.2% deduplication savings** |
| Unique normalized IPA strings | **8,989** | **12.3% dedup savings** after stripping outer `[ ]`/`/ /`, `.`, and `‿` |
| Total stripped IPA chars (all 10,253) | **88,145** | Mean **9.13 chars**, max **47 chars** |
| Total stripped IPA chars (dedup 8,989) | **77,931** | ~8.7 chars avg per unique pronunciation |
| Bracket format | `[...]` 10,240 · `/.../` 7 · other 6 | 6 malformed entries (e.g., `[tmaneːsar.`, `[ɡ.`, `k.]`) require sanitization |

**POS coverage:** `noun` 98.0% (3,422/3,491), `verb` 98.4% (1,261/1,281), `adj` 98.1% (859/876), `name` 98.2% (781/795), `adv` 96.2%, `intj` 96.4%, `num` 98.9%, `prep` 92.3%, `pron` 96.7%, `phrase` 75.0% (66/88), `suffix` 42.9% (6/14), `root` 0.0% (0/124 — expected, roots are consonant skeletons).

### 3.2 Dialect Distribution

Across all **10,253** IPA sound objects, there are **83 distinct combined labels** (`tags` + `note`), but the top 3 dialects cover **95.4%** (`9,777 / 10,253`):

| Dialect Label | Sound Objects | % of All IPA | Entry Role |
| --- | ---: | ---: | --- |
| `Standard` (+ `Standard, singular/plural`) | **7,023** | **68.5%** | Default primary voice |
| `Urmia` (`Urmia`: 1,747, `Urmian`: 2) | **1,749** | **17.1%** | High-value contrast (palatalization `k→t͡ʃ`, `ɡ→d͡ʒ`, `θ→t`, `ð→d`) |
| `Nineveh Plains` (incl. combined tags) | **1,006+** | **9.8%+** | Retains `ħ`, interdentals, and emphatic realizations |
| `(untagged)` | **147** | **1.4%** | Mostly loanwords / affixes |
| `Tyari` (61) / `Barwari` (60) | **121** | **1.2%** | Optional Phase 2 |
| Other micro-dialects (`Bohtan` 19, `Bakhdede` 15, `Ashiret` 20, `Diyana-Zariwaw` 8, `Hertevin` 4, `Zakho` 4, `Baz` 4, `Tkhuma` 4, etc.) | **~200** | **~2.0%** | Pass through when present; fall back UI label |

### 3.3 Exact IPA Phoneme & Symbol Inventory (61 Distinct Characters)

> **Key empirical finding — `χ` and `ʁ` do NOT appear in Kaikki `aii`:**
> Both uvular fricatives `χ` (`U+03C7`) and `ʁ` (`U+0281`) have **0 occurrences** in the entire Oct 2026 dump. Kaikki consistently transcribes those Suret consonants as velar **`x`** (`U+0078`, **1,709 pairs / 16.7%**) and **`ɣ`** (`U+0263`, **195 pairs / 1.9%**). Do **not** blindly rewrite `x`/`ɣ` without linguistic review, though acoustic realization in Arabic TTS engines is already close to Suret.

#### Tricky Suret Phonemes & Features (Frequencies Across 10,253 IPA Sound Objects)

| Feature / Symbol | Codepoint | Pairs Containing | % of 10,253 | Total Occur. | Std / Non-Std Occur. | TTS Risk & Notes |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **`ː` (length / gemination)** | `U+02D0` | **8,936** | **87.2%** | 16,944 | 12,487 / 4,457 | Vowel length (`ɑː` 5,943, `aː` 1,783, `iː` 1,621, `eː` 1,465, `oː` 977, `uː` 732) **and** consonant gemination (`Cː`: **901 pairs / 8.8%**, e.g. `nː` 107, `rː` 90, `θː` 72, `wː` 69, `ʃː` 59, `lː` 58, `mː` 56, `sː` 46, `jː` 42, `xː` 42, `qː` 39, `tː` 33, `pː` 30, `dː` 26, `ʕː` 20, `sˤː` 19, `ðː` 16, `ɣː` 15, `zː` 14, `tˤː` 13, `ʔː` 10). Plus **1,230 pairs (12.0%)** with doubled `CC`. |
| **`ɑ` (open back unrounded)** | `U+0251` | **6,110** | **59.6%** | 9,138 | 7,082 / 2,056 | Very frequent in Eastern Suret *zqāpā*; Arabic voices sometimes front it toward `a`. |
| **`ʃ` (voiceless postalveolar)** | `U+0283` | **1,868** | **18.2%** | 2,100 | 1,316 / 784 | Well supported across engines. |
| **`x` (voiceless velar fricative)** | `U+0078` | **1,709** | **16.7%** | 1,830 | 1,320 / 510 | Used instead of `χ`; well supported in Arabic voices. |
| **`ə` (schwa)** | `U+0259` | **1,601** | **15.6%** | 1,688 | 1,475 / 213 | Weak/epenthetic vowel; Arabic voices lack a native phonemic schwa and may lengthen or color it. |
| **`ʔ` (glottal stop)** | `U+0294` | **1,543** | **15.0%** | 1,594 | 980 / 614 | Well supported in Arabic voices; test medial/double (`[ˈʔɑːʔar.]`). |
| **`ˤ` (pharyngealization)** | `U+02E4` | **1,509** | **14.7%** | 1,733 | 1,145 / 588 | Critical! See breakdown below. |
| **`q` (voiceless uvular stop)** | `U+0071` | **1,291** | **12.6%** | 1,391 | 1,063 / 328 | Well supported in Arabic voices (avoid Levantine/Egyptian `q→ʔ` drift in `ar_JO`!). |
| **`θ` (voiceless dental fricative)** | `U+03B8` | **1,117** | **10.9%** | 1,161 | 926 / 235 | Supported in MSA/Iraqi/Gulf Arabic. |
| **`ʕ` (voiced pharyngeal fricative)** | `U+0295` | **916** | **8.9%** | 950 | 885 / 65 | **Top blocker for English/European TTS!** Supported in Arabic voices (`ar-IQ`, `ar-AE`, `ar_JO`). |
| **`ˈ` (primary stress)** | `U+02C8` | **846** | **8.3%** | 889 | 643 / 246 | **91.7% of entries omit stress!** TTS must apply sensible default prosody (typically penultimate in Eastern Suret). |
| **`tˤ` (emphatic `t`)** | `t`+`ˤ` | **831** | **8.1%** | 916 | — | Native Arabic emphatic (ط). |
| **`sˤ` (emphatic `s`)** | `s`+`ˤ` | **494** | **4.8%** | 558 | — | Native Arabic emphatic (ص). |
| **`ð` (voiced dental fricative)** | `U+00F0` | **446** | **4.3%** | 462 | 390 / 72 | Supported in MSA/Iraqi/Gulf Arabic. |
| **`t͡ʃ` (affricate `ch`)** | `t͡ʃ` | **360** | **3.5%** | — | mostly Urmia | `U+0361` tie bar (`͡`) appears in **595 pairs (5.8%)** — strip tie bar if an engine rejects it. Missing in MSA `arb`; native in `ar-IQ`. |
| **`ʒ` (voiced postalveolar)** | `U+0292` | **259** | **2.5%** | 287 | 40 / 247 | Mostly Urmia/loanwords. Native in Levantine/Iraqi loans. |
| **`d͡ʒ` (affricate `j`)** | `d͡ʒ` | **237** | **2.3%** | — | mostly Urmia | Supported in Arabic voices. |
| **`ɣ` (voiced velar fricative)** | `U+0263` | **195** | **1.9%** | 197 | 173 / 24 | Used instead of `ʁ`; native Arabic غ. |
| **`ħ` (voiceless pharyngeal fricative)** | `U+0127` | **171** | **1.7%** | 178 | 104 / 74 | **Top blocker for English/European TTS!** Supported in Arabic voices. |
| **`rˤ` / `ʃˤ` / `pˤ` / `zˤ` / `θˤ` / `lˤ` / `bˤ` / `dˤ` / `ðˤ`** | `C`+`ˤ` | rare–113 | <1.1% each | 119 / 76 / 19 / 14 / 10 / 9 / 3 / 1 / 1 | — | **Non-Arabic emphatics (`rˤ`, `ʃˤ`, `pˤ`, `lˤ`, `bˤ`, `θˤ`)**: Arabic TTS voices lack native training data for these and will approximate or ignore `ˤ`. |
| **`χ` / `ʁ` (uvular fricatives)** | `U+03C7`/`U+0281` | **0** | **0.0%** | 0 | 0 / 0 | Not present in Oct 2026 Kaikki `aii`. |

#### Normalization / Sanitization Artifacts Found
- **`.` (syllable dot, `U+002E`):** 3,553 pairs (4,514 occurrences), including stray trailing dots (`[ˈʔɑːʔar.]`, `[pˤoːlˤɪsˤ.]`). Strip trailing/leading dots; keep internal `.` only for engines that accept it.
- **`‿` (undertie/liaison, `U+203F`):** 844 pairs (965 occurrences), e.g., `[beθː‿kəriːheː]`. Replace with space or strip before synthesis (Azure accepts `‿`, Polly/Piper do not).
- **`͡` (tie bar, `U+0361`):** 595 pairs (663 occurrences), e.g., `t͡ʃ`, `d͡ʒ`. Strip for Piper (`phoneme_id_map` lacks `U+0361`).
- **`-` (hyphen, `U+002D`):** 63 pairs (prefixes/suffixes like `[w-]`, `[bə-]`). Decide whether to skip bare affixes or strip `-`.
- **Rare edge marks:** `̝` (up-tack below, 5 pairs, e.g. `[be̝ʕə.θɑ]`), `ʰ` (aspiration, 13 pairs), `ä` (22 pairs), `ɒ` (11 pairs), `ɫ` (1 pair), `ā` (1 pair), `ˌ` (1 pair), stray `[` / `]` (3 pairs each). Normalize deterministically in a pre-TTS sanitizer module with unit tests.

### 3.4 Meta MMS-TTS Public Availability Re-Check (2027-01-02)

Verified via public Hugging Face API (`https://huggingface.co/api/models/facebook/...`):
- `facebook/mms-tts-aii` → **HTTP 401** (not publicly accessible)
- `facebook/mms-tts-syc` → **HTTP 401** (not publicly accessible)
- `facebook/mms-tts-tru` → **HTTP 401** (not publicly accessible)
- `facebook/mms-tts-ara` → **HTTP 200** (public, CC-BY-NC-4.0 — **do not** use Arabic orthography as Assyrian)

*(Note: Individual `mms-tts-*` models that are published are CC-BY-NC-4.0, which also restricts commercial use.)*

---

## 4. TTS Engine Comparison Matrix

Cost estimates cover **one-time synthesis of the full Oct 2026 Kaikki dump** (10,253 sound objects / **8,989 deduplicated normalized IPAs**, ~78k–88k bare IPA chars) plus **monthly incremental refreshes** (~200 new/changed entries ≈ ~2k bare chars / ~12k SSML chars).

| Engine | IPA Input Method | Suret Phoneme Fidelity (esp. `ʕ`, `ħ`, `q`, `tˤ`, `sˤ`, `θ`, `ð`, `x`, `ɣ`, `t͡ʃ`, `eː`, `oː`, `p`, `v`) | Naturalness | Full Dump Cost (10,253 / 8,989 dedup) | Incremental Refresh Cost | License / Hosting | Key Caveats |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Azure AI Speech (`ar-IQ-BasselNeural` / `ar-IQ-RanaNeural`)** | SSML `<phoneme alphabet="ipa" ph="...">` (global IPA support; supports `ˈ`, `ˌ`, `.`, `ː`, `‿`) | **High (best expected fit):** `ar-IQ` natively includes `p`, `t͡ʃ`, `ɡ`, `q`, `ħ`, `ʕ`, `x`, `ɣ`, `θ`, `ð`, `tˤ`, `sˤ`, `dˤ`, `ʔ`, `ʃ`, `ʒ`, `eː`, `oː`. Non-Arabic emphatics (`rˤ`, `ʃˤ`, `pˤ`, `lˤ`) likely approximated. | **Very high** (neural) | **\$0–\$9** (F0 free tier: 500k billed chars/mo; paid Neural: \$15/1M. Note: `<phoneme>` attributes **are** billed → ~500k–600k billed chars; fits free if split over 2 months) | **\$0** (<20k chars/mo) | Commercial API (closed weights; check Azure Terms for cached static audio redistribution — generally permitted) | Verify `ar-IQ` honors `<phoneme>` strictly rather than drifting to Arabic fallback text; confirm no `q→ʔ` substitution; check Azure TOS for static caching. |
| **Amazon Polly Neural (`ar-AE`, `Hala` / `Zayd`)** | SSML `<phoneme alphabet="ipa" ph="...">` (also `x-sampa`) | **High for MSA/Gulf core:** Official `arb`/`ar-AE` tables explicitly include `ʕ`, `ħ`, `θ`, `ð`, `ðˤ`, `q`, `sˤ`, `tˤ`, `dˤ`, `x`, `ɣ`, `ʔ`, `p`, `d͡ʒ`, `ʃ`. Gaps to test: `t͡ʃ`, `v`, `ɡ`, `ʒ`, `eː`, `oː`, `ə`, `Cː`, `rˤ`/`ʃˤ`/`pˤ`. | **High** (neural bilingual voices) | **\$0** within 1M free tier/mo (12 mo new AWS) · **~\$1.41–\$1.60** paid (\$16/1M; **SSML tags are NOT billed**) | **\$0** (~2k bare chars/mo) | Commercial API (static audio storage/serving permitted) | Gulf Arabic voice accent; verify whether `eː`/`oː`/`t͡ʃ`/`v`/`ɡ` are dropped, mapped, or rejected in `<phoneme>`. Standard voice (`Zeina`) is \$4/1M (5M free/mo) if comparing. |
| **Google Cloud TTS (`ar-XA` WaveNet / Neural2 / Chirp 3: HD)** | SSML `<phoneme>` **not officially supported for `ar-XA`** | **Poor / Unreliable for raw IPA:** Docs restrict `<phoneme>` override tables to select languages; `ar-XA` relies on Arabic text + diacritics. | Very high (for Arabic text) | N/A (\$4/1M WaveNet, \$16/1M Neural2, \$30/1M Chirp 3 HD) | N/A | Commercial API | **Disqualified** for IPA-to-TTS unless Google adds official `ar-XA` IPA `<phoneme>` support. |
| **Piper (`ar_JO-kareem-medium`, ONNX)** | Bypass eSpeak G2P; pass IPA token IDs directly via `phoneme_id_map` (or `[[...]]` in eSpeak mode) | **Good symbol coverage (55/61 verbatim):** `phoneme_id_map` includes `ħ`, `ʕ`, `q`, `ˤ`, `x`, `ɣ`, `θ`, `ð`, `ʔ`, `ʃ`, `ʒ`, `ɡ`, `p`, `v`, `ɑ`, `ə`, `ɪ`, `ʊ`, `e`, `o`, `ː`, `ˈ`, `ˌ`. **Risk:** trained on Jordanian/MSA dataset (`ar_JO`) fine-tuned from `en_US-lessac`, so rare Suret phones (`eː`, `oː`, `p`, `v`, `rˤ`, `ʃˤ`) and gemination may sound English- or Jordanian-accented (`q→ʔ` risk!). | **Medium** (lightweight VITS, 16–22 kHz) | **\$0** (CPU batch on local/CI machine; 9k words in a few minutes) | **\$0** (self-hosted) | Engine: **GPL-3.0** (due to eSpeak NG linking). **Voice dataset license:** `AliMokhammad/arabicttstrain` — **must verify license** before redistribution! | Needs custom Python wrapper to inject raw IPA directly into `phoneme_id_map` (strip `‿`, `͡`, `[`, `]`; map `ä→a`, `ā→aː`). Best zero-cost offline fallback if Azure/Polly restrict caching or fail QA. |
| **Kokoro-82M** | Misaki G2P `[...]` IPA override | **Incompatible out of the box:** Default ~178-token vocab **omits `ħ`, `ʕ`, and `ˤ`**, causing OOV drops/errors on ~10–15% of Suret entries. | High (for English/supported langs) | \$0 inference (requires fine-tuning cost to expand vocab) | \$0 | **Apache 2.0** (open weights) | Viable only if fine-tuning on an Arabic/Suret phoneme corpus (community work exists, no standard drop-in checkpoint yet). |
| **eSpeak NG (CLI / WASM `espeakng.js` / `meSpeak`)** | Native `[[...]]` phoneme mnemonics (e.g., `H`=`ħ`, `A`=`ʕ`, `T`=`tˤ`/`θ`, `S`=`sˤ` in `ph_arabic`) | **Good rule-based coverage**, deterministic phoneme control, requires IPA → eSpeak Arabic mnemonic transpiler. | **Low** (robotic formant synthesis) | **\$0** (CLI batch or browser WASM) | **\$0** | **GPL-3.0** (copyleft — linking/bundling WASM in web bundle triggers GPLv3 compliance obligations!) | Too robotic for learner-facing dictionary audio; GPLv3 copyleft friction if shipped client-side. Useful only as a local phoneme debugging tool. |
| **VITS / F5-TTS / XTTS-v2 (custom self-hosted)** | VITS: native phoneme IDs. F5-TTS: grapheme bypass. XTTS: BPE subwords (poor raw IPA). | **Unknown without training data:** No public pretrained Suret/IPA checkpoint. Zero-shot English/multilingual models struggle with `ʕ`/`ħ`/`tˤ` without fine-tuning. | Potentially very high (with native speaker corpus) | GPU hosting + training pipeline (**hundreds–thousands \$/yr** or DIY GPU) | Low per-clip once hosted | Varies (MIT/CC-BY-NC/CPML) | **Deferred:** Over-engineered until a consented native-speaker dataset exists to fine-tune VITS/F5-TTS. |

---

## 5. Delivery & Storage Architecture Comparison

### Storage Sizing (All 8,989 Deduplicated Pronunciations, Avg ~1.2 s/word)
- **Opus 24 kbps mono (~5 KB/clip):** **~43.9 MB** (dedup) / ~50.1 MB (all 10,253) — best quality/size; supported in all modern browsers (Safari 15+, iOS 15+, Chrome, Firefox).
- **MP3 32–48 kbps mono (~7–9 KB/clip):** **~61–79 MB** (dedup) — universal legacy fallback.
- **MP3 64 kbps mono (~12 KB/clip):** **~105.3 MB** (dedup) / ~120.2 MB (all 10,253).
- **Recommended encoding:** Primary **Opus (`audio/webm` or `.ogg`/`.opus` — actually prefer `.mp3` 48 kbps OR `.m4a`/AAC 32 kbps if maximizing iOS/Safari compatibility without container edge cases; test `.mp3` 48 kbps vs `.opus` in Safari)**! At ~79 MB total, even 48 kbps mono MP3 is tiny and universally playable on every browser/OS with zero decoder quirks.

| Option | Latency | Monthly Operating Cost | Schema / Infra Impact | Caching & Rollback | Verdict |
| --- | --- | --- | --- | --- | --- |
| **A. Pre-generated static files + JSON manifest on CDN (Cloudflare R2)** | **Ultra-low** (<50 ms edge hit) | **\$0/mo** (R2 free tier: **10 GB** storage, **10M** Class A, **100M** Class B, **\$0 egress forever**; dictionary is <0.1 GB!) | **Zero Typesense schema break.** Key manifest by deterministic SHA-1 word `id` (ADR-0002) → `{ "Standard": "<ipa_sha1>.mp3", "Urmia": "<ipa_sha1>.mp3" }`. | **Immutable content-addressed files** (`audio/<engine-ver>/<ipa_sha1>.mp3`). Instant rollback by reverting manifest pointer. | **Recommended** |
| **B. On-demand cached synthesis API (Next.js route → cloud TTS → R2 cache)** | High cold-start (300–1,200 ms first play) | \$0–\$5/mo + API key management, rate limiting, abuse/bot protection | Requires serverless secrets, rate limiter, error/timeout handling | Harder to QA every word upfront; exposes metered endpoint | **Not recommended** for a finite 9k-word static dictionary |
| **C. Client-side WASM synthesis (`espeakng.js` or Piper WASM)** | Slow init (1–100+ MB model download on mobile) | \$0/mo | Bundles **2–65 MB** WASM/ONNX + **GPL-3.0** license review for eSpeak/Piper in frontend | Zero CDN audio files, but high mobile bandwidth & robotic quality (eSpeak) or huge cold download (Piper) | **Not recommended** |

### Proposed Manifest Design (Zero Schema Break)
```json
{
  "version": "2027-01-v1",
  "engine": "azure-ar-IQ-BasselNeural",
  "disclosure": "ipa-synthesized",
  "base_url": "https://audio.lishana.example/v1/",
  "entries": {
    "dff4dc5e32d588a0": {
      "Standard": "a1b2c3d4e5f6.mp3",
      "Nineveh Plains": "a1b2c3d4e5f6.mp3",
      "Tyari": "7f8e9d0c1b2a.mp3",
      "Urmia": "998877665544.mp3"
    }
  }
}
```
- **Deduplication by `sha1(normalized_ipa)[:12]`:** `Standard` and `Nineveh Plains` for `ܟܲܠܒܵܐ` (`[kal.bɑː]`) share a single MP3 file automatically!
- **Manifest size:** ~10k entries × ~45 bytes ≈ **~450 KB raw / ~120 KB gzipped** (or split into 16 hex-prefix shards `manifest/0.json`..`f.json` at ~8 KB each gzipped so pages fetch only the shard for the current word — zero bundle bloat!).
- **Feature-flag rollout:** Gate UI behind `NEXT_PUBLIC_ENABLE_TTS_AUDIO=false` until listening QA passes.

---

## 6. Next-Step Prototype Plan (27 Verified Stress-Test Suret Words)

Before approving any batch synthesis or UI integration, run a **controlled, offline A/B listening evaluation** comparing:
1. **Azure AI Speech** (`ar-IQ-BasselNeural` and `ar-IQ-RanaNeural`)
2. **Amazon Polly Neural** (`ar-AE`, `Hala` and `Zayd`)
3. **Piper** (`ar_JO-kareem-medium` via direct `phoneme_id_map` injection)

### 6.1 Stress-Test Word List (Real Oct 2026 Kaikki Entries)

All IDs computed with Lishana's ADR-0002 formula (`sha1(word|pos|etym|first_sense_id)[:16]`):

| # | Target Feature | Word ID | Canonical Syriac | POS | Gloss (truncated) | Kaikki IPA(s) |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `ħ` (Standard) | `06170eaf27c9b3e3` | ܫܘܼܚܬܵܐ | noun | rust, tarnish | Std `[ʃuħtaː]`; NP `[ʃuxta]` |
| 2 | `ħ` (NP vs `x` Std) | `b62aa58087c4245c` | ܚܘܼܒܵܐ | noun | love, affection | Std `[ˈxub.bɑː]`; NP `[ˈħubba]` |
| 3 | `ʕ` initial | `1e2e217195686e69` | ܥܹܐܕ݂ܵܐ | noun | feast, feast day | Std `[ʕeːʔðɑː]`; NP `[ʔeːdɑː]`; Urm `[ʔiːdɑː]` |
| 4 | `ʕː` geminated | `2282c2e17c2f66db` | ܫܵܡܹܥ | verb | to hear | Std `[ʃɑːmeʕː]`; Urm `[ʃɑm.meʔ]` |
| 5 | `θ` (Standard) | `3ea7bcb5c1ce5e0d` | ܟܲܠܒܬ݂ܵܐ | noun | female dog | Std `[kal.bəθɑː]`; Urm `[t͡ʃɑːlɪp.tɑː]` |
| 6 | `θː` + `‿` liaison | `57fd6c8608897197` | ܒܹܝܬ݂ ܟܪ̈ܝܼܗܹܐ | noun | hospital | Std `[beθː‿kəriːheː]`; Urm `[betː‿t͡ʃəriːheː]` |
| 7 | `ð` (Standard) | `5618ffdffbb448e6` | ܩܵܕ݂ܹܡ | verb | to precede | Std `[qɑːðeːm]`; NP `[qɑːðɪmː]`; Urm `[qɑːdɪmː]` |
| 8 | `ðː` geminated | `a3f206bcccc238d6` | ܐܵܚܹܕ݂ | verb | to hold, grasp | Std `[ʔɑːxeðː]` |
| 9 | `x` (Kaikki for `χ`) | `1a3d7fd9f7144572` | ܚܲܘܒܵܐ | noun | debt, obligation | Std `[ˈxɑw.bɑː]`; Urm `[ˈxoːbɑː]` |
| 10 | `xː` geminated | `545dfb38ccf8f670` | ܗܵܠܹܟ݂ | verb | to proceed, go on | Std `[hɑːlexː]` |
| 11 | `ɣ` + `ɣː` (Kaikki for `ʁ`) | `ea73fc233d1fbf4b` | ܓܝܼܓ݂ܠܵܐ | noun | wheel | Std `[ɡiɣːlɑː]` |
| 12 | `q` (Standard) | `03a2729f7fdb211b` | ܫܘܼܩܵܐ | noun | market | Std `[ʃuːqɑː]` |
| 13 | `qː` geminated | `4c89e38106647c2c` | ܫܵܒ݂ܹܩ | verb | to leave behind | Std `[ʃɑːweqː]`; Urm `[ʃɑːvɪqː]` |
| 14 | `tˤ` (Standard) | `424f4ddb594f7926` | ܝܲܫܛܵܐ | noun | oesophagus | Std `[jaʃ.tˤɑː]` |
| 15 | `tˤː` geminated | `921cc4a7144e8c00` | ܦܵܠܹܛ | verb | to escape | Std `[pɑːletˤː]` |
| 16 | `sˤ` (Standard) | `ffd1d442554e4b3e` | ܚܒ݂ܵܨܵܐ | noun | crowd, rush | Std `[xəwɑːsˤɑː]`; Urm `[xəvɑːsˤɑː]` |
| 17 | `sˤː` geminated | `e7f319629952738b` | ܬܵܪܹܨ | verb | to straighten | Std `[tɑːresˤː]`; NP `[taːrɪs]` |
| 18 | `zˤ` (NP) | `71058351a4687ee7` | ܚܵܨܹܕ݂ | verb | to reap, harvest | Std `[ħaːsˤeːð]`; NP `[ɣaːzˤɪd]` |
| 19 | `rˤ` (non-Arabic emphatic) | `d4f52175d3c0ff45` | ܒܲܗܪܵܐ | noun | light | Std `[bah.rɑː]`; NP `[behrˤa]`; Urm `[bɑːrɑː]` |
| 20 | `ʃˤ` (non-Arabic emphatic) | `81d8dc90748ed075` | ܫܪܵܓ݂ܵܐ | noun | lamp, light | Std `[ʃrɑːɣɑː]`; NP `[ʃˤrɑːjɑː]`; Urm `[ʃrɑːjɑː]` |
| 21 | `lˤ` (non-Arabic emphatic) | `48013bdec904fd92` | ܩܲܠܥܵܐ | noun | citadel, castle | Std `[qal.ʕɑː]`; Urm `[qalˤ.lˤɑː]` |
| 22 | `pˤ` (non-Arabic emphatic) | `d0ddb361aa6700a7` | ܐܲܪܒܥܵܒ݂ܫܲܒܵܐ | noun | Wednesday | Std `[ʔarb.ˈʕɑːwʃab.bɑː]`; Urm `[ʔar.pˤoːʃi.bɑː]` |
| 23 | `dˤ` (Urmia) | `0b191ddfba43cbaa` | ܝܵܕ݂ܹܥ | verb | to know | Std `[jɑːðeʕː]`; NP `[jaːðeʔ]`; Urm `[jɑd.dˤeː]` |
| 24 | `ʔ` double/medial | `31a71d3afe4cc940` | ܐܵܐܲܪ | noun | air | Std `[ˈʔɑːʔar.]`; Urm `[ˈʔɑːjar.]` |
| 25 | `t͡ʃ` vs `k` (4 dialects) | `dff4dc5e32d588a0` | ܟܲܠܒܵܐ | noun | dog, hound | Std `[kal.bɑː]`; NP `[kal.bɑː]`; Tyari `[kæl.bɑː]`; Urm `[t͡ʃæl.bɑː]` |
| 26 | `d͡ʒ` vs `ɡ` (Urmia/Std) | `821de69476af2583` | ܡܲܪܓܵܢܝܼܬ݂ܵܐ | noun | pearl | Std `[mar.ɡɑːˈniːθɑː]`; Urm `[mar.d͡ʒɑːˈniːtɑː]` |
| 27 | `ʒ` (fricative) | `7d98139e4f970fb1` | ܫ̰ܵܪ̈ܲܘܵܬ݂ܵܐ | noun | plural of ܫ̰ܵܪܹܐ | Std `[ʒɑːrawˈwɑːθɑː]` |

### 6.2 Evaluation Rubric (Pass/Fail Gate Before Full Batch)
1. **Blind native-speaker A/B test** (2–3 Eastern Suret speakers rating each clip `1–5` on **intelligibility**, **consonant accuracy**, **vowel accuracy**, **gemination/stress**, and **naturalness**).
2. **Hard pass threshold:** Mean intelligibility **≥ 4.0 / 5**, zero systematic silent drops or `q→ʔ` / `p→b` / `ʕ→ʔ` substitutions on Standard entries.
3. **API TOS & license sign-off:** Confirm selected cloud provider's terms permit serving pre-generated static audio for a free community dictionary (or confirm `AliMokhammad/arabicttstrain` dataset license if picking Piper).
4. **Go-live wiring (only after approval):**
   - Implement standalone `scripts/generate_pronunciation_audio.py` with unit-tested IPA normalizer and incremental hash cache.
   - Upload audio + sharded manifest to Cloudflare R2 bucket.
   - Add play button + dialect label + `"IPA-synthesized"` badge on `/word/[id]` (and optionally `HitComponent`) behind `NEXT_PUBLIC_ENABLE_TTS_AUDIO`.
   - Add Playwright smoke test asserting graceful fallback when audio is absent (for the 299 entries without IPA).

---

## 7. Open Questions for `@JosephTamras`
1. **Engine trial order:** Start A/B test with **Azure `ar-IQ` + Amazon Polly `ar-AE` + Piper `ar_JO-kareem-medium`**, or only 1–2 of those?
2. **Audio format:** Prefer **48 kbps mono MP3** (universal Safari/iOS compatibility, ~79 MB total) or **24 kbps Opus** (~44 MB total)?
3. **Dialect scope for v1:** Generate **all dialects** present in Kaikki (10,253 objects / 8,989 unique IPAs — minimal extra cost!), or start with **`Standard` + `Urmia` + `Nineveh Plains`** (95.4%)?
4. **Disclosure wording:** Approve `"IPA-synthesized"` vs `"Synthetic (from IPA)"` badge + tooltip linking to Wiktionary IPA source?
5. **Cloud account & bucket:** Confirm whether to use an existing Cloudflare R2 account/bucket or another static host.
