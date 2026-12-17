import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.models.db_models import (
    Asset,
    Facility,
    InstallationOutcome,
    Part,
    SubstitutionCase,
)
from app.schemas.api_schemas import (
    AffectedCaseRef,
    AnalyzeRequest,
    AnalyzeResponse,
    AssetSchema,
    CaseDecisionRequest,
    CaseDecisionResponse,
    CompareKPIs,
    CompareRequest,
    CompareResponse,
    DemoResetResponse,
    FacilitySchema,
    HealthResponse,
    OutcomeCreateRequest,
    OutcomeCreateResponse,
    OutcomeRecordSchema,
    PartSpecsSchema,
    PendingOutcomeCase,
    RegistryResponse,
    TimelineMemoryItem,
    TimelineResponse,
)
from app.seed.seed_data import seed_database
from app.services.analysis_engine import AnalysisEngine
from app.services.deterministic_gate import evaluate_candidate
from app.services.hindsight_service import HindsightService
from app.services.llm_service import LLMService

router = APIRouter(prefix="/api/v1", tags=["PartDNA AI"])


@router.get("/health", response_model=HealthResponse)
async def health_check(db: AsyncSession = Depends(get_db)) -> HealthResponse:
    """Checks FastAPI, Azure PostgreSQL connection, Hindsight connectivity, and Groq config."""
    settings = get_settings()
    hindsight = HindsightService()
    llm = LLMService()

    db_status = {"status": "connected", "dialect": db.bind.dialect.name if db.bind else "unknown"}
    overall = "ok"
    try:
        await db.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = {"status": "error", "detail": str(exc)}
        overall = "degraded"

    hs_status = await hindsight.check_connectivity()
    groq_status = llm.check_status()

    return HealthResponse(
        status=overall,  # type: ignore[arg-type]
        app=settings.APP_NAME,
        version=settings.APP_VERSION,
        database=db_status,
        hindsight=hs_status,
        groq=groq_status,
        groq_keys_configured=int(groq_status.get("groq_keys_configured", 0)),
    )


@router.get("/registry", response_model=RegistryResponse)
async def get_registry(db: AsyncSession = Depends(get_db)) -> RegistryResponse:
    """Returns all facilities, assets (10 items), and candidate parts for Screen 5 and dropdowns."""
    facilities = (await db.execute(select(Facility).order_by(Facility.id))).scalars().all()
    assets = (await db.execute(select(Asset).order_by(Asset.id))).scalars().all()
    parts = (await db.execute(select(Part).order_by(Part.id, Part.revision))).scalars().all()

    return RegistryResponse(
        facilities=[FacilitySchema.model_validate(f) for f in facilities],
        assets=[AssetSchema.model_validate(a) for a in assets],
        parts=[PartSpecsSchema.model_validate(p) for p in parts],
    )


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_substitution(
    request: AnalyzeRequest,
    db: AsyncSession = Depends(get_db),
) -> AnalyzeResponse:
    """Powers Screen 1 (Case Intake & Analysis) with Deterministic Gate + Hindsight + Groq."""
    engine = AnalysisEngine()
    return await engine.analyze(db=db, request=request)


@router.post("/cases/decision", response_model=CaseDecisionResponse)
async def record_case_decision(
    request: CaseDecisionRequest,
    db: AsyncSession = Depends(get_db),
) -> CaseDecisionResponse:
    """
    Records Engineer Review (APPROVED_FOR_REVIEW, REJECTED, MORE_INFO).

    Guardrail: Rejects with HTTP 400 if an engineer attempts to approve a HARD_BLOCK candidate.
    """
    part = await db.get(Part, request.candidate_part_uid)
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Candidate part '{request.candidate_part_uid}' not found.",
        )

    facility = await db.get(Facility, request.facility_id)
    if not facility:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Facility '{request.facility_id}' not found.",
        )

    asset = await db.get(Asset, request.asset_id)
    if not asset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Asset '{request.asset_id}' not found.",
        )

    gate_eval = evaluate_candidate(part, request.operating_context)
    if request.engineer_decision == "APPROVED_FOR_REVIEW" and gate_eval.gate_status == "HARD_BLOCK":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"HARD_BLOCK Guardrail: Cannot approve '{part.part_uid}'. "
                f"{gate_eval.hard_block_reason}"
            ),
        )

    case_id = request.case_id or f"CASE-{datetime.now(timezone.utc).year}-{uuid.uuid4().hex[:4].upper()}"
    new_case = SubstitutionCase(
        case_id=case_id,
        facility_id=request.facility_id,
        asset_id=request.asset_id,
        obsolete_part_id=request.obsolete_part_id,
        candidate_part_uid=request.candidate_part_uid,
        operating_context_json=request.operating_context.model_dump(),
        engineer_decision=request.engineer_decision,
        engineer_name=request.engineer_name,
        engineer_rationale=request.engineer_rationale,
        created_at=datetime.now(timezone.utc),
    )
    db.add(new_case)
    await db.commit()
    await db.refresh(new_case)

    return CaseDecisionResponse(
        case_id=new_case.case_id,
        facility_id=new_case.facility_id,
        asset_id=new_case.asset_id,
        obsolete_part_id=new_case.obsolete_part_id,
        candidate_part_uid=new_case.candidate_part_uid,
        engineer_decision=new_case.engineer_decision,  # type: ignore[arg-type]
        engineer_name=new_case.engineer_name,
        engineer_rationale=new_case.engineer_rationale,
        created_at=new_case.created_at,
        message=(
            "Approved case queued for post-installation outcome follow-up."
            if new_case.engineer_decision == "APPROVED_FOR_REVIEW"
            else f"Engineer decision '{new_case.engineer_decision}' recorded."
        ),
    )


@router.get("/outcomes/pending", response_model=list[PendingOutcomeCase])
async def get_pending_outcomes(
    db: AsyncSession = Depends(get_db),
) -> list[PendingOutcomeCase]:
    """Returns approved cases awaiting post-installation outcome feedback (Screen 2)."""
    stmt = (
        select(SubstitutionCase)
        .options(
            selectinload(SubstitutionCase.facility),
            selectinload(SubstitutionCase.asset),
            selectinload(SubstitutionCase.outcomes),
        )
        .where(SubstitutionCase.engineer_decision == "APPROVED_FOR_REVIEW")
        .order_by(SubstitutionCase.created_at.desc())
    )
    cases = (await db.execute(stmt)).scalars().all()

    pending = [
        PendingOutcomeCase(
            case_id=c.case_id,
            facility_id=c.facility_id,
            facility_name=c.facility.name if c.facility else c.facility_id,
            asset_id=c.asset_id,
            asset_name=c.asset.name if c.asset else c.asset_id,
            obsolete_part_id=c.obsolete_part_id,
            candidate_part_uid=c.candidate_part_uid,
            operating_context=c.operating_context_json or {},
            engineer_name=c.engineer_name,
            engineer_rationale=c.engineer_rationale,
            created_at=c.created_at,
        )
        for c in cases
        if len(c.outcomes) == 0 or any(o.verification_status == "PENDING" for o in c.outcomes)
    ]
    return pending


@router.post("/outcomes", response_model=OutcomeCreateResponse)
async def record_installation_outcome(
    request: OutcomeCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> OutcomeCreateResponse:
    """
    Powers Screen 2 (Outcome Feedback).
    Saves outcome to Azure PostgreSQL and calls hindsight_service.retain_outcome()
    if verification_status == ENGINEER_VERIFIED.
    """
    stmt = (
        select(SubstitutionCase)
        .options(
            selectinload(SubstitutionCase.facility),
            selectinload(SubstitutionCase.candidate_part),
            selectinload(SubstitutionCase.outcomes),
        )
        .where(SubstitutionCase.case_id == request.case_id)
    )
    case = (await db.execute(stmt)).scalar_one_or_none()
    if not case:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Substitution case '{request.case_id}' not found.",
        )

    pending_existing = next(
        (o for o in case.outcomes if o.verification_status == "PENDING"),
        None,
    )
    if pending_existing:
        outcome = pending_existing
        outcome.observation_duration_days = request.observation_duration_days
        outcome.outcome_status = request.outcome_status
        outcome.verification_status = request.verification_status
        outcome.field_notes = request.field_notes
        outcome.recorded_date = datetime.now(timezone.utc)
        outcome.supersedes_case_id = request.supersedes_case_id
    else:
        outcome = InstallationOutcome(
            id=f"OUT-{uuid.uuid4().hex[:8].upper()}",
            case_id=case.case_id,
            observation_duration_days=request.observation_duration_days,
            outcome_status=request.outcome_status,
            verification_status=request.verification_status,
            field_notes=request.field_notes,
            recorded_date=datetime.now(timezone.utc),
            hindsight_memory_id=None,
            supersedes_case_id=request.supersedes_case_id,
        )
        db.add(outcome)

    hindsight = HindsightService()
    retained, memory_id, retain_payload = await hindsight.retain_outcome(
        case=case,
        outcome=outcome,
        part=case.candidate_part,
        facility_name=case.facility.name if case.facility else case.facility_id,
    )
    outcome.hindsight_memory_id = memory_id

    await db.commit()
    await db.refresh(outcome)

    # Recommendation Reconsideration: if newly verified failure, flag previously approved cases
    affected_cases: list[AffectedCaseRef] = []
    reconsideration_alert: Optional[str] = None
    is_verified_failure = (
        outcome.verification_status == "ENGINEER_VERIFIED"
        and (
            outcome.outcome_status.startswith("FAILURE")
            or outcome.outcome_status == "PARTIAL_FAILURE"
        )
    )
    if is_verified_failure:
        prev_stmt = (
            select(SubstitutionCase)
            .where(
                SubstitutionCase.candidate_part_uid == case.candidate_part_uid,
                SubstitutionCase.case_id != case.case_id,
                SubstitutionCase.engineer_decision.in_(["APPROVED_FOR_REVIEW", "APPROVE"]),
            )
            .order_by(SubstitutionCase.created_at.desc())
        )
        prev_cases = (await db.execute(prev_stmt)).scalars().all()
        affected_cases = [
            AffectedCaseRef(
                case_id=pc.case_id,
                asset_id=pc.asset_id,
                facility_id=pc.facility_id,
                candidate_part_uid=pc.candidate_part_uid,
                engineer_name=pc.engineer_name,
                created_at=pc.created_at,
            )
            for pc in prev_cases
        ]
        if affected_cases:
            reconsideration_alert = (
                f"Newly verified failure on {case.candidate_part_uid} may affect "
                f"{len(affected_cases)} previously approved substitution(s) "
                f"({', '.join(a.case_id for a in affected_cases[:4])}). "
                "Engineering reassessment is advised."
            )

    quarantined = outcome.verification_status != "ENGINEER_VERIFIED"
    if retained:
        message = f"Outcome saved to PostgreSQL and retained in Hindsight memory ({memory_id})."
    elif quarantined:
        message = "Unverified field report saved to PostgreSQL and quarantined (not promoted to Hindsight)."
    else:
        message = (
            f"Outcome saved to PostgreSQL, but Hindsight Cloud retain failed "
            f"({hindsight.last_retain_error or 'unknown error'})."
        )

    return OutcomeCreateResponse(
        outcome=OutcomeRecordSchema.model_validate(outcome),
        retained=retained,
        quarantined=quarantined,
        memory_source=hindsight.last_retain_memory_source,  # type: ignore[arg-type]
        hindsight_status_code=hindsight.last_retain_status_code,
        hindsight_error=hindsight.last_retain_error,
        hindsight_memory_id=memory_id,
        hindsight_retain_payload=retain_payload,
        reconsideration_alert=reconsideration_alert,
        affected_cases=affected_cases,
        message=message,
    )


@router.get("/reconsiderations")
async def get_reconsideration_alerts(
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    """
    Proactively identifies previously approved substitutions whose candidate part
    subsequently recorded a verified failure.
    """
    fail_stmt = (
        select(InstallationOutcome)
        .join(SubstitutionCase, InstallationOutcome.case_id == SubstitutionCase.case_id)
        .options(selectinload(InstallationOutcome.substitution_case))
        .where(
            InstallationOutcome.verification_status == "ENGINEER_VERIFIED",
            (
                InstallationOutcome.outcome_status.like("FAILURE%")
                | (InstallationOutcome.outcome_status == "PARTIAL_FAILURE")
            ),
        )
        .order_by(InstallationOutcome.recorded_date.desc())
    )
    failures = (await db.execute(fail_stmt)).scalars().all()
    alerts: list[dict] = []
    seen_parts: set[str] = set()

    for f in failures:
        part_uid = f.substitution_case.candidate_part_uid
        if part_uid in seen_parts:
            continue
        seen_parts.add(part_uid)
        prior_stmt = (
            select(SubstitutionCase)
            .where(
                SubstitutionCase.candidate_part_uid == part_uid,
                SubstitutionCase.case_id != f.case_id,
                SubstitutionCase.engineer_decision.in_(["APPROVED_FOR_REVIEW", "APPROVE"]),
                SubstitutionCase.created_at < f.recorded_date,
            )
            .order_by(SubstitutionCase.created_at.desc())
        )
        affected = (await db.execute(prior_stmt)).scalars().all()
        if affected:
            alerts.append(
                {
                    "trigger_case_id": f.case_id,
                    "candidate_part_uid": part_uid,
                    "outcome_status": f.outcome_status,
                    "recorded_date": f.recorded_date.isoformat(),
                    "affected_count": len(affected),
                    "affected_case_ids": [a.case_id for a in affected],
                    "message": (
                        f"Verified failure {f.case_id} on {part_uid} may affect "
                        f"{len(affected)} earlier approved substitution(s) "
                        f"({', '.join(a.case_id for a in affected[:3])}). Engineering reassessment is advised."
                    ),
                }
            )
    return alerts


@router.get("/memories/timeline", response_model=TimelineResponse)
async def get_memories_timeline(
    facility_id: Optional[str] = Query(default=None),
    part_id: Optional[str] = Query(default=None),
    outcome_status: Optional[str] = Query(default=None),
    verification_status: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> TimelineResponse:
    """Powers Screen 3 (Memory Timeline & Provenance Explorer) with filter support."""
    stmt = (
        select(InstallationOutcome)
        .join(SubstitutionCase, InstallationOutcome.case_id == SubstitutionCase.case_id)
        .join(Part, SubstitutionCase.candidate_part_uid == Part.part_uid)
        .options(
            selectinload(InstallationOutcome.substitution_case).selectinload(
                SubstitutionCase.facility
            ),
            selectinload(InstallationOutcome.substitution_case).selectinload(
                SubstitutionCase.candidate_part
            ),
        )
        .order_by(InstallationOutcome.recorded_date.desc())
    )

    if facility_id:
        stmt = stmt.where(SubstitutionCase.facility_id == facility_id)
    if part_id:
        stmt = stmt.where(
            (Part.id == part_id) | (Part.part_uid == part_id)
        )
    if outcome_status:
        stmt = stmt.where(InstallationOutcome.outcome_status == outcome_status)
    if verification_status:
        stmt = stmt.where(InstallationOutcome.verification_status == verification_status)

    outcomes = (await db.execute(stmt)).scalars().all()

    items: list[TimelineMemoryItem] = []
    search_lower = search.lower().strip() if search else None

    for o in outcomes:
        c = o.substitution_case
        p = c.candidate_part
        f = c.facility
        if search_lower:
            haystack = " ".join(
                [
                    c.case_id,
                    p.part_uid,
                    p.id,
                    f.name if f else c.facility_id,
                    o.field_notes,
                    o.outcome_status,
                ]
            ).lower()
            if search_lower not in haystack:
                continue

        items.append(
            TimelineMemoryItem(
                outcome_id=o.id,
                case_id=c.case_id,
                facility_id=c.facility_id,
                facility_name=f.name if f else c.facility_id,
                asset_id=c.asset_id,
                part_uid=p.part_uid,
                part_id=p.id,
                revision=p.revision,
                outcome_status=o.outcome_status,
                verification_status=o.verification_status,
                observation_duration_days=o.observation_duration_days,
                field_notes=o.field_notes,
                recorded_date=o.recorded_date,
                hindsight_memory_id=o.hindsight_memory_id,
                quarantined=(o.hindsight_memory_id is None),
                memory_backing=(
                    "hindsight_cloud"
                    if o.verification_status == "ENGINEER_VERIFIED"
                    else "postgres_only"
                ),
                supersedes_case_id=o.supersedes_case_id,
                operating_context=c.operating_context_json or {},
            )
        )

    return TimelineResponse(total=len(items), items=items)


@router.post("/compare", response_model=CompareResponse)
async def compare_memory_modes(
    request: CompareRequest,
    db: AsyncSession = Depends(get_db),
) -> CompareResponse:
    """
    Powers Screen 4 (Memory On vs. Off Comparison).
    Runs the same scenario twice (memory_enabled=False and memory_enabled=True).
    """
    engine = AnalysisEngine()

    off_res = await engine.analyze(
        db=db,
        request=AnalyzeRequest(
            facility_id=request.facility_id,
            asset_id=request.asset_id,
            obsolete_part_id=request.obsolete_part_id,
            operating_context=request.operating_context,
            memory_enabled=False,
        ),
    )
    on_res = await engine.analyze(
        db=db,
        request=AnalyzeRequest(
            facility_id=request.facility_id,
            asset_id=request.asset_id,
            obsolete_part_id=request.obsolete_part_id,
            operating_context=request.operating_context,
            memory_enabled=True,
        ),
    )

    hard_blocks = sum(1 for c in on_res.candidates if c.gate_status == "HARD_BLOCK")
    has_recalled_memories = any(len(c.recalled_memories) > 0 for c in on_res.candidates)
    repeat_failure_prevented = any(
        c.gate_status == "PASS"
        and any(
            m.outcome_status.startswith("FAILURE") or m.outcome_status == "PARTIAL_FAILURE"
            for m in c.recalled_memories
        )
        for c in on_res.candidates
    )
    temporal_revision_handled = any(
        c.temporal_note is not None and "Temporal Revision Update" in c.temporal_note
        for c in on_res.candidates
    )

    kpis = CompareKPIs(
        hard_constraint_violations=hard_blocks,
        evidence_traceability_pct=100.0 if has_recalled_memories else 0.0,
        repeat_failure_prevented=repeat_failure_prevented,
        temporal_revision_handled=temporal_revision_handled,
        summary_delta=(
            "Memory OFF relies purely on static datasheet limits and treats passing parts equally; "
            "Memory ON surfaces cross-plant verified failures and distinguishes upgraded revisions."
        ),
    )

    return CompareResponse(
        memory_off=off_res,
        memory_on=on_res,
        kpis=kpis,
    )


@router.post("/demo/reset", response_model=DemoResetResponse)
async def reset_demo_state(
    db: AsyncSession = Depends(get_db),
) -> DemoResetResponse:
    """Resets PostgreSQL and Hindsight demo bank to the clean baseline state."""
    hindsight = HindsightService()
    await hindsight.clear_cloud_bank()
    counts = await seed_database(db, reset=True, sync_hindsight=True)

    return DemoResetResponse(
        status="reset_complete",
        message="Database and Hindsight demo bank restored to clean baseline.",
        seeded_counts=counts,
    )

