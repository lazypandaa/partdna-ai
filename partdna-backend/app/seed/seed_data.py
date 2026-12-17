import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal, init_db
from app.models.db_models import (
    Asset,
    Facility,
    InstallationOutcome,
    Part,
    SubstitutionCase,
)
from app.services.hindsight_service import HindsightService


def _resolve_dataset_dir() -> Path:
    """Locate dataset JSON files inside the container or monorepo."""
    candidates = [
        # Bundled inside backend/container: partdna-backend/app/seed/data
        Path(__file__).resolve().parent / "data",
        # Sibling in monorepo: /workspace/partdna_complete_database/database/json
        Path(__file__).resolve().parents[3] / "partdna_complete_database" / "database" / "json",
    ]
    for path in candidates:
        if path.exists():
            return path
    raise FileNotFoundError(
        f"Could not find dataset JSON directory in: {[str(p) for p in candidates]}"
    )


def _parse_iso_dt(value: str | None) -> datetime:
    if not value:
        return datetime.now(timezone.utc)
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


async def seed_database(
    db: AsyncSession,
    reset: bool = False,
    sync_hindsight: bool = True,
) -> Dict[str, int]:
    """
    Idempotently seed PostgreSQL (and Hindsight demo bank) directly from
    partdna_complete_database/database/json/.
    If reset=True, clears existing rows first before re-seeding.
    """
    if reset:
        await db.execute(delete(InstallationOutcome))
        await db.execute(delete(SubstitutionCase))
        await db.execute(delete(Asset))
        await db.execute(delete(Part))
        await db.execute(delete(Facility))
        await db.commit()
    else:
        existing_count = await db.scalar(select(func.count()).select_from(Facility))
        if existing_count and existing_count > 0:
            return {
                "facilities": existing_count,
                "assets": await db.scalar(select(func.count()).select_from(Asset)) or 0,
                "parts": await db.scalar(select(func.count()).select_from(Part)) or 0,
                "cases": await db.scalar(select(func.count()).select_from(SubstitutionCase)) or 0,
                "outcomes": await db.scalar(select(func.count()).select_from(InstallationOutcome)) or 0,
            }

    json_dir = _resolve_dataset_dir()

    facilities_raw = json.loads((json_dir / "facilities.json").read_text(encoding="utf-8"))
    assets_raw = json.loads((json_dir / "assets.json").read_text(encoding="utf-8"))
    parts_raw = json.loads((json_dir / "parts.json").read_text(encoding="utf-8"))
    cases_raw = json.loads((json_dir / "substitution_cases.json").read_text(encoding="utf-8"))
    outcomes_raw = json.loads((json_dir / "installation_outcomes.json").read_text(encoding="utf-8"))

    facilities = [
        Facility(
            id=f["facility_id"],
            name=f["name"],
            location=f"{f['city']}, {f['state']}, {f['country']}",
        )
        for f in facilities_raw
    ]
    db.add_all(facilities)

    assets = [
        Asset(
            id=a["asset_id"],
            name=a["name"],
            facility_id=a["facility_id"],
            obsolete_part_id=a["current_obsolete_part_uid"],
            duty_cycle=a["duty_class"],
            typical_temp_c=float(a["peak_ambient_temp_c"]),
            vibration_level=f"{a['vibration_mm_s']} mm/s",
            required_torque_nm=float(a["min_torque_nm"]),
            required_voltage=int(a["required_voltage_v"]),
            environment=f"{a['line_zone']} ({a['required_ip_rating']})",
        )
        for a in assets_raw
    ]
    db.add_all(assets)

    # Order parts so superseded parents are inserted cleanly before referencing revisions
    parts = [
        Part(
            part_uid=p["part_uid"],
            id=p["part_uid"].rsplit("-REV-", 1)[0] if "-REV-" in p["part_uid"] else p["part_uid"],
            revision=p["revision"],
            manufacturer=p["manufacturer"],
            voltage_rating=p.get("rated_voltage_v"),
            max_temp_c=p.get("max_ambient_temp_c"),
            torque_rating_nm=p.get("rated_torque_nm"),
            lead_time_days=p.get("lead_time_days") or 0,
            lifecycle_status=p["lifecycle_status"],
            is_candidate=bool(p.get("is_candidate", True)),
            supersedes_part_uid=p.get("supersedes_part_uid"),
            revision_notes=p.get("engineering_change_note"),
        )
        for p in parts_raw
    ]
    db.add_all(parts)
    await db.flush()

    decision_map = {
        "APPROVE": "APPROVED_FOR_REVIEW",
        "REJECT": "REJECTED",
        "REQUEST_INFO": "MORE_INFO",
    }

    cases = []
    for c in cases_raw:
        ctx = dict(c.get("operating_context") or {})
        # Normalize operating context keys for consistent downstream scoring
        normalized_ctx = {
            "duty_cycle": ctx.get("duty_class", "MEDIUM"),
            "ambient_temp_c": ctx.get("ambient_temp_c"),
            "vibration_level": f"{ctx.get('vibration_mm_s', 0)} mm/s",
            "required_torque_nm": ctx.get("min_torque_nm"),
            "required_voltage": ctx.get("required_voltage_v"),
            "environment": ctx.get("required_ip_rating", "IP54"),
            **ctx,
        }
        cases.append(
            SubstitutionCase(
                case_id=c["case_id"],
                facility_id=c["facility_id"],
                asset_id=c["asset_id"],
                obsolete_part_id=c["original_part_uid"],
                candidate_part_uid=c["candidate_part_uid"],
                operating_context_json=normalized_ctx,
                engineer_decision=decision_map.get(
                    c["engineer_decision"], c["engineer_decision"]
                ),
                engineer_name=c["engineer_name"],
                engineer_rationale=f"Source: {c.get('source_document', 'Work Order')}",
                created_at=_parse_iso_dt(c.get("recorded_at")),
            )
        )
    db.add_all(cases)
    await db.flush()

    outcomes = []
    for o in outcomes_raw:
        is_verified = o["verification_status"] == "ENGINEER_VERIFIED"
        outcomes.append(
            InstallationOutcome(
                id=o["outcome_id"],
                case_id=o["case_id"],
                observation_duration_days=int(o.get("observation_days") or 0),
                outcome_status=o["outcome_status"],
                verification_status=o["verification_status"],
                field_notes=o.get("notes") or "",
                recorded_date=_parse_iso_dt(o.get("recorded_at")),
                hindsight_memory_id=(
                    f"hs-seed-{o['case_id'].lower()}" if is_verified else None
                ),
                supersedes_case_id=o.get("supersedes_case_id"),
            )
        )
    db.add_all(outcomes)
    await db.commit()

    # Sync verified outcomes to Hindsight Cloud if configured
    if sync_hindsight:
        hindsight = HindsightService()
        if hindsight.is_cloud_configured:
            case_map = {c.case_id: c for c in cases}
            part_map = {p.part_uid: p for p in parts}
            fac_map = {f.id: f.name for f in facilities}
            for outcome in outcomes:
                if outcome.verification_status == "ENGINEER_VERIFIED":
                    case = case_map[outcome.case_id]
                    part = part_map[case.candidate_part_uid]
                    retained, mem_id, _ = await hindsight.retain_outcome(
                        case=case,
                        outcome=outcome,
                        part=part,
                        facility_name=fac_map[case.facility_id],
                    )
                    if retained and mem_id:
                        outcome.hindsight_memory_id = mem_id
            await db.commit()

    return {
        "facilities": len(facilities),
        "assets": len(assets),
        "parts": len(parts),
        "cases": len(cases),
        "outcomes": len(outcomes),
    }


async def _cli_main() -> None:
    await init_db()
    async with AsyncSessionLocal() as session:
        counts = await seed_database(session, reset=False, sync_hindsight=True)
        print("PartDNA seed complete:", counts)


if __name__ == "__main__":
    asyncio.run(_cli_main())
