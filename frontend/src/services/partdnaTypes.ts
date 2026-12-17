// Shared domain types for PartDNA AI. These mirror the shapes the FastAPI + Hindsight
// backend is expected to return, so screens do not change when the mock is replaced.

export type FacilityId = "alpha" | "beta";

export interface Facility {
  id: FacilityId;
  name: string;
  city: string;
  label: string;
}

export type DutyCycle = "Continuous 24/7" | "Heavy Intermittent" | "Light Duty";
export type Vibration = "Low" | "Medium" | "High" | "Unknown";
export type Voltage = "415V 3-Phase" | "240V Single-Phase";
export type Environment = "High Dust / Dry" | "Humid / Washdown" | "Clean Indoor";

export const DUTY_CYCLES: DutyCycle[] = ["Continuous 24/7", "Heavy Intermittent", "Light Duty"];
export const VIBRATION_LEVELS: Vibration[] = ["Low", "Medium", "High", "Unknown"];
export const VOLTAGES: Voltage[] = ["415V 3-Phase", "240V Single-Phase"];
export const ENVIRONMENTS: Environment[] = ["High Dust / Dry", "Humid / Washdown", "Clean Indoor"];

export interface OperatingContext {
  dutyCycle: DutyCycle;
  ambientTempC: number;
  vibration: Vibration;
  requiredTorqueNm: number;
  voltage: Voltage;
  environment: Environment;
}

export interface ObsoleteComponent {
  id: string;
  name: string;
  status: string;
  candidatePartKeys: string[];
}

export interface Asset extends OperatingContext {
  id: string;
  name: string;
  facilityId: FacilityId;
  obsoletePartId: string;
}

export interface Part {
  /** `${id}|${revision}` — revisions are tracked as separate parts on purpose. */
  key: string;
  id: string;
  revision: string;
  manufacturer: string;
  voltage: Voltage;
  maxTempC: number | null;
  torqueNm: number;
  leadTimeWeeks: number | null;
  lifecycle: string;
  revisionNote?: string;
}

export type Outcome = "success" | "failure_overheat" | "failure_wear" | "inconclusive";

export const OUTCOME_LABELS: Record<Outcome, string> = {
  success: "Verified Success",
  failure_overheat: "Failure — Overheating",
  failure_wear: "Failure — Vibration/Wear",
  inconclusive: "Inconclusive",
};

export interface RecallLogEntry {
  date: string;
  query: string;
}

export interface MemoryRecord {
  caseId: string;
  date: string;
  facilityId: FacilityId;
  assetId: string;
  partKey: string;
  context: OperatingContext;
  outcome: Outcome;
  /** Only engineer-verified records become established facts. Others stay quarantined. */
  verified: boolean;
  observationDays: number;
  headline: string;
  notes: string;
  engineer: string;
  supersedes?: string;
  recalledBy: RecallLogEntry[];
}

export interface PendingFollowUp {
  caseId: string;
  partKey: string;
  assetId: string;
  facilityId: FacilityId;
  context: OperatingContext;
  engineer: string;
  rationale: string;
  approvedOn: string;
}

export interface AnalysisRequest extends OperatingContext {
  facilityId: FacilityId;
  obsoletePartId: string;
  assetId: string;
  notes: string;
}

export interface SpecCheck {
  label: string;
  required: string;
  rated: string;
  pass: boolean;
  violation?: string;
}

export interface SpecGateResult {
  pass: boolean;
  checks: SpecCheck[];
  violations: string[];
}

export type EvidenceTone =
  "failure" | "success" | "revision" | "quarantined" | "info" | "none" | "off";

export interface EvidenceItem {
  tone: EvidenceTone;
  /** Plain text; Case IDs inside it are rendered as clickable provenance pills. */
  text: string;
  caseIds: string[];
  /** True when the recalled case comes from a different facility than the request. */
  crossSite: boolean;
  /** Set on revision notes: the earlier revision whose failure is not inherited. */
  revisionFrom?: string;
}

export type Verdict =
  "blocked" | "proven" | "review" | "unknown" | "conflicting" | "demoted" | "datasheet";

export interface CandidateResult {
  part: Part;
  rank: number;
  gate: SpecGateResult;
  verdict: Verdict;
  verdictLabel: string;
  evidence: EvidenceItem[];
}

export type AnalysisStatus = "evidence" | "conflicting" | "uncertain" | "memory_off";

export const STATUS_LABELS: Record<AnalysisStatus, string> = {
  evidence: "Evidence-Backed",
  conflicting: "Conflicting Evidence",
  uncertain: "High Uncertainty — Limited Memory",
  memory_off: "Memory Disabled — Datasheet Match Only",
};

export interface InvestigationStep {
  toolName: string;
  title: string;
  summary: string;
  status: "completed" | "skipped" | "clarification_needed";
  findingsCount: number;
  durationMs: number;
}

export interface ReconsiderationAlert {
  triggerCaseId: string;
  candidatePartUid: string;
  outcomeStatus: string;
  recordedDate: string;
  affectedCount: number;
  affectedCaseIds: string[];
  message: string;
}

export interface AnalysisResult {
  request: AnalysisRequest;
  memoryEnabled: boolean;
  status: AnalysisStatus;
  summary: string;
  candidates: CandidateResult[];
  recalledCaseIds: string[];
  clarificationRequired?: boolean;
  clarificationQuestion?: string | null;
  missingCriticalFields?: string[];
  investigationSteps?: InvestigationStep[];
}

export interface ComparisonKpis {
  hardConstraintViolations: string;
  hardConstraintNote: string;
  evidenceTraceability: string;
  evidenceNote: string;
  repeatFailurePrevented: string;
  repeatFailureNote: string;
  temporalRevisionHandled: string;
  temporalRevisionNote: string;
}

export interface ComparisonResult {
  off: AnalysisResult;
  on: AnalysisResult;
  risk: { missedFailure: boolean; text: string };
  value: { text: string };
  kpis: ComparisonKpis;
}

export interface RetainInput {
  caseId: string;
  partKey: string;
  assetId: string;
  context: OperatingContext;
  outcome: Outcome;
  verified: boolean;
  observationDays: number;
  date: string;
  notes: string;
  engineer: string;
}

export interface ApproveInput {
  request: AnalysisRequest;
  partKey: string;
  engineer: string;
  rationale: string;
  approvedOn: string;
}

export interface Bootstrap {
  facilities: Facility[];
  obsoleteComponents: ObsoleteComponent[];
  assets: Asset[];
  parts: Part[];
  memories: MemoryRecord[];
  pending: PendingFollowUp[];
}

export type DemoMemoryState = "empty" | "after_rev_a_failure" | "full";
