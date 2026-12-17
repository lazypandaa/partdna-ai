# Experiment Isolation & Cleanup Guide

## 1. Isolation Architecture

PartDNA AI strictly isolates live experiential learning experiments from production data and preloaded Hindsight memories:

| Layer | Production / Baseline | Live Learning Experiment |
| :--- | :--- | :--- |
| **Hindsight Bank** | `PartDNA` (290 facts, untouched), `PartDNA-v1_2-staging`, `PartDNA-v1_2-cutoff-2025-11-01` | 4 unique banks per experiment (`partdna-exp-<id>-active`, `-baseline`, `-control`, `-snapshot`) |
| **SQL Tables** | `facilities`, `assets`, `parts`, `substitution_cases`, `installation_outcomes` | `live_experiments`, `live_experiment_assessments`, `live_experiment_experiences`, `live_experiment_events` |
| **Recall Fallback** | Configurable (`local_fallback` if cloud unavailable) | `strict_no_db_fallback=True` (never falls back to SQL, RAG, or session history) |
| **Case IDs** | `CASE-2024-*` .. `CASE-2026-*` | Unique `CASE-EXP-YYYY-XXXX` verified absent from seed data, eval dataset, and prompts |

## 2. Protected Bank Guardrail

`HindsightService.delete_experiment_bank(bank_id)` enforces an allowlist + blocklist:
- Refuses any bank in `PROTECTED_HINDSIGHT_BANKS` (`PartDNA`, `PartDNA-v1_2-staging`, `PartDNA-v1_2-cutoff-2025-11-01`).
- Refuses any `bank_id` that does not start with `partdna-exp-`.

## 3. Cleanup Procedures

### Via UI (Live Learning Lab)
Click the **Trash** icon next to `New Experiment` in **Memory ON vs OFF -> Live Learning Lab** to delete the 4 temporary `partdna-exp-*` banks on Hindsight Cloud while preserving the exported evidence in SQLite.

### Via API
```bash
curl -X DELETE http://127.0.0.1:8000/api/v1/experiments/<EXPERIMENT_ID>/banks
```

### Via Experiment Runner
`python scripts/run_live_learning_experiment.py` automatically deletes its temporary `partdna-exp-*` banks in a `finally:` block after exporting `artifacts/live_learning/experiment_evidence_package.json`. Pass `--keep-banks` only if you want to inspect the temporary banks in Hindsight Cloud before manual deletion.
