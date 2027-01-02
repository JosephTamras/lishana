# ADR-0005: IPA-Driven Synthetic TTS Architecture

- **Status:** Proposed
- **Date:** 2027-01-02
- **Issue:** [#18](https://github.com/JosephTamras/lishana/issues/18)
- **Supporting Research:** [Spike S7 — IPA-to-TTS Feasibility](../spikes/S7-ipa-to-tts-feasibility.md)

## Context
Lishana learners frequently request pronunciation audio for Assyrian Neo-Aramaic (Suret) dictionary entries, but:
1. The Oct 30, 2026 Kaikki dump (`7,331` entries) contains **0 audio recordings**.
2. Meta's `facebook/mms-tts-aii`, `facebook/mms-tts-syc`, and `facebook/mms-tts-tru` Hugging Face models return **HTTP 401** (verified 2027-01-02).
3. Desktop/mobile browsers ship no native `aii`/`syr` Web Speech API voice, and falling back to Arabic or English voices on Syriac script misrepresents Assyrian pronunciation.
4. Authentic native-speaker recordings covering thousands of dictionary entries are unlikely in the foreseeable future.
5. **Kaikki IPA coverage is remarkably strong:** **7,032 / 7,331 entries (95.9%)** carry IPA transcriptions (**10,253** sound objects; **8,989** unique normalized IPA strings), with `Standard` (68.5%), `Urmia` (17.1%), and `Nineveh Plains` (9.8%+) accounting for **95.4%**.
6. Precedent: [sharrukin.io](https://www.sharrukin.io/assyrian-dictionary/) successfully provides Assyrian pronunciation audio by feeding Kaikki/Wiktionary IPA into a speech synthesis model, meaning upstream Wiktionary IPA fixes automatically improve audio over time.

## Decision (Proposed)
1. **Use IPA-driven synthetic TTS as the primary pronunciation audio path**, feeding sanitized Kaikki IPA directly into a phoneme-capable engine (shortlisted for A/B listening evaluation in Spike S7: **Azure AI Speech `ar-IQ`**, **Amazon Polly Neural `ar-AE`**, and self-hosted **Piper `ar_JO-kareem-medium`**). Do **not** fall back to Arabic/English Web Speech API voices on raw Syriac text.
2. **Default to `Standard` Eastern Suret** while preserving dialect labels (`Urmia`, `Nineveh Plains`, etc.) from day 1 wherever Kaikki provides dialect-tagged IPA.
3. **Pre-generate static audio files and serve them with a versioned JSON manifest on object storage/CDN (recommended: Cloudflare R2)** rather than running an on-demand synthesis endpoint or shipping client-side WASM/ONNX models:
   - Manifest keyed by **deterministic SHA-1 document ID ([ADR-0002](0002-deterministic-ids.md)) → dialect label → content-addressed audio filename (`sha1(normalized_ipa)[:12].mp3`)**.
   - Identical normalized IPAs share a single audio file (~12.3% dedup savings; ~44–79 MB total depending on codec).
   - **Zero breaking Typesense schema changes**; zero new browser API key scopes.
   - Gate frontend playback behind a feature flag (`NEXT_PUBLIC_ENABLE_TTS_AUDIO`).
4. **Always display explicit provenance disclosure** (e.g., an `"IPA-synthesized"` badge/tooltip) distinguishing synthetic pronunciation from authentic native-speaker recordings, and clearly stating the dialect label.
5. **Require native-speaker A/B listening approval** on Spike S7's 27-word stress-test set (covering `ħ`, `ʕ`, `θ`, `ð`, `x`/`ɣ`, `q`, `tˤ`, `sˤ`, `zˤ`, `rˤ`, `ʃˤ`, `lˤ`, `pˤ`, `dˤ`, `ʔ`, gemination `Cː`, `‿`, `t͡ʃ`/`d͡ʒ`/`ʒ`, and multi-dialect contrasts) **before** running full batch synthesis or turning on the feature flag.

## Consequences
### Positive
- Delivers pronunciation audio for up to **95.9%** of entries without waiting years for crowdsourced recordings.
- Zero Typesense schema migration; compatible with atomic alias swaps ([ADR-0001](0001-versioned-typesense-aliases.md)) and deterministic `/word/[id]` URLs ([ADR-0002](0002-deterministic-ids.md)).
- Negligible recurring cost: **\$0/mo** storage/egress within Cloudflare R2 free tier, **\$0** incremental refresh cost for ~200 new/changed entries per Kaikki dump.
- Upstream Wiktionary IPA corrections automatically trigger re-synthesis of only the changed SHA-1 IPA hashes.
- Leaves the manifest schema ready to seamlessly override individual `(word_id, dialect)` entries with authentic native-speaker recordings later (`source: "native"` vs `"ipa-synthesized"`).

### Negative & Risks
- **Acoustic approximation risk:** Arabic-trained TTS engines do not natively model non-Arabic Suret emphatics (`rˤ`, `ʃˤ`, `pˤ`, `lˤ`, `bˤ`, `θˤ`), schwa (`ə`), or word-final consonant gemination (`Cː`), and **91.7%** of Kaikki entries omit primary stress (`ˈ`).
- **Licensing / TOS verification:** Cloud TTS static-audio redistribution terms (Azure/AWS) and Piper's `AliMokhammad/arabicttstrain` voice dataset license must be confirmed before production launch. (eSpeak NG / Piper engine are GPL-3.0, relevant if distributed/linked rather than used purely to generate static audio.)
- **Upstream IPA quality:** Any error or malformed bracket/punctuation in Wiktionary/Kaikki IPA propagates into the audio clip (mitigated by strict normalization + `"IPA-synthesized"` disclosure + feedback loop).
- **299 entries without IPA** (including all 124 roots) will intentionally show no play button rather than guessing pronunciation.

## Rollback Plan
- Disable playback immediately by flipping `NEXT_PUBLIC_ENABLE_TTS_AUDIO=false` (zero backend/Typesense impact).
- Content-addressed audio files and versioned manifests allow instant rollback to a prior manifest version (`v1` → `v0`) without overwriting cached clips.
- If a specific engine fails native-speaker quality standards during the prototype, swap engines cleanly by re-running the offline batch script into a new manifest prefix; the frontend contract does not change.
