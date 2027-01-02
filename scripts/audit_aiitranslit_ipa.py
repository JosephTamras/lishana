#!/usr/bin/env python3
"""Audit scripts/AIITranslit.py accuracy against Kaikki dialect-tagged IPA.

Usage:
    python3 scripts/audit_aiitranslit_ipa.py \
        --input /path/to/kaikki.org-dictionary-AssyrianNeoAramaic.jsonl \
        [--json-out /tmp/audit.json] \
        [--top-k 20]

Normalization tiers (all compare lowercase, stress/length/boundary-stripped forms):
    Tier 1 (Strict segmental):
        Preserves initial glottal stop (ʾ), epenthetic schwa (ə), gemination,
        ḥ vs x (ḵ), and pharyngealized ṭ/ṣ vs t/s.
    Tier 2 (Convention-normalized — primary headline metric):
        Also strips word-initial ʾ (AIITranslit omits initial alaph),
        strips epenthetic ə (not written in Syriac orthography), and merges
        Standard ħ/x -> x (since Standard Assyrian merges ܚ and ܟ݂ to [x]).
    Tier 3 (Degeminated):
        Also collapses consecutive identical consonants (CC -> C) to isolate
        how much disagreement comes from AIITranslit's doubling rule and
        Wiktionary gemination notation.

Both AIITranslit['latin'] and AIITranslit['phonetic'] are evaluated independently
against the same Kaikki IPA transcriptions.
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import sys
from typing import Any, Dict, List, Optional, Tuple
import unicodedata

# Allow importing AIITranslit from the same directory as this script.
_SCRIPT_DIR = Path(__file__).resolve().parent
if str(_SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPT_DIR))

from AIITranslit import AIITranslit  # noqa: E402

DEFAULT_DATA_PATH = (
    _SCRIPT_DIR / "data" / "kaikki.org-dictionary-AssyrianNeoAramaic.jsonl"
)

# Non-lemma sound tags where the IPA represents an inflected/derived form
# rather than the canonical lemma form (evaluated separately from headline stats).
NON_LEMMA_TAGS = {"plural", "feminine", "masculine", "letter", "name"}

# Primary dialect buckets for breakdown tables.
PRIMARY_DIALECTS = ("Standard", "Urmia", "Nineveh Plains", "Tyari", "Barwari", "Untagged", "Other")

# Characters treated as vowels in the shared comparison alphabet.
COMPARISON_VOWELS = set("aeiouə")


def select_canonical_form(record: Dict[str, Any]) -> str:
    """Match scripts/typesense-helper.py canonical form selection."""
    for form in record.get("forms") or []:
        if "canonical" in (form.get("tags") or []):
            candidate = form.get("form")
            if candidate:
                return str(candidate)
    return str(record.get("word") or "")


def classify_dialect(sound: Dict[str, Any]) -> Tuple[str, str]:
    """Return (bucket, raw_label) for a Kaikki sound object."""
    tags = set(sound.get("tags") or [])
    note = (sound.get("note") or "").strip()

    if note in ("Urmia", "Urmian"):
        return "Urmia", note
    if note == "Nineveh Plains":
        return "Nineveh Plains", note
    if note in ("Tyari", "Upper Tyari", "Lower Tyari", "Tyare", "Ko-Tyare",
                "Tyari; Lower Tyari", "Tyari; Upper Tyari"):
        return "Tyari", note
    if note in ("Barwari", "Barwar", "Barwar, Nineveh Plains", "Barwar, Diyana-Zariwaw"):
        return "Barwari", note
    if note:
        # Handle "Standard, Iraqi Koine" etc. as Other unless explicitly Standard only
        return "Other", note
    if "Standard" in tags:
        return "Standard", "Standard"
    return "Untagged", "(untagged)"


def is_non_lemma_sound(sound: Dict[str, Any]) -> bool:
    tags = set(sound.get("tags") or [])
    return bool(tags & NON_LEMMA_TAGS)


def _strip_word_initial_glottal(s: str) -> str:
    return re.sub(r"(^|\s)ʾ+", r"\1", s)


def _collapse_geminates(s: str) -> str:
    out: List[str] = []
    for ch in s:
        if out and ch == out[-1] and ch not in COMPARISON_VOWELS and ch != " ":
            continue
        out.append(ch)
    return "".join(out)


def _finalize_tier(s: str, tier: int) -> str:
    s = re.sub(r"\s+", " ", s).strip()
    if tier >= 2:
        s = _strip_word_initial_glottal(s)
        s = s.replace("ə", "")
        s = s.replace("ħ", "x")
        s = s.replace("ḥ", "x")
    if tier >= 3:
        s = _collapse_geminates(s)
    return re.sub(r"\s+", " ", s).strip()


def normalize_ipa(ipa: str, tier: int = 2) -> str:
    """Map Kaikki IPA into the shared canonical comparison alphabet."""
    s = unicodedata.normalize("NFC", ipa).lower()
    # Strip enclosing brackets/slashes and prosodic markers.
    s = s.replace("[", "").replace("]", "").replace("/", "")
    s = s.replace("ˈ", "").replace("ˌ", "").replace("ː", "")
    s = s.replace("‿", " ").replace(".", "").replace("͡", "")
    s = s.replace("̝", "").replace("ʰ", "")
    s = re.sub(r"[,?!;:()\"“”‘’]", "", s)

    # Multi-character affricates before single-character mappings (use sentinel
    # so dʒ -> 'j' is NOT subsequently rewritten by the IPA palatal glide 'j' -> 'y').
    s = s.replace("tʃ", "č").replace("dʒ", "\ue001")

    # Emphatic / pharyngealized consonants: preserve ṭ and ṣ, drop spread ˤ elsewhere.
    s = s.replace("tˤ", "ṭ").replace("sˤ", "ṣ").replace("ˤ", "")

    # Hyphens as word boundary / separator.
    s = s.replace("-", " ")

    char_map = {
        "ɑ": "a",
        "ɒ": "a",
        "ä": "a",
        "æ": "a",
        "ā": "a",
        "ʌ": "a",
        "ɪ": "i",
        "ʊ": "u",
        "ɛ": "e",
        "ʃ": "š",
        "ʒ": "ž",
        "θ": "ṯ",
        "ð": "ḏ",
        "ɣ": "ḡ",
        "ʕ": "ʿ",
        "ʔ": "ʾ",
        "ɡ": "g",
        "ɾ": "r",
        "ɫ": "l",
        "j": "y",
        "\ue001": "j",
        "ħ": "ḥ",
        "c": "k",
        "ç": "x",
        "ŋ": "n",
    }
    s = "".join(char_map.get(ch, ch) for ch in s)
    return _finalize_tier(s, tier)


def normalize_latin(lat: str, tier: int = 2) -> str:
    """Map AIITranslit['latin'] into the shared canonical comparison alphabet."""
    s = unicodedata.normalize("NFC", lat).lower()
    s = re.sub(r"[,?!;:()\"“”‘’…]", "", s)
    s = s.replace("-", " ")

    char_map = {
        "ā": "a",
        "ē": "e",
        "ī": "i",
        "ì": "i",
        "ḵ": "x",
        # Keep ḇ distinct from v and w so confusion counts distinguish ḇ↔w vs ḇ↔v!
        # Keep ḥ distinct in Tier 1, merged to x in Tier 2+.
    }
    s = "".join(char_map.get(ch, ch) for ch in s)
    return _finalize_tier(s, tier)


def normalize_phonetic(ph: str, tier: int = 2) -> str:
    """Map AIITranslit['phonetic'] English-friendly digraphs to the shared alphabet."""
    s = unicodedata.normalize("NFC", ph).lower()
    s = re.sub(r"[,?!;:()\"“”‘’…]", "", s)
    s = s.replace("-", " ")

    # Multi-character English phonetic digraphs (order matters).
    s = s.replace("sh", "š")
    s = s.replace("zh", "ž")
    s = s.replace("ch", "č")
    s = s.replace("th", "ṯ")
    s = s.replace("dh", "ḏ")
    s = s.replace("kh", "x")
    s = s.replace("gh", "ḡ")
    s = s.replace("ee", "i")
    s = s.replace("oo", "u")
    s = s.replace("`", "ʿ")
    s = s.replace("'", "ʾ")
    # Match AIITranslit.py lines 483-490: eh/ah are word-final (or before ʿ/ʾ) vowel spellings,
    # NOT consonant 'h' in words like 'nahra' (ܢܲܗܪܵܐ -> [nah.rɑː]).
    s = re.sub(r"eh(?=$|\s|[ʿʾ])", "e", s)
    s = re.sub(r"([ʿʾ])ah(?=$|\s)", r"\1a", s)
    return _finalize_tier(s, tier)


def levenshtein_distance(a: str, b: str) -> int:
    """Standard Levenshtein edit distance (optimized two-row DP)."""
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        curr = [i] + [0] * len(b)
        for j, cb in enumerate(b, 1):
            cost = 0 if ca == cb else 1
            curr[j] = min(
                curr[j - 1] + 1,      # insert
                prev[j] + 1,          # delete
                prev[j - 1] + cost,   # substitute
            )
        prev = curr
    return prev[-1]


def align_edits(pred: str, ref: str) -> List[Tuple[str, str, str]]:
    """Backtrace Levenshtein alignment returning list of (op, pred_ch, ref_ch).

    op is one of 'sub', 'del' (in pred, missing in ref), 'ins' (missing in pred, present in ref).
    """
    n, m = len(pred), len(ref)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        dp[i][0] = i
    for j in range(m + 1):
        dp[0][j] = j
    for i in range(1, n + 1):
        pi = pred[i - 1]
        row = dp[i]
        prow = dp[i - 1]
        for j in range(1, m + 1):
            cost = 0 if pi == ref[j - 1] else 1
            row[j] = min(
                prow[j - 1] + cost,
                prow[j] + 1,
                row[j - 1] + 1,
            )

    edits: List[Tuple[str, str, str]] = []
    i, j = n, m
    while i > 0 or j > 0:
        if i > 0 and j > 0:
            cost = 0 if pred[i - 1] == ref[j - 1] else 1
            if dp[i][j] == dp[i - 1][j - 1] + cost:
                if cost:
                    edits.append(("sub", pred[i - 1], ref[j - 1]))
                i -= 1
                j -= 1
                continue
        if i > 0 and dp[i][j] == dp[i - 1][j] + 1:
            edits.append(("del", pred[i - 1], ""))
            i -= 1
        else:
            edits.append(("ins", "", ref[j - 1]))
            j -= 1
    edits.reverse()
    return edits


def bucket_edit_distance(dist: int) -> str:
    if dist >= 5:
        return "5+"
    return str(dist)


def new_stats_bucket() -> Dict[str, Any]:
    return {
        "count": 0,
        "exact_match": 0,
        "total_dist": 0,
        "total_ref_len": 0,
        "dist_hist": Counter(),
        "edits": Counter(),
        "edit_examples": defaultdict(list),
    }


def record_pair(
    stats: Dict[str, Any],
    pred: str,
    ref: str,
    example: Dict[str, str],
    collect_edits: bool = True,
    max_examples: int = 5,
) -> int:
    dist = levenshtein_distance(pred, ref)
    stats["count"] += 1
    if dist == 0:
        stats["exact_match"] += 1
    stats["total_dist"] += dist
    stats["total_ref_len"] += max(len(ref), 1)
    stats["dist_hist"][bucket_edit_distance(dist)] += 1

    if collect_edits and dist > 0:
        for op, p_ch, r_ch in align_edits(pred, ref):
            key = (op, p_ch, r_ch)
            stats["edits"][key] += 1
            ex_list = stats["edit_examples"][key]
            if len(ex_list) < max_examples:
                if all(e["canonical"] != example["canonical"] for e in ex_list):
                    ex_list.append(example)
    return dist


def finalize_stats(stats: Dict[str, Any], top_k: int = 20) -> Dict[str, Any]:
    count = stats["count"]
    total_ref = stats["total_ref_len"] or 1
    dist_order = ["0", "1", "2", "3", "4", "5+"]
    top_edits = []
    for (op, p_ch, r_ch), freq in stats["edits"].most_common(top_k):
        top_edits.append(
            {
                "op": op,
                "pred": p_ch,
                "ref": r_ch,
                "count": freq,
                "examples": stats["edit_examples"][(op, p_ch, r_ch)],
            }
        )
    return {
        "count": count,
        "exact_match": stats["exact_match"],
        "exact_rate": round(100.0 * stats["exact_match"] / count, 2) if count else 0.0,
        "avg_edit_dist": round(stats["total_dist"] / count, 3) if count else 0.0,
        "cer": round(100.0 * stats["total_dist"] / total_ref, 2) if count else 0.0,
        "dist_hist": {k: stats["dist_hist"].get(k, 0) for k in dist_order},
        "top_edits": top_edits,
    }


def detect_feature_patterns(
    records: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Measure targeted linguistic/bug patterns across Standard/Urmia/Nineveh Plains."""
    patterns: Dict[str, Dict[str, Any]] = {}

    def track(name: str, matched: bool, ex: Dict[str, str]) -> None:
        p = patterns.setdefault(name, {"total": 0, "examples": []})
        if matched:
            p["total"] += 1
            if len(p["examples"]) < 6 and all(e["canonical"] != ex["canonical"] for e in p["examples"]):
                p["examples"].append(ex)

    for r in records:
        canon = r["canonical"]
        lat = r["latin"]
        ph = r["phonetic"]
        ipa = r["ipa"]
        dialect = r["dialect"]
        ex = {"canonical": canon, "latin": lat, "phonetic": ph, "ipa": ipa, "dialect": dialect}

        track("leftover_combining_breve_U032E", "\u032e" in lat, ex)
        track("leftover_combining_tilde", "\u0303" in lat or "\u0330" in lat, ex)
        track("leftover_t_dot_below_in_phonetic", "ṭ" in ph, ex)
        track("leftover_grave_i_in_latin", "ì" in lat, ex)
        track("initial_glottal_stop_in_ipa", ipa.startswith("[ʔ") or ipa.startswith("[ˈʔ"), ex)
        track("intervocalic_b_rukkakha_in_latin", bool(re.search(r"[aeiouāēī]ḇ[aeiouāēī]", lat)), ex)
        track("std_intervocalic_b_rukkakha_ipa_w", dialect == "Standard" and bool(re.search(r"[aeiouāēī]ḇ[aeiouāēī]", lat)) and "w" in ipa, ex)
        track("std_intervocalic_b_rukkakha_ipa_v", dialect == "Standard" and bool(re.search(r"[aeiouāēī]ḇ[aeiouāēī]", lat)) and "v" in ipa, ex)
        track("urm_intervocalic_b_rukkakha_ipa_v", dialect == "Urmia" and bool(re.search(r"[aeiouāēī]ḇ[aeiouāēī]", lat)) and "v" in ipa, ex)
        track("urm_intervocalic_b_rukkakha_ipa_w", dialect == "Urmia" and bool(re.search(r"[aeiouāēī]ḇ[aeiouāēī]", lat)) and "w" in ipa, ex)
        track("std_d_rukkakha_ipa_eth", dialect == "Standard" and "ḏ" in lat and "ð" in ipa, ex)
        track("urm_d_rukkakha_ipa_d", dialect == "Urmia" and "ḏ" in lat and "ð" not in ipa and "d" in ipa, ex)
        track("std_t_rukkakha_ipa_theta", dialect == "Standard" and "ṯ" in lat and "θ" in ipa, ex)
        track("urm_t_rukkakha_ipa_t", dialect == "Urmia" and "ṯ" in lat and "θ" not in ipa and "t" in ipa, ex)
        track("urm_k_palatalized_tsh", dialect == "Urmia" and "k" in lat and ("t͡ʃ" in ipa or "tʃ" in ipa), ex)
        track("urm_g_palatalized_dzh", dialect == "Urmia" and "g" in lat and ("d͡ʒ" in ipa or "dʒ" in ipa), ex)
        track("urm_synharmony_pharyngealized", dialect == "Urmia" and "ˤ" in ipa, ex)

    # Check AIITranslit's doubling rule (lines 360-374) explicitly.
    for r in records:
        if r["dialect"] != "Standard":
            continue
        lat_t2 = normalize_latin(r["latin"], tier=2)
        ipa_t2 = normalize_ipa(r["ipa"], tier=2)
        ex = {"canonical": r["canonical"], "latin": r["latin"], "phonetic": r["phonetic"], "ipa": r["ipa"], "dialect": r["dialect"]}
        if lat_t2 != ipa_t2 and _collapse_geminates(lat_t2) == _collapse_geminates(ipa_t2):
            track("std_mismatch_purely_gemination", True, ex)
            # Check if pred has more doubles than ref vs ref has more doubles than pred
            pred_dbl = len(re.findall(r"([^aeiouə\s])\1", lat_t2))
            ref_dbl = len(re.findall(r"([^aeiouə\s])\1", ipa_t2))
            if pred_dbl > ref_dbl:
                track("std_gemination_over_doubled_by_aiit", True, ex)
            elif ref_dbl > pred_dbl:
                track("std_gemination_under_doubled_by_aiit", True, ex)

    return patterns


def run_audit(input_path: Path, top_k: int = 20) -> Dict[str, Any]:
    total_entries = 0
    entries_with_ipa = 0
    entries_without_canonical = 0
    total_ipa_pairs = 0
    non_lemma_ipa_pairs = 0
    raw_note_counts: Counter[str] = Counter()
    raw_tag_counts: Counter[str] = Counter()
    raw_dialect_bucket_counts: Counter[str] = Counter()

    # Stats indexed by (mode, tier)
    overall: Dict[Tuple[str, int], Dict[str, Any]] = {}
    by_dialect: Dict[Tuple[str, int, str], Dict[str, Any]] = {}
    overall_incl_non_lemma: Dict[Tuple[str, int], Dict[str, Any]] = {}

    for mode in ("latin", "phonetic"):
        for tier in (1, 2, 3):
            overall[(mode, tier)] = new_stats_bucket()
            overall_incl_non_lemma[(mode, tier)] = new_stats_bucket()
            for d in PRIMARY_DIALECTS:
                by_dialect[(mode, tier, d)] = new_stats_bucket()

    lemma_records: List[Dict[str, Any]] = []
    # Keep worst mismatches on Standard Tier 2 latin for inspection
    std_worst: List[Tuple[int, Dict[str, str]]] = []
    # Track 100% clean Tier 2 matches count and examples
    std_clean_examples: List[Dict[str, str]] = []
    # Track duplicate-translit cache for speed
    translit_cache: Dict[str, Dict[str, str]] = {}

    with input_path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            total_entries += 1
            rec = json.loads(line)
            has_canon = any("canonical" in (fr.get("tags") or []) for fr in (rec.get("forms") or []))
            if not has_canon:
                entries_without_canonical += 1
            canon = select_canonical_form(rec)

            sounds = [s for s in (rec.get("sounds") or []) if s.get("ipa")]
            if not sounds:
                continue
            entries_with_ipa += 1

            tr = translit_cache.get(canon)
            if tr is None:
                tr = AIITranslit(canon)
                translit_cache[canon] = tr

            lat_raw = tr["latin"]
            ph_raw = tr["phonetic"]

            norm_cache = {
                ("latin", t): normalize_latin(lat_raw, t) for t in (1, 2, 3)
            }
            norm_cache.update({
                ("phonetic", t): normalize_phonetic(ph_raw, t) for t in (1, 2, 3)
            })

            for s in sounds:
                total_ipa_pairs += 1
                ipa = str(s["ipa"])
                bucket, raw_label = classify_dialect(s)
                non_lemma = is_non_lemma_sound(s)

                for t in (s.get("tags") or []):
                    raw_tag_counts[t] += 1
                if s.get("note"):
                    raw_note_counts[str(s["note"]).strip()] += 1
                if non_lemma:
                    non_lemma_ipa_pairs += 1
                else:
                    raw_dialect_bucket_counts[bucket] += 1
                    lemma_records.append(
                        {
                            "canonical": canon,
                            "latin": lat_raw,
                            "phonetic": ph_raw,
                            "ipa": ipa,
                            "dialect": bucket,
                            "raw_label": raw_label,
                        }
                    )

                ipa_norms = {t: normalize_ipa(ipa, t) for t in (1, 2, 3)}
                ex = {
                    "canonical": canon,
                    "latin": lat_raw,
                    "phonetic": ph_raw,
                    "ipa": ipa,
                    "dialect": bucket,
                }

                for mode in ("latin", "phonetic"):
                    for tier in (1, 2, 3):
                        pred = norm_cache[(mode, tier)]
                        ref = ipa_norms[tier]
                        collect = (tier == 2)
                        record_pair(overall_incl_non_lemma[(mode, tier)], pred, ref, ex, collect_edits=False)
                        if not non_lemma:
                            d = record_pair(overall[(mode, tier)], pred, ref, ex, collect_edits=collect)
                            record_pair(by_dialect[(mode, tier, bucket)], pred, ref, ex, collect_edits=collect)
                            if mode == "latin" and tier == 2 and bucket == "Standard":
                                if d == 0 and len(std_clean_examples) < 10:
                                    std_clean_examples.append(ex)
                                elif d >= 5 and len(std_worst) < 30:
                                    std_worst.append((d, {**ex, "pred_norm": pred, "ref_norm": ref}))

    # Check phonetic vs latin loss on Standard/Urmia/Nineveh Plains: exact mismatch reasons
    feature_patterns = detect_feature_patterns(lemma_records)

    # Also compute exact breakdown of ḇ in Standard vs Urmia (using alignment on Tier 2 latin)
    b_soft_dist: Dict[str, Counter[str]] = defaultdict(Counter)
    d_soft_dist: Dict[str, Counter[str]] = defaultdict(Counter)
    t_soft_dist: Dict[str, Counter[str]] = defaultdict(Counter)
    k_dist: Dict[str, Counter[str]] = defaultdict(Counter)
    g_dist: Dict[str, Counter[str]] = defaultdict(Counter)
    for r in lemma_records:
        if r["dialect"] not in ("Standard", "Urmia", "Nineveh Plains"):
            continue
        p = normalize_latin(r["latin"], 2)
        q = normalize_ipa(r["ipa"], 2)
        edits = align_edits(p, q)
        for op, pc, rc in edits:
            if pc == "ḇ":
                b_soft_dist[r["dialect"]][f"{op}:{rc or '∅'}"] += 1
            elif pc == "ḏ":
                d_soft_dist[r["dialect"]][f"{op}:{rc or '∅'}"] += 1
            elif pc == "ṯ":
                t_soft_dist[r["dialect"]][f"{op}:{rc or '∅'}"] += 1
            elif pc == "k" and rc == "č":
                k_dist[r["dialect"]]["k->č"] += 1
            elif pc == "g" and rc == "j":
                g_dist[r["dialect"]]["g->j"] += 1

    # Also count exact matches for those consonants by dialect
    result: Dict[str, Any] = {
        "metadata": {
            "input_path": str(input_path),
            "total_entries": total_entries,
            "entries_with_ipa": entries_with_ipa,
            "entries_without_canonical": entries_without_canonical,
            "total_ipa_pairs": total_ipa_pairs,
            "non_lemma_ipa_pairs_excluded": non_lemma_ipa_pairs,
            "lemma_ipa_pairs_evaluated": total_ipa_pairs - non_lemma_ipa_pairs,
            "dialect_bucket_counts_lemma": dict(raw_dialect_bucket_counts),
            "top_raw_notes": raw_note_counts.most_common(25),
            "raw_tags": raw_tag_counts.most_common(20),
        },
        "overall_lemma": {
            f"{mode}_tier{tier}": finalize_stats(overall[(mode, tier)], top_k=top_k)
            for mode in ("latin", "phonetic")
            for tier in (1, 2, 3)
        },
        "overall_incl_non_lemma": {
            f"{mode}_tier{tier}": finalize_stats(overall_incl_non_lemma[(mode, tier)], top_k=0)
            for mode in ("latin", "phonetic")
            for tier in (1, 2, 3)
        },
        "by_dialect_lemma": {
            f"{mode}_tier{tier}": {
                d: finalize_stats(by_dialect[(mode, tier, d)], top_k=15)
                for d in PRIMARY_DIALECTS
            }
            for mode in ("latin", "phonetic")
            for tier in (1, 2, 3)
        },
        "feature_patterns": feature_patterns,
        "begadkepat_mismatch_breakdown": {
            "b_rukkakha": {k: dict(v.most_common(10)) for k, v in b_soft_dist.items()},
            "d_rukkakha": {k: dict(v.most_common(10)) for k, v in d_soft_dist.items()},
            "t_rukkakha": {k: dict(v.most_common(10)) for k, v in t_soft_dist.items()},
            "k_to_ch": {k: dict(v) for k, v in k_dist.items()},
            "g_to_j": {k: dict(v) for k, v in g_dist.items()},
        },
        "std_clean_examples": std_clean_examples,
        "std_worst_examples": sorted(std_worst, key=lambda x: -x[0])[:15],
    }
    return result


def print_report(res: Dict[str, Any]) -> None:
    m = res["metadata"]
    print("=" * 72)
    print("AIITranslit vs Kaikki IPA Audit Report")
    print("=" * 72)
    print(f"Input file:                  {m['input_path']}")
    print(f"Total dictionary entries:    {m['total_entries']:,}")
    print(f"Entries with >=1 IPA:        {m['entries_with_ipa']:,}")
    print(f"Entries missing canonical:   {m['entries_without_canonical']:,}")
    print(f"Total (entry, dialect, IPA): {m['total_ipa_pairs']:,}")
    print(f"Non-lemma IPA excluded:      {m['non_lemma_ipa_pairs_excluded']:,}")
    print(f"Lemma IPA pairs evaluated:   {m['lemma_ipa_pairs_evaluated']:,}")

    print("\n--- Overall Accuracy (Lemma IPA Pairs) ---")
    print(f"{'Mode':10s} {'Tier':6s} {'Exact':>14s} {'AvgED':>7s} {'CER':>7s}  Histogram (0/1/2/3/4/5+)")
    for key in ("latin_tier1", "latin_tier2", "latin_tier3",
                "phonetic_tier1", "phonetic_tier2", "phonetic_tier3"):
        s = res["overall_lemma"][key]
        h = s["dist_hist"]
        hist_str = "/".join(str(h[k]) for k in ("0", "1", "2", "3", "4", "5+"))
        print(f"{key:17s} {s['exact_match']:5d}/{s['count']:<5d} ({s['exact_rate']:5.1f}%) {s['avg_edit_dist']:6.3f} {s['cer']:6.2f}%  {hist_str}")

    print("\n--- Overall Accuracy (All IPA Pairs incl. Non-Lemma) ---")
    for key in ("latin_tier2", "phonetic_tier2"):
        s = res["overall_incl_non_lemma"][key]
        print(f"{key:17s} {s['exact_match']:5d}/{s['count']:<5d} ({s['exact_rate']:5.1f}%) {s['avg_edit_dist']:6.3f} {s['cer']:6.2f}%")

    print("\n--- By Dialect (Tier 2 — Convention-Normalized, Lemma Pairs) ---")
    for mode in ("latin", "phonetic"):
        print(f"\n[{mode}]")
        print(f"{'Dialect':16s} {'Exact':>14s} {'AvgED':>7s} {'CER':>7s}  Histogram (0/1/2/3/4/5+)")
        for d in PRIMARY_DIALECTS:
            s = res["by_dialect_lemma"][f"{mode}_tier2"][d]
            h = s["dist_hist"]
            hist_str = "/".join(str(h[k]) for k in ("0", "1", "2", "3", "4", "5+"))
            print(f"{d:16s} {s['exact_match']:5d}/{s['count']:<5d} ({s['exact_rate']:5.1f}%) {s['avg_edit_dist']:6.3f} {s['cer']:6.2f}%  {hist_str}")

    print("\n--- By Dialect (Tier 3 — Degeminated, Latin) ---")
    for d in PRIMARY_DIALECTS:
        s = res["by_dialect_lemma"]["latin_tier3"][d]
        print(f"{d:16s} {s['exact_match']:5d}/{s['count']:<5d} ({s['exact_rate']:5.1f}%) {s['avg_edit_dist']:6.3f} {s['cer']:6.2f}%")

    print("\n--- Top 20 Character-Level Edits (Latin, Tier 2, Overall Lemma) ---")
    for i, e in enumerate(res["overall_lemma"]["latin_tier2"]["top_edits"], 1):
        desc = f"{e['op']} '{e['pred'] or '∅'}'→'{e['ref'] or '∅'}'"
        ex0 = e["examples"][0] if e["examples"] else {}
        print(f"{i:2d}. {desc:18s} {e['count']:5d}  e.g. {ex0.get('canonical','')} -> {ex0.get('latin','')} vs {ex0.get('ipa','')} [{ex0.get('dialect','')}]")

    print("\n--- Top 15 Edits (Latin, Tier 2, Standard Only) ---")
    for i, e in enumerate(res["by_dialect_lemma"]["latin_tier2"]["Standard"]["top_edits"], 1):
        desc = f"{e['op']} '{e['pred'] or '∅'}'→'{e['ref'] or '∅'}'"
        ex0 = e["examples"][0] if e["examples"] else {}
        print(f"{i:2d}. {desc:18s} {e['count']:5d}  e.g. {ex0.get('canonical','')} -> {ex0.get('latin','')} vs {ex0.get('ipa','')}")

    print("\n--- Top 15 Edits (Latin, Tier 2, Urmia Only) ---")
    for i, e in enumerate(res["by_dialect_lemma"]["latin_tier2"]["Urmia"]["top_edits"], 1):
        desc = f"{e['op']} '{e['pred'] or '∅'}'→'{e['ref'] or '∅'}'"
        ex0 = e["examples"][0] if e["examples"] else {}
        print(f"{i:2d}. {desc:18s} {e['count']:5d}  e.g. {ex0.get('canonical','')} -> {ex0.get('latin','')} vs {ex0.get('ipa','')}")

    print("\n--- Top 15 Edits (Latin, Tier 2, Nineveh Plains Only) ---")
    for i, e in enumerate(res["by_dialect_lemma"]["latin_tier2"]["Nineveh Plains"]["top_edits"], 1):
        desc = f"{e['op']} '{e['pred'] or '∅'}'→'{e['ref'] or '∅'}'"
        ex0 = e["examples"][0] if e["examples"] else {}
        print(f"{i:2d}. {desc:18s} {e['count']:5d}  e.g. {ex0.get('canonical','')} -> {ex0.get('latin','')} vs {ex0.get('ipa','')}")

    print("\n--- Top 15 Edits (Phonetic, Tier 2, Standard Only) ---")
    for i, e in enumerate(res["by_dialect_lemma"]["phonetic_tier2"]["Standard"]["top_edits"], 1):
        desc = f"{e['op']} '{e['pred'] or '∅'}'→'{e['ref'] or '∅'}'"
        ex0 = e["examples"][0] if e["examples"] else {}
        print(f"{i:2d}. {desc:18s} {e['count']:5d}  e.g. {ex0.get('canonical','')} -> {ex0.get('phonetic','')} vs {ex0.get('ipa','')}")

    print("\n--- Targeted Feature / Bug Pattern Counts ---")
    for name, info in res["feature_patterns"].items():
        print(f"  {name:42s}: {info['total']:5d}")

    print("\n--- Begadkepat Mismatch Breakdown ---")
    for feat, by_d in res["begadkepat_mismatch_breakdown"].items():
        print(f"  {feat}:")
        for d, counts in by_d.items():
            print(f"    {d:16s}: {counts}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEFAULT_DATA_PATH)
    parser.add_argument("--json-out", type=Path, default=None)
    parser.add_argument("--top-k", type=int, default=20)
    args = parser.parse_args()

    if not args.input.exists():
        print(f"Error: Kaikki JSONL not found at {args.input}", file=sys.stderr)
        return 1

    res = run_audit(args.input, top_k=args.top_k)
    print_report(res)

    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        with args.json_out.open("w", encoding="utf-8") as f:
            json.dump(res, f, ensure_ascii=False, indent=2)
        print(f"\nSaved full JSON results to {args.json_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
