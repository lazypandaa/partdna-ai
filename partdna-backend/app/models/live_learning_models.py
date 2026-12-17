from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

JSONType = JSON().with_variant(JSONB(), "postgresql")


class LiveExperiment(Base):
    """Isolated live experiential learning experiment record."""

    __tablename__ = "live_experiments"

    experiment_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="CREATED")
    baseline_seed_mode: Mapped[str] = mapped_column(
        String(32), nullable=False, default="matched_baseline"
    )
    active_bank_id: Mapped[str] = mapped_column(String(128), nullable=False)
    baseline_bank_id: Mapped[str] = mapped_column(String(128), nullable=False)
    control_bank_id: Mapped[str] = mapped_column(String(128), nullable=False)
    snapshot_bank_id: Mapped[str] = mapped_column(String(128), nullable=False)
    model_config_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    prompt_version: Mapped[str] = mapped_column(String(64), nullable=False, default="partdna-live-v1.0")
    manifest_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    assessments: Mapped[list["LiveExperimentAssessment"]] = relationship(
        "LiveExperimentAssessment",
        back_populates="experiment",
        cascade="all, delete-orphan",
    )
    experiences: Mapped[list["LiveExperimentExperience"]] = relationship(
        "LiveExperimentExperience",
        back_populates="experiment",
        cascade="all, delete-orphan",
    )
    events: Mapped[list["LiveExperimentEvent"]] = relationship(
        "LiveExperimentEvent",
        back_populates="experiment",
        cascade="all, delete-orphan",
    )


class LiveExperimentAssessment(Base):
    """Stored assessment snapshot for baseline, post-learning, ablation, transfer, and control runs."""

    __tablename__ = "live_experiment_assessments"

    assessment_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    experiment_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("live_experiments.experiment_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    session_id: Mapped[str] = mapped_column(String(64), nullable=False)
    stage: Mapped[str] = mapped_column(String(64), nullable=False)
    condition: Mapped[str] = mapped_column(String(200), nullable=False)
    memory_bank_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    memory_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    request_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    candidate_inventory_json: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    constraints_json: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    response_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    recalled_evidence_json: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    reflect_output_json: Mapped[Optional[dict]] = mapped_column(JSONType, nullable=True)
    ranking_json: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    recommendation_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    evaluation_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    experiment: Mapped["LiveExperiment"] = relationship(
        "LiveExperiment", back_populates="assessments"
    )


class LiveExperimentExperience(Base):
    """Newly acquired synthetic experience and its Hindsight retention tracking record."""

    __tablename__ = "live_experiment_experiences"

    experience_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    experiment_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("live_experiments.experiment_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    case_id: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    parent_case_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    scenario_type: Mapped[str] = mapped_column(String(64), nullable=False, default="primary_learning")
    facility_id: Mapped[str] = mapped_column(String(64), nullable=False)
    asset_id: Mapped[str] = mapped_column(String(64), nullable=False)
    obsolete_part_id: Mapped[str] = mapped_column(String(64), nullable=False)
    candidate_part_uid: Mapped[str] = mapped_column(String(100), nullable=False)
    operating_context_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    observation_duration_days: Mapped[int] = mapped_column(Integer, nullable=False, default=14)
    outcome_status: Mapped[str] = mapped_column(String(64), nullable=False)
    verification_status: Mapped[str] = mapped_column(String(64), nullable=False)
    failure_symptoms: Mapped[str] = mapped_column(Text, nullable=False, default="")
    suspected_cause: Mapped[str] = mapped_column(Text, nullable=False, default="")
    verified_cause: Mapped[str] = mapped_column(Text, nullable=False, default="")
    corrective_action: Mapped[str] = mapped_column(Text, nullable=False, default="")
    field_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    hindsight_bank_id: Mapped[str] = mapped_column(String(128), nullable=False)
    db_persisted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    hindsight_retained: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    retrievable_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    retain_request_timestamp: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    retain_status_code: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    retain_operation_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    client_operation_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    retain_completion_status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    retained_memory_references_json: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    retain_response_json: Mapped[Optional[dict]] = mapped_column(JSONType, nullable=True)
    retain_latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    retain_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    experiment: Mapped["LiveExperiment"] = relationship(
        "LiveExperiment", back_populates="experiences"
    )


class LiveExperimentEvent(Base):
    """Structured backend-generated agent operation trace event."""

    __tablename__ = "live_experiment_events"

    event_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    experiment_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("live_experiments.experiment_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assessment_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    experience_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="completed")
    timestamp: Mapped[str] = mapped_column(String(64), nullable=False)
    source_ref: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    details_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    duration_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    experiment: Mapped["LiveExperiment"] = relationship(
        "LiveExperiment", back_populates="events"
    )
