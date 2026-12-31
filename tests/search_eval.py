"""Golden search quality evaluation suite for Lishana.

Measures Top-1 and Top-3 hit accuracy across:
- English exact glosses
- Unvocalized Syriac queries
- Vocalized Syriac queries
- Phonetic / transliterated queries
- Natural-language / semantic queries

Usage:
    python tests/search_eval.py --collection assyrian_dictionary
    python tests/search_eval.py --collection assyrian_dictionary_20261231 --mode tuned
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
from typing import Dict, List, Tuple
import urllib.parse
import urllib.request

# Each tuple: (category, query, list of acceptable canonical_form_unvocalized or canonical_form values)
EVAL_CASES: List[Tuple[str, str, List[str]]] = [
    # English exact glosses
    ("en_exact", "dog", ["ܟܠܒܐ", "ܟܲܠܒܵܐ"]),
    ("en_exact", "peace", ["ܫܠܡܐ", "ܫܠܵܡܵܐ"]),
    ("en_exact", "water", ["ܡܝܐ", "ܡܲܝ̈ܵܐ", "ܡܲܝܵܐ"]),
    ("en_exact", "house", ["ܒܝܬܐ", "ܒܲܝܬܵܐ"]),
    ("en_exact", "book", ["ܟܬܒܐ", "ܟܬ݂ܵܒ݂ܵܐ", "ܟܬܵܒ݂ܵܐ"]),
    ("en_exact", "bread", ["ܠܚܡܐ", "ܠܲܚܡܵܐ"]),
    ("en_exact", "love", ["ܚܘܒܐ", "ܚܘܼܒܵܐ", "ܡܚܒ", "ܡܲܚܸܒ"]),
    ("en_exact", "sun", ["ܫܡܫܐ", "ܫܸܡܫܵܐ"]),
    ("en_exact", "king", ["ܡܠܟܐ", "ܡܲܠܟܵܐ"]),
    ("en_exact", "hello", ["ܫܠܡܐ", "ܫܠܵܡܵܐ", "ܫܠܡܠܘܟ"]),
    ("en_exact", "mother", ["ܝܡܐ", "ܝܸܡܵܐ", "ܐܡܐ", "ܐܸܡܵܐ"]),
    ("en_exact", "father", ["ܒܒܐ", "ܒܵܒܵܐ", "ܐܒܐ", "ܐܲܒ݂ܵܐ"]),
    ("en_exact", "eye", ["ܥܝܢܐ", "ܥܲܝܢܵܐ"]),
    ("en_exact", "hand", ["ܐܝܕܐ", "ܐܝܼܕ݂ܵܐ"]),
    ("en_exact", "cat", ["ܩܛܘܬܐ", "ܩܵܛܘܿ", "ܩܵܛܘܼܬ݂ܵܐ", "ܩܛܘ"]),
    ("en_exact", "tree", ["ܐܝܠܢܐ", "ܐܝܼܠܵܢܵܐ", "ܣܓܪܐ"]),
    ("en_exact", "star", ["ܟܘܟܒܐ", "ܟܲܘܟ݂ܒ݂ܵܐ", "ܟܵܘܟ݂ܒ݂ܵܐ"]),
    ("en_exact", "language", ["ܠܫܢܐ", "ܠܸܫܵܢܵܐ"]),
    ("en_exact", "heart", ["ܠܒܐ", "ܠܸܒܵܐ"]),
    ("en_exact", "fire", ["ܢܘܪܐ", "ܢܘܼܪܵܐ"]),
    # Unvocalized Syriac
    ("syr_unvoc", "ܟܠܒܐ", ["ܟܠܒܐ", "ܟܲܠܒܵܐ"]),
    ("syr_unvoc", "ܫܠܡܐ", ["ܫܠܡܐ", "ܫܠܵܡܵܐ"]),
    ("syr_unvoc", "ܒܝܬܐ", ["ܒܝܬܐ", "ܒܲܝܬܵܐ"]),
    ("syr_unvoc", "ܠܚܡܐ", ["ܠܚܡܐ", "ܠܲܚܡܵܐ"]),
    ("syr_unvoc", "ܡܠܟܐ", ["ܡܠܟܐ", "ܡܲܠܟܵܐ"]),
    ("syr_unvoc", "ܫܡܫܐ", ["ܫܡܫܐ", "ܫܸܡܫܵܐ"]),
    ("syr_unvoc", "ܠܫܢܐ", ["ܠܫܢܐ", "ܠܸܫܵܢܵܐ"]),
    ("syr_unvoc", "ܠܒܐ", ["ܠܒܐ", "ܠܸܒܵܐ"]),
    ("syr_unvoc", "ܟܬܒܐ", ["ܟܬܒܐ", "ܟܬ݂ܵܒ݂ܵܐ"]),
    ("syr_unvoc", "ܡܝܐ", ["ܡܝܐ", "ܡܲܝ̈ܵܐ"]),
    # Vocalized Syriac
    ("syr_voc", "ܟܲܠܒܵܐ", ["ܟܠܒܐ", "ܟܲܠܒܵܐ"]),
    ("syr_voc", "ܫܠܵܡܵܐ", ["ܫܠܡܐ", "ܫܠܵܡܵܐ"]),
    ("syr_voc", "ܒܲܝܬܵܐ", ["ܒܝܬܐ", "ܒܲܝܬܵܐ"]),
    ("syr_voc", "ܠܸܫܵܢܵܐ", ["ܠܫܢܐ", "ܠܸܫܵܢܵܐ"]),
    # Phonetic / transliteration
    ("phonetic", "kalba", ["ܟܠܒܐ", "ܟܲܠܒܵܐ"]),
    ("phonetic", "shlama", ["ܫܠܡܐ", "ܫܠܵܡܵܐ"]),
    ("phonetic", "bayta", ["ܒܝܬܐ", "ܒܲܝܬܵܐ"]),
    ("phonetic", "lishana", ["ܠܫܢܐ", "ܠܸܫܵܢܵܐ"]),
    ("phonetic", "lakhma", ["ܠܚܡܐ", "ܠܲܚܡܵܐ"]),
    ("phonetic", "malka", ["ܡܠܟܐ", "ܡܲܠܟܵܐ"]),
    ("phonetic", "baba", ["ܒܒܐ", "ܒܵܒܵܐ"]),
    ("phonetic", "yemma", ["ܝܡܐ", "ܝܸܡܵܐ", "ܐܸܡܵܐ"]),
    # Semantic / descriptive
    ("semantic", "something to drink", ["ܫܬܐ", "ܡܫܬܝܐ", "ܫܬܝܬܐ", "ܡܝܐ", "ܚܡܪܐ"]),
    ("semantic", "place to live", ["ܒܝܬܐ", "ܡܥܡܪܐ", "ܡܕܝܢܬܐ", "ܕܪܐ"]),
    ("semantic", "morning greeting", ["ܨܦܪܐ", "ܫܠܡܐ"]),
    ("semantic", "female parent", ["ܝܡܐ", "ܐܡܐ"]),
    ("semantic", "written pages", ["ܟܬܒܐ"]),
]

SYRIAC_STRIP_RE = re.compile(r"[\u0711\u0730-\u074A\u0640\u0300-\u036F]")


def strip_marks(s: str) -> str:
    return SYRIAC_STRIP_RE.sub("", s or "").strip()


def load_api_key() -> str:
    if os.getenv("TYPESENSE_API_KEY"):
        return os.environ["TYPESENSE_API_KEY"]
    if os.getenv("NEXT_PUBLIC_TYPESENSE_API_KEY"):
        return os.environ["NEXT_PUBLIC_TYPESENSE_API_KEY"]
    # Fallback: read from docker-compose.yml if present (never printed)
    dc_path = Path("/home/jtamras/Desktop/code/typesense/docker-compose.yml")
    if dc_path.exists():
        m = re.search(r"--api-key=([^\s'\" ]+)", dc_path.read_text())
        if m:
            return m.group(1)
    env_path = Path("/home/jtamras/Desktop/code/typesense/.env")
    if env_path.exists():
        m = re.search(r"^TYPESENSE_API_KEY=(.+)$", env_path.read_text(), re.M)
        if m:
            return m.group(1).strip().strip("'\"")
    raise RuntimeError("No Typesense API key found")


def search_params_for_mode(mode: str, query: str) -> Dict[str, str]:
    if mode == "legacy":
        return {
            "q": query,
            "query_by": "senses.glosses,canonical_phonetic,forms.phonetic,glosses_embedding,canonical_form,forms.form",
            "per_page": "5",
        }
    if mode == "tuned":
        is_syriac = any("\u0700" <= ch <= "\u074F" for ch in query)
        if is_syriac:
            return {
                "q": query,
                "query_by": "canonical_form,canonical_form_unvocalized,word,word_unvocalized,forms.form,forms.form_unvocalized",
                "query_by_weights": "10,9,8,7,4,3",
                "prioritize_exact_match": "true",
                "prioritize_token_position": "true",
                "sort_by": "_text_match:desc,is_phrase:asc,senses_count:desc",
                "num_typos": "1",
                "per_page": "5",
            }
        if len(query.split()) >= 3:
            return {
                "q": query,
                "query_by": "glosses_embedding",
                "per_page": "5",
            }
        return {
            "q": query,
            "query_by": "primary_terms,canonical_phonetic,all_terms,senses.glosses,forms.phonetic,synonyms",
            "query_by_weights": "12,11,9,5,4,3",
            "prefix": "false,true,false,false,true,false",
            "num_typos": "0,1,0,0,1,0",
            "prioritize_exact_match": "true",
            "prioritize_token_position": "true",
            "prioritize_num_matching_fields": "false",
            "text_match_type": "max_weight",
            "sort_by": "_text_match:desc,is_phrase:asc,senses_count:desc",
            "per_page": "5",
        }
    raise ValueError(f"Unknown mode: {mode}")


def run_eval(host: str, port: int, collection: str, mode: str, api_key: str) -> None:
    top1 = 0
    top3 = 0
    by_cat: Dict[str, List[int]] = {}
    misses = []

    for cat, q, expected in EVAL_CASES:
        exp_norm = {strip_marks(e) for e in expected}
        params = urllib.parse.urlencode(search_params_for_mode(mode, q))
        url = f"http://{host}:{port}/collections/{collection}/documents/search?{params}"
        req = urllib.request.Request(url, headers={"X-TYPESENSE-API-KEY": api_key})
        res = json.loads(urllib.request.urlopen(req, timeout=15).read())
        hits = res.get("hits", [])
        got_forms = [
            strip_marks(h["document"].get("canonical_form") or h["document"].get("word", ""))
            for h in hits[:3]
        ]
        hit1 = bool(got_forms and got_forms[0] in exp_norm)
        hit3 = any(g in exp_norm for g in got_forms)
        if hit1:
            top1 += 1
        if hit3:
            top3 += 1
        else:
            got_disp = [
                (
                    h["document"].get("canonical_form"),
                    h["document"].get("canonical_phonetic"),
                    ((h["document"].get("senses") or [{}])[0].get("glosses") or [""])[0][:40],
                )
                for h in hits[:3]
            ]
            misses.append((cat, q, expected[0], got_disp))

        by_cat.setdefault(cat, [0, 0, 0])
        by_cat[cat][0] += 1
        by_cat[cat][1] += int(hit1)
        by_cat[cat][2] += int(hit3)

    n = len(EVAL_CASES)
    print(f"\n=== Eval: collection={collection} mode={mode} (n={n}) ===")
    print(f"OVERALL  Top-1: {top1}/{n} ({top1/n*100:.1f}%)  Top-3: {top3}/{n} ({top3/n*100:.1f}%)")
    for cat, (cnt, c1, c3) in by_cat.items():
        print(f"  {cat:10s} Top-1: {c1:2d}/{cnt:2d} ({c1/cnt*100:5.1f}%)  Top-3: {c3:2d}/{cnt:2d} ({c3/cnt*100:5.1f}%)")
    if misses:
        print("\nTop-3 misses:")
        for cat, q, exp, got in misses:
            print(f"  [{cat}] {q!r} (want {exp}) -> {got}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="localhost")
    parser.add_argument("--port", type=int, default=8108)
    parser.add_argument("--collection", default="assyrian_dictionary")
    parser.add_argument("--mode", choices=["legacy", "tuned"], default="tuned")
    args = parser.parse_args()
    run_eval(args.host, args.port, args.collection, args.mode, load_api_key())


if __name__ == "__main__":
    main()
