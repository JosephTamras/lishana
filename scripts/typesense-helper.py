"""Typesense helper script for Lishana Assyrian-English dictionary management.

Supports versioned zero-downtime indexing with collection aliases, deterministic
document IDs, unvocalized Syriac search fields, and rich Kaikki metadata extraction.

Usage:
    python scripts/typesense-helper.py update --swap-alias
    python scripts/typesense-helper.py test
    python scripts/typesense-helper.py stats
    python scripts/typesense-helper.py alias --collection assyrian_dictionary_20261231
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import logging
import os
from pathlib import Path
import re
from typing import Any, Dict, List, Optional, Tuple
import unicodedata

import typesense
from AIITranslit import AIITranslit

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

DEFAULT_ALIAS = "assyrian_dictionary"
DEFAULT_DATA_PATH = (
    Path(__file__).resolve().parent
    / "data"
    / "kaikki.org-dictionary-AssyrianNeoAramaic.jsonl"
)

# Syriac vowel points, pronunciation diacritics, superscript alaph, combining marks, tatweel.
_SYRIAC_DIACRITICS_RE = re.compile(
    r"[\u0711\u0730-\u074A\u0640\u200B-\u200F\uFEFF]"
)


def strip_syriac_diacritics(text: str) -> str:
    """Return an unvocalized, normalized Syriac string for diacritic-insensitive matching."""
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFD", text)
    stripped = "".join(
        ch for ch in decomposed if unicodedata.category(ch) != "Mn"
    )
    stripped = _SYRIAC_DIACRITICS_RE.sub("", stripped)
    return unicodedata.normalize("NFC", stripped).strip()


def normalize_id(record: Dict[str, Any]) -> str:
    """Compute a deterministic, URL-safe ID stable across dictionary refreshes."""
    word = str(record.get("word", ""))
    pos = str(record.get("pos", ""))
    etym_num = str(record.get("etymology_number", ""))
    senses = record.get("senses") or []
    first_sense_id = ""
    if senses and isinstance(senses[0], dict):
        first_sense_id = str(senses[0].get("id", ""))
    raw = f"{word}|{pos}|{etym_num}|{first_sense_id}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def _unique_preserve_order(items: List[str]) -> List[str]:
    seen = set()
    out = []
    for item in items:
        cleaned = item.strip()
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            out.append(cleaned)
    return out


class TypesenseClient:
    """Lightweight wrapper around the typesense python client."""

    def __init__(
        self,
        api_key: str = "xyz",
        host: str = "localhost",
        port: int = 8108,
        protocol: str = "http",
        connection_timeout_seconds: int = 10,
    ):
        self.config = {
            "api_key": api_key,
            "nodes": [{"host": host, "port": port, "protocol": protocol}],
            "connection_timeout_seconds": connection_timeout_seconds,
        }
        self._client: Optional[typesense.Client] = None

    @property
    def client(self) -> typesense.Client:
        if self._client is None:
            self._client = typesense.Client(self.config)
        return self._client

    @property
    def collections(self):
        return self.client.collections

    def get_collections(self) -> List[Dict[str, Any]]:
        return self.client.collections.retrieve()

    def collection_exists(self, name: str) -> bool:
        try:
            self.client.collections[name].retrieve()
            return True
        except typesense.exceptions.ObjectNotFound:
            return False

    def create_collection(
        self, schema: Dict[str, Any], overwrite: bool = False
    ) -> Dict[str, Any]:
        name = schema.get("name")
        if not name:
            raise ValueError("Schema must include a 'name' field")

        if self.collection_exists(name):
            if overwrite:
                logger.info("Deleting existing collection %s (overwrite=True)", name)
                self.delete_collection(name)
            else:
                logger.info("Collection %s already exists; skipping creation", name)
                return self.client.collections[name].retrieve()

        created = self.client.collections.create(schema)
        logger.info("Created collection %s", name)
        return created

    def delete_collection(self, name: str) -> Dict[str, Any]:
        return self.client.collections[name].delete()

    def get_aliases(self) -> List[Dict[str, Any]]:
        res = self.client.aliases.retrieve()
        return res.get("aliases", [])

    def alias_target(self, alias_name: str) -> Optional[str]:
        try:
            res = self.client.aliases[alias_name].retrieve()
            return res.get("collection_name")
        except typesense.exceptions.ObjectNotFound:
            return None

    def upsert_alias(self, alias_name: str, collection_name: str) -> Dict[str, Any]:
        return self.client.aliases.upsert(
            alias_name, {"collection_name": collection_name}
        )


def _extract_gloss_terms(glosses: List[str]) -> List[str]:
    """Split gloss strings into concise, parenthetical-free English head terms."""
    terms: List[str] = []
    for gloss in glosses:
        if not isinstance(gloss, str):
            continue
        cleaned = re.sub(r"\([^)]*\)", "", gloss)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        for part in re.split(r"[;,]", cleaned):
            term = part.strip(" .:;!?'\"")
            if term:
                terms.append(term)
    return _unique_preserve_order(terms)


class AssyrianSchema:
    def __init__(self, collection_name: str = DEFAULT_ALIAS):
        self.schema = {
            "name": collection_name,
            "enable_nested_fields": True,
            "fields": [
                {"name": "pos", "type": "string", "facet": True},
                {"name": "word", "type": "string"},
                {"name": "word_unvocalized", "type": "string", "optional": True},
                {"name": "canonical_form", "type": "string", "optional": True},
                {
                    "name": "canonical_form_unvocalized",
                    "type": "string",
                    "optional": True,
                },
                {"name": "canonical_phonetic", "type": "string", "optional": True},
                {"name": "canonical_latin", "type": "string", "optional": True},
                {"name": "forms.form", "type": "string[]", "optional": True},
                {
                    "name": "forms.form_unvocalized",
                    "type": "string[]",
                    "optional": True,
                },
                {"name": "forms.roman", "type": "string[]", "optional": True},
                {"name": "forms.phonetic", "type": "string[]", "optional": True},
                {"name": "senses.glosses", "type": "string[]"},
                {"name": "primary_terms", "type": "string[]", "optional": True},
                {"name": "all_terms", "type": "string[]", "optional": True},
                {"name": "senses_count", "type": "int32", "optional": True},
                {"name": "is_phrase", "type": "bool", "optional": True, "facet": True},
                {"name": "ipa", "type": "string[]", "optional": True},
                {
                    "name": "dialect_tags",
                    "type": "string[]",
                    "optional": True,
                    "facet": True,
                },
                {
                    "name": "roots",
                    "type": "string[]",
                    "optional": True,
                    "facet": True,
                },
                {"name": "etymology_text", "type": "string", "optional": True},
                {
                    "name": "categories",
                    "type": "string[]",
                    "optional": True,
                    "facet": True,
                },
                {
                    "name": "topics",
                    "type": "string[]",
                    "optional": True,
                    "facet": True,
                },
                {"name": "synonyms", "type": "string[]", "optional": True},
                {"name": "antonyms", "type": "string[]", "optional": True},
                {"name": "examples_text", "type": "string[]", "optional": True},
                {
                    "name": "glosses_embedding",
                    "type": "float[]",
                    "embed": {
                        "from": ["senses.glosses"],
                        "model_config": {"model_name": "ts/all-MiniLM-L12-v2"},
                    },
                },
            ],
        }

    @staticmethod
    def transform_record(record: Dict[str, Any]) -> Dict[str, Any]:
        """Transform a Kaikki JSONL record into a clean Typesense document."""
        doc: Dict[str, Any] = {
            "id": normalize_id(record),
            "pos": record.get("pos", "unknown"),
            "word": record.get("word", ""),
            "word_unvocalized": strip_syriac_diacritics(record.get("word", "")),
        }

        if "etymology_number" in record:
            doc["etymology_number"] = str(record["etymology_number"])

        # Forms + transliteration + unvocalized variants
        raw_forms = record.get("forms") or []
        forms_out: List[Dict[str, Any]] = []
        canonical_form = ""
        canonical_phonetic = ""
        canonical_latin = ""

        for form in raw_forms:
            if not isinstance(form, dict):
                continue
            word = form.get("form", "")
            if not word:
                continue
            translit = AIITranslit(word)
            entry: Dict[str, Any] = {
                "form": word,
                "form_unvocalized": strip_syriac_diacritics(word),
                "phonetic": translit["phonetic"],
            }
            if form.get("roman"):
                entry["roman"] = form["roman"]
            if form.get("tags"):
                entry["tags"] = form["tags"]
            forms_out.append(entry)

            if not canonical_form and "canonical" in (form.get("tags") or []):
                canonical_form = word
                canonical_phonetic = translit["phonetic"]
                canonical_latin = translit["latin"]

        if not canonical_form:
            canonical_form = doc["word"]
            fallback_translit = AIITranslit(canonical_form)
            canonical_phonetic = fallback_translit["phonetic"]
            canonical_latin = fallback_translit["latin"]

        doc["canonical_form"] = canonical_form
        doc["canonical_form_unvocalized"] = strip_syriac_diacritics(canonical_form)
        doc["canonical_phonetic"] = canonical_phonetic
        doc["canonical_latin"] = canonical_latin

        if forms_out:
            doc["forms"] = forms_out

        # Senses (keep full structured senses for rich detail page rendering)
        senses_out: List[Dict[str, Any]] = []
        all_synonyms: List[str] = []
        all_antonyms: List[str] = []
        all_categories: List[str] = []
        all_topics: List[str] = []
        all_examples_text: List[str] = []

        for top_syn in record.get("synonyms") or []:
            if isinstance(top_syn, dict) and top_syn.get("word"):
                all_synonyms.append(top_syn["word"])
        for top_ant in record.get("antonyms") or []:
            if isinstance(top_ant, dict) and top_ant.get("word"):
                all_antonyms.append(top_ant["word"])
        for top_cat in record.get("categories") or []:
            if isinstance(top_cat, dict) and top_cat.get("name"):
                all_categories.append(top_cat["name"])
            elif isinstance(top_cat, str):
                all_categories.append(top_cat)

        for sense in record.get("senses") or []:
            if not isinstance(sense, dict):
                continue
            glosses = sense.get("glosses") or []
            if not glosses:
                continue
            sense_entry: Dict[str, Any] = {"glosses": glosses}
            if sense.get("id"):
                sense_entry["id"] = sense["id"]
            if sense.get("tags"):
                sense_entry["tags"] = sense["tags"]
            if sense.get("qualifier"):
                sense_entry["qualifier"] = sense["qualifier"]
            if sense.get("examples"):
                cleaned_examples = []
                for ex in sense["examples"]:
                    if not isinstance(ex, dict):
                        continue
                    ex_out = {}
                    for k in ("text", "roman", "translation", "english", "ref"):
                        if ex.get(k):
                            ex_out[k] = ex[k]
                    if ex_out:
                        cleaned_examples.append(ex_out)
                        for k in ("text", "english", "translation"):
                            if ex_out.get(k):
                                all_examples_text.append(ex_out[k])
                if cleaned_examples:
                    sense_entry["examples"] = cleaned_examples
            if sense.get("synonyms"):
                syns = [s["word"] for s in sense["synonyms"] if isinstance(s, dict) and s.get("word")]
                if syns:
                    sense_entry["synonyms"] = syns
                    all_synonyms.extend(syns)
            if sense.get("antonyms"):
                ants = [a["word"] for a in sense["antonyms"] if isinstance(a, dict) and a.get("word")]
                if ants:
                    sense_entry["antonyms"] = ants
                    all_antonyms.extend(ants)
            if sense.get("topics"):
                all_topics.extend([t for t in sense["topics"] if isinstance(t, str)])
            if sense.get("categories"):
                for cat in sense["categories"]:
                    if isinstance(cat, dict) and cat.get("name"):
                        all_categories.append(cat["name"])
                    elif isinstance(cat, str):
                        all_categories.append(cat)
            senses_out.append(sense_entry)

        doc["senses"] = senses_out

        if not senses_out:
            return {}

        # Concise head-gloss terms dramatically improve exact English lookup ranking
        primary_terms = _extract_gloss_terms(senses_out[0]["glosses"])
        all_terms = _extract_gloss_terms(
            [g for s in senses_out for g in s["glosses"]]
        )
        if primary_terms:
            doc["primary_terms"] = primary_terms
        if all_terms:
            doc["all_terms"] = all_terms
        doc["senses_count"] = len(senses_out)
        doc["is_phrase"] = bool(
            doc["pos"] == "phrase" or " " in canonical_form.strip()
        )

        # Sounds / IPA / dialect tags
        ipa_list: List[str] = []
        dialect_tags: List[str] = []
        sounds_out: List[Dict[str, Any]] = []
        for snd in record.get("sounds") or []:
            if not isinstance(snd, dict):
                continue
            snd_entry: Dict[str, Any] = {}
            if snd.get("ipa"):
                snd_entry["ipa"] = snd["ipa"]
                ipa_list.append(snd["ipa"])
            if snd.get("tags"):
                snd_entry["tags"] = snd["tags"]
                dialect_tags.extend([t for t in snd["tags"] if isinstance(t, str)])
            if snd.get("note"):
                snd_entry["note"] = snd["note"]
                dialect_tags.append(str(snd["note"]))
            if snd_entry:
                sounds_out.append(snd_entry)

        if sounds_out:
            doc["sounds"] = sounds_out
        if ipa_list:
            doc["ipa"] = _unique_preserve_order(ipa_list)
        if dialect_tags:
            doc["dialect_tags"] = _unique_preserve_order(dialect_tags)

        # Etymology & Semitic roots
        if record.get("etymology_text"):
            doc["etymology_text"] = record["etymology_text"]

        roots: List[str] = []
        for tmpl in record.get("etymology_templates") or []:
            if not isinstance(tmpl, dict):
                continue
            if tmpl.get("name") in ("aii-root", "root"):
                args = tmpl.get("args") or {}
                for k in ("1", "2", "3"):
                    val = args.get(k)
                    if isinstance(val, str) and val.strip():
                        # Skip language codes like "aii" in generic {{root|aii|...}}
                        if tmpl.get("name") == "root" and k == "1":
                            continue
                        roots.append(strip_syriac_diacritics(val))
        if roots:
            doc["roots"] = _unique_preserve_order(roots)

        # Deduplicated flat lists for search & faceting
        if all_categories:
            doc["categories"] = _unique_preserve_order(all_categories)
        if all_topics:
            doc["topics"] = _unique_preserve_order(all_topics)
        if all_synonyms:
            doc["synonyms"] = _unique_preserve_order(all_synonyms)
        if all_antonyms:
            doc["antonyms"] = _unique_preserve_order(all_antonyms)
        if all_examples_text:
            doc["examples_text"] = _unique_preserve_order(all_examples_text)

        return doc


def _load_dotenv_files() -> None:
    """Load simple KEY=VALUE pairs from .env.local and .env at the repo root."""
    repo_root = Path(__file__).resolve().parents[1]
    for filename in (".env.local", ".env"):
        dotenv_path = repo_root / filename
        if not dotenv_path.exists():
            continue
        try:
            for raw in dotenv_path.read_text(encoding="utf-8").splitlines():
                line = raw.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip()
                if (val.startswith('"') and val.endswith('"')) or (
                    val.startswith("'") and val.endswith("'")
                ):
                    val = val[1:-1]
                if key and key not in os.environ:
                    os.environ[key] = val
        except Exception:
            pass


def _parse_import_result(result: str) -> Tuple[int, List[str]]:
    """Parse Typesense JSONL import response into (success_count, errors)."""
    success = 0
    errors: List[str] = []
    for line in result.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            parsed = json.loads(line)
            if parsed.get("success"):
                success += 1
            else:
                errors.append(parsed.get("error", line)[:200])
        except Exception:
            errors.append(line[:200])
    return success, errors


def update_collection(
    client: TypesenseClient,
    collection_name: str,
    source_path: Path,
    batch_size: int = 250,
) -> Dict[str, Any]:
    """Import documents from Kaikki JSONL into the given Typesense collection."""
    coll = client.client.collections[collection_name].documents

    batch: List[Dict[str, Any]] = []
    total_ok = 0
    total_err = 0
    skipped = 0
    sample_errors: List[str] = []

    def flush(items: List[Dict[str, Any]]) -> None:
        nonlocal total_ok, total_err
        payload = "\n".join(json.dumps(b, ensure_ascii=False) for b in items)
        result = coll.import_(payload, {"action": "upsert"})
        ok, errs = _parse_import_result(result)
        total_ok += ok
        total_err += len(errs)
        for e in errs:
            if len(sample_errors) < 10:
                sample_errors.append(e)

    with open(source_path, "r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except Exception:
                skipped += 1
                continue
            doc = AssyrianSchema.transform_record(rec)
            if not doc:
                skipped += 1
                continue
            batch.append(doc)
            if len(batch) >= batch_size:
                flush(batch)
                logger.info(
                    "Progress: %d imported, %d errors", total_ok, total_err
                )
                batch.clear()

    if batch:
        flush(batch)

    logger.info(
        "Finished import into %s: %d ok, %d errors, %d skipped",
        collection_name,
        total_ok,
        total_err,
        skipped,
    )
    if sample_errors:
        logger.warning("Sample errors: %s", sample_errors)

    return {
        "collection": collection_name,
        "imported": total_ok,
        "errors": total_err,
        "skipped": skipped,
        "sample_errors": sample_errors,
    }


def test_query(client: TypesenseClient, collection_name: str) -> None:
    """Run read-only example search queries against the collection."""
    queries = [
        ("dog", "senses.glosses,canonical_form,canonical_form_unvocalized,canonical_phonetic"),
        ("ܟܠܒܐ", "canonical_form_unvocalized,forms.form_unvocalized,canonical_form,forms.form"),
        ("peace", "senses.glosses,canonical_form,canonical_form_unvocalized,canonical_phonetic"),
    ]
    for q, query_by in queries:
        res = client.client.collections[collection_name].documents.search(
            {
                "q": q,
                "query_by": query_by,
                "per_page": 3,
            }
        )
        top = [
            (
                h["document"].get("canonical_form"),
                h["document"].get("canonical_phonetic"),
                (h["document"].get("senses") or [{}])[0].get("glosses", [""])[0][:50],
            )
            for h in res.get("hits", [])
        ]
        print(f"Q={q!r} -> found={res['found']} top3={top}")


def print_stats(client: TypesenseClient) -> None:
    """Print collections and aliases from Typesense."""
    print("Collections:")
    for c in client.get_collections():
        print(f"  - {c['name']}: {c['num_documents']} docs")
    print("Aliases:")
    for a in client.get_aliases():
        print(f"  - {a['name']} -> {a['collection_name']}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Typesense helper script for Lishana Assyrian dictionary management"
    )
    parser.add_argument(
        "action",
        choices=["update", "test", "alias", "stats"],
        help="Action: 'update' (build versioned collection), 'test' (read-only), 'alias' (swap alias), 'stats'",
    )
    parser.add_argument(
        "--source",
        type=Path,
        default=DEFAULT_DATA_PATH,
        help="Path to Kaikki Assyrian JSONL file",
    )
    parser.add_argument(
        "--collection",
        type=str,
        default=None,
        help="Target collection name (defaults to timestamped name for update, or alias for test)",
    )
    parser.add_argument(
        "--alias",
        type=str,
        default=DEFAULT_ALIAS,
        help="Collection alias name (default: assyrian_dictionary)",
    )
    parser.add_argument(
        "--swap-alias",
        action="store_true",
        help="After a clean update (0 errors), point --alias to the new collection",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Allow overwriting an existing collection (never used on test)",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=250,
        help="Batch size for Typesense upsert imports (default: 250)",
    )
    args = parser.parse_args()

    _load_dotenv_files()

    api_key = os.getenv("TYPESENSE_API_KEY") or os.getenv(
        "NEXT_PUBLIC_TYPESENSE_API_KEY", "xyz"
    )
    host = os.getenv("TYPESENSE_HOST", "localhost")
    port = int(os.getenv("TYPESENSE_PORT", "8108"))
    protocol = os.getenv("TYPESENSE_PROTOCOL", "http")

    client = TypesenseClient(
        api_key=api_key,
        host=host,
        port=port,
        protocol=protocol,
        connection_timeout_seconds=30,
    )

    if args.action == "stats":
        print_stats(client)
        return

    if args.action == "test":
        target = args.collection or args.alias
        test_query(client, target)
        return

    if args.action == "alias":
        if not args.collection:
            raise SystemExit("--collection is required for action 'alias'")
        res = client.upsert_alias(args.alias, args.collection)
        logger.info("Alias updated: %s -> %s", res["name"], res["collection_name"])
        return

    if args.action == "update":
        if not args.source.exists():
            raise SystemExit(f"Source file not found: {args.source}")

        ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        collection_name = args.collection or f"{args.alias}_{ts}"
        schema = AssyrianSchema(collection_name=collection_name).schema
        client.create_collection(schema, overwrite=args.overwrite)
        summary = update_collection(
            client, collection_name, args.source, batch_size=args.batch_size
        )
        if args.swap_alias:
            if summary["errors"] > 0:
                raise SystemExit(
                    f"Refusing to swap alias due to {summary['errors']} import errors."
                )
            # Note: Typesense requires deleting a real collection of the same name before aliasing.
            existing_target = client.alias_target(args.alias)
            if existing_target is None and client.collection_exists(args.alias):
                logger.warning(
                    "Cannot create alias '%s' because a real collection with that name exists. "
                    "Back up / verify '%s', delete the old real collection, then run: "
                    "python scripts/typesense-helper.py alias --alias %s --collection %s",
                    args.alias,
                    collection_name,
                    args.alias,
                    collection_name,
                )
            else:
                res = client.upsert_alias(args.alias, collection_name)
                logger.info(
                    "Alias swapped: %s -> %s (previous: %s)",
                    res["name"],
                    res["collection_name"],
                    existing_target,
                )


if __name__ == "__main__":
    main()
