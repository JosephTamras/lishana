# Lishana — Project Context

*Last updated: December 31, 2026*

## What Lishana Is
Lishana (ܠܫܢܐ, "language / tongue") is an Assyrian Neo-Aramaic (Suret) ↔ English dictionary designed to provide fast, accurate search across English glosses, vocalized Syriac, unvocalized Syriac, phonetic spellings, and descriptive phrases.

## Architecture
| Layer | Details |
| --- | --- |
| **Frontend** | Next.js `16.5.3` (App Router, Turbopack), React 19, Tailwind v4, `react-instantsearch`, deployed at https://lishana.vercel.app/ |
| **Search Backend** | Self-hosted Typesense `29.0` (Docker) on `localhost:8108`, exposed via Cloudflare Tunnel (`cloudflared`) |
| **Server Stack Path** | `/home/jtamras/Desktop/code/typesense/` (`docker-compose.yml`, `.env`, `typesense-data/`, `scripts/my-venv/`) |
| **Admin Auth** | `TYPESENSE_API_KEY` stored in `/home/jtamras/Desktop/code/typesense/.env` (`chmod 600`) |
| **Frontend Auth** | Scoped search-only API key (`actions: ['documents:search']`, `collections: ['assyrian_dictionary']`) in Vercel env vars |
| **Data Source** | Kaikki.org Assyrian Neo-Aramaic JSONL (Wiktionary extract, CC-BY-SA) |
| **Transliteration** | `scripts/AIITranslit.py` (rule-based Eastern Syriac → Latin + English-friendly phonetic) |

## Live Backend State (Dec 31, 2026)
- **Alias:** `assyrian_dictionary` → `assyrian_dictionary_20261231_v2`
- **Source Dump:** Kaikki `Last-Modified: Oct 30, 2026` (**7,331 entries**, 0 import errors)
- **Backup:** `/home/jtamras/Desktop/code/typesense/backup_assyrian_dictionary_20251209.jsonl` (6,533 entries from Dec 9, 2025)
- **Embedding Model:** Typesense built-in `ts/all-MiniLM-L12-v2` on `senses.glosses`

## Quality Baselines (`tests/search_eval.py`, n=47)
| Category | Baseline (Dec 2025, legacy) | Current (Oct 2026, tuned) |
| --- | --- | --- |
| Overall Top-1 | 23/47 (48.9%) | **36/47 (76.6%)** |
| Overall Top-3 | 30/47 (63.8%) | **42/47 (89.4%)** |
| Unvocalized Syriac Top-1 | 0/10 (0.0%) | **10/10 (100.0%)** |
| Vocalized Syriac Top-1 | 4/4 (100.0%) | **4/4 (100.0%)** |
| Phonetic Top-1 | 7/8 (87.5%) | **8/8 (100.0%)** |
| Semantic (3+ words) Top-3 | 0/5 (0.0%) | **2/5 (40.0%)** |

## Related Ecosystem
- `JosephTamras/Mamlal` — daily Assyrian word game (uses same Kaikki / AssyrianLanguages ecosystem)
- Candidate future sources (pending Spike S4 licensing/structure review): AssyrianLanguages.org, Oraham (1943), Maclean (1901), Beth Mardutho SEDRA, Classical Syriac (`syc`), Chaldean (`cld`), Turoyo (`tru`).
