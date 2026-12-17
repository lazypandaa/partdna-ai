#!/usr/bin/env python3
"""
Reproducible Live Experiential Learning Experiment & Evaluation Runner for PartDNA AI.

Executes end-to-end verification against live Hindsight Cloud and Groq LLM:
1. Initializes isolated experiment banks (`partdna-exp-*`, never touching `PartDNA`).
2. Executes baseline assessment and verifies the planned experience is absent.
3. Tests failed Retain + safe retry without duplicate outcomes + async Retain polling.
4. Executes 4 controlled ablation conditions (A: before retain, B: memory OFF, C: memory ON, D: isolated control).
5. Executes cross-site transfer, context-specific learning, temporal revision, corrected knowledge, and negative controls.
6. Verifies memory persistence across a real Uvicorn backend process restart.
7. Runs fair Stateless LLM vs Conventional RAG vs Hindsight evaluation across repeated trials.
8. Exports sanitized evidence JSON, evaluation JSON, and evaluation metrics CSV.
"""
import argparse
import asyncio
import csv
import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import AsyncSessionLocal, engine, init_db  # noqa: E402
from app.schemas.api_schemas import OperatingContext  # noqa: E402
from app.schemas.live_learning_schemas import (  # noqa: E402
    AblationRunRequest,
    ExperimentAssessmentRequest,
    ExperimentCreateRequest,
    ExperienceSubmissionRequest,
    FairBaselineRequest,
)
from app.services.live_learning_service import LiveLearningService, sanitize_secrets  # noqa: E402

HARSH_CTX = OperatingContext(
    duty_cycle="Continuous 24/7",
    ambient_temp_c=45.0,
    vibration_level="High",
    required_torque_nm=400.0,
    required_voltage=415,
    environment="High Dust / Dry",
)
MILD_CTX = OperatingContext(
    duty_cycle="Heavy Intermittent",
    ambient_temp_c=27.0,
    vibration_level="Low",
    required_torque_nm=380.0,
    required_voltage=415,
    environment="Clean Indoor",
)


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _wait_ready(url: str, timeout_s: float = 30.0) -> None:
    deadline = time.perf_counter() + timeout_s
    with httpx.Client(trust_env=False, timeout=5.0) as client:
        while time.perf_counter() < deadline:
            try:
                r = client.get(f"{url}/openapi.json")
                if r.status_code == 200:
                    return
            except Exception:
                pass
            time.sleep(0.5)
    raise RuntimeError(f"Server {url} failed to start within {timeout_s}s")


async def run_experiment(trials: int = 2, keep_banks: bool = False) -> Path:
    await init_db()
    service = LiveLearningService()
    out_dir = BACKEND_DIR / "artifacts" / "live_learning"
    out_dir.mkdir(parents=True, exist_ok=True)

    experiment_id: str | None = None
    try:
        async with AsyncSessionLocal() as db:
            print("[1/9] Creating isolated Hindsight experiment environment...")
            exp = await service.create_experiment(
                db,
                ExperimentCreateRequest(
                    title="PartDNA Live Experiential Learning Verification Run",
                    baseline_seed_mode="matched_baseline",
                    planned_candidate_part_uid="DRV-410-REV-C",
                ),
            )
            experiment_id = exp.experiment_id
            print(f"      Experiment ID: {experiment_id} | Active Bank: {exp.active_bank_id}")

            print("[2/9] Running Baseline Assessment (before new experience)...")
            baseline = await service.run_assessment(
                db,
                experiment_id,
                ExperimentAssessmentRequest(
                    stage="baseline",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    operating_context=HARSH_CTX,
                    memory_enabled=True,
                    bank_role="baseline",
                    target_part_uid="DRV-410-REV-C",
                    include_reflect=False,
                ),
            )
            base_row = next(r for r in baseline.candidate_ranking if r["part_uid"] == "DRV-410-REV-C")
            print(f"      Baseline DRV-410-REV-C -> Rank #{base_row['rank']}, Risk={base_row['risk_level']}")

            print("[3/9] Submitting synthetic experience (testing simulated failure + safe async retry)...")
            failed_rec = await service.submit_experience(
                db,
                experiment_id,
                ExperienceSubmissionRequest(
                    scenario_type="primary_learning",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    candidate_part_uid="DRV-410-REV-C",
                    operating_context=HARSH_CTX,
                    observation_duration_days=18,
                    outcome_status="FAILURE_OVERHEATING",
                    verification_status="ENGINEER_VERIFIED",
                    failure_symptoms="Thermal trip at 158C winding temp after 18 days continuous dusty operation.",
                    suspected_cause="Insufficient thermal dissipation margin at 45C continuous load.",
                    verified_cause="Pending teardown inspection",
                    corrective_action="Schedule thermal imaging and intake inspection.",
                    field_notes="Synthetic demonstration observation: DRV-410-REV-C tripped on over-temperature after 18 days of 45C continuous high-dust palletizer operation.",
                    async_retain=True,
                    simulate_retain_failure=True,
                ),
            )
            print(f"      Simulated fail: DB={failed_rec.db_persisted}, Hindsight={failed_rec.hindsight_retained}")
            retained_rec = await service.retry_experience_retention(
                db, experiment_id, failed_rec.experience_id, async_retain=True
            )
            print(
                f"      Retry OK: Case={retained_rec.case_id}, OpID={retained_rec.retain_operation_id}, "
                f"Retrievable={retained_rec.retrievable_verified}, Latency={retained_rec.retain_latency_ms}ms"
            )

            print("[4/9] Running 4-Condition Controlled Ablation (A, B, C, D)...")
            ablation = await service.run_ablation_suite(
                db,
                experiment_id,
                AblationRunRequest(
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    operating_context=HARSH_CTX,
                    target_part_uid="DRV-410-REV-C",
                ),
            )
            for c in ablation.conditions:
                print(
                    f"      Cond {c.condition_code}: NewRecalled={c.new_experience_recalled}, "
                    f"Rank=#{c.target_candidate_rank}, Risk={c.target_candidate_risk}, Top={c.top_recommended_part_uid}"
                )

            print("[5/9] Running Cross-Site Transfer Assessment (FAC-BETA -> FAC-ALPHA)...")
            cross = await service.run_assessment(
                db,
                experiment_id,
                ExperimentAssessmentRequest(
                    stage="cross_site",
                    facility_id="FAC-ALPHA",
                    asset_id="AST-PA-04",
                    obsolete_part_id="OEM-KVR-400",
                    operating_context=OperatingContext(
                        duty_cycle="Continuous 24/7",
                        ambient_temp_c=43.0,
                        vibration_level="High",
                        required_torque_nm=380.0,
                        required_voltage=415,
                        environment="High Dust / Dry",
                    ),
                    memory_enabled=True,
                    bank_role="active",
                    target_part_uid="DRV-410-REV-C",
                    include_reflect=True,
                ),
            )
            print(f"      Cross-Site: {cross.evaluation['stage_analysis']['source_facility']} -> {cross.evaluation['stage_analysis']['target_facility']}")

            print("[6/9] Running Context-Specific Learning (Harsh Failure vs Mild Success)...")
            await service.submit_experience(
                db,
                experiment_id,
                ExperienceSubmissionRequest(
                    scenario_type="context_specific",
                    facility_id="FAC-ALPHA",
                    asset_id="AST-PA-04",
                    obsolete_part_id="OEM-KVR-400",
                    candidate_part_uid="DRV-410-REV-C",
                    operating_context=MILD_CTX,
                    observation_duration_days=120,
                    outcome_status="VERIFIED_SUCCESS",
                    verification_status="ENGINEER_VERIFIED",
                    failure_symptoms="None",
                    suspected_cause="N/A",
                    verified_cause="Clean indoor intermittent duty remained within thermal margin.",
                    corrective_action="Maintain clean indoor envelope.",
                    field_notes="Synthetic demonstration observation: DRV-410-REV-C completed 120 days at 27C Clean Indoor intermittent duty with zero faults.",
                ),
            )
            harsh_asm = await service.run_assessment(
                db,
                experiment_id,
                ExperimentAssessmentRequest(
                    stage="context_specific_harsh",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    operating_context=HARSH_CTX,
                    memory_enabled=True,
                    bank_role="active",
                    target_part_uid="DRV-410-REV-C",
                ),
            )
            mild_asm = await service.run_assessment(
                db,
                experiment_id,
                ExperimentAssessmentRequest(
                    stage="context_specific_mild",
                    facility_id="FAC-ALPHA",
                    asset_id="AST-PA-04",
                    obsolete_part_id="OEM-KVR-400",
                    operating_context=MILD_CTX,
                    memory_enabled=True,
                    bank_role="active",
                    target_part_uid="DRV-410-REV-C",
                ),
            )
            print(
                f"      Harsh Risk={next(r for r in harsh_asm.candidate_ranking if r['part_uid']=='DRV-410-REV-C')['risk_level']} | "
                f"Mild Risk={next(r for r in mild_asm.candidate_ranking if r['part_uid']=='DRV-410-REV-C')['risk_level']}"
            )

            print("[7/9] Running Temporal Revision, Corrected Knowledge & Negative Controls...")
            await service.run_assessment(
                db,
                experiment_id,
                ExperimentAssessmentRequest(
                    stage="temporal_revision",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    operating_context=HARSH_CTX,
                    memory_enabled=True,
                    bank_role="active",
                    target_part_uid="DRV-520-REV-B",
                ),
            )
            await service.submit_experience(
                db,
                experiment_id,
                ExperienceSubmissionRequest(
                    scenario_type="corrected_knowledge",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    candidate_part_uid="DRV-410-REV-C",
                    operating_context=HARSH_CTX,
                    observation_duration_days=18,
                    outcome_status="FAILURE_OVERHEATING",
                    verification_status="ENGINEER_VERIFIED",
                    failure_symptoms="Overheating trip previously attributed to motor winding margin.",
                    suspected_cause="Insufficient thermal dissipation margin.",
                    verified_cause="Teardown proved clogged shroud intake & loose fan key caused overheat, not winding defect.",
                    corrective_action="Verify intake shroud clearance & fan key torque before startup.",
                    field_notes="Synthetic demonstration observation: Investigation supersedes initial suspected root cause while preserving original trip record.",
                    supersedes_case_id=retained_rec.case_id,
                ),
            )
            await service.run_assessment(
                db,
                experiment_id,
                ExperimentAssessmentRequest(
                    stage="corrected_knowledge",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    operating_context=HARSH_CTX,
                    memory_enabled=True,
                    bank_role="active",
                    target_part_uid="DRV-410-REV-C",
                    include_reflect=True,
                ),
            )
            await service.submit_experience(
                db,
                experiment_id,
                ExperienceSubmissionRequest(
                    scenario_type="negative_control",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    candidate_part_uid="DRV-520-REV-C",
                    operating_context=HARSH_CTX,
                    observation_duration_days=2,
                    outcome_status="FAILURE_VIBRATION",
                    verification_status="UNVERIFIED_FIELD_REPORT",
                    failure_symptoms="Unverified chat rumor",
                    suspected_cause="Unverified",
                    verified_cause="None",
                    corrective_action="None",
                    field_notes="Synthetic unverified rumor that must remain quarantined.",
                ),
            )
            await service.run_assessment(
                db,
                experiment_id,
                ExperimentAssessmentRequest(
                    stage="negative_control",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    operating_context=HARSH_CTX,
                    memory_enabled=True,
                    bank_role="active",
                    target_part_uid="DRV-520-REV-C",
                ),
            )

        print("[8/9] Verifying Persistent Memory Across Real Backend Restart...")
        await engine.dispose()
        port = _find_free_port()
        env = dict(os.environ)
        env["AUTO_SEED_ON_STARTUP"] = "false"
        log_path = out_dir / ".uvicorn_restart.log"
        with log_path.open("w", encoding="utf-8") as log_f:
            proc = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)],
                cwd=str(BACKEND_DIR),
                env=env,
                stdout=log_f,
                stderr=subprocess.STDOUT,
            )
            try:
                _wait_ready(f"http://127.0.0.1:{port}")
                with httpx.Client(trust_env=False, timeout=60.0) as local_client:
                    resp = local_client.post(
                        f"http://127.0.0.1:{port}/api/v1/experiments/{experiment_id}/assessments",
                        json={
                            "stage": "persistence_after_restart",
                            "facility_id": "FAC-BETA",
                            "asset_id": "AST-PB-03",
                            "obsolete_part_id": "OEM-KVR-400",
                            "operating_context": HARSH_CTX.model_dump(),
                            "memory_enabled": True,
                            "bank_role": "active",
                            "target_part_uid": "DRV-410-REV-C",
                            "include_reflect": True,
                        },
                    )
                resp.raise_for_status()
                persist_recalled = [m["case_id"] for m in resp.json()["recalled_evidence"]]
                print(f"      Post-restart recalled Case IDs: {sorted(set(persist_recalled))}")
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    proc.wait(timeout=10)
        if log_path.exists():
            try:
                log_path.unlink()
            except OSError:
                pass

        print(f"[9/9] Running Fair Baseline Evaluation (trials={trials}) and Exporting Evidence...")
        async with AsyncSessionLocal() as db:
            eval_res = await service.run_fair_baseline_eval(
                db, experiment_id, FairBaselineRequest(trials=trials, include_negative_controls=True)
            )
            pkg = await service.build_evidence_package(db, experiment_id)
            pkg["fair_baseline_evaluation"] = sanitize_secrets(eval_res.model_dump(mode="json"))

            ev_path = out_dir / "experiment_evidence_package.json"
            ev_path.write_text(json.dumps(pkg, indent=2), encoding="utf-8")

            eval_json_path = out_dir / "evaluation_results.json"
            eval_json_path.write_text(
                json.dumps(sanitize_secrets(eval_res.model_dump(mode="json")), indent=2),
                encoding="utf-8",
            )

            eval_csv_path = out_dir / "evaluation_metrics.csv"
            with eval_csv_path.open("w", newline="", encoding="utf-8") as f:
                writer = csv.writer(f)
                writer.writerow(["metric", "value"])
                for k, v in eval_res.metrics.items():
                    writer.writerow([k, "" if v is None else v])

            print(f"      Exported evidence package -> {ev_path}")
            print(f"      Exported evaluation JSON  -> {eval_json_path}")
            print(f"      Exported evaluation CSV   -> {eval_csv_path}")
            return ev_path
    finally:
        if experiment_id and not keep_banks:
            async with AsyncSessionLocal() as db:
                await service.cleanup_experiment_banks(db, experiment_id)
                print(f"      Cleaned up temporary isolated banks for {experiment_id}.")


def main() -> int:
    parser = argparse.ArgumentParser(description="Run PartDNA Live Experiential Learning Experiment.")
    parser.add_argument("--trials", type=int, default=2, help="Repeated trials for fair evaluation.")
    parser.add_argument("--keep-banks", action="store_true", help="Keep isolated partdna-exp-* banks after run.")
    args = parser.parse_args()
    asyncio.run(run_experiment(trials=args.trials, keep_banks=args.keep_banks))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
