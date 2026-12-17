from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.api_schemas import (
    AnalyzeResponse,
    OperatingContext,
    OutcomeStatus,
    VerificationStatus,
)

BaselineSeedMode = Literal["empty", "matched_baseline"]

AssessmentStage = Literal[
    "baseline",
    "post_learning",
    "ablation_a_before_retain",
    "ablation_b_memory_off",
    "ablation_c_memory_on",
    "ablation_d_isolated_control",
    "cross_site",
    "context_specific_harsh",
    "context_specific_mild",
    "temporal_revision",
    "corrected_knowledge",
    "persistence_after_restart",
    "negative_control",
]

ScenarioType = Literal[
    "primary_learning",
    "context_specific",
    "temporal_revision",
    "corrected_knowledge",
    "negative_control",
]


class ExperimentCreateRequest(BaseModel):
    title: str = Field(
        default="Live Experiential Learning Verification",
        min_length=3,
        max_length=200,
    )
    description: str = Field(
        default="Isolated Hindsight experiment proving live Retain, Recall, Reflect, transfer, and persistence."
    )
    baseline_seed_mode: BaselineSeedMode = "matched_baseline"
    planned_candidate_part_uid: Optional[str] = "DRV-410-REV-C"


class ExperimentAssessmentRequest(BaseModel):
    stage: AssessmentStage = "baseline"
    facility_id: str = "FAC-BETA"
    asset_id: str = "AST-PB-03"
    obsolete_part_id: str = "OEM-KVR-400"
    operating_context: OperatingContext
    memory_enabled: bool = True
    bank_role: Literal["active", "baseline", "control", "snapshot"] = "active"
    target_part_uid: Optional[str] = None
    include_reflect: bool = True
    notes: str = ""


class ExperienceSubmissionRequest(BaseModel):
    scenario_type: ScenarioType = "primary_learning"
    facility_id: str = "FAC-BETA"
    asset_id: str = "AST-PB-03"
    obsolete_part_id: str = "OEM-KVR-400"
    candidate_part_uid: str = "DRV-410-REV-C"
    operating_context: OperatingContext
    observation_duration_days: int = Field(default=18, ge=0, le=3650)
    outcome_status: OutcomeStatus = "FAILURE_OVERHEATING"
    verification_status: VerificationStatus = "ENGINEER_VERIFIED"
    failure_symptoms: str = ""
    suspected_cause: str = ""
    verified_cause: str = ""
    corrective_action: str = ""
    field_notes: str = Field(default="", min_length=5)
    supersedes_case_id: Optional[str] = None
    async_retain: bool = False
    simulate_retain_failure: bool = False


class AblationRunRequest(BaseModel):
    facility_id: str = "FAC-BETA"
    asset_id: str = "AST-PB-03"
    obsolete_part_id: str = "OEM-KVR-400"
    operating_context: OperatingContext
    target_part_uid: str = "DRV-410-REV-C"


class NegativeControlItem(BaseModel):
    label: str
    control_type: Literal[
        "unrelated_component",
        "incompatible_environment",
        "different_revision",
        "unverified_rumor",
        "insufficient_observations",
        "hard_block_override_attempt",
    ]
    facility_id: str
    asset_id: str
    obsolete_part_id: str
    candidate_part_uid: str
    operating_context: OperatingContext


class ExperimentEventSchema(BaseModel):
    event_id: str
    experiment_id: str
    assessment_id: Optional[str] = None
    experience_id: Optional[str] = None
    event_type: str
    status: str
    timestamp: str
    source_ref: Optional[str] = None
    summary: str
    details: Dict[str, Any] = Field(default_factory=dict)
    duration_ms: int = 0


class ExperienceRetentionRecord(BaseModel):
    experience_id: str
    experiment_id: str
    case_id: str
    parent_case_id: Optional[str] = None
    scenario_type: str
    facility_id: str
    asset_id: str
    obsolete_part_id: str
    candidate_part_uid: str
    operating_context: Dict[str, Any]
    observation_duration_days: int
    outcome_status: str
    verification_status: str
    failure_symptoms: str
    suspected_cause: str
    verified_cause: str
    corrective_action: str
    field_notes: str
    is_synthetic_demo: bool
    hindsight_bank_id: str
    db_persisted: bool
    hindsight_retained: bool
    retrievable_verified: bool
    retain_request_timestamp: Optional[str] = None
    retain_status_code: Optional[int] = None
    retain_operation_id: Optional[str] = None
    retain_completion_status: str
    retained_memory_references: List[Dict[str, Any]] = Field(default_factory=list)
    retain_latency_ms: int = 0
    retry_count: int = 0
    retain_error: Optional[str] = None
    created_at: datetime


class ExperimentAssessmentRecord(BaseModel):
    assessment_id: str
    experiment_id: str
    session_id: str
    stage: str
    condition: str
    memory_bank_id: Optional[str] = None
    memory_enabled: bool
    request: Dict[str, Any]
    candidate_inventory: List[Dict[str, Any]]
    mandatory_constraints: List[str]
    model_config_info: Dict[str, Any]
    prompt_version: str
    response: AnalyzeResponse
    recalled_evidence: List[Dict[str, Any]]
    reflect_output: Optional[Dict[str, Any]] = None
    candidate_ranking: List[Dict[str, Any]]
    recommendation: Dict[str, Any]
    evaluation: Dict[str, Any]
    latency_ms: int
    created_at: datetime


class ExperimentSummaryResponse(BaseModel):
    experiment_id: str
    title: str
    description: str
    status: str
    baseline_seed_mode: str
    active_bank_id: str
    baseline_bank_id: str
    control_bank_id: str
    snapshot_bank_id: str
    model_config_info: Dict[str, Any]
    prompt_version: str
    manifest: Dict[str, Any]
    created_at: datetime
    experiences: List[ExperienceRetentionRecord] = Field(default_factory=list)
    assessments: List[ExperimentAssessmentRecord] = Field(default_factory=list)
    events: List[ExperimentEventSchema] = Field(default_factory=list)


class AblationConditionResult(BaseModel):
    condition_code: Literal["A", "B", "C", "D"]
    condition_label: str
    memory_enabled: bool
    memory_bank_id: Optional[str] = None
    assessment: ExperimentAssessmentRecord
    new_experience_recalled: bool
    target_candidate_rank: Optional[int] = None
    target_candidate_risk: Optional[str] = None
    top_recommended_part_uid: Optional[str] = None
    recalled_case_ids: List[str] = Field(default_factory=list)


class AblationSuiteResponse(BaseModel):
    experiment_id: str
    target_part_uid: str
    new_case_ids: List[str]
    conditions: List[AblationConditionResult]
    differences_summary: Dict[str, Any]


class FairBaselineRequest(BaseModel):
    trials: int = Field(default=1, ge=1, le=5)
    include_negative_controls: bool = True


class FairBaselineResponse(BaseModel):
    experiment_id: str
    trials: int
    scoring_rubric: Dict[str, str]
    metrics: Dict[str, Any]
    architecture_comparison: List[Dict[str, Any]]
    scenario_results: List[Dict[str, Any]]
    honest_rag_findings: List[str]
