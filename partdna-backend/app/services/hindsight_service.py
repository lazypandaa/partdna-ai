import asyncio
import json
import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.models.db_models import InstallationOutcome, Part, SubstitutionCase
from app.schemas.api_schemas import (
    OperatingContext,
    OverallStatus,
    RecalledMemoryItem,
)

logger = logging.getLogger(__name__)

PROTECTED_HINDSIGHT_BANKS = frozenset(
    {
        "PartDNA",
        "PartDNA-v1_2-staging",
        "PartDNA-v1_2-cutoff-2025-11-01",
    }
)


class HindsightService:
    """
    Async wrapper around Hindsight (Vectorize) Retain, Recall, and Reflect operations.

    Supports:
    - Live Hindsight Cloud / self-hosted REST API when HINDSIGHT_API_KEY is configured.
    - Graceful local fallback backed by verified PostgreSQL records when HINDSIGHT_API_KEY
      is unset or unreachable during local development.
    """

    def __init__(self) -> None:
        self.settings = get_settings()
        self.last_retain_status_code: Optional[int] = None
        self.last_retain_error: Optional[str] = None
        self.last_retain_memory_source: str = "quarantined"
        self.last_recall_telemetry: Dict[str, Any] = {}

    @property
    def is_cloud_configured(self) -> bool:
        return bool(self.settings.HINDSIGHT_API_KEY.strip())

    def _headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.settings.HINDSIGHT_API_KEY.strip():
            headers["Authorization"] = f"Bearer {self.settings.HINDSIGHT_API_KEY.strip()}"
        return headers

    async def check_connectivity(self) -> Dict[str, Any]:
        """Check Hindsight API connectivity or report local fallback mode."""
        if not self.is_cloud_configured:
            return {
                "status": "local_fallback",
                "mode": "local_fallback",
                "memory_source": "local_fallback",
                "api_url": self.settings.HINDSIGHT_API_URL,
                "bank_id": self.settings.HINDSIGHT_BANK_ID,
                "detail": "HINDSIGHT_API_KEY not set; using verified local memory fallback.",
            }

        url = f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}/health"
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(url, headers=self._headers())
            if resp.status_code < 400:
                return {
                    "status": "connected",
                    "mode": "cloud",
                    "memory_source": "hindsight_cloud",
                    "api_url": self.settings.HINDSIGHT_API_URL,
                    "bank_id": self.settings.HINDSIGHT_BANK_ID,
                }
            logger.warning(
                "Hindsight health check returned HTTP %s: %s",
                resp.status_code,
                resp.text[:300],
            )
            return {
                "status": "degraded",
                "mode": "cloud_fallback",
                "memory_source": "local_fallback",
                "api_url": self.settings.HINDSIGHT_API_URL,
                "bank_id": self.settings.HINDSIGHT_BANK_ID,
                "http_status": resp.status_code,
            }
        except Exception as exc:
            logger.warning("Hindsight health check failed: %s", exc)
            return {
                "status": "degraded",
                "mode": "cloud_fallback",
                "memory_source": "local_fallback",
                "api_url": self.settings.HINDSIGHT_API_URL,
                "bank_id": self.settings.HINDSIGHT_BANK_ID,
                "detail": str(exc),
            }

    @staticmethod
    def build_retain_payload(
        case: SubstitutionCase,
        outcome: InstallationOutcome,
        part: Part,
        facility_name: str,
    ) -> Dict[str, Any]:
        """Construct the exact structured Retain payload for Hindsight & UI preview."""
        recorded_iso = (
            outcome.recorded_date.isoformat()
            if outcome.recorded_date
            else datetime.now(timezone.utc).isoformat()
        )
        ctx = case.operating_context_json or {}
        content = (
            f"Case {case.case_id} ({recorded_iso[:10]}) at {facility_name} ({case.facility_id}) "
            f"on asset {case.asset_id}: Installed {part.part_uid} ({part.id} {part.revision}) "
            f"replacing {case.obsolete_part_id}. Operating context: duty={ctx.get('duty_cycle')}, "
            f"ambient_temp={ctx.get('ambient_temp_c')}C, vibration={ctx.get('vibration_level')}, "
            f"torque={ctx.get('required_torque_nm')}Nm, voltage={ctx.get('required_voltage')}V. "
            f"Outcome after {outcome.observation_duration_days} days: {outcome.outcome_status} "
            f"({outcome.verification_status}). Notes: {outcome.field_notes}"
        )
        import json

        raw_metadata: Dict[str, Any] = {
            "case_id": case.case_id,
            "date": recorded_iso[:10],
            "facility": facility_name,
            "facility_id": case.facility_id,
            "asset_id": case.asset_id,
            "part_id": part.id,
            "revision": part.revision,
            "part_uid": part.part_uid,
            "operating_context": json.dumps(ctx, sort_keys=True),
            "outcome_status": outcome.outcome_status,
            "verification_status": outcome.verification_status,
            "observation_duration_days": str(outcome.observation_duration_days),
            "supersedes_case_id": outcome.supersedes_case_id,
        }
        # Hindsight Cloud requires string metadata values
        metadata: Dict[str, str] = {
            k: str(v) for k, v in raw_metadata.items() if v is not None
        }
        return {
            "items": [
                {
                    "content": content,
                    "metadata": metadata,
                    "document_id": case.case_id,
                }
            ]
        }

    async def retain_outcome(
        self,
        case: SubstitutionCase,
        outcome: InstallationOutcome,
        part: Part,
        facility_name: str,
    ) -> Tuple[bool, Optional[str], Optional[Dict[str, Any]]]:
        """
        Promote an installation outcome into Hindsight experiential memory.

        GUARDRAIL: Only ENGINEER_VERIFIED outcomes are retained.
        UNVERIFIED_FIELD_REPORT outcomes are quarantined in PostgreSQL and never
        promoted to Hindsight (returns retained=False, memory_id=None).
        """
        if outcome.verification_status != "ENGINEER_VERIFIED":
            logger.info(
                "Quarantining unverified outcome %s for case %s; not retaining in Hindsight.",
                outcome.id,
                case.case_id,
            )
            self.last_retain_status_code = None
            self.last_retain_error = None
            self.last_retain_memory_source = "quarantined"
            return False, None, None

        payload = self.build_retain_payload(case, outcome, part, facility_name)

        if not self.is_cloud_configured:
            self.last_retain_status_code = None
            self.last_retain_error = "HINDSIGHT_API_KEY not configured."
            self.last_retain_memory_source = "local_fallback"
            return False, None, payload

        url = (
            f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}"
            f"/v1/default/banks/{self.settings.HINDSIGHT_BANK_ID}/memories"
        )
        try:
            async with httpx.AsyncClient(
                timeout=self.settings.HINDSIGHT_TIMEOUT_SECONDS
            ) as client:
                resp = await client.post(url, json=payload, headers=self._headers())
            self.last_retain_status_code = resp.status_code
            if resp.status_code < 300:
                data = resp.json() if resp.content else {}
                memory_id = (
                    data.get("memory_id")
                    or data.get("id")
                    or (data.get("ids", [None])[0] if isinstance(data.get("ids"), list) else None)
                    or f"hs-cloud-{case.case_id.lower()}"
                )
                self.last_retain_error = None
                self.last_retain_memory_source = "hindsight_cloud"
                return True, str(memory_id), payload
            err = f"HTTP {resp.status_code}: {resp.text[:300]}"
            self.last_retain_error = err
            self.last_retain_memory_source = "local_fallback"
            logger.error(
                "Hindsight retain returned HTTP %s: %s",
                resp.status_code,
                resp.text[:300],
            )
            return False, None, payload
        except Exception as exc:
            self.last_retain_status_code = None
            self.last_retain_error = str(exc)
            self.last_retain_memory_source = "local_fallback"
            logger.error("Hindsight retain failed (%s)", exc)
            return False, None, payload

    @staticmethod
    def _compute_context_match_score(
        recorded_ctx: Dict[str, Any],
        target_ctx: OperatingContext,
    ) -> float:
        """Score similarity (0.0 - 1.0) between a historical case's context and target context."""
        score = 0.35  # base score for same part family / industrial drive domain

        rec_temp = recorded_ctx.get("ambient_temp_c")
        if rec_temp is not None and target_ctx.ambient_temp_c is not None:
            temp_diff = abs(float(rec_temp) - float(target_ctx.ambient_temp_c))
            if temp_diff <= 3.0:
                score += 0.25
            elif temp_diff <= 8.0:
                score += 0.15
            else:
                score += 0.05

        rec_duty = str(recorded_ctx.get("duty_cycle", "")).lower()
        tgt_duty = (target_ctx.duty_cycle or "").lower()
        if rec_duty and tgt_duty and (rec_duty in tgt_duty or tgt_duty in rec_duty):
            score += 0.15

        rec_vib = str(recorded_ctx.get("vibration_level", "")).lower()
        tgt_vib = (target_ctx.vibration_level or "").lower()
        if rec_vib and tgt_vib and rec_vib == tgt_vib:
            score += 0.10

        rec_volt = recorded_ctx.get("required_voltage")
        if rec_volt is not None and target_ctx.required_voltage is not None:
            if int(rec_volt) == int(target_ctx.required_voltage):
                score += 0.15

        return round(min(1.0, max(0.0, score)), 2)

    async def recall_experiences(
        self,
        db: AsyncSession,
        part_uids: List[str],
        operating_context: OperatingContext,
        organization_id: Optional[str] = None,
        bank_id: Optional[str] = None,
        strict_no_db_fallback: bool = False,
        query_override: Optional[str] = None,
    ) -> Tuple[Dict[str, List[RecalledMemoryItem]], str, Optional[str]]:
        """
        Retrieve relevant verified past cases across facilities for candidate parts.

        Parses Hindsight Cloud Recall `results` directly when Hindsight succeeds.
        Only ENGINEER_VERIFIED outcomes are recalled (quarantined UNVERIFIED and PENDING
        field reports are strictly excluded).
        Returns (recalled_by_part, memory_source, hindsight_error) where memory_source is
        "hindsight_cloud" or "local_fallback".
        """
        recalled_by_part: Dict[str, List[RecalledMemoryItem]] = {uid: [] for uid in part_uids}
        target_uid_set = set(part_uids)
        hindsight_error: Optional[str] = None
        target_bank_id = (bank_id or self.settings.HINDSIGHT_BANK_ID).strip()
        req_ts = datetime.now(timezone.utc).isoformat()
        t_start = time.perf_counter()
        self.last_recall_telemetry = {
            "bank_id": target_bank_id,
            "request_timestamp": req_ts,
            "status_code": None,
            "raw_results_count": 0,
            "matched_case_ids": [],
            "latency_ms": 0,
        }

        if self.is_cloud_configured:
            url = (
                f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}"
                f"/v1/default/banks/{target_bank_id}/memories/recall"
            )
            query = query_override or (
                f"Spare part substitution outcomes for {', '.join(part_uids)} under "
                f"{operating_context.duty_cycle}, {operating_context.ambient_temp_c}C, "
                f"{operating_context.vibration_level} vibration, {operating_context.required_voltage}V."
            )
            try:
                async with httpx.AsyncClient(
                    timeout=self.settings.HINDSIGHT_TIMEOUT_SECONDS
                ) as client:
                    resp = await client.post(
                        url,
                        json={"query": query, "budget": "mid"},
                        headers=self._headers(),
                    )
                latency_ms = int((time.perf_counter() - t_start) * 1000)
                self.last_recall_telemetry["status_code"] = resp.status_code
                self.last_recall_telemetry["latency_ms"] = latency_ms
                if resp.status_code < 300:
                    payload = resp.json() if resp.content else {}
                    raw_results = payload.get("results") or []
                    self.last_recall_telemetry["raw_results_count"] = len(raw_results)
                    best_by_case: Dict[str, Tuple[int, RecalledMemoryItem]] = {}

                    for fact in raw_results:
                        meta = fact.get("metadata") or {}
                        case_id = str(meta.get("case_id") or fact.get("document_id") or "").strip()
                        verification_status = str(meta.get("verification_status") or "").strip()
                        if not case_id or verification_status != "ENGINEER_VERIFIED":
                            continue

                        part_uid = str(meta.get("part_uid") or "").strip()
                        if not part_uid or part_uid not in target_uid_set:
                            continue

                        part_id = str(
                            meta.get("part_id")
                            or (part_uid.split("-REV-")[0] if "-REV-" in part_uid else part_uid)
                        )
                        revision = str(
                            meta.get("revision")
                            or (f"REV-{part_uid.split('-REV-')[1]}" if "-REV-" in part_uid else "")
                        )
                        facility_id = str(meta.get("facility_id") or "")
                        facility_name = str(meta.get("facility") or facility_id or "Unknown Facility")
                        outcome_status = str(meta.get("outcome_status") or "INCONCLUSIVE")

                        try:
                            obs_days = int(float(meta.get("observation_duration_days") or 0))
                        except (TypeError, ValueError):
                            obs_days = 0

                        raw_ctx = meta.get("operating_context")
                        recorded_ctx: Dict[str, Any] = {}
                        if isinstance(raw_ctx, dict):
                            recorded_ctx = raw_ctx
                        elif isinstance(raw_ctx, str) and raw_ctx.strip():
                            try:
                                parsed_ctx = json.loads(raw_ctx)
                                if isinstance(parsed_ctx, dict):
                                    recorded_ctx = parsed_ctx
                            except Exception:
                                recorded_ctx = {}

                        date_str = str(
                            meta.get("date")
                            or (fact.get("mentioned_at") or "")[:10]
                            or "1970-01-01"
                        )
                        summary = str(fact.get("text") or "").strip()
                        supersedes_case_id = meta.get("supersedes_case_id") or None
                        if supersedes_case_id == "":
                            supersedes_case_id = None

                        match_score = self._compute_context_match_score(
                            recorded_ctx, operating_context
                        )
                        item = RecalledMemoryItem(
                            case_id=case_id,
                            part_uid=part_uid,
                            part_id=part_id,
                            revision=revision,
                            facility_id=facility_id,
                            facility_name=facility_name,
                            outcome_status=outcome_status,
                            verification_status=verification_status,
                            observation_duration_days=obs_days,
                            context_match_score=match_score,
                            date=date_str,
                            summary=summary,
                            supersedes_case_id=supersedes_case_id,
                        )
                        rank = 2 if fact.get("type") == "world" else 1
                        prev = best_by_case.get(case_id)
                        if prev is None or rank > prev[0] or (
                            rank == prev[0] and len(summary) > len(prev[1].summary)
                        ):
                            best_by_case[case_id] = (rank, item)

                    for _, item in best_by_case.values():
                        recalled_by_part.setdefault(item.part_uid, []).append(item)
                    for uid in recalled_by_part:
                        recalled_by_part[uid].sort(
                            key=lambda m: (m.context_match_score, m.date),
                            reverse=True,
                        )
                    self.last_recall_telemetry["matched_case_ids"] = sorted(best_by_case.keys())
                    return recalled_by_part, "hindsight_cloud", None

                hindsight_error = f"HTTP {resp.status_code}: {resp.text[:300]}"
                logger.warning(
                    "Hindsight cloud recall returned %s; falling back=%s.",
                    hindsight_error,
                    not (self.settings.STRICT_LIVE_MODE or strict_no_db_fallback),
                )
            except Exception as exc:
                self.last_recall_telemetry["latency_ms"] = int((time.perf_counter() - t_start) * 1000)
                hindsight_error = str(exc)
                logger.warning(
                    "Hindsight cloud recall failed (%s); falling back=%s.",
                    hindsight_error,
                    not (self.settings.STRICT_LIVE_MODE or strict_no_db_fallback),
                )
        else:
            hindsight_error = "HINDSIGHT_API_KEY not configured."

        if self.settings.STRICT_LIVE_MODE or strict_no_db_fallback:
            return recalled_by_part, "local_fallback", hindsight_error

        stmt = (
            select(InstallationOutcome)
            .join(SubstitutionCase, InstallationOutcome.case_id == SubstitutionCase.case_id)
            .options(
                selectinload(InstallationOutcome.substitution_case).selectinload(
                    SubstitutionCase.facility
                ),
                selectinload(InstallationOutcome.substitution_case).selectinload(
                    SubstitutionCase.candidate_part
                ),
            )
            .where(
                SubstitutionCase.candidate_part_uid.in_(part_uids),
                InstallationOutcome.verification_status == "ENGINEER_VERIFIED",
            )
            .order_by(InstallationOutcome.recorded_date.desc())
        )

        result = await db.execute(stmt)
        outcomes = result.scalars().all()

        for outcome in outcomes:
            case = outcome.substitution_case
            part = case.candidate_part
            facility = case.facility
            match_score = self._compute_context_match_score(
                case.operating_context_json or {}, operating_context
            )
            item = RecalledMemoryItem(
                case_id=case.case_id,
                part_uid=part.part_uid,
                part_id=part.id,
                revision=part.revision,
                facility_id=facility.id,
                facility_name=facility.name,
                outcome_status=outcome.outcome_status,
                verification_status=outcome.verification_status,
                observation_duration_days=outcome.observation_duration_days,
                context_match_score=match_score,
                date=outcome.recorded_date.strftime("%Y-%m-%d"),
                summary=outcome.field_notes,
                supersedes_case_id=outcome.supersedes_case_id,
            )
            recalled_by_part.setdefault(part.part_uid, []).append(item)

        return recalled_by_part, "local_fallback", hindsight_error

    @staticmethod
    def _is_failure_status(outcome_status: str) -> bool:
        return outcome_status.startswith("FAILURE") or outcome_status == "PARTIAL_FAILURE"

    @staticmethod
    def _is_success_status(outcome_status: str) -> bool:
        return outcome_status in {"VERIFIED_SUCCESS", "SUCCESS"}

    def reflect_on_candidates(
        self,
        parts: List[Part],
        recalled_by_part: Dict[str, List[RecalledMemoryItem]],
        operating_context: OperatingContext,
    ) -> Tuple[OverallStatus, Dict[str, Optional[str]], Dict[str, str]]:
        """
        Synthesize deterministic reflection signals per candidate part:
        - Flags verified failures in comparable high-heat / high-duty conditions.
        - Flags temporal revision updates (e.g. Rev B supersedes Rev A with upgraded heat sink).
        - Detects uncertainty / conflicting evidence when memory is sparse or mixed.
        """
        part_by_uid = {p.part_uid: p for p in parts}
        temporal_notes: Dict[str, Optional[str]] = {}
        risk_levels: Dict[str, str] = {}

        any_conflict_or_failure = False
        any_verified_success = False
        total_memories = 0

        for part in parts:
            memories = recalled_by_part.get(part.part_uid, [])
            total_memories += len(memories)

            failures = [m for m in memories if self._is_failure_status(m.outcome_status)]
            successes = [m for m in memories if self._is_success_status(m.outcome_status)]

            if failures:
                any_conflict_or_failure = True
            if successes:
                any_verified_success = True

            # Temporal revision check: does this part supersede an older revision?
            note_parts: List[str] = []
            if part.supersedes_part_uid and part.supersedes_part_uid in part_by_uid:
                prev_part = part_by_uid[part.supersedes_part_uid]
                prev_memories = recalled_by_part.get(prev_part.part_uid, [])
                prev_failures = [
                    m for m in prev_memories if self._is_failure_status(m.outcome_status)
                ]
                if prev_failures:
                    case_refs = ", ".join(m.case_id for m in prev_failures)
                    note_parts.append(
                        f"Temporal Revision Update: {part.part_uid} supersedes {prev_part.part_uid} "
                        f"(which failed in {case_refs}). {part.revision_notes or ''} "
                        f"Do not blindly inherit {prev_part.revision}'s failure verdict."
                    )
                elif part.revision_notes:
                    note_parts.append(
                        f"Revision {part.revision} supersedes {prev_part.part_uid}: {part.revision_notes}"
                    )

            if failures and successes:
                note_parts.append(
                    "Mixed/conflicting historical outcomes observed across operating conditions."
                )
            elif not memories and not part.supersedes_part_uid:
                note_parts.append(
                    f"Sparse experiential memory for {part.part_uid}; treat with engineering caution."
                )

            temporal_notes[part.part_uid] = " ".join(note_parts).strip() or None

            # Determine risk level from experiential evidence
            if failures and not successes:
                high_heat = (
                    operating_context.ambient_temp_c is not None
                    and operating_context.ambient_temp_c >= 45.0
                )
                risk_levels[part.part_uid] = "HIGH" if high_heat else "MODERATE"
            elif failures and successes:
                risk_levels[part.part_uid] = "MODERATE"
            elif successes:
                risk_levels[part.part_uid] = "LOW"
            else:
                risk_levels[part.part_uid] = "UNKNOWN"

        if total_memories == 0:
            overall_status: OverallStatus = "HIGH_UNCERTAINTY"
        elif any_conflict_or_failure and any_verified_success:
            overall_status = "CONFLICTING_EVIDENCE"
        elif any_conflict_or_failure:
            overall_status = "CONFLICTING_EVIDENCE"
        else:
            overall_status = "EVIDENCE_BACKED"

        return overall_status, temporal_notes, risk_levels

    async def clear_cloud_bank(self) -> None:
        """Best-effort reset of Hindsight Cloud bank during /demo/reset."""
        if not self.is_cloud_configured:
            return
        url = (
            f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}"
            f"/v1/default/banks/{self.settings.HINDSIGHT_BANK_ID}"
        )
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                await client.delete(url, headers=self._headers())
        except Exception as exc:
            logger.warning("Hindsight bank reset skipped/failed: %s", exc)

    # ------------------------------------------------------------------
    # Live Learning Experiment Isolation & Tracked Hindsight Operations
    # ------------------------------------------------------------------

    async def ensure_bank(
        self,
        bank_id: str,
        name: Optional[str] = None,
        background: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Create or ensure an isolated Hindsight memory bank exists."""
        if not self.is_cloud_configured:
            return {
                "success": False,
                "bank_id": bank_id,
                "error": "HINDSIGHT_API_KEY not configured.",
            }
        url = f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}/v1/default/banks/{bank_id}"
        body: Dict[str, Any] = {"name": name or bank_id}
        if background:
            body["background"] = background
        t0 = time.perf_counter()
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.put(url, json=body, headers=self._headers())
        latency_ms = int((time.perf_counter() - t0) * 1000)
        if resp.status_code < 300:
            data = resp.json() if resp.content else {}
            return {
                "success": True,
                "bank_id": bank_id,
                "status_code": resp.status_code,
                "latency_ms": latency_ms,
                "profile": data,
            }
        return {
            "success": False,
            "bank_id": bank_id,
            "status_code": resp.status_code,
            "latency_ms": latency_ms,
            "error": f"HTTP {resp.status_code}: {resp.text[:300]}",
        }

    async def delete_experiment_bank(self, bank_id: str) -> Dict[str, Any]:
        """
        Safely delete ONLY an isolated experiment bank (`partdna-exp-*`).
        Strictly refuses to delete protected production/staging banks.
        """
        if bank_id in PROTECTED_HINDSIGHT_BANKS or not bank_id.startswith("partdna-exp-"):
            raise ValueError(
                f"Refusing to delete non-experiment or protected bank '{bank_id}'."
            )
        if not self.is_cloud_configured:
            return {"success": False, "bank_id": bank_id, "error": "HINDSIGHT_API_KEY not configured."}
        url = f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}/v1/default/banks/{bank_id}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.delete(url, headers=self._headers())
        return {
            "success": resp.status_code < 300,
            "bank_id": bank_id,
            "status_code": resp.status_code,
            "response": resp.json() if resp.content and resp.status_code < 300 else resp.text[:300],
        }

    async def get_bank_stats(self, bank_id: str) -> Dict[str, Any]:
        """Fetch live Hindsight stats for a specific bank."""
        if not self.is_cloud_configured:
            return {"bank_id": bank_id, "configured": False}
        url = f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}/v1/default/banks/{bank_id}/stats"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=self._headers())
            if resp.status_code < 300:
                return {"bank_id": bank_id, "status_code": resp.status_code, **(resp.json() or {})}
            return {"bank_id": bank_id, "status_code": resp.status_code, "error": resp.text[:250]}
        except Exception as exc:
            return {"bank_id": bank_id, "error": str(exc)}

    async def get_operation_status(self, bank_id: str, operation_id: str) -> Dict[str, Any]:
        """Query Hindsight async operation status without fabricating any state."""
        url = (
            f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}"
            f"/v1/default/banks/{bank_id}/operations/{operation_id}"
        )
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, headers=self._headers())
        data = resp.json() if resp.content else {}
        return {
            "status_code": resp.status_code,
            **data,
        }

    async def list_memories_for_case(self, bank_id: str, case_id: str) -> List[Dict[str, Any]]:
        """Inspect actual stored memories in Hindsight matching a case_id."""
        if not self.is_cloud_configured:
            return []
        url = f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}/v1/default/banks/{bank_id}/memories/list"
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.get(url, params={"q": case_id, "limit": 50}, headers=self._headers())
            if resp.status_code >= 300:
                return []
            data = resp.json() if resp.content else {}
            items = data.get("items") or []
            matched = []
            for it in items:
                meta = it.get("metadata") or {}
                if meta.get("case_id") == case_id or it.get("document_id") == case_id or case_id in (it.get("text") or ""):
                    matched.append(
                        {
                            "memory_id": it.get("id"),
                            "document_id": it.get("document_id"),
                            "fact_type": it.get("type") or it.get("fact_type"),
                            "text": it.get("text"),
                            "metadata": meta,
                        }
                    )
            return matched
        except Exception as exc:
            logger.warning("list_memories_for_case failed: %s", exc)
            return []

    async def retain_items_tracked(
        self,
        bank_id: str,
        items: List[Dict[str, Any]],
        experience_id: str,
        case_id: str,
        async_mode: bool = False,
        operation_id: Optional[str] = None,
        simulate_failure: bool = False,
        poll_timeout_s: float = 45.0,
    ) -> Dict[str, Any]:
        """
        Execute an actual Hindsight Retain request against `bank_id` and capture real
        API operation metadata, async polling completion (if async_mode=True), and stored memory references.
        Never fabricates operation identifiers.
        """
        req_ts = datetime.now(timezone.utc).isoformat()
        t0 = time.perf_counter()

        if simulate_failure:
            return {
                "success": False,
                "bank_id": bank_id,
                "experience_id": experience_id,
                "case_id": case_id,
                "request_timestamp": req_ts,
                "response_status": 503,
                "operation_id": operation_id,
                "completion_status": "failed",
                "retained_memory_references": [],
                "latency_ms": int((time.perf_counter() - t0) * 1000),
                "error": "Simulated Hindsight Retain failure (safe retry verification).",
                "raw_response": None,
            }

        if not self.is_cloud_configured:
            return {
                "success": False,
                "bank_id": bank_id,
                "experience_id": experience_id,
                "case_id": case_id,
                "request_timestamp": req_ts,
                "response_status": None,
                "operation_id": None,
                "completion_status": "failed",
                "retained_memory_references": [],
                "latency_ms": int((time.perf_counter() - t0) * 1000),
                "error": "HINDSIGHT_API_KEY not configured.",
                "raw_response": None,
            }

        # Hindsight supports idempotent client-supplied UUID operation_id on async retain
        body: Dict[str, Any] = {
            "items": items,
            "async": async_mode,
        }
        if operation_id:
            body["operation_id"] = operation_id

        url = f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}/v1/default/banks/{bank_id}/memories"
        try:
            async with httpx.AsyncClient(timeout=max(30.0, self.settings.HINDSIGHT_TIMEOUT_SECONDS)) as client:
                resp = await client.post(url, json=body, headers=self._headers())
            data = resp.json() if resp.content else {}
            if resp.status_code >= 300:
                return {
                    "success": False,
                    "bank_id": bank_id,
                    "experience_id": experience_id,
                    "case_id": case_id,
                    "request_timestamp": req_ts,
                    "response_status": resp.status_code,
                    "operation_id": operation_id,
                    "completion_status": "failed",
                    "retained_memory_references": [],
                    "latency_ms": int((time.perf_counter() - t0) * 1000),
                    "error": f"HTTP {resp.status_code}: {resp.text[:300]}",
                    "raw_response": data or resp.text[:300],
                }

            returned_op_id = data.get("operation_id") or (
                data.get("operation_ids", [None])[0]
                if isinstance(data.get("operation_ids"), list)
                else None
            )
            completion_status = "completed" if data.get("success") and not data.get("async") else "pending"
            poll_history: List[Dict[str, Any]] = []

            if data.get("async") and returned_op_id:
                deadline = time.perf_counter() + poll_timeout_s
                while time.perf_counter() < deadline:
                    op_res = await self.get_operation_status(bank_id, returned_op_id)
                    op_status = str(op_res.get("status") or "unknown")
                    poll_history.append(
                        {
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                            "status": op_status,
                        }
                    )
                    if op_status in {"completed", "failed", "cancelled", "not_found"}:
                        completion_status = op_status
                        break
                    await asyncio.sleep(1.5)

            refs = await self.list_memories_for_case(bank_id, case_id) if completion_status == "completed" else []
            latency_ms = int((time.perf_counter() - t0) * 1000)

            return {
                "success": completion_status == "completed",
                "bank_id": bank_id,
                "experience_id": experience_id,
                "case_id": case_id,
                "request_timestamp": req_ts,
                "response_status": resp.status_code,
                "operation_id": returned_op_id,
                "completion_status": completion_status,
                "retained_memory_references": refs,
                "poll_history": poll_history,
                "latency_ms": latency_ms,
                "error": None if completion_status == "completed" else f"Operation ended with status={completion_status}",
                "raw_response": data,
            }
        except Exception as exc:
            return {
                "success": False,
                "bank_id": bank_id,
                "experience_id": experience_id,
                "case_id": case_id,
                "request_timestamp": req_ts,
                "response_status": None,
                "operation_id": operation_id,
                "completion_status": "failed",
                "retained_memory_references": [],
                "latency_ms": int((time.perf_counter() - t0) * 1000),
                "error": str(exc),
                "raw_response": None,
            }

    async def verify_retrievable(
        self,
        bank_id: str,
        case_id: str,
        query: str,
    ) -> Dict[str, Any]:
        """Verify via live Hindsight Recall that `case_id` is actually retrievable."""
        t0 = time.perf_counter()
        if not self.is_cloud_configured:
            return {
                "retrievable": False,
                "bank_id": bank_id,
                "case_id": case_id,
                "latency_ms": 0,
                "matched_facts": [],
                "error": "HINDSIGHT_API_KEY not configured.",
            }
        url = f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}/v1/default/banks/{bank_id}/memories/recall"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    url,
                    json={"query": query, "budget": "mid"},
                    headers=self._headers(),
                )
            latency_ms = int((time.perf_counter() - t0) * 1000)
            data = resp.json() if resp.content else {}
            results = data.get("results") or []
            matched = [
                {
                    "id": r.get("id"),
                    "document_id": r.get("document_id"),
                    "type": r.get("type"),
                    "text": r.get("text"),
                    "metadata": r.get("metadata") or {},
                }
                for r in results
                if (r.get("metadata") or {}).get("case_id") == case_id
                or r.get("document_id") == case_id
                or case_id in (r.get("text") or "")
            ]
            return {
                "retrievable": len(matched) > 0,
                "bank_id": bank_id,
                "case_id": case_id,
                "status_code": resp.status_code,
                "latency_ms": latency_ms,
                "total_recalled": len(results),
                "matched_facts": matched,
                "error": None if resp.status_code < 300 else f"HTTP {resp.status_code}",
            }
        except Exception as exc:
            return {
                "retrievable": False,
                "bank_id": bank_id,
                "case_id": case_id,
                "latency_ms": int((time.perf_counter() - t0) * 1000),
                "matched_facts": [],
                "error": str(exc),
            }

    async def reflect_on_query(
        self,
        bank_id: str,
        query: str,
        context: Optional[str] = None,
        budget: str = "mid",
    ) -> Dict[str, Any]:
        """Run an actual Hindsight Reflect operation with grounded facts included."""
        req_ts = datetime.now(timezone.utc).isoformat()
        t0 = time.perf_counter()
        if not self.is_cloud_configured:
            return {
                "success": False,
                "bank_id": bank_id,
                "request_timestamp": req_ts,
                "latency_ms": 0,
                "text": "",
                "based_on": None,
                "error": "HINDSIGHT_API_KEY not configured.",
            }
        url = f"{self.settings.HINDSIGHT_API_URL.rstrip('/')}/v1/default/banks/{bank_id}/reflect"
        payload: Dict[str, Any] = {
            "query": query,
            "budget": budget,
            "include": {"facts": {}},
        }
        if context:
            payload["context"] = context
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(url, json=payload, headers=self._headers())
            latency_ms = int((time.perf_counter() - t0) * 1000)
            data = resp.json() if resp.content else {}
            return {
                "success": resp.status_code < 300,
                "bank_id": bank_id,
                "request_timestamp": req_ts,
                "status_code": resp.status_code,
                "latency_ms": latency_ms,
                "text": data.get("text", ""),
                "based_on": data.get("based_on"),
                "usage": data.get("usage"),
                "error": None if resp.status_code < 300 else f"HTTP {resp.status_code}: {resp.text[:250]}",
            }
        except Exception as exc:
            return {
                "success": False,
                "bank_id": bank_id,
                "request_timestamp": req_ts,
                "latency_ms": int((time.perf_counter() - t0) * 1000),
                "text": "",
                "based_on": None,
                "error": str(exc),
            }


