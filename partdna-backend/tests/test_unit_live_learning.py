import pytest

from app.models.db_models import Part
from app.schemas.api_schemas import OperatingContext, RecalledMemoryItem
from app.services.deterministic_gate import evaluate_candidate
from app.services.live_learning_service import LiveLearningService, sanitize_secrets


@pytest.mark.unit
def test_sanitize_secrets_redacts_keys_and_tokens():
    sample = {
        "api_key": "hsk_secret123",
        "headers": {"Authorization": "Bearer gsk_abc999"},
        "nested": ["postgresql+asyncpg://user:pass@host:5432/db", "ok-value"],
        "usage": {"input_tokens": 120, "output_tokens": 30},
    }
    cleaned = sanitize_secrets(sample)
    assert cleaned["api_key"] == "[REDACTED]"
    assert cleaned["headers"]["Authorization"] == "[REDACTED]"
    assert cleaned["nested"][0] == "[REDACTED]"
    assert cleaned["nested"][1] == "ok-value"
    assert cleaned["usage"]["input_tokens"] == 120


@pytest.mark.unit
def test_deterministic_gate_never_overridden_and_abstains_on_missing():
    part_240 = Part(
        part_uid="DRV-300-REV-A",
        id="DRV-300",
        revision="REV-A",
        manufacturer="SwiftGear",
        voltage_rating=240,
        max_temp_c=35.0,
        torque_rating_nm=180.0,
        lead_time_days=3,
        lifecycle_status="ACTIVE",
        is_candidate=True,
    )
    ctx = OperatingContext(
        duty_cycle="Continuous 24/7",
        ambient_temp_c=45.0,
        vibration_level="High",
        required_torque_nm=400.0,
        required_voltage=415,
        environment="High Dust / Dry",
    )
    res = evaluate_candidate(part_240, ctx)
    assert res.gate_status == "HARD_BLOCK"

    part_missing = Part(
        part_uid="DRV-900-REV-A",
        id="DRV-900",
        revision="REV-A",
        manufacturer="GlobalSpec",
        voltage_rating=415,
        max_temp_c=None,
        torque_rating_nm=435.0,
        lead_time_days=28,
        lifecycle_status="ACTIVE",
        is_candidate=True,
    )
    res_missing = evaluate_candidate(part_missing, ctx)
    assert res_missing.gate_status == "ABSTAIN_MISSING_DATA"
    assert "part.max_temp_c" in res_missing.missing_fields


@pytest.mark.unit
def test_context_aware_reflection_distinguishes_harsh_and_mild_environments():
    svc = LiveLearningService()
    part = Part(
        part_uid="DRV-410-REV-C",
        id="DRV-410",
        revision="REV-C",
        manufacturer="VayuLine",
        voltage_rating=415,
        max_temp_c=46.0,
        torque_rating_nm=415.0,
        lead_time_days=9,
        lifecycle_status="ACTIVE",
        is_candidate=True,
        supersedes_part_uid="DRV-410-REV-B",
        revision_notes="Crossover B5-250 variant.",
    )
    harsh_fail = RecalledMemoryItem(
        case_id="CASE-EXP-HARSH",
        part_uid="DRV-410-REV-C",
        part_id="DRV-410",
        revision="REV-C",
        facility_id="FAC-BETA",
        facility_name="Plant Beta",
        outcome_status="FAILURE_OVERHEATING",
        verification_status="ENGINEER_VERIFIED",
        observation_duration_days=18,
        context_match_score=0.95,
        date="2026-12-17",
        summary="Overheated at 45C continuous high dust.",
    )
    mild_ok = RecalledMemoryItem(
        case_id="CASE-EXP-MILD",
        part_uid="DRV-410-REV-C",
        part_id="DRV-410",
        revision="REV-C",
        facility_id="FAC-ALPHA",
        facility_name="Plant Alpha",
        outcome_status="VERIFIED_SUCCESS",
        verification_status="ENGINEER_VERIFIED",
        observation_duration_days=120,
        context_match_score=0.95,
        date="2026-12-17",
        summary="Ran 120 days clean indoor intermittent at 27C.",
    )
    ctx_map = {
        "CASE-EXP-HARSH": {"ambient_temp_c": 45, "duty_cycle": "Continuous 24/7", "environment": "High Dust / Dry"},
        "CASE-EXP-MILD": {"ambient_temp_c": 27, "duty_cycle": "Heavy Intermittent", "environment": "Clean Indoor"},
    }
    harsh_ctx = OperatingContext(
        duty_cycle="Continuous 24/7",
        ambient_temp_c=45.0,
        vibration_level="High",
        required_torque_nm=400.0,
        required_voltage=415,
        environment="High Dust / Dry",
    )
    mild_ctx = OperatingContext(
        duty_cycle="Heavy Intermittent",
        ambient_temp_c=27.0,
        vibration_level="Low",
        required_torque_nm=380.0,
        required_voltage=415,
        environment="Clean Indoor",
    )

    _, _, risk_harsh, _ = svc._compute_context_aware_reflection(
        [part], {"DRV-410-REV-C": [harsh_fail, mild_ok]}, harsh_ctx, ctx_map
    )
    _, _, risk_mild, _ = svc._compute_context_aware_reflection(
        [part], {"DRV-410-REV-C": [harsh_fail, mild_ok]}, mild_ctx, ctx_map
    )
    assert risk_harsh["DRV-410-REV-C"] == "HIGH"
    assert risk_mild["DRV-410-REV-C"] == "LOW"


@pytest.mark.unit
def test_bm25_rag_retriever_gives_fair_access_to_new_docs():
    corpus = [
        {"doc_id": "CASE-1", "part_uid": "DRV-520-REV-A", "facility_id": "FAC-ALPHA", "text": "Clean indoor 27C success."},
        {"doc_id": "CASE-NEW", "part_uid": "DRV-410-REV-C", "facility_id": "FAC-BETA", "text": "Overheated at 45C dusty continuous duty."},
    ]
    hits = LiveLearningService._retrieve_rag_docs(corpus, "DRV-410-REV-C FAC-BETA 45C dusty", top_k=2)
    assert hits[0]["doc_id"] == "CASE-NEW"
