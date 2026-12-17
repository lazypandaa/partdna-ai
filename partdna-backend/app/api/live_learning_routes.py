from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.live_learning_schemas import (
    AblationRunRequest,
    AblationSuiteResponse,
    ExperimentAssessmentRecord,
    ExperimentAssessmentRequest,
    ExperimentCreateRequest,
    ExperimentSummaryResponse,
    ExperienceRetentionRecord,
    ExperienceSubmissionRequest,
    FairBaselineRequest,
    FairBaselineResponse,
)
from app.services.hindsight_service import HindsightService
from app.services.live_learning_service import LiveLearningService

router = APIRouter(prefix="/api/v1/experiments", tags=["Live Learning Lab"])


@router.get("", response_model=List[ExperimentSummaryResponse])
async def list_experiments(
    db: AsyncSession = Depends(get_db),
) -> List[ExperimentSummaryResponse]:
    """List all live experiential learning experiments."""
    service = LiveLearningService()
    return await service.list_experiments(db)


@router.post("", response_model=ExperimentSummaryResponse, status_code=status.HTTP_201_CREATED)
async def create_experiment(
    request: ExperimentCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> ExperimentSummaryResponse:
    """Initialize an isolated live learning experiment with dedicated Hindsight banks."""
    service = LiveLearningService()
    return await service.create_experiment(db, request)


@router.get("/{experiment_id}", response_model=ExperimentSummaryResponse)
async def get_experiment(
    experiment_id: str,
    db: AsyncSession = Depends(get_db),
) -> ExperimentSummaryResponse:
    """Fetch complete experiment state, assessments, experiences, and operation trace."""
    service = LiveLearningService()
    try:
        return await service.get_experiment(db, experiment_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{experiment_id}/assessments", response_model=ExperimentAssessmentRecord)
async def run_experiment_assessment(
    experiment_id: str,
    request: ExperimentAssessmentRequest,
    db: AsyncSession = Depends(get_db),
) -> ExperimentAssessmentRecord:
    """Run an independent assessment session (baseline, post-learning, cross-site, context, revision, correction, persistence, negative control)."""
    service = LiveLearningService()
    try:
        return await service.run_assessment(db, experiment_id, request)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{experiment_id}/experiences", response_model=ExperienceRetentionRecord)
async def submit_experiment_experience(
    experiment_id: str,
    request: ExperienceSubmissionRequest,
    db: AsyncSession = Depends(get_db),
) -> ExperienceRetentionRecord:
    """Submit a genuinely new synthetic replacement experience and retain it in the experiment's active Hindsight bank."""
    service = LiveLearningService()
    try:
        return await service.submit_experience(db, experiment_id, request)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{experiment_id}/experiences/{experience_id}/retry", response_model=ExperienceRetentionRecord)
async def retry_experience_retention(
    experiment_id: str,
    experience_id: str,
    async_retain: bool = False,
    db: AsyncSession = Depends(get_db),
) -> ExperienceRetentionRecord:
    """Safely retry a failed Hindsight Retain operation without creating duplicate database or memory records."""
    service = LiveLearningService()
    try:
        return await service.retry_experience_retention(
            db, experiment_id, experience_id, async_retain=async_retain
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{experiment_id}/ablation", response_model=AblationSuiteResponse)
async def run_ablation_suite(
    experiment_id: str,
    request: AblationRunRequest,
    db: AsyncSession = Depends(get_db),
) -> AblationSuiteResponse:
    """Execute the 4 controlled ablation conditions (A: before retain, B: memory OFF, C: memory ON, D: isolated control bank)."""
    service = LiveLearningService()
    try:
        return await service.run_ablation_suite(db, experiment_id, request)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{experiment_id}/evaluate", response_model=FairBaselineResponse)
async def run_fair_baseline_evaluation(
    experiment_id: str,
    request: FairBaselineRequest,
    db: AsyncSession = Depends(get_db),
) -> FairBaselineResponse:
    """Compare Stateless LLM vs Conventional RAG vs Hindsight-enabled PartDNA and compute measurable learning metrics."""
    service = LiveLearningService()
    try:
        return await service.run_fair_baseline_eval(db, experiment_id, request)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/{experiment_id}/bank-stats")
async def get_experiment_bank_stats(
    experiment_id: str,
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Fetch live Hindsight stats for all isolated banks in this experiment."""
    service = LiveLearningService()
    try:
        exp = await service.get_experiment(db, experiment_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    hs = HindsightService()
    return {
        "experiment_id": experiment_id,
        "active": await hs.get_bank_stats(exp.active_bank_id),
        "baseline": await hs.get_bank_stats(exp.baseline_bank_id),
        "control": await hs.get_bank_stats(exp.control_bank_id),
        "snapshot": await hs.get_bank_stats(exp.snapshot_bank_id),
    }


@router.get("/{experiment_id}/evidence-package")
async def export_evidence_package(
    experiment_id: str,
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Export sanitized, reproducible JSON evidence package for this experiment."""
    service = LiveLearningService()
    try:
        return await service.build_evidence_package(db, experiment_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.delete("/{experiment_id}/banks")
async def cleanup_experiment_banks(
    experiment_id: str,
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Delete ONLY isolated partdna-exp-* Hindsight banks for this experiment."""
    service = LiveLearningService()
    try:
        return await service.cleanup_experiment_banks(db, experiment_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
