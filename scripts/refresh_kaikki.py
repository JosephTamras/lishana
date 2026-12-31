"""Check and download the latest Kaikki Assyrian Neo-Aramaic JSONL dump.

Usage:
    python scripts/refresh_kaikki.py --check
    python scripts/refresh_kaikki.py --download
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import urllib.request

KAIKKI_URL = (
    "https://kaikki.org/dictionary/Assyrian%20Neo-Aramaic/"
    "kaikki.org-dictionary-AssyrianNeoAramaic.jsonl"
)
DATA_DIR = Path(__file__).resolve().parent / "data"
DATA_PATH = DATA_DIR / "kaikki.org-dictionary-AssyrianNeoAramaic.jsonl"
STATE_PATH = DATA_DIR / ".kaikki_state.json"
MIN_EXPECTED_ENTRIES = 6000


def fetch_remote_headers() -> dict:
    req = urllib.request.Request(KAIKKI_URL, method="HEAD")
    with urllib.request.urlopen(req, timeout=20) as resp:
        return {
            "etag": resp.headers.get("ETag", "").strip(),
            "last_modified": resp.headers.get("Last-Modified", "").strip(),
            "content_length": int(resp.headers.get("Content-Length", "0") or 0),
        }


def load_state() -> dict:
    if STATE_PATH.exists():
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    return {}


def save_state(state: dict) -> None:
    STATE_PATH.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")


def validate_jsonl(path: Path) -> int:
    count = 0
    with path.open("r", encoding="utf-8") as fh:
        for i, line in enumerate(fh, 1):
            line = line.strip()
            if not line:
                continue
            obj = json.loads(line)
            if "word" not in obj or "senses" not in obj:
                raise ValueError(f"Line {i} missing required keys")
            count += 1
    if count < MIN_EXPECTED_ENTRIES:
        raise ValueError(
            f"Only {count} entries found (expected >= {MIN_EXPECTED_ENTRIES}); aborting."
        )
    return count


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Check and refresh Kaikki Assyrian Neo-Aramaic dictionary data"
    )
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--check", action="store_true", help="Check if newer data exists")
    group.add_argument("--download", action="store_true", help="Download if newer")
    parser.add_argument("--force", action="store_true", help="Force re-download")
    args = parser.parse_args()

    remote = fetch_remote_headers()
    local_state = load_state()
    local_size = DATA_PATH.stat().st_size if DATA_PATH.exists() else 0

    is_newer = (
        args.force
        or not DATA_PATH.exists()
        or (remote["etag"] and remote["etag"] != local_state.get("etag"))
        or (
            remote["content_length"]
            and remote["content_length"] != local_size
        )
    )

    print(
        json.dumps(
            {
                "remote": remote,
                "local_size": local_size,
                "local_state": local_state,
                "update_available": is_newer,
            },
            indent=2,
        )
    )

    if args.check or not is_newer:
        return

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp_path = DATA_PATH.with_suffix(".jsonl.tmp")
    print(f"Downloading {KAIKKI_URL} -> {tmp_path} ...")
    urllib.request.urlretrieve(KAIKKI_URL, tmp_path)
    count = validate_jsonl(tmp_path)
    tmp_path.replace(DATA_PATH)
    save_state(
        {
            **remote,
            "entries": count,
            "downloaded_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    print(f"Updated {DATA_PATH} with {count} validated entries.")


if __name__ == "__main__":
    main()
