// PartDNA AI service layer — connected 1-to-1 to the FastAPI + Hindsight + PostgreSQL backend.
import {
  ASSETS,
  FACILITIES,
  OBSOLETE_COMPONENTS,
  PARTS,
  SEED_MEMORIES,
  SEED_PENDING,
} from "./partdnaSeed";
import type {
  AnalysisRequest,
  AnalysisResult,
  AnalysisStatus,
  ApproveInput,
  Asset,
  Bootstrap,
  CandidateResult,
  ComparisonResult,
  DemoMemoryState,
  DutyCycle,
  Environment,
  EvidenceItem,
  Facility,
  FacilityId,
  MemoryRecord,
  ObsoleteComponent,
  OperatingContext,
  Outcome,
  Part,
  PendingFollowUp,
  ReconsiderationAlert,
  RetainInput,
  SpecCheck,
  Verdict,
  Vibration,
  Voltage,
} from "./partdnaTypes";

export const API_BASE =
  import.meta.env["VITE_API_BASE_URL"] || "http://127.0.0.1:8000";

export interface BackendHealth {
  connected: boolean;
  status: string;
  memorySource: "hindsight_cloud" | "local_fallback" | "unknown";
  databaseStatus: string;
  detail?: string;
}

/** What the app shows on first paint, before `getBootstrap` resolves. */
export const INITIAL_BOOTSTRAP: Bootstrap = {
  facilities: FACILITIES,
  obsoleteComponents: OBSOLETE_COMPONENTS,
  assets: ASSETS,
  parts: PARTS,
  memories: SEED_MEMORIES,
  pending: SEED_PENDING,
};

// --- ID & Enum Mappers (Frontend UI <-> FastAPI Backend) ---

function toBackendFacilityId(id: string): string {
  if (id === "alpha") return "FAC-ALPHA";
  if (id === "beta") return "FAC-BETA";
  return id;
}

function toFrontendFacilityId(id: string): FacilityId {
  if (id === "FAC-ALPHA" || id === "alpha") return "alpha";
  if (id === "FAC-BETA" || id === "beta") return "beta";
  return "alpha";
}

function toBackendPartUid(partKey: string): string {
  // e.g. "DRV-520|Rev A" -> "DRV-520-REV-A"
  if (!partKey.includes("|")) return partKey;
  const [id = "", rev = ""] = partKey.split("|");
  const normalizedRev = rev.trim().toUpperCase().replace(/\s+/g, "-");
  return `${id.trim()}-${normalizedRev}`;
}

function toFrontendPartKey(partId: string, revision: string): string {
  // e.g. ("DRV-520", "REV-A") -> "DRV-520|Rev A"
  const revClean = revision.replace(/^REV-/i, "Rev ");
  return `${partId}|${revClean}`;
}

function toFrontendVoltage(v: number | null | undefined): Voltage {
  if (v === 240) return "240V Single-Phase";
  return "415V 3-Phase";
}

function toBackendVoltage(v: Voltage | string): number {
  if (typeof v === "string" && v.includes("240")) return 240;
  return 415;
}

function toFrontendDuty(duty: string | undefined): DutyCycle {
  const d = (duty || "").toLowerCase();
  if (d.includes("light")) return "Light Duty";
  if (d.includes("intermittent") || d.includes("medium")) return "Heavy Intermittent";
  return "Continuous 24/7";
}

function toFrontendVibration(vib: string | undefined): Vibration {
  const v = (vib || "").toLowerCase();
  if (v.includes("unknown") || v.includes("unspecified")) return "Unknown";
  if (v.includes("low")) return "Low";
  if (v.includes("high")) return "High";
  const num = parseFloat(v);
  if (!Number.isNaN(num)) {
    if (num >= 3.5) return "High";
    if (num <= 1.8) return "Low";
  }
  return "Medium";
}

function toFrontendEnvironment(env: string | undefined): Environment {
  const e = (env || "").toLowerCase();
  if (e.includes("wash") || e.includes("humid") || e.includes("ip65")) return "Humid / Washdown";
  if (e.includes("clean") || e.includes("ip54")) return "Clean Indoor";
  return "High Dust / Dry";
}

function toFrontendOutcome(status: string): Outcome {
  const s = status.toUpperCase();
  if (s === "SUCCESS" || s === "VERIFIED_SUCCESS") return "success";
  if (s === "FAILURE_OVERHEATING" || s === "FAILURE" || s === "PARTIAL_FAILURE") {
    return "failure_overheat";
  }
  if (s === "FAILURE_VIBRATION") return "failure_wear";
  return "inconclusive";
}

function toBackendOutcome(outcome: Outcome): string {
  switch (outcome) {
    case "success":
      return "VERIFIED_SUCCESS";
    case "failure_overheat":
      return "FAILURE_OVERHEATING";
    case "failure_wear":
      return "FAILURE_VIBRATION";
    case "inconclusive":
      return "INCONCLUSIVE";
  }
}

function toBackendContext(ctx: OperatingContext) {
  return {
    duty_cycle: ctx.dutyCycle,
    ambient_temp_c: ctx.ambientTempC,
    vibration_level: ctx.vibration,
    required_torque_nm: ctx.requiredTorqueNm,
    required_voltage: toBackendVoltage(ctx.voltage),
    environment: ctx.environment,
  };
}

function toFrontendContext(raw: Record<string, any>): OperatingContext {
  return {
    dutyCycle: toFrontendDuty(raw?.["duty_cycle"] ?? raw?.["duty_class"]),
    ambientTempC: Number(raw?.["ambient_temp_c"] ?? 40),
    vibration: toFrontendVibration(
      raw?.["vibration_level"] ??
        (raw?.["vibration_mm_s"] != null ? `${raw["vibration_mm_s"]} mm/s` : undefined),
    ),
    requiredTorqueNm: Number(raw?.["required_torque_nm"] ?? raw?.["min_torque_nm"] ?? 180),
    voltage: toFrontendVoltage(raw?.["required_voltage"] ?? raw?.["required_voltage_v"]),
    environment: toFrontendEnvironment(raw?.["environment"] ?? raw?.["required_ip_rating"]),
  };
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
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
      const text = await res.text().catch(() => "");
      if (text) detail = text;
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

function mapAnalyzeResponse(
  raw: any,
  request: AnalysisRequest,
  partsCatalog: Part[],
): AnalysisResult {
  const partMap = new Map(partsCatalog.map((p) => [p.key, p]));

  const candidates: CandidateResult[] = (raw.candidates || []).map(
    (c: any, idx: number) => {
      const partKey = toFrontendPartKey(c.part_id, c.revision);
      const specs = c.specs || {};
      const part: Part = partMap.get(partKey) ?? {
        key: partKey,
        id: c.part_id,
        revision: c.revision.replace(/^REV-/i, "Rev "),
        manufacturer: c.manufacturer,
        voltage: toFrontendVoltage(specs.voltage_rating),
        maxTempC: specs.max_temp_c != null ? Number(specs.max_temp_c) : null,
        torqueNm: Number(specs.torque_rating_nm ?? 0),
        leadTimeWeeks:
          specs.lead_time_days != null
            ? Math.max(1, Math.round(specs.lead_time_days / 7))
            : null,
        lifecycle: specs.lifecycle_status || "ACTIVE",
        revisionNote: specs.revision_notes || undefined,
      };

      const gatePass = c.gate_status === "PASS";
      const checks: SpecCheck[] = [
        {
          label: "Voltage",
          required: request.voltage,
          rated: specs.voltage_rating != null ? `${specs.voltage_rating}V` : "Unknown",
          pass:
            specs.voltage_rating != null &&
            specs.voltage_rating === toBackendVoltage(request.voltage),
        },
        {
          label: "Torque",
          required: `${request.requiredTorqueNm} Nm`,
          rated: specs.torque_rating_nm != null ? `${specs.torque_rating_nm} Nm` : "Unknown",
          pass:
            specs.torque_rating_nm != null &&
            specs.torque_rating_nm >= request.requiredTorqueNm,
        },
        {
          label: "Ambient Temp",
          required: `${request.ambientTempC}°C`,
          rated: specs.max_temp_c != null ? `${specs.max_temp_c}°C` : "Unknown",
          pass: specs.max_temp_c != null && specs.max_temp_c >= request.ambientTempC,
        },
      ];

      const evidence: EvidenceItem[] = [];
      for (const m of c.recalled_memories || []) {
        const isFail =
          m.outcome_status.startsWith("FAILURE") ||
          m.outcome_status === "PARTIAL_FAILURE";
        evidence.push({
          tone: isFail ? "failure" : "success",
          text: `${m.case_id} (${m.facility_name}, ${m.observation_duration_days}d): ${m.summary}`,
          caseIds: [m.case_id],
          crossSite:
            toFrontendFacilityId(m.facility_id) !== request.facilityId,
        });
      }
      if (c.temporal_note) {
        evidence.push({
          tone: "revision",
          text: c.temporal_note,
          caseIds: [],
          crossSite: false,
        });
      }
      if (evidence.length === 0) {
        evidence.push({
          tone: raw.memory_enabled ? "none" : "off",
          text: c.memory_summary,
          caseIds: [],
          crossSite: false,
        });
      }

      let verdict: Verdict = "datasheet";
      let verdictLabel = "Datasheet Fit";
      if (c.gate_status === "HARD_BLOCK") {
        verdict = "blocked";
        verdictLabel = "Hard-Blocked";
      } else if (c.gate_status === "ABSTAIN_MISSING_DATA") {
        verdict = "unknown";
        verdictLabel = "Missing Data — Abstain";
      } else if (!raw.memory_enabled) {
        verdict = "datasheet";
        verdictLabel = "Datasheet Only";
      } else if (c.risk_level === "HIGH") {
        verdict = "demoted";
        verdictLabel = "Demoted — Repeat Failure Risk";
      } else if (c.risk_level === "LOW") {
        verdict = "proven";
        verdictLabel = "Proven Reliable";
      } else if (c.risk_level === "MODERATE") {
        verdict = "conflicting";
        verdictLabel = "Conflicting Evidence";
      } else {
        verdict = "review";
        verdictLabel = "Limited History — Review";
      }

      return {
        part,
        rank: idx + 1,
        gate: {
          pass: gatePass,
          checks,
          violations: c.hard_block_reason ? [c.hard_block_reason] : [],
        },
        verdict,
        verdictLabel,
        evidence,
      };
    },
  );

  // Sort passing candidates before hard-blocked ones
  candidates.sort((a, b) => Number(b.gate.pass) - Number(a.gate.pass));
  candidates.forEach((c, i) => {
    c.rank = i + 1;
  });

  let status: AnalysisStatus = "uncertain";
  if (!raw.memory_enabled) status = "memory_off";
  else if (raw.overall_status === "EVIDENCE_BACKED") status = "evidence";
  else if (raw.overall_status === "CONFLICTING_EVIDENCE") status = "conflicting";

  const recalledCaseIds = Array.from(
    new Set(
      (raw.candidates || []).flatMap((c: any) =>
        (c.recalled_memories || []).map((m: any) => String(m.case_id)),
      ),
    ),
  ) as string[];

  return {
    request,
    memoryEnabled: Boolean(raw.memory_enabled),
    status,
    summary: raw.reflection_summary,
    candidates,
    recalledCaseIds,
    clarificationRequired: Boolean(raw.clarification_required),
    clarificationQuestion: raw.clarification_question ?? null,
    missingCriticalFields: Array.isArray(raw.missing_critical_fields)
      ? raw.missing_critical_fields
      : [],
    investigationSteps: Array.isArray(raw.investigation_steps)
      ? raw.investigation_steps.map((s: any) => ({
          toolName: String(s.tool_name || ""),
          title: String(s.title || ""),
          summary: String(s.summary || ""),
          status: s.status || "completed",
          findingsCount: Number(s.findings_count ?? 0),
          durationMs: Number(s.duration_ms ?? 0),
        }))
      : [],
  };
}

function mapTimelineItem(item: any): MemoryRecord {
  return {
    caseId: item.case_id,
    date: String(item.recorded_date).slice(0, 10),
    facilityId: toFrontendFacilityId(item.facility_id),
    assetId: item.asset_id,
    partKey: toFrontendPartKey(item.part_id, item.revision),
    context: toFrontendContext(item.operating_context || {}),
    outcome: toFrontendOutcome(item.outcome_status),
    verified: item.verification_status === "ENGINEER_VERIFIED",
    observationDays: Number(item.observation_duration_days ?? 0),
    headline: `${item.outcome_status} (${item.observation_duration_days} days)`,
    notes: item.field_notes || "",
    engineer:
      item.verification_status === "ENGINEER_VERIFIED"
        ? "Verified Engineer"
        : `Unverified (${item.verification_status})`,
    ...(item.supersedes_case_id ? { supersedes: item.supersedes_case_id } : {}),
    recalledBy: [],
  };
}

function mapPendingItem(p: any): PendingFollowUp {
  const partUid = String(p.candidate_part_uid || "");
  const [partId, rev] = partUid.includes("-REV-")
    ? partUid.split("-REV-")
    : [partUid, "A"];
  return {
    caseId: p.case_id,
    partKey: `${partId}|Rev ${rev}`,
    assetId: p.asset_id,
    facilityId: toFrontendFacilityId(p.facility_id),
    context: toFrontendContext(p.operating_context || {}),
    engineer: p.engineer_name,
    rationale: p.engineer_rationale,
    approvedOn: String(p.created_at).slice(0, 10),
  };
}

export const partdnaApi = {
  async getHealth(): Promise<BackendHealth> {
    try {
      const data = await apiFetch<any>("/api/v1/health");
      return {
        connected: data.status === "ok" || data.status === "degraded",
        status: data.status,
        memorySource: data.hindsight?.memory_source || "local_fallback",
        databaseStatus: data.database?.status || "unknown",
      };
    } catch (err) {
      return {
        connected: false,
        status: "offline",
        memorySource: "unknown",
        databaseStatus: "offline",
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  },

  /** Facilities, assets, parts, memories and pending follow-ups from FastAPI. */
  async getBootstrap(): Promise<Bootstrap> {
    const [registry, timeline, pendingRaw] = await Promise.all([
      apiFetch<any>("/api/v1/registry"),
      apiFetch<any>("/api/v1/memories/timeline"),
      apiFetch<any[]>("/api/v1/outcomes/pending"),
    ]);

    const facilities: Facility[] = (registry.facilities || []).map((f: any) => ({
      id: toFrontendFacilityId(f.id),
      name: f.name,
      city: (String(f.location || "").split(",")[0] ?? "").trim() || f.location,
      label: f.name,
    }));

    const parts: Part[] = (registry.parts || [])
      .filter((p: any) => p.is_candidate !== false)
      .map((p: any) => ({
        key: toFrontendPartKey(p.id, p.revision),
        id: p.id,
        revision: p.revision.replace(/^REV-/i, "Rev "),
        manufacturer: p.manufacturer,
        voltage: toFrontendVoltage(p.voltage_rating),
        maxTempC: p.max_temp_c != null ? Number(p.max_temp_c) : null,
        torqueNm: Number(p.torque_rating_nm ?? 0),
        leadTimeWeeks:
          p.lead_time_days != null
            ? Math.max(1, Math.round(p.lead_time_days / 7))
            : null,
        lifecycle: p.lifecycle_status,
        revisionNote: p.revision_notes || undefined,
      }));

    const candidateKeys = parts.map((p) => p.key);
    const obsoleteParts = (registry.parts || []).filter(
      (p: any) => p.is_candidate === false,
    );
    const obsoleteComponents: ObsoleteComponent[] =
      obsoleteParts.length > 0
        ? obsoleteParts.map((p: any) => ({
            id: p.part_uid,
            name: `${p.part_uid} — ${p.manufacturer}`,
            status: p.lifecycle_status,
            candidatePartKeys: candidateKeys,
          }))
        : OBSOLETE_COMPONENTS;

    const assets: Asset[] = (registry.assets || []).map((a: any) => ({
      id: a.id,
      name: a.name,
      facilityId: toFrontendFacilityId(a.facility_id),
      obsoletePartId: a.obsolete_part_id,
      dutyCycle: toFrontendDuty(a.duty_cycle),
      ambientTempC: Number(a.typical_temp_c ?? 40),
      vibration: toFrontendVibration(a.vibration_level),
      requiredTorqueNm: Number(a.required_torque_nm ?? 180),
      voltage: toFrontendVoltage(a.required_voltage),
      environment: toFrontendEnvironment(a.environment),
    }));

    return {
      facilities: facilities.length ? facilities : FACILITIES,
      obsoleteComponents,
      assets: assets.length ? assets : ASSETS,
      parts: parts.length ? parts : PARTS,
      memories: (timeline.items || []).map(mapTimelineItem),
      pending: (pendingRaw || []).map(mapPendingItem),
    };
  },

  async listMemories(): Promise<MemoryRecord[]> {
    const timeline = await apiFetch<any>("/api/v1/memories/timeline");
    return (timeline.items || []).map(mapTimelineItem);
  },

  async listPendingFollowUps(): Promise<PendingFollowUp[]> {
    const pendingRaw = await apiFetch<any[]>("/api/v1/outcomes/pending");
    return (pendingRaw || []).map(mapPendingItem);
  },

  async listReconsiderations(): Promise<ReconsiderationAlert[]> {
    const raw = await apiFetch<any[]>("/api/v1/reconsiderations");
    return (raw || []).map((r) => ({
      triggerCaseId: String(r.trigger_case_id || ""),
      candidatePartUid: String(r.candidate_part_uid || ""),
      outcomeStatus: String(r.outcome_status || ""),
      recordedDate: String(r.recorded_date || ""),
      affectedCount: Number(r.affected_count ?? 0),
      affectedCaseIds: Array.isArray(r.affected_case_ids) ? r.affected_case_ids : [],
      message: String(r.message || ""),
    }));
  },

  async analyzeCase(
    request: AnalysisRequest,
    options: { memoryEnabled: boolean; logRecall: boolean; today?: string },
  ): Promise<AnalysisResult> {
    const raw = await apiFetch<any>("/api/v1/analyze", {
      method: "POST",
      body: JSON.stringify({
        facility_id: toBackendFacilityId(request.facilityId),
        asset_id: request.assetId,
        obsolete_part_id: request.obsoletePartId,
        operating_context: toBackendContext(request),
        memory_enabled: options.memoryEnabled,
      }),
    });
    return mapAnalyzeResponse(raw, request, PARTS);
  },

  async runComparison(request: AnalysisRequest): Promise<ComparisonResult> {
    const raw = await apiFetch<any>("/api/v1/compare", {
      method: "POST",
      body: JSON.stringify({
        facility_id: toBackendFacilityId(request.facilityId),
        asset_id: request.assetId,
        obsolete_part_id: request.obsoletePartId,
        operating_context: toBackendContext(request),
      }),
    });

    const off = mapAnalyzeResponse(raw.memory_off, request, PARTS);
    const on = mapAnalyzeResponse(raw.memory_on, request, PARTS);
    const k = raw.kpis || {};

    return {
      off,
      on,
      risk: {
        missedFailure: Boolean(k.repeat_failure_prevented),
        text: k.summary_delta || "Memory ON surfaces cross-plant verified failures.",
      },
      value: {
        text: "Experiential memory prevents repeat failures while preserving deterministic safety gates.",
      },
      kpis: {
        hardConstraintViolations: String(k.hard_constraint_violations ?? 0),
        hardConstraintNote: "Deterministic gate enforced in both modes",
        evidenceTraceability: `${k.evidence_traceability_pct ?? 100}%`,
        evidenceNote: "Every historical claim cites a verified case_id",
        repeatFailurePrevented: k.repeat_failure_prevented ? "Yes" : "No",
        repeatFailureNote: "Flagged from cross-plant Hindsight recall",
        temporalRevisionHandled: k.temporal_revision_handled ? "Yes" : "No",
        temporalRevisionNote: "Upgraded revisions distinguished from legacy failures",
      },
    };
  },

  async approveCandidate(input: ApproveInput): Promise<PendingFollowUp> {
    const res = await apiFetch<any>("/api/v1/cases/decision", {
      method: "POST",
      body: JSON.stringify({
        facility_id: toBackendFacilityId(input.request.facilityId),
        asset_id: input.request.assetId,
        obsolete_part_id: input.request.obsoletePartId,
        candidate_part_uid: toBackendPartUid(input.partKey),
        operating_context: toBackendContext(input.request),
        engineer_decision: "APPROVED_FOR_REVIEW",
        engineer_name: input.engineer,
        engineer_rationale: input.rationale,
      }),
    });

    return {
      caseId: res.case_id,
      partKey: input.partKey,
      assetId: input.request.assetId,
      facilityId: input.request.facilityId,
      context: {
        dutyCycle: input.request.dutyCycle,
        ambientTempC: input.request.ambientTempC,
        vibration: input.request.vibration,
        requiredTorqueNm: input.request.requiredTorqueNm,
        voltage: input.request.voltage,
        environment: input.request.environment,
      },
      engineer: input.engineer,
      rationale: input.rationale,
      approvedOn: String(res.created_at).slice(0, 10),
    };
  },

  async previewNextCaseId(year: string): Promise<string> {
    const randomHex = Math.floor(100 + Math.random() * 900);
    return `CASE-${year}-${randomHex}`;
  },

  async retainOutcome(input: RetainInput): Promise<MemoryRecord> {
    // Ensure case exists if user submitted an ad-hoc caseId
    const pendingList = await this.listPendingFollowUps();
    const existsInPending = pendingList.some((p) => p.caseId === input.caseId);

    if (!existsInPending) {
      await apiFetch<any>("/api/v1/cases/decision", {
        method: "POST",
        body: JSON.stringify({
          case_id: input.caseId,
          facility_id: input.assetId.includes("PA") ? "FAC-ALPHA" : "FAC-BETA",
          asset_id: input.assetId,
          obsolete_part_id: "OEM-HLM-500",
          candidate_part_uid: toBackendPartUid(input.partKey),
          operating_context: toBackendContext(input.context),
          engineer_decision: "APPROVED_FOR_REVIEW",
          engineer_name: input.engineer,
          engineer_rationale: "Logged from Outcome Feedback screen",
        }),
      }).catch(() => undefined);
    }

    await apiFetch<any>("/api/v1/outcomes", {
      method: "POST",
      body: JSON.stringify({
        case_id: input.caseId,
        observation_duration_days: input.observationDays,
        outcome_status: toBackendOutcome(input.outcome),
        verification_status: input.verified
          ? "ENGINEER_VERIFIED"
          : "UNVERIFIED_FIELD_REPORT",
        field_notes: input.notes,
      }),
    });

    const memories = await this.listMemories();
    const saved = memories.find((m) => m.caseId === input.caseId);
    if (saved) return saved;

    return {
      caseId: input.caseId,
      date: input.date || new Date().toISOString().slice(0, 10),
      facilityId: input.assetId.includes("PA") ? "alpha" : "beta",
      assetId: input.assetId,
      partKey: input.partKey,
      context: input.context,
      outcome: input.outcome,
      verified: input.verified,
      observationDays: input.observationDays,
      headline: `${input.outcome} (${input.observationDays} days)`,
      notes: input.notes,
      engineer: input.verified ? input.engineer : `Unverified — ${input.engineer}`,
      recalledBy: [],
    };
  },

  async setDemoMemoryState(_state: DemoMemoryState): Promise<MemoryRecord[]> {
    return this.listMemories();
  },

  async resetDemoData(): Promise<Pick<Bootstrap, "memories" | "pending">> {
    await apiFetch<any>("/api/v1/demo/reset", { method: "POST" });
    const [memories, pending] = await Promise.all([
      this.listMemories(),
      this.listPendingFollowUps(),
    ]);
    return { memories, pending };
  },
};

export type PartdnaApi = typeof partdnaApi;
