import json
import logging
import re
import time
from typing import Any, Dict, List, Set

from groq import AsyncGroq
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.models.db_models import Part
from app.schemas.api_schemas import (
    GateStatus,
    OperatingContext,
    OverallStatus,
    RecalledMemoryItem,
)

logger = logging.getLogger(__name__)


class CandidateSummaryLLM(BaseModel):
    part_uid: str
    memory_summary: str = Field(min_length=10)


class LLMSynthesisOutput(BaseModel):
    reflection_summary: str = Field(min_length=15)
    candidate_summaries: List[CandidateSummaryLLM]
    response_source: str = "template_fallback"
    llm_model: str | None = None


class LLMService:
    """
    Groq LLM synthesis service with strict Pydantic JSON validation,
    2 retries, case_id provenance verification, and deterministic template fallback.
    """

    def __init__(self) -> None:
        self.settings = get_settings()

    @property
    def is_configured(self) -> bool:
        return len(self.settings.get_groq_api_keys()) > 0

    def check_status(self) -> Dict[str, Any]:
        keys_count = len(self.settings.get_groq_api_keys())
        return {
            "status": "configured" if keys_count > 0 else "fallback_mode",
            "model": self.settings.GROQ_MODEL,
            "groq_keys_configured": keys_count,
        }

    @staticmethod
    def _strip_thinking_and_fences(raw_text: str) -> str:
        """Remove <think>...</think> blocks (e.g. Qwen3 reasoning) and markdown code fences."""
        cleaned = re.sub(r"<think>.*?</think>", "", raw_text, flags=re.DOTALL).strip()
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
        return cleaned.strip()

    @staticmethod
    def _validate_case_citations(
        output: LLMSynthesisOutput, valid_case_ids: Set[str]
    ) -> bool:
        """Ensure every CASE-YYYY-NNN cited in LLM output exists in recalled Hindsight records."""
        all_text = output.reflection_summary + " " + " ".join(
            c.memory_summary for c in output.candidate_summaries
        )
        cited_ids = set(re.findall(r"CASE-[A-Z0-9-]{4,}", all_text))
        return cited_ids.issubset(valid_case_ids)

    @staticmethod
    def build_deterministic_fallback(
        parts: List[Part],
        gate_statuses: Dict[str, GateStatus],
        hard_block_reasons: Dict[str, str],
        recalled_by_part: Dict[str, List[RecalledMemoryItem]],
        temporal_notes: Dict[str, str],
        operating_context: OperatingContext,
        memory_enabled: bool,
    ) -> LLMSynthesisOutput:
        """Deterministic template fallback so demo never fails if Groq is unavailable."""
        candidate_summaries: List[CandidateSummaryLLM] = []
        blocked_uids: List[str] = []
        risky_uids: List[str] = []
        recommended_uids: List[str] = []

        for part in parts:
            uid = part.part_uid
            g_status = gate_statuses[uid]
            memories = recalled_by_part.get(uid, []) if memory_enabled else []

            if g_status == "HARD_BLOCK":
                blocked_uids.append(uid)
                summary = (
                    f"HARD_BLOCK: {hard_block_reasons.get(uid, 'Failed deterministic specification gate.')} "
                    "Experiential memory cannot override hard physical constraints."
                )
            elif g_status == "ABSTAIN_MISSING_DATA":
                summary = (
                    f"ABSTAIN_MISSING_DATA: {hard_block_reasons.get(uid, 'Missing mandatory specification data.')} "
                    "Route to senior reliability engineer before approval."
                )
            elif not memory_enabled:
                recommended_uids.append(uid)
                summary = (
                    f"{uid} passes deterministic specs ({part.voltage_rating}V, {part.torque_rating_nm} Nm, "
                    f"{part.max_temp_c}°C max). Hindsight experiential memory is OFF; no historical field "
                    "outcomes were consulted."
                )
            else:
                failures = [
                    m for m in memories
                    if m.outcome_status.startswith("FAILURE") or m.outcome_status == "PARTIAL_FAILURE"
                ]
                successes = [
                    m for m in memories
                    if m.outcome_status in {"VERIFIED_SUCCESS", "SUCCESS"}
                ]

                if failures and not successes:
                    risky_uids.append(uid)
                    refs = ", ".join(m.case_id for m in failures)
                    summary = (
                        f"Passes deterministic datasheet ratings, but Hindsight recalls verified failure(s) "
                        f"in {refs} under comparable thermal/duty conditions ({failures[0].outcome_status}). "
                        "High risk of repeat failure."
                    )
                elif successes:
                    recommended_uids.append(uid)
                    refs = ", ".join(m.case_id for m in successes)
                    extra = f" {temporal_notes[uid]}" if temporal_notes.get(uid) else ""
                    summary = (
                        f"Passes deterministic specs and is backed by verified field success in {refs} "
                        f"({successes[0].observation_duration_days} days observed).{extra}"
                    )
                else:
                    summary = (
                        f"Passes deterministic specs ({part.voltage_rating}V, {part.torque_rating_nm} Nm, "
                        f"{part.max_temp_c}°C max), but has no verified field history in Hindsight yet."
                    )

            candidate_summaries.append(
                CandidateSummaryLLM(part_uid=uid, memory_summary=summary)
            )

        if not memory_enabled:
            reflection_summary = (
                f"Deterministic spec check evaluated {len(parts)} candidates for "
                f"{operating_context.required_voltage}V / {operating_context.required_torque_nm} Nm / "
                f"{operating_context.ambient_temp_c}°C operation; {len(blocked_uids)} candidate(s) "
                "triggered HARD_BLOCK. Hindsight experiential memory is currently OFF, so historical "
                "thermal/duty failures are not surfaced."
            )
        else:
            parts_msg: List[str] = []
            if blocked_uids:
                parts_msg.append(
                    f"{', '.join(blocked_uids)} blocked by hard deterministic constraints."
                )
            if risky_uids:
                all_fail_cases = [
                    m.case_id
                    for uid in risky_uids
                    for m in recalled_by_part.get(uid, [])
                    if m.outcome_status.startswith("FAILURE") or m.outcome_status == "PARTIAL_FAILURE"
                ]
                parts_msg.append(
                    f"Hindsight flagged repeat failure risk on {', '.join(risky_uids)} "
                    f"based on verified field evidence ({', '.join(all_fail_cases)})."
                )
            if recommended_uids:
                all_ok_cases = [
                    m.case_id
                    for uid in recommended_uids
                    for m in recalled_by_part.get(uid, [])
                    if m.outcome_status in {"VERIFIED_SUCCESS", "SUCCESS"}
                ]
                if all_ok_cases:
                    parts_msg.append(
                        f"Verified evidence supports {', '.join(recommended_uids)} ({', '.join(all_ok_cases)})."
                    )
            reflection_summary = " ".join(parts_msg) or (
                "Evaluation complete across deterministic constraints and Hindsight experiential memory."
            )

        return LLMSynthesisOutput(
            reflection_summary=reflection_summary,
            candidate_summaries=candidate_summaries,
        )

    async def synthesize_reflection(
        self,
        parts: List[Part],
        gate_statuses: Dict[str, GateStatus],
        hard_block_reasons: Dict[str, str],
        recalled_by_part: Dict[str, List[RecalledMemoryItem]],
        temporal_notes: Dict[str, str],
        overall_status: OverallStatus,
        operating_context: OperatingContext,
        memory_enabled: bool,
    ) -> LLMSynthesisOutput:
        """
        Generate 2-3 sentence Agent Reflection Summary + per-candidate summaries via Groq.
        Retries up to 2 times on JSON/Pydantic/citation errors before falling back cleanly.
        """
        fallback = self.build_deterministic_fallback(
            parts=parts,
            gate_statuses=gate_statuses,
            hard_block_reasons=hard_block_reasons,
            recalled_by_part=recalled_by_part,
            temporal_notes=temporal_notes,
            operating_context=operating_context,
            memory_enabled=memory_enabled,
        )

        keys = self.settings.get_groq_api_keys()
        if not keys or not memory_enabled:
            return fallback

        valid_case_ids = {
            m.case_id
            for memories in recalled_by_part.values()
            for m in memories
        }

        evidence_payload = []
        for part in parts:
            uid = part.part_uid
            evidence_payload.append(
                {
                    "part_uid": uid,
                    "gate_status": gate_statuses[uid],
                    "hard_block_reason": hard_block_reasons.get(uid),
                    "temporal_note": temporal_notes.get(uid),
                    "recalled_memories": [
                        {
                            "case_id": m.case_id,
                            "facility": m.facility_name,
                            "outcome_status": m.outcome_status,
                            "observation_duration_days": m.observation_duration_days,
                            "date": m.date,
                            "summary": m.summary,
                        }
                        for m in recalled_by_part.get(uid, [])
                    ],
                }
            )

        system_prompt = (
            "You are PartDNA AI, an industrial reliability engineering assistant. "
            "Synthesize ONLY the provided deterministic gate results and Hindsight verified memories. "
            "STRICT RULES:\n"
            "1. Never override a HARD_BLOCK.\n"
            "2. Every historical claim MUST cite an exact case_id from recalled_memories (e.g. CASE-2025-014).\n"
            "3. Never invent case_ids or specifications.\n"
            "4. Respect temporal revision notes (e.g. Rev B upgraded heat sink vs Rev A).\n"
            "5. Return ONLY valid JSON matching: "
            '{"reflection_summary": "<2-3 sentences>", "candidate_summaries": [{"part_uid": "...", "memory_summary": "<1-2 sentences>"}]}.'
        )
        user_prompt = json.dumps(
            {
                "overall_status": overall_status,
                "operating_context": operating_context.model_dump(),
                "candidates": evidence_payload,
            },
            indent=2,
        )

        # Rotate across configured Groq models and API key slots on 404/429/quota/auth/5xx/timeout errors.
        candidate_models: List[str] = []
        for m in [self.settings.GROQ_MODEL, "openai/gpt-oss-120b", "qwen/qwen3.8-27b"]:
            if m and m not in candidate_models:
                candidate_models.append(m)

        for active_model in candidate_models:
            for slot_idx, api_key in enumerate(keys, start=1):
                client = AsyncGroq(
                    api_key=api_key,
                    timeout=self.settings.GROQ_TIMEOUT_SECONDS,
                    max_retries=0,
                )
                model_missing = False
                for attempt in range(1, 3):
                    t0 = time.perf_counter()
                    try:
                        kwargs: Dict[str, Any] = {
                            "model": active_model,
                            "temperature": 0.1,
                            "max_tokens": 1500,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                        }
                        if "gpt-oss" in active_model.lower():
                            kwargs["reasoning_effort"] = "low"
                        response = await client.chat.completions.create(**kwargs)
                        latency_ms = int((time.perf_counter() - t0) * 1000)
                        raw = response.choices[0].message.content or ""
                        cleaned = self._strip_thinking_and_fences(raw)
                        parsed = LLMSynthesisOutput.model_validate_json(cleaned)

                        if not self._validate_case_citations(parsed, valid_case_ids):
                            raise ValueError("LLM cited a case_id not present in recalled memories.")

                        logger.info(
                            "Groq synthesis succeeded | model=%s | groq_key_slot=%d | attempt=%d | latency_ms=%d",
                            active_model,
                            slot_idx,
                            attempt,
                            latency_ms,
                        )

                        by_uid = {c.part_uid: c.memory_summary for c in parsed.candidate_summaries}
                        merged = [
                            CandidateSummaryLLM(
                                part_uid=p.part_uid,
                                memory_summary=by_uid.get(
                                    p.part_uid,
                                    next(
                                        c.memory_summary
                                        for c in fallback.candidate_summaries
                                        if c.part_uid == p.part_uid
                                    ),
                                ),
                            )
                            for p in parts
                        ]
                        return LLMSynthesisOutput(
                            reflection_summary=parsed.reflection_summary,
                            candidate_summaries=merged,
                            response_source="groq_live",
                            llm_model=active_model,
                        )
                    except Exception as exc:
                        latency_ms = int((time.perf_counter() - t0) * 1000)
                        status_code = getattr(exc, "status_code", None)
                        err_type = type(exc).__name__
                        err_msg = str(exc).lower()
                        is_model_missing = (
                            status_code == 404
                            or "model_not_found" in err_msg
                            or "does not exist" in err_msg
                        )
                        is_key_or_quota_error = (
                            status_code in {401, 403, 429, 500, 502, 503, 504}
                            or "rate_limit" in err_msg
                            or "rate limit" in err_msg
                            or "quota" in err_msg
                            or "429" in err_msg
                            or "tokens per" in err_msg
                            or "timeout" in err_msg
                            or "timed out" in err_msg
                        )
                        logger.warning(
                            "Groq synthesis failed | model=%s | groq_key_slot=%d | attempt=%d | status=%s | error_type=%s | latency_ms=%d",
                            active_model,
                            slot_idx,
                            attempt,
                            status_code,
                            err_type,
                            latency_ms,
                        )
                        if is_model_missing:
                            model_missing = True
                            break
                        if is_key_or_quota_error:
                            break
                if model_missing:
                    break

        logger.warning("All configured Groq key slots failed; using deterministic template fallback.")
        return fallback

