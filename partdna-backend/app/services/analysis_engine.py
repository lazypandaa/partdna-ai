import time
from typing import Dict, List, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db_models import InstallationOutcome, Part, SubstitutionCase
from app.schemas.api_schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    CandidateAnalysisResult,
    GateStatus,
    InvestigationStep,
    OverallStatus,
    PartSpecsSchema,
    RecalledMemoryItem,
)
from app.services.deterministic_gate import evaluate_candidate
from app.services.hindsight_service import HindsightService
from app.services.llm_service import LLMService

ADVISORY_DISCLAIMER = (
    "Advisory Decision Support Only: Hard physical constraints are enforced deterministically. "
    "Final spare-part substitution approval remains the responsibility of a qualified plant engineer."
)


class AnalysisEngine:
    """
    Situation-aware orchestrator:
    - Parses & validates critical operating requirements (Autonomous Clarification)
    - Enforces Deterministic Compatibility Gate
    - Dynamically selects Hindsight investigation tools (conflicts, revisions, cross-site, quarantine)
    - Synthesizes evidence-grounded reflection via Groq LLM
    - Records actual tool calls and summarized findings in `investigation_steps`
    """

    def __init__(self) -> None:
        self.hindsight = HindsightService()
        self.llm = LLMService()

    async def analyze(
        self, db: AsyncSession, request: AnalyzeRequest
    ) -> AnalyzeResponse:
        steps: List[InvestigationStep] = []
        ctx = request.operating_context

        # 1. Parse operating requirements
        t0 = time.perf_counter()
        torque_str = f"{ctx.required_torque_nm:g} Nm" if ctx.required_torque_nm is not None else "Torque unknown"
        temp_str = f"{ctx.ambient_temp_c:g}°C" if ctx.ambient_temp_c is not None else "Temp unknown"
        volt_str = f"{ctx.required_voltage}V" if ctx.required_voltage is not None else "Voltage unknown"
        steps.append(
            InvestigationStep(
                tool_name="parse_operating_requirements",
                title="Understood replacement requirements",
                summary=f"{torque_str} · {temp_str} · {ctx.duty_cycle} · {volt_str} · Vibration: {ctx.vibration_level}",
                status="completed",
                findings_count=1,
                duration_ms=int((time.perf_counter() - t0) * 1000),
            )
        )

        # 2. Fetch candidate parts and run Deterministic Compatibility Gate
        t_gate = time.perf_counter()
        result = await db.execute(
            select(Part).where(Part.is_candidate.is_(True)).order_by(Part.id, Part.revision)
        )
        parts: List[Part] = list(result.scalars().all())

        gate_statuses: Dict[str, GateStatus] = {}
        hard_block_reasons: Dict[str, str] = {}
        missing_fields_map: Dict[str, List[str]] = {}

        for part in parts:
            eval_res = evaluate_candidate(part, ctx)
            gate_statuses[part.part_uid] = eval_res.gate_status
            if eval_res.hard_block_reason:
                hard_block_reasons[part.part_uid] = eval_res.hard_block_reason
            missing_fields_map[part.part_uid] = eval_res.missing_fields

        blocked_count = sum(1 for s in gate_statuses.values() if s == "HARD_BLOCK")
        abstain_count = sum(1 for s in gate_statuses.values() if s == "ABSTAIN_MISSING_DATA")
        pass_count = sum(1 for s in gate_statuses.values() if s == "PASS")
        steps.append(
            InvestigationStep(
                tool_name="evaluate_deterministic_gate",
                title=f"Evaluated {len(parts)} replacement candidates",
                summary=(
                    f"{pass_count} passed mandatory specs · {blocked_count} hard-blocked · "
                    f"{abstain_count} missing-data abstentions"
                ),
                status="completed",
                findings_count=len(parts),
                duration_ms=int((time.perf_counter() - t_gate) * 1000),
            )
        )

        # 3. Proactive Memory Retrieval & Dynamic Investigation
        part_uids = [p.part_uid for p in parts]
        recalled_by_part: Dict[str, List[RecalledMemoryItem]] = {uid: [] for uid in part_uids}
        temporal_notes: Dict[str, Optional[str]] = {uid: None for uid in part_uids}
        risk_levels: Dict[str, str] = {uid: "UNKNOWN" for uid in part_uids}
        overall_status: OverallStatus = "HIGH_UNCERTAINTY"
        memory_source = "disabled"
        hindsight_error: Optional[str] = None

        if request.memory_enabled:
            t_rec = time.perf_counter()
            recalled_by_part, memory_source, hindsight_error = await self.hindsight.recall_experiences(
                db=db,
                part_uids=part_uids,
                operating_context=ctx,
                organization_id=request.facility_id,
            )
            all_memories = [m for mems in recalled_by_part.values() for m in mems]
            success_mems = [
                m for m in all_memories if m.outcome_status in {"VERIFIED_SUCCESS", "SUCCESS"}
            ]
            failure_mems = [
                m
                for m in all_memories
                if m.outcome_status.startswith("FAILURE") or m.outcome_status == "PARTIAL_FAILURE"
            ]
            steps.append(
                InvestigationStep(
                    tool_name="recall_hindsight_experiences",
                    title="Recalled relevant historical experiences",
                    summary=(
                        f"{len(all_memories)} verified records ({len(success_mems)} successful, "
                        f"{len(failure_mems)} failure/partial) via {memory_source}"
                    ),
                    status="completed",
                    findings_count=len(all_memories),
                    duration_ms=int((time.perf_counter() - t_rec) * 1000),
                )
            )

            overall_status, temporal_notes, risk_levels = self.hindsight.reflect_on_candidates(
                parts=parts,
                recalled_by_part=recalled_by_part,
                operating_context=ctx,
            )

            # Dynamic investigation: only invoke conflict analysis if failures or conflicts exist
            if failure_mems or overall_status == "CONFLICTING_EVIDENCE":
                t_conf = time.perf_counter()
                cross_site = [m for m in all_memories if m.facility_id != request.facility_id]
                vib_or_dust = [
                    m
                    for m in failure_mems
                    if any(
                        kw in m.summary.lower()
                        for kw in ("vibration", "dust", "thermal", "overheat", "heat")
                    )
                ]
                steps.append(
                    InvestigationStep(
                        tool_name="investigate_conflicting_evidence",
                        title="Investigated conflicting evidence",
                        summary=(
                            f"Analyzed {len(failure_mems)} failure cases ({len(vib_or_dust)} thermal/dust/vibration) "
                            f"and {len(cross_site)} cross-site observations"
                        ),
                        status="completed",
                        findings_count=len(failure_mems),
                        duration_ms=int((time.perf_counter() - t_conf) * 1000),
                    )
                )

            # Dynamic investigation: only invoke revision examination if superseding parts exist
            t_rev = time.perf_counter()
            rev_notes_count = sum(1 for v in temporal_notes.values() if v)
            if rev_notes_count > 0:
                steps.append(
                    InvestigationStep(
                        tool_name="examine_revision_changes",
                        title="Examined component revision changes",
                        summary=(
                            f"Isolated {rev_notes_count} revision-specific updates so upgraded "
                            "revisions do not blindly inherit legacy failures"
                        ),
                        status="completed",
                        findings_count=rev_notes_count,
                        duration_ms=int((time.perf_counter() - t_rev) * 1000),
                    )
                )

            # Dynamic investigation: check if quarantined/unverified reports exist
            t_q = time.perf_counter()
            quarantined_count = await db.scalar(
                select(func.count())
                .select_from(InstallationOutcome)
                .join(SubstitutionCase, InstallationOutcome.case_id == SubstitutionCase.case_id)
                .where(
                    SubstitutionCase.candidate_part_uid.in_(part_uids),
                    InstallationOutcome.verification_status != "ENGINEER_VERIFIED",
                )
            )
            if quarantined_count and quarantined_count > 0:
                steps.append(
                    InvestigationStep(
                        tool_name="filter_quarantined_reports",
                        title="Filtered unverified field reports",
                        summary=(
                            f"Excluded {quarantined_count} unverified/pending field records "
                            "from factual memory recall"
                        ),
                        status="completed",
                        findings_count=int(quarantined_count),
                        duration_ms=int((time.perf_counter() - t_q) * 1000),
                    )
                )

        # 4. Autonomous Clarification Check
        missing_critical: List[str] = []
        if ctx.required_voltage is None:
            missing_critical.append("required_voltage")
        if ctx.required_torque_nm is None:
            missing_critical.append("required_torque_nm")
        if ctx.ambient_temp_c is None:
            missing_critical.append("ambient_temp_c")

        vib_unknown = not ctx.vibration_level or ctx.vibration_level.strip().lower() in {
            "unknown",
            "unspecified",
            "n/a",
        }
        has_vib_failures = any(
            (m.outcome_status == "FAILURE_VIBRATION" or "vibration" in m.summary.lower())
            for mems in recalled_by_part.values()
            for m in mems
        )
        if vib_unknown and (has_vib_failures or not request.memory_enabled):
            missing_critical.append("vibration_level")

        clarification_required = len(missing_critical) > 0
        clarification_question: Optional[str] = None
        if clarification_required:
            if "vibration_level" in missing_critical and len(missing_critical) == 1:
                clarification_question = (
                    "Candidates satisfy voltage and torque requirements. However, the equipment's "
                    "vibration level is unknown, and historical evidence indicates vibration-related "
                    "failures. Please provide the operating vibration level before proceeding."
                )
            else:
                clarification_question = (
                    f"Critical operating requirement(s) missing or unknown: {', '.join(missing_critical)}. "
                    "Please provide these values before relying on an engineering recommendation."
                )
            steps.append(
                InvestigationStep(
                    tool_name="request_autonomous_clarification",
                    title="Requested missing critical requirement",
                    summary=clarification_question,
                    status="clarification_needed",
                    findings_count=len(missing_critical),
                    duration_ms=1,
                )
            )

        # 5. Groq LLM Evidence-Grounded Synthesis
        t_llm = time.perf_counter()
        synthesis = await self.llm.synthesize_reflection(
            parts=parts,
            gate_statuses=gate_statuses,
            hard_block_reasons=hard_block_reasons,
            recalled_by_part=recalled_by_part,
            temporal_notes=temporal_notes,
            overall_status=overall_status,
            operating_context=ctx,
            memory_enabled=request.memory_enabled,
        )
        summary_by_uid = {
            c.part_uid: c.memory_summary for c in synthesis.candidate_summaries
        }
        steps.append(
            InvestigationStep(
                tool_name="synthesize_engineering_assessment",
                title="Prepared engineering assessment",
                summary="Synthesized deterministic gate, supporting Case IDs, and unresolved concerns",
                status="completed",
                findings_count=len(parts),
                duration_ms=int((time.perf_counter() - t_llm) * 1000),
            )
        )

        # 6. Assemble candidate results
        candidates: List[CandidateAnalysisResult] = []
        for part in parts:
            uid = part.part_uid
            g_status = gate_statuses[uid]
            if g_status == "HARD_BLOCK":
                risk_level = "BLOCKED"
            elif g_status == "ABSTAIN_MISSING_DATA":
                risk_level = "UNKNOWN"
            else:
                risk_level = risk_levels.get(uid, "UNKNOWN")  # type: ignore[assignment]

            candidates.append(
                CandidateAnalysisResult(
                    part_uid=uid,
                    part_id=part.id,
                    revision=part.revision,
                    manufacturer=part.manufacturer,
                    gate_status=g_status,
                    hard_block_reason=hard_block_reasons.get(uid),
                    missing_fields=missing_fields_map.get(uid, []),
                    recalled_memories=recalled_by_part.get(uid, []),
                    temporal_note=temporal_notes.get(uid),
                    memory_summary=summary_by_uid.get(uid, ""),
                    risk_level=risk_level,  # type: ignore[arg-type]
                    specs=PartSpecsSchema.model_validate(part),
                )
            )

        return AnalyzeResponse(
            facility_id=request.facility_id,
            asset_id=request.asset_id,
            obsolete_part_id=request.obsolete_part_id,
            memory_enabled=request.memory_enabled,
            memory_source=memory_source,  # type: ignore[arg-type]
            hindsight_error=hindsight_error,
            response_source=synthesis.response_source,  # type: ignore[arg-type]
            llm_model=synthesis.llm_model,
            overall_status=overall_status,
            reflection_summary=synthesis.reflection_summary,
            advisory_disclaimer=ADVISORY_DISCLAIMER,
            clarification_required=clarification_required,
            clarification_question=clarification_question,
            missing_critical_fields=missing_critical,
            investigation_steps=steps,
            candidates=candidates,
        )
