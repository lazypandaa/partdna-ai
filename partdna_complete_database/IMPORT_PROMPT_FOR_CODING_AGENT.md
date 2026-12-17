# Prompt to Paste into Your Local Coding Agent (Antigravity)

Copy and paste the text below after extracting `partdna_complete_database/` inside `partdna-backend/`:

---

I have imported the complete synthetic dataset package in `partdna_complete_database/` (containing CSVs, JSON, PostgreSQL SQL, a prebuilt SQLite database, Hindsight Retain payloads, and 20 chronological evaluation scenarios).

Please update `partdna-backend` cleanly while keeping all existing `/api/v1/*` request and response schemas working:

1. Refactor `app/seed/seed_data.py` to load records idempotently from `partdna_complete_database/database/json/`:
   - `facilities.json` (2 facilities: `FAC-ALPHA`, `FAC-BETA`)
   - `assets.json` (10 conveyor assets including `AST-PB-03`)
   - `parts.json` (25 parts: 20 candidate replacements + 5 obsolete OEM drives)
   - `substitution_cases.json` (61 cases spanning `2024-06` to `2026-12`)
   - `installation_outcomes.json` (47 `ENGINEER_VERIFIED`, 7 quarantined `UNVERIFIED`, 7 `PENDING`)
2. Preserve all existing anchor IDs (`CASE-2025-014`, `CASE-2026-002`, `CASE-2026-011`, `DRV-520-REV-A`, `DRV-520-REV-B`, `DRV-610-REV-C`, `DRV-300-REV-A`) and ensure `DRV-900-REV-A` (missing `max_ambient_temp_c`) triggers `ABSTAIN_MISSING_DATA` and `DRV-300-REV-A` / `DRV-910-REV-A` trigger `HARD_BLOCK`.
3. Update `app/services/hindsight_service.py` default base URL to `https://api.hindsight.vectorize.io` (Cloud) using `Authorization: Bearer $HINDSIGHT_API_KEY` (`hsk_...`), and verify it calls `/v1/default/banks/{bank_id}/memories` with strictly `ENGINEER_VERIFIED` items (never retaining `UNVERIFIED` or `PENDING` records).
4. Wire `scripts/seed_hindsight.py` (or reuse `partdna_complete_database/hindsight/seed_hindsight.py`) and support `partdna_complete_database/eval/eval_dataset.json` + `partdna_complete_database/hindsight/rag_corpus.jsonl` for evaluation.
5. Run `python3 partdna_complete_database/scripts/validate_dataset.py` and verify all `/api/v1/*` endpoints return expected responses on the expanded dataset.
