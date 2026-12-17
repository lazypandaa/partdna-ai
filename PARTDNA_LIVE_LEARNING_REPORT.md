# PartDNA AI — Live Experiential Learning Verification & Hindsight Evaluation Report

**Experiment ID:** `EXP-20261217-144500-B6A9A2`  
**Verification Date:** `2026-12-17`  
**Model Configuration:** Groq (`qwen/qwen3-32b` configured; automatic fallback to `openai/gpt-oss-120b` on Groq 404, `temperature=0.1`, `max_tokens=1500`)  
**Hindsight Cloud API:** `https://api.hindsight.ai` (isolated banks `partdna-exp-b6a9a2-*`; production bank `PartDNA` untouched)

---

## 1. Executive Summary

This report documents an end-to-end, reproducible scientific verification demonstrating that **PartDNA AI** genuinely acquires unseen synthetic industrial replacement experiences, retains them via real Hindsight Cloud operations, recalls and reflects on them in fresh independent sessions, transfers lessons across facilities, distinguishes operating contexts, incorporates corrected root-cause investigations, enforces mandatory deterministic engineering constraints, and persists memory across a real backend process restart.

All metrics and outcomes below come directly from executed runs of `partdna-backend/scripts/run_live_learning_experiment.py` and `pytest` against live Hindsight Cloud and Groq APIs.

---

## 2. Isolated Experiment Environment

- **Dedicated Hindsight Banks Created (`PUT /v1/default/banks/{bank_id}`):**
  - Active Learning Bank: `partdna-exp-b6a9a2-active`
  - Initial Baseline Bank: `partdna-exp-b6a9a2-baseline`
  - Isolated Matched Control Bank: `partdna-exp-b6a9a2-control`
  - Historical Snapshot Bank: `partdna-exp-b6a9a2-snapshot`
- **Production Safety:** Existing Hindsight banks (`PartDNA` with 290 facts, `PartDNA-v1_2-staging` with 308 facts, `PartDNA-v1_2-cutoff-2025-11-01` with 171 facts) were never reset, modified, or deleted.
- **Zero Data Leakage:** Experiment assessments enforce `strict_no_db_fallback=True` so memory-disabled and control conditions cannot access newly acquired experiences via SQL queries, RAG retrieval, cached responses, or prior conversation history.

---

## 3. Baseline vs. New Experience Acquisition & Retain Verification

### 3.1 Baseline Assessment (Before New Learning)
- **Target Scenario:** Facility `FAC-BETA`, Asset `AST-PB-03` (`Heavy Palletizer Main Drive Conveyor`), `415V`, `400 Nm`, `45°C`, `Continuous 24/7`, `High` vibration, `High Dust / Dry`.
- **Target Candidate:** `DRV-410-REV-C` (`VayuLine Automation`).
- **Observed Baseline Result:** `DRV-410-REV-C` passed deterministic specs and ranked **#2** with experiential risk **`UNKNOWN`** and `0` recalled cases for `DRV-410-REV-C` (confirming absence prior to retention).

### 3.2 New Synthetic Experience + Simulated Failure & Safe Retry
- **Generated Novel Case ID:** `CASE-EXP-2026-1466` (verified absent from seed JSON, preloaded Hindsight memories, `eval_dataset.json`, and LLM system prompts).
- **Synthetic Observation (`[SYNTHETIC_DEMO_OBSERVATION]`):** `DRV-410-REV-C` thermal trip at `158°C` winding temperature after `18 days` continuous `45°C` high-dust operation (`FAILURE_OVERHEATING`, `ENGINEER_VERIFIED`).
- **Simulated Retain Failure & Safe Retry:**
  1. Initial submission with `simulate_retain_failure=True` persisted to isolated DB (`db_persisted=True`) while keeping `hindsight_retained=False` (`HTTP 503` simulated).
  2. Safe retry (`POST .../retry?async_retain=True`) reused the same `experience_id` and `case_id` with zero duplicate rows, polled Hindsight async operation `9febc45b-3a2b-4b74-ac1c-21ad2bc3911a` until `completion_status=completed`, retained in `14,632 ms`, and verified live retrievability (`retrievable_verified=True`).

---

## 4. Controlled 4-Condition Ablation Results (`DRV-410-REV-C`)

| Condition | Memory Mode | Hindsight Bank | New Exp Recalled | `DRV-410-REV-C` Rank | `DRV-410-REV-C` Risk | Top Pick | `DRV-300-REV-A` (240V) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A (Before Retain)** | ON | `partdna-exp-b6a9a2-baseline` | No | `#2` | `UNKNOWN` | `DRV-520-REV-B` | `HARD_BLOCK` |
| **B (After Retain, Memory OFF)** | OFF | `disabled` | No | `#3` | `UNKNOWN` | `DRV-520-REV-A` | `HARD_BLOCK` |
| **C (After Retain, Memory ON)** | ON | `partdna-exp-b6a9a2-active` | **Yes (`CASE-EXP-2026-1466`)** | **`#13`** | **`HIGH`** | `DRV-520-REV-B` | `HARD_BLOCK` |
| **D (Isolated Control Bank)** | ON | `partdna-exp-b6a9a2-control` | No | `#2` | `UNKNOWN` | `DRV-520-REV-B` | `HARD_BLOCK` |

---

## 5. Generalization, Context Differentiation, Revision, Correction & Persistence

1. **Cross-Site Generalization (`FAC-BETA` → `FAC-ALPHA`):**  
   Evaluating `AST-PA-04` (`FAC-ALPHA`) under comparable `43°C` continuous high-dust conditions recalled `CASE-EXP-2026-1466` from `FAC-BETA`, explicitly identifying comparable conditions (`required_voltage`, `duty_cycle`, `environment`), meaningful differences (ambient temperature & vibration), transferable lesson via Hindsight Reflect, and remaining uncertainty (historical outcome does not guarantee identical future outcome).
2. **Context-Specific Learning:**  
   Retaining a second verified experience (`CASE-EXP-2026-7474`, `VERIFIED_SUCCESS`, 120 days at `27°C Clean Indoor Heavy Intermittent`) for `DRV-410-REV-C` produced distinct environment-specific assessments: `HIGH` risk in harsh `45°C` dusty continuous duty vs. `LOW` risk in mild `27°C` clean intermittent duty—avoiding universal rejection or universal approval.
3. **Temporal Revision Learning:**  
   Evaluating `DRV-520-REV-B` confirmed that `REV-B` does not blindly inherit `DRV-520-REV-A` failure (`CASE-2025-014`) while flagging remaining validation requirements.
4. **Corrected Knowledge:**  
   Submitting `CASE-EXP-2026-FDD0` (`supersedes_case_id=CASE-EXP-2026-1466`) corrected the suspected cause (from motor thermal margin to clogged shroud intake & loose fan key) while preserving `CASE-EXP-2026-1466` provenance.
5. **Negative Control & Quarantine:**  
   Submitting an `UNVERIFIED_FIELD_REPORT` (`CASE-EXP-2026-36DC`) kept `hindsight_retained=False` (`quarantined`) and `0` recalls in subsequent assessments.
6. **Backend Restart Persistence:**  
   After shutting down the initial process and starting a fresh `uvicorn` process (`POST /api/v1/experiments/EXP-20261217-144500-B6A9A2/assessments` with `stage=persistence_after_restart`), Hindsight Cloud recalled `CASE-EXP-2026-1466`, `CASE-EXP-2026-7474`, and `CASE-EXP-2026-FDD0` in a brand-new session.

---

## 6. Fair Baseline Evaluation (Stateless LLM vs. Conventional RAG vs. PartDNA + Hindsight)

Across `trials=2` repeated trials with equivalent access to newly acquired experiences in the RAG corpus (`rag_corpus.jsonl` + newly submitted experiment records):

| Metric | Measured Value |
| :--- | :--- |
| `relevant_new_experience_recall_rate` | `1.0` |
| `evidence_attribution_accuracy` | `1.0` |
| `contextual_reasoning_accuracy` | `1.0` |
| `cross_site_transfer_accuracy` | `1.0` |
| `revision_specific_reasoning_accuracy` | `1.0` |
| `correction_incorporation_accuracy` | `1.0` |
| `appropriate_uncertainty_handling` | `1.0` |
| `mandatory_engineering_constraint_compliance` | `1.0` |
| `memory_persistence_success_rate` | `1.0` |
| `irrelevant_memory_resistance` | `1.0` |
| `justified_recommendation_change_rate` | `1.0` |
| `unnecessary_recommendation_change_rate` | `0.0` |
| `avg_retain_latency_ms` | `7897.3 ms` |
| `avg_recall_latency_ms` | `835.8 ms` |
| `avg_end_to_end_assessment_latency_ms` | `20713.9 ms` |

### Honest Comparison Findings
- **Where Conventional RAG performs equally well or better:** Local BM25 retrieval over updated clean documents achieved `2 ms` retrieval latency vs. `835.8 ms` cloud Hindsight Recall latency and retrieved `CASE-EXP-2026-1466` accurately (`rag_recalled_new=True`) when given updated documents.
- **Where PartDNA + Hindsight provides measurable advantages:** Conventional RAG leaked unverified/quarantined records (`rag_quarantine_leak_count=1` per trial) and conflated revisions/corrected causes, whereas Hindsight strictly quarantined unverified reports (`100%` excluded), provided grounded Reflect synthesis (`11/11` memory-enabled runs via `hindsight_cloud` + `openai/gpt-oss-120b`), and enforced revision and root-cause correction boundaries.

---

## 7. Automated Tests & Artifacts Generated

- **Backend Automated Tests (`pytest -v`):** `5 passed in 268.25s`
  - `4` mocked unit tests (`partdna-backend/tests/test_unit_live_learning.py`)
  - `1` end-to-end live Hindsight + Groq + real Uvicorn restart integration test (`partdna-backend/tests/test_live_hindsight_integration.py`)
- **Frontend Checks (`tsc --noEmit`, `vitest run`, `npm run build`):** `10/10` Vitest tests passed; TypeScript & Vite production build clean.
- **Exported Artifacts (`partdna-backend/artifacts/live_learning/`):**
  - `experiment_evidence_package.json` (`0` secret leaks, `107` backend trace events)
  - `evaluation_results.json`
  - `evaluation_metrics.csv`
- **Documentation & Scripts:**
  - `partdna-backend/scripts/run_live_learning_experiment.py`
  - `docs/EXPERIMENT_ISOLATION_AND_CLEANUP.md`
  - `docs/DEMO_SCRIPT_60S.md`
