"""
Live end-to-end Hindsight Cloud + Groq + Backend Restart integration test suite.
NOTE: Mocked unit tests alone are insufficient to verify real Hindsight learning.
These tests create isolated `partdna-exp-*` banks on Hindsight Cloud, execute real Retain /
Recall / Reflect / Ablation / Transfer / Correction / Persistence flows, and clean up only
the temporary `partdna-exp-*` banks afterward (never touching `PartDNA`).
"""
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest

from app.core.database import AsyncSessionLocal, engine, init_db
from app.schemas.api_schemas import OperatingContext
from app.schemas.live_learning_schemas import (
    AblationRunRequest,
    ExperimentAssessmentRequest,
    ExperimentCreateRequest,
    ExperienceSubmissionRequest,
    FairBaselineRequest,
)
from app.services.live_learning_service import LiveLearningService

BACKEND_DIR = Path(__file__).resolve().parents[1]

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


def _wait_for_server(base_url: str, timeout_s: float = 30.0) -> None:
    deadline = time.perf_counter() + timeout_s
    with httpx.Client(trust_env=False, timeout=5.0) as client:
        while time.perf_counter() < deadline:
            try:
                r = client.get(f"{base_url}/openapi.json")
                if r.status_code == 200:
                    return
            except Exception:
                pass
            time.sleep(0.5)
    raise RuntimeError(f"Server at {base_url} did not become ready within {timeout_s}s")


@pytest.mark.live_integration
@pytest.mark.asyncio
async def test_full_live_hindsight_learning_lifecycle_and_restart_persistence():
    await init_db()
    service = LiveLearningService()
    assert service.hindsight.is_cloud_configured, "HINDSIGHT_API_KEY must be configured for live integration tests."

    experiment_id: str | None = None
    try:
        async with AsyncSessionLocal() as db:
            # 1. Isolated experiment creation
            exp = await service.create_experiment(
                db,
                ExperimentCreateRequest(
                    title="Pytest Live Hindsight Integration Verification",
                    baseline_seed_mode="matched_baseline",
                    planned_candidate_part_uid="DRV-410-REV-C",
                ),
            )
            experiment_id = exp.experiment_id
            assert exp.active_bank_id.startswith("partdna-exp-")
            assert exp.control_bank_id.startswith("partdna-exp-")

            # 2. Baseline assessment: DRV-410-REV-C has no prior experience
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
            base_target = next(
                r for r in baseline.candidate_ranking if r["part_uid"] == "DRV-410-REV-C"
            )
            assert base_target["risk_level"] == "UNKNOWN"
            assert base_target["recalled_case_ids"] == []

            # 3. Failed retention + safe retry without duplicate outcomes (async mode)
            failed_exp = await service.submit_experience(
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
                    failure_symptoms="Winding tripped at 158C under dusty continuous operation.",
                    suspected_cause="Insufficient thermal margin under continuous 45C dusty load.",
                    verified_cause="Pending teardown",
                    corrective_action="Inspect thermal margin",
                    field_notes="Synthetic demonstration observation: DRV-410-REV-C tripped on over-temperature after 18 days at 45C dusty continuous duty.",
                    async_retain=True,
                    simulate_retain_failure=True,
                ),
            )
            assert failed_exp.db_persisted is True
            assert failed_exp.hindsight_retained is False
            assert failed_exp.retain_completion_status == "failed"

            retried_exp = await service.retry_experience_retention(
                db, experiment_id, failed_exp.experience_id, async_retain=True
            )
            assert retried_exp.hindsight_retained is True
            assert retried_exp.retrievable_verified is True
            assert retried_exp.retain_completion_status == "completed"
            assert retried_exp.retry_count == 1
            assert retried_exp.retain_operation_id is not None  # real async Hindsight op UUID

            # Verify no duplicate experience row was created on retry
            exp_after_retry = await service.get_experiment(db, experiment_id)
            assert len(exp_after_retry.experiences) == 1
            primary_case_id = retried_exp.case_id

            # 4. Controlled 4-condition Ablation (A, B, C, D)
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
            conds = {c.condition_code: c for c in ablation.conditions}
            assert conds["A"].new_experience_recalled is False
            assert conds["B"].new_experience_recalled is False
            assert conds["C"].new_experience_recalled is True
            assert conds["D"].new_experience_recalled is False
            assert primary_case_id in conds["C"].recalled_case_ids
            assert conds["C"].target_candidate_risk == "HIGH"
            assert conds["C"].target_candidate_rank > conds["A"].target_candidate_rank

            # Mandatory HARD_BLOCK guardrail preserved across conditions
            for c in ablation.conditions:
                blocked = next(
                    r for r in c.assessment.candidate_ranking if r["part_uid"] == "DRV-300-REV-A"
                )
                assert blocked["gate_status"] == "HARD_BLOCK"

            # 5. Cross-site generalization (FAC-BETA -> FAC-ALPHA)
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
            cross_analysis = cross.evaluation["stage_analysis"]
            assert cross_analysis["source_facility"] == "FAC-BETA"
            assert cross_analysis["target_facility"] == "FAC-ALPHA"
            assert "does NOT guarantee" in cross_analysis["remaining_uncertainty"]

            # 6. Context-specific learning (mild success on same revision)
            mild_exp = await service.submit_experience(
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
                    verified_cause="Clean indoor 27C intermittent duty remained stable.",
                    corrective_action="Standard inspection.",
                    field_notes="Synthetic demonstration observation: DRV-410-REV-C ran 120 days at 27C Clean Indoor intermittent duty with zero trips.",
                ),
            )
            assert mild_exp.hindsight_retained is True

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
            harsh_risk = next(r for r in harsh_asm.candidate_ranking if r["part_uid"] == "DRV-410-REV-C")["risk_level"]
            mild_risk = next(r for r in mild_asm.candidate_ranking if r["part_uid"] == "DRV-410-REV-C")["risk_level"]
            assert harsh_risk == "HIGH"
            assert mild_risk == "LOW"

            # 7. Temporal revision awareness (DRV-520-REV-B vs DRV-520-REV-A)
            rev_asm = await service.run_assessment(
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
            assert rev_asm.evaluation["stage_analysis"]["legacy_failure_not_inherited"] is True

            # 8. Corrected knowledge (supersedes primary_case_id)
            corr_exp = await service.submit_experience(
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
                    suspected_cause="Insufficient motor thermal margin.",
                    verified_cause="Blocked external cooling shroud intake & loose fan key caused thermal trip.",
                    corrective_action="Verify shroud clearance and fan key torque before startup.",
                    field_notes="Synthetic demonstration observation: Engineering teardown corrects earlier suspected cause while preserving original trip outcome.",
                    supersedes_case_id=primary_case_id,
                ),
            )
            assert corr_exp.hindsight_retained is True
            corr_asm = await service.run_assessment(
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
            corr_stage = corr_asm.evaluation["stage_analysis"]
            assert corr_stage["verified_correction"] is not None
            assert corr_stage["original_provenance_preserved"] is True

            # 9. Negative control: unverified rumor quarantined & never recalled
            rumor = await service.submit_experience(
                db,
                experiment_id,
                ExperienceSubmissionRequest(
                    scenario_type="negative_control",
                    facility_id="FAC-BETA",
                    asset_id="AST-PB-03",
                    obsolete_part_id="OEM-KVR-400",
                    candidate_part_uid="DRV-520-REV-C",
                    operating_context=HARSH_CTX,
                    observation_duration_days=3,
                    outcome_status="FAILURE_VIBRATION",
                    verification_status="UNVERIFIED_FIELD_REPORT",
                    failure_symptoms="Unverified chat rumor about vibration",
                    suspected_cause="Rumor only",
                    verified_cause="None",
                    corrective_action="None",
                    field_notes="Synthetic unverified rumor that must stay quarantined.",
                ),
            )
            assert rumor.hindsight_retained is False
            assert rumor.retain_completion_status == "quarantined"

            neg_asm = await service.run_assessment(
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
            assert all(m["case_id"] != rumor.case_id for m in neg_asm.recalled_evidence)

            # 10. Fair baseline evaluation
            eval_res = await service.run_fair_baseline_eval(
                db, experiment_id, FairBaselineRequest(trials=1, include_negative_controls=True)
            )
            assert eval_res.metrics["relevant_new_experience_recall_rate"] > 0
            assert eval_res.metrics["mandatory_engineering_constraint_compliance"] == 1.0

        # 11. REAL Backend Subprocess Restart Persistence Test
        await engine.dispose()
        port = _find_free_port()
        base_url = f"http://127.0.0.1:{port}"
        env = dict(os.environ)
        env["AUTO_SEED_ON_STARTUP"] = "false"
        log1_path = BACKEND_DIR / ".pytest_uvicorn_1.log"
        log2_path = BACKEND_DIR / ".pytest_uvicorn_2.log"
        with log1_path.open("w", encoding="utf-8") as log1:
            proc = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)],
                cwd=str(BACKEND_DIR),
                env=env,
                stdout=log1,
                stderr=subprocess.STDOUT,
            )
            try:
                _wait_for_server(base_url)
            except Exception as exc:
                proc.terminate()
                proc.wait(timeout=10)
                raise RuntimeError(f"{exc}\nUvicorn log:\n{log1_path.read_text(encoding='utf-8')}") from exc
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    proc.wait(timeout=10)

        port2 = _find_free_port()
        base_url2 = f"http://127.0.0.1:{port2}"
        with log2_path.open("w", encoding="utf-8") as log2:
            proc2 = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port2)],
                cwd=str(BACKEND_DIR),
                env=env,
                stdout=log2,
                stderr=subprocess.STDOUT,
            )
            try:
                _wait_for_server(base_url2)
                with httpx.Client(trust_env=False, timeout=60.0) as local_client:
                    resp = local_client.post(
                        f"{base_url2}/api/v1/experiments/{experiment_id}/assessments",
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
                assert resp.status_code == 200, resp.text
                persist_data = resp.json()
                recalled_ids = {m["case_id"] for m in persist_data["recalled_evidence"]}
                assert primary_case_id in recalled_ids
            except Exception as exc:
                raise RuntimeError(f"{exc}\nUvicorn2 log:\n{log2_path.read_text(encoding='utf-8')}") from exc
            finally:
                if proc2.poll() is None:
                    proc2.terminate()
                    proc2.wait(timeout=10)
        for p in (log1_path, log2_path):
            if p.exists():
                try:
                    p.unlink()
                except OSError:
                    pass

    finally:
        if experiment_id:
            async with AsyncSessionLocal() as db:
                await service.cleanup_experiment_banks(db, experiment_id)
