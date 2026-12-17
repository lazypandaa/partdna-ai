from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# Use native JSONB on PostgreSQL and standard JSON on SQLite for local dev
JSONType = JSON().with_variant(JSONB(), "postgresql")


class Facility(Base):
    __tablename__ = "facilities"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    location: Mapped[str] = mapped_column(String(200), nullable=False)

    assets: Mapped[list["Asset"]] = relationship(
        "Asset", back_populates="facility", cascade="all, delete-orphan"
    )
    cases: Mapped[list["SubstitutionCase"]] = relationship(
        "SubstitutionCase", back_populates="facility"
    )


class Asset(Base):
    __tablename__ = "assets"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    facility_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    obsolete_part_id: Mapped[str] = mapped_column(String(64), nullable=False)
    duty_cycle: Mapped[str] = mapped_column(String(120), nullable=False)
    typical_temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    vibration_level: Mapped[str] = mapped_column(String(64), nullable=False)
    required_torque_nm: Mapped[float] = mapped_column(Float, nullable=False)
    required_voltage: Mapped[int] = mapped_column(Integer, nullable=False)
    environment: Mapped[str] = mapped_column(String(200), nullable=False)

    facility: Mapped["Facility"] = relationship("Facility", back_populates="assets")
    cases: Mapped[list["SubstitutionCase"]] = relationship(
        "SubstitutionCase", back_populates="asset"
    )


class Part(Base):
    __tablename__ = "parts"

    part_uid: Mapped[str] = mapped_column(String(100), primary_key=True)
    id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    revision: Mapped[str] = mapped_column(String(32), nullable=False)
    manufacturer: Mapped[str] = mapped_column(String(150), nullable=False)
    voltage_rating: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    max_temp_c: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    torque_rating_nm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False, default=7)
    lifecycle_status: Mapped[str] = mapped_column(String(64), nullable=False, default="ACTIVE")
    is_candidate: Mapped[bool] = mapped_column(default=True, nullable=False)
    supersedes_part_uid: Mapped[Optional[str]] = mapped_column(
        String(100), ForeignKey("parts.part_uid", ondelete="SET NULL"), nullable=True
    )
    revision_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    cases: Mapped[list["SubstitutionCase"]] = relationship(
        "SubstitutionCase", back_populates="candidate_part"
    )


class SubstitutionCase(Base):
    __tablename__ = "substitution_cases"

    case_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    facility_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("facilities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    asset_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("assets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    obsolete_part_id: Mapped[str] = mapped_column(String(64), nullable=False)
    candidate_part_uid: Mapped[str] = mapped_column(
        String(100), ForeignKey("parts.part_uid", ondelete="CASCADE"), nullable=False, index=True
    )
    operating_context_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    engineer_decision: Mapped[str] = mapped_column(String(64), nullable=False)
    engineer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    engineer_rationale: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    facility: Mapped["Facility"] = relationship("Facility", back_populates="cases")
    asset: Mapped["Asset"] = relationship("Asset", back_populates="cases")
    candidate_part: Mapped["Part"] = relationship("Part", back_populates="cases")
    outcomes: Mapped[list["InstallationOutcome"]] = relationship(
        "InstallationOutcome", back_populates="substitution_case", cascade="all, delete-orphan"
    )


class InstallationOutcome(Base):
    __tablename__ = "installation_outcomes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    case_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("substitution_cases.case_id", ondelete="CASCADE"), nullable=False, index=True
    )
    observation_duration_days: Mapped[int] = mapped_column(Integer, nullable=False)
    outcome_status: Mapped[str] = mapped_column(String(64), nullable=False)
    verification_status: Mapped[str] = mapped_column(String(64), nullable=False)
    field_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    recorded_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    hindsight_memory_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    supersedes_case_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    substitution_case: Mapped["SubstitutionCase"] = relationship(
        "SubstitutionCase", back_populates="outcomes"
    )

