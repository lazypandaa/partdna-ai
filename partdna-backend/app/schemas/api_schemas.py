from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


GateStatus = Literal["PASS", "HARD_BLOCK", "ABSTAIN_MISSING_DATA"]
OverallStatus = Literal["EVIDENCE_BACKED", "CONFLICTING_EVIDENCE", "HIGH_UNCERTAINTY"]
EngineerDecision = Literal["APPROVED_FOR_REVIEW", "REJECTED", "MORE_INFO"]
OutcomeStatus = Literal[
    "SUCCESS",
    "FAILURE",
    "PARTIAL_FAILURE",
    "PENDING",
    "VERIFIED_SUCCESS",
    "FAILURE_OVERHEATING",
    "FAILURE_VIBRATION",
    "INCONCLUSIVE",
]
VerificationStatus = Literal[
    "ENGINEER_VERIFIED",
    "UNVERIFIED",
    "UNVERIFIED_FIELD_REPORT",
    "PENDING",
]


class OperatingContext(BaseModel):
    """Operating conditions of the target industrial asset."""

    model_config = ConfigDict(populate_by_name=True)

    duty_cycle: str = Field(
        default="Continuous 24/7",
        validation_alias=AliasChoices("duty_cycle", "duty"),
    )
    ambient_temp_c: Optional[float] = Field(
        default=None,
        validation_alias=AliasChoices("ambient_temp_c", "temp", "typical_temp_c"),
    )
    vibration_level: str = Field(
        default="Moderate",
        validation_alias=AliasChoices("vibration_level", "vibration"),
    )
    required_torque_nm: Optional[float] = Field(
        default=None,
        validation_alias=AliasChoices("required_torque_nm", "torque"),
    )
    required_voltage: Optional[int] = Field(
        default=None,
        validation_alias=AliasChoices("required_voltage", "voltage"),
    )
    environment: str = Field(default="Indoor Industrial")


class FacilitySchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    location: str


class AssetSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    facility_id: str
    obsolete_part_id: str
    duty_cycle: str
    typical_temp_c: float
    vibration_level: str
    required_torque_nm: float
    required_voltage: int
    environment: str


class PartSpecsSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    part_uid: str
    id: str
    revision: str
    manufacturer: str
    voltage_rating: Optional[int] = None
    max_temp_c: Optional[float] = None
    torque_rating_nm: Optional[float] = None
    lead_time_days: int
    lifecycle_status: str
    is_candidate: bool = True
    supersedes_part_uid: Optional[str] = None
    revision_notes: Optional[str] = None


class RegistryResponse(BaseModel):
    facilities: List[FacilitySchema]
    assets: List[AssetSchema]
    parts: List[PartSpecsSchema]


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    app: str
    version: str
    database: Dict[str, Any]
    hindsight: Dict[str, Any]
    groq: Dict[str, Any]
    groq_keys_configured: int = 0


class RecalledMemoryItem(BaseModel):
    case_id: str
    part_uid: str
    part_id: str
    revision: str
    facility_id: str
    facility_name: str
    outcome_status: str
    verification_status: str = "ENGINEER_VERIFIED"
    observation_duration_days: int
    context_match_score: float = Field(ge=0.0, le=1.0)
    date: str
    summary: str
    supersedes_case_id: Optional[str] = None


class CandidateAnalysisResult(BaseModel):
    part_uid: str
    part_id: str
    revision: str
    manufacturer: str
    gate_status: GateStatus
    hard_block_reason: Optional[str] = None
    missing_fields: List[str] = Field(default_factory=list)
    recalled_memories: List[RecalledMemoryItem] = Field(default_factory=list)
    temporal_note: Optional[str] = None
    memory_summary: str
    risk_level: Literal["LOW", "MODERATE", "HIGH", "BLOCKED", "UNKNOWN"]
    specs: PartSpecsSchema


class AnalyzeRequest(BaseModel):
    facility_id: str
    asset_id: str
    obsolete_part_id: str
    operating_context: OperatingContext
    memory_enabled: bool = True


class InvestigationStep(BaseModel):
    """Real tool invocation and summarized finding recorded during analysis."""

    tool_name: str
    title: str
    summary: str
    status: Literal["completed", "skipped", "clarification_needed"] = "completed"
    findings_count: int = 0
    duration_ms: int = 0


class AnalyzeResponse(BaseModel):
    facility_id: str
    asset_id: str
    obsolete_part_id: str
    memory_enabled: bool
    memory_source: Literal["hindsight_cloud", "local_fallback", "disabled"] = "local_fallback"
    hindsight_error: Optional[str] = None
    response_source: Literal["groq_live", "template_fallback"] = "template_fallback"
    llm_model: Optional[str] = None
    overall_status: OverallStatus
    reflection_summary: str
    advisory_disclaimer: str
    clarification_required: bool = False
    clarification_question: Optional[str] = None
    missing_critical_fields: List[str] = Field(default_factory=list)
    investigation_steps: List[InvestigationStep] = Field(default_factory=list)
    candidates: List[CandidateAnalysisResult]


class CaseDecisionRequest(BaseModel):
    case_id: Optional[str] = None
    facility_id: str
    asset_id: str
    obsolete_part_id: str
    candidate_part_uid: str
    operating_context: OperatingContext
    engineer_decision: EngineerDecision
    engineer_name: str = Field(min_length=1, max_length=120)
    engineer_rationale: str = ""


class CaseDecisionResponse(BaseModel):
    case_id: str
    facility_id: str
    asset_id: str
    obsolete_part_id: str
    candidate_part_uid: str
    engineer_decision: EngineerDecision
    engineer_name: str
    engineer_rationale: str
    created_at: datetime
    message: str


class PendingOutcomeCase(BaseModel):
    case_id: str
    facility_id: str
    facility_name: str
    asset_id: str
    asset_name: str
    obsolete_part_id: str
    candidate_part_uid: str
    operating_context: Dict[str, Any]
    engineer_name: str
    engineer_rationale: str
    created_at: datetime


class OutcomeCreateRequest(BaseModel):
    case_id: str
    observation_duration_days: int = Field(ge=0, le=3650)
    outcome_status: OutcomeStatus
    verification_status: VerificationStatus
    field_notes: str = ""
    supersedes_case_id: Optional[str] = None


class OutcomeRecordSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    observation_duration_days: int
    outcome_status: str
    verification_status: str
    field_notes: str
    recorded_date: datetime
    hindsight_memory_id: Optional[str] = None
    supersedes_case_id: Optional[str] = None


class AffectedCaseRef(BaseModel):
    case_id: str
    asset_id: str
    facility_id: str
    candidate_part_uid: str
    engineer_name: str
    created_at: datetime


class OutcomeCreateResponse(BaseModel):
    outcome: OutcomeRecordSchema
    retained: bool
    quarantined: bool
    memory_source: Literal["hindsight_cloud", "local_fallback", "quarantined"] = "quarantined"
    hindsight_status_code: Optional[int] = None
    hindsight_error: Optional[str] = None
    hindsight_memory_id: Optional[str] = None
    hindsight_retain_payload: Optional[Dict[str, Any]] = None
    reconsideration_alert: Optional[str] = None
    affected_cases: List[AffectedCaseRef] = Field(default_factory=list)
    message: str


class TimelineMemoryItem(BaseModel):
    outcome_id: str
    case_id: str
    facility_id: str
    facility_name: str
    asset_id: str
    part_uid: str
    part_id: str
    revision: str
    outcome_status: str
    verification_status: str
    observation_duration_days: int
    field_notes: str
    recorded_date: datetime
    hindsight_memory_id: Optional[str] = None
    quarantined: bool
    memory_backing: Literal["hindsight_cloud", "postgres_only"] = "postgres_only"
    supersedes_case_id: Optional[str] = None
    operating_context: Dict[str, Any]


class TimelineResponse(BaseModel):
    total: int
    items: List[TimelineMemoryItem]


class CompareRequest(BaseModel):
    facility_id: str
    asset_id: str
    obsolete_part_id: str
    operating_context: OperatingContext


class CompareKPIs(BaseModel):
    hard_constraint_violations: int
    evidence_traceability_pct: float
    repeat_failure_prevented: bool
    temporal_revision_handled: bool
    summary_delta: str


class CompareResponse(BaseModel):
    memory_off: AnalyzeResponse
    memory_on: AnalyzeResponse
    kpis: CompareKPIs


class DemoResetResponse(BaseModel):
    status: str
    message: str
    seeded_counts: Dict[str, int]

