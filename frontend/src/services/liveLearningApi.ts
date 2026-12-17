import { API_BASE } from "./partdnaApi";

export type BaselineSeedMode = "empty" | "matched_baseline";

export type AssessmentStage =
  | "baseline"
  | "post_learning"
  | "ablation_a_before_retain"
  | "ablation_b_memory_off"
  | "ablation_c_memory_on"
  | "ablation_d_isolated_control"
  | "cross_site"
  | "context_specific_harsh"
  | "context_specific_mild"
  | "temporal_revision"
  | "corrected_knowledge"
  | "persistence_after_restart"
  | "negative_control";

export interface BackendOperatingContext {
  duty_cycle: string;
  ambient_temp_c: number | null;
  vibration_level: string;
  required_torque_nm: number | null;
  required_voltage: number | null;
  environment: string;
}

export interface ExperimentEvent {
  event_id: string;
  experiment_id: string;
  assessment_id?: string | null;
  experience_id?: string | null;
  event_type: string;
  status: string;
  timestamp: string;
  source_ref?: string | null;
  summary: string;
  details: Record<string, unknown>;
  duration_ms: number;
}

export interface ExperienceRetentionRecord {
  experience_id: string;
  experiment_id: string;
  case_id: string;
  parent_case_id?: string | null;
  scenario_type: string;
  facility_id: string;
  asset_id: string;
  obsolete_part_id: string;
  candidate_part_uid: string;
  operating_context: Record<string, unknown>;
  observation_duration_days: number;
  outcome_status: string;
  verification_status: string;
  failure_symptoms: string;
  suspected_cause: string;
  verified_cause: string;
  corrective_action: string;
  field_notes: string;
  is_synthetic_demo: boolean;
  hindsight_bank_id: string;
  db_persisted: boolean;
  hindsight_retained: boolean;
  retrievable_verified: boolean;
  retain_request_timestamp?: string | null;
  retain_status_code?: number | null;
  retain_operation_id?: string | null;
  retain_completion_status: string;
  retained_memory_references: Array<Record<string, unknown>>;
  retain_latency_ms: number;
  retry_count: number;
  retain_error?: string | null;
  created_at: string;
}

export interface ExperimentAssessmentRecord {
  assessment_id: string;
  experiment_id: string;
  session_id: string;
  stage: AssessmentStage | string;
  condition: string;
  memory_bank_id?: string | null;
  memory_enabled: boolean;
  request: Record<string, unknown>;
  candidate_inventory: Array<Record<string, unknown>>;
  mandatory_constraints: string[];
  model_config_info: Record<string, unknown>;
  prompt_version: string;
  response: {
    memory_enabled: boolean;
    memory_source: string;
    response_source: string;
    llm_model?: string | null;
    overall_status: string;
    reflection_summary: string;
    clarification_required: boolean;
    candidates: Array<{
      part_uid: string;
      gate_status: string;
      risk_level: string;
      memory_summary: string;
      temporal_note?: string | null;
      recalled_memories: Array<{
        case_id: string;
        facility_id: string;
        facility_name: string;
        outcome_status: string;
        observation_duration_days: number;
        summary: string;
      }>;
    }>;
  };
  recalled_evidence: Array<Record<string, unknown>>;
  reflect_output?: Record<string, unknown> | null;
  candidate_ranking: Array<{
    rank: number;
    part_uid: string;
    gate_status: string;
    risk_level: string;
    lead_time_days: number | null;
    recalled_case_ids: string[];
    validation_requirements: string[];
  }>;
  recommendation: {
    recommended_part_uid: string | null;
    recommended_risk_level: string;
    action: string;
    validation_requirements: string[];
  };
  evaluation: {
    model_config?: Record<string, unknown>;
    prompt_version?: string;
    stage_analysis?: {
      source_facility?: string | null;
      target_facility?: string | null;
      relevant_historical_observation?: string | null;
      remaining_uncertainty?: string | null;
      original_observation?: string | null;
      suspected_root_cause?: string | null;
      verified_correction?: string | null;
      updated_organizational_lesson?: string | null;
      [key: string]: unknown;
    };
    target_part_uid?: string | null;
    target_candidate?: Record<string, unknown> | null;
  };
  latency_ms: number;
  created_at: string;
}

export interface ExperimentSummary {
  experiment_id: string;
  title: string;
  description: string;
  status: string;
  baseline_seed_mode: BaselineSeedMode;
  active_bank_id: string;
  baseline_bank_id: string;
  control_bank_id: string;
  snapshot_bank_id: string;
  model_config_info: Record<string, unknown>;
  prompt_version: string;
  manifest: Record<string, unknown>;
  created_at: string;
  experiences: ExperienceRetentionRecord[];
  assessments: ExperimentAssessmentRecord[];
  events: ExperimentEvent[];
}

export interface AblationConditionResult {
  condition_code: "A" | "B" | "C" | "D";
  condition_label: string;
  memory_enabled: boolean;
  memory_bank_id?: string | null;
  assessment: ExperimentAssessmentRecord;
  new_experience_recalled: boolean;
  target_candidate_rank?: number | null;
  target_candidate_risk?: string | null;
  top_recommended_part_uid?: string | null;
  recalled_case_ids: string[];
}

export interface AblationSuiteResponse {
  experiment_id: string;
  target_part_uid: string;
  new_case_ids: string[];
  conditions: AblationConditionResult[];
  differences_summary: Record<string, unknown>;
}

export interface FairBaselineResponse {
  experiment_id: string;
  trials: number;
  scoring_rubric: Record<string, string>;
  metrics: Record<string, number | null>;
  architecture_comparison: Array<Record<string, string>>;
  scenario_results: Array<Record<string, unknown>>;
  honest_rag_findings: string[];
}

async function labFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      detail = errBody?.detail || errBody?.message || detail;
    } catch {
      const txt = await res.text().catch(() => "");
      if (txt) detail = txt;
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export const liveLearningApi = {
  listExperiments(): Promise<ExperimentSummary[]> {
    return labFetch<ExperimentSummary[]>("/api/v1/experiments");
  },

  createExperiment(payload: {
    title: string;
    description?: string;
    baseline_seed_mode: BaselineSeedMode;
    planned_candidate_part_uid?: string;
  }): Promise<ExperimentSummary> {
    return labFetch<ExperimentSummary>("/api/v1/experiments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getExperiment(experimentId: string): Promise<ExperimentSummary> {
    return labFetch<ExperimentSummary>(`/api/v1/experiments/${encodeURIComponent(experimentId)}`);
  },

  runAssessment(
    experimentId: string,
    payload: {
      stage: AssessmentStage;
      facility_id: string;
      asset_id: string;
      obsolete_part_id: string;
      operating_context: BackendOperatingContext;
      memory_enabled: boolean;
      bank_role: "active" | "baseline" | "control" | "snapshot";
      target_part_uid?: string;
      include_reflect?: boolean;
      notes?: string;
    },
  ): Promise<ExperimentAssessmentRecord> {
    return labFetch<ExperimentAssessmentRecord>(
      `/api/v1/experiments/${encodeURIComponent(experimentId)}/assessments`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  submitExperience(
    experimentId: string,
    payload: {
      scenario_type: string;
      facility_id: string;
      asset_id: string;
      obsolete_part_id: string;
      candidate_part_uid: string;
      operating_context: BackendOperatingContext;
      observation_duration_days: number;
      outcome_status: string;
      verification_status: string;
      failure_symptoms: string;
      suspected_cause: string;
      verified_cause: string;
      corrective_action: string;
      field_notes: string;
      supersedes_case_id?: string | null;
      async_retain?: boolean;
      simulate_retain_failure?: boolean;
    },
  ): Promise<ExperienceRetentionRecord> {
    return labFetch<ExperienceRetentionRecord>(
      `/api/v1/experiments/${encodeURIComponent(experimentId)}/experiences`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  retryRetention(
    experimentId: string,
    experienceId: string,
    asyncRetain = false,
  ): Promise<ExperienceRetentionRecord> {
    return labFetch<ExperienceRetentionRecord>(
      `/api/v1/experiments/${encodeURIComponent(experimentId)}/experiences/${encodeURIComponent(experienceId)}/retry?async_retain=${asyncRetain}`,
      { method: "POST" },
    );
  },

  runAblation(
    experimentId: string,
    payload: {
      facility_id: string;
      asset_id: string;
      obsolete_part_id: string;
      operating_context: BackendOperatingContext;
      target_part_uid: string;
    },
  ): Promise<AblationSuiteResponse> {
    return labFetch<AblationSuiteResponse>(
      `/api/v1/experiments/${encodeURIComponent(experimentId)}/ablation`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  runEvaluation(
    experimentId: string,
    payload: { trials: number; include_negative_controls: boolean },
  ): Promise<FairBaselineResponse> {
    return labFetch<FairBaselineResponse>(
      `/api/v1/experiments/${encodeURIComponent(experimentId)}/evaluate`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  getBankStats(experimentId: string): Promise<Record<string, unknown>> {
    return labFetch<Record<string, unknown>>(
      `/api/v1/experiments/${encodeURIComponent(experimentId)}/bank-stats`,
    );
  },

  getEvidencePackage(experimentId: string): Promise<Record<string, unknown>> {
    return labFetch<Record<string, unknown>>(
      `/api/v1/experiments/${encodeURIComponent(experimentId)}/evidence-package`,
    );
  },

  cleanupBanks(experimentId: string): Promise<Record<string, unknown>> {
    return labFetch<Record<string, unknown>>(
      `/api/v1/experiments/${encodeURIComponent(experimentId)}/banks`,
      { method: "DELETE" },
    );
  },
};
