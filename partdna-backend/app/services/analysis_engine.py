from typing import Dict, List

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db_models import Part
from app.schemas.api_schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    CandidateAnalysisResult,
    GateStatus,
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
    """Orchestrates Deterministic Gate -> Hindsight Recall/Reflect -> Groq Reflection."""

    def __init__(self) -> None:
        self.hindsight = HindsightService()
        self.llm = LLMService()

    async def analyze(
        self, db: AsyncSession, request: AnalyzeRequest
    ) -> AnalyzeResponse:
        # 1. Fetch all candidate parts from authoritative PostgreSQL store
        result = await db.execute(
            select(Part).where(Part.is_candidate.is_(True)).order_by(Part.id, Part.revision)
        )
        parts: List[Part] = list(result.scalars().all())

        # 2. Deterministic Compatibility Gate (always enforced, never overridden)
        gate_statuses: Dict[str, GateStatus] = {}
        hard_block_reasons: Dict[str, str] = {}
        missing_fields_map: Dict[str, List[str]] = {}

        for part in parts:
            eval_res = evaluate_candidate(part, request.operating_context)
            gate_statuses[part.part_uid] = eval_res.gate_status
            if eval_res.hard_block_reason:
                hard_block_reasons[part.part_uid] = eval_res.hard_block_reason
            missing_fields_map[part.part_uid] = eval_res.missing_fields

        # 3. Hindsight Experiential Memory (only when memory_enabled=True)
        part_uids = [p.part_uid for p in parts]
        if request.memory_enabled:
            recalled_by_part, memory_source = await self.hindsight.recall_experiences(
                db=db,
                part_uids=part_uids,
                operating_context=request.operating_context,
                organization_id=request.facility_id,
            )
            overall_status, temporal_notes, risk_levels = (
                self.hindsight.reflect_on_candidates(
                    parts=parts,
                    recalled_by_part=recalled_by_part,
                    operating_context=request.operating_context,
                )
            )
        else:
            recalled_by_part = {uid: [] for uid in part_uids}
            temporal_notes = {uid: None for uid in part_uids}
            risk_levels = {uid: "UNKNOWN" for uid in part_uids}
            overall_status: OverallStatus = "HIGH_UNCERTAINTY"
            memory_source = "disabled"

        # 4. Groq LLM Evidence-Grounded Synthesis (with strict Pydantic validation + fallback)
        synthesis = await self.llm.synthesize_reflection(
            parts=parts,
            gate_statuses=gate_statuses,
            hard_block_reasons=hard_block_reasons,
            recalled_by_part=recalled_by_part,
            temporal_notes=temporal_notes,
            overall_status=overall_status,
            operating_context=request.operating_context,
            memory_enabled=request.memory_enabled,
        )
        summary_by_uid = {
            c.part_uid: c.memory_summary for c in synthesis.candidate_summaries
        }

        # 5. Assemble candidate results (enforcing HARD_BLOCK risk_level="BLOCKED")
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
            overall_status=overall_status,
            reflection_summary=synthesis.reflection_summary,
            advisory_disclaimer=ADVISORY_DISCLAIMER,
            candidates=candidates,
        )

