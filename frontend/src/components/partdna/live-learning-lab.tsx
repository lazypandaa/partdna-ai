import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Database,
  Download,
  FlaskConical,
  GitBranch,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Panel, StatusBadge } from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  liveLearningApi,
  type AblationSuiteResponse,
  type BackendOperatingContext,
  type BaselineSeedMode,
  type ExperimentAssessmentRecord,
  type ExperimentSummary,
  type FairBaselineResponse,
} from "@/services/liveLearningApi";

const DEFAULT_TARGET_PART = "DRV-410-REV-C";

const DEFAULT_HARSH_CONTEXT: BackendOperatingContext = {
  duty_cycle: "Continuous 24/7",
  ambient_temp_c: 45,
  vibration_level: "High",
  required_torque_nm: 400,
  required_voltage: 415,
  environment: "High Dust / Dry",
};

const DEFAULT_MILD_CONTEXT: BackendOperatingContext = {
  duty_cycle: "Heavy Intermittent",
  ambient_temp_c: 27,
  vibration_level: "Low",
  required_torque_nm: 380,
  required_voltage: 415,
  environment: "Clean Indoor",
};

function downloadFile(filename: string, content: string, mime = "application/json") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function targetRowOf(
  asm: ExperimentAssessmentRecord | undefined,
  partUid: string,
): { rank: number | string; risk: string; cases: string[] } {
  if (!asm) return { rank: "—", risk: "—", cases: [] };
  const row = asm.candidate_ranking.find((r) => r.part_uid === partUid);
  if (!row) return { rank: "—", risk: "—", cases: [] };
  return {
    rank: `#${row.rank}`,
    risk: row.risk_level,
    cases: row.recalled_case_ids,
  };
}

export function LiveLearningLab() {
  const [experiments, setExperiments] = useState<ExperimentSummary[]>([]);
  const [activeExp, setActiveExp] = useState<ExperimentSummary | null>(null);
  const [ablation, setAblation] = useState<AblationSuiteResponse | null>(null);
  const [fairEval, setFairEval] = useState<FairBaselineResponse | null>(null);
  const [bankStats, setBankStats] = useState<Record<string, unknown> | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Setup state
  const [title, setTitle] = useState("Live Experiential Learning Verification");
  const [seedMode, setSeedMode] = useState<BaselineSeedMode>("matched_baseline");
  const [targetPartUid, setTargetPartUid] = useState(DEFAULT_TARGET_PART);

  // Experience submission state
  const [expFacilityId, setExpFacilityId] = useState("FAC-BETA");
  const [expAssetId, setExpAssetId] = useState("AST-PB-03");
  const [expTempC, setExpTempC] = useState(45);
  const [expDuty, setExpDuty] = useState("Continuous 24/7");
  const [expEnv, setExpEnv] = useState("High Dust / Dry");
  const [expVibration, setExpVibration] = useState("High");
  const [expDays, setExpDays] = useState(18);
  const [expOutcome, setExpOutcome] = useState("FAILURE_OVERHEATING");
  const [expVerification, setExpVerification] = useState("ENGINEER_VERIFIED");
  const [expSymptoms, setExpSymptoms] = useState(
    "Thermal trip at 158C winding temp; dust accumulation on cooling fins.",
  );
  const [expSuspectedCause, setExpSuspectedCause] = useState(
    "Suspected insufficient thermal margin under continuous 45C dusty load.",
  );
  const [expVerifiedCause, setExpVerifiedCause] = useState(
    "Verified fine limestone dust clogged TEFC fan intake shroud.",
  );
  const [expCorrectiveAction, setExpCorrectiveAction] = useState(
    "Install pre-filter mesh shroud and verify thermal stability before approval.",
  );
  const [expNotes, setExpNotes] = useState(
    "Synthetic demonstration observation: DRV-410-REV-C tripped on stator over-temperature after 18 days continuous 45C high-dust operation.",
  );
  const [asyncRetain, setAsyncRetain] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);

  const loadExperiments = async (selectId?: string) => {
    try {
      const list = await liveLearningApi.listExperiments();
      setExperiments(list);
      if (selectId) {
        const found = list.find((e) => e.experiment_id === selectId);
        if (found) setActiveExp(found);
      } else if (list.length > 0 && !activeExp) {
        setActiveExp(list.find((e) => e.status !== "CLEANED_UP") ?? list[0] ?? null);
      }
    } catch {
      // Backend might be offline during isolated frontend tests
    }
  };

  useEffect(() => {
    void loadExperiments();
  }, []);

  const refreshActive = async (expId: string) => {
    const updated = await liveLearningApi.getExperiment(expId);
    setActiveExp(updated);
    setExperiments((prev) =>
      prev.some((e) => e.experiment_id === expId)
        ? prev.map((e) => (e.experiment_id === expId ? updated : e))
        : [updated, ...prev],
    );
  };

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyAction(label);
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `${label} failed.`);
    } finally {
      setBusyAction(null);
    }
  };

  const baselineAsm = useMemo(
    () => activeExp?.assessments.find((a) => a.stage === "baseline"),
    [activeExp],
  );
  const postAsm = useMemo(
    () =>
      [...(activeExp?.assessments ?? [])]
        .reverse()
        .find((a) => a.stage === "post_learning" || a.stage === "ablation_c_memory_on"),
    [activeExp],
  );
  const crossSiteAsm = useMemo(
    () => [...(activeExp?.assessments ?? [])].reverse().find((a) => a.stage === "cross_site"),
    [activeExp],
  );
  const harshAsm = useMemo(
    () =>
      [...(activeExp?.assessments ?? [])]
        .reverse()
        .find((a) => a.stage === "context_specific_harsh"),
    [activeExp],
  );
  const mildAsm = useMemo(
    () =>
      [...(activeExp?.assessments ?? [])]
        .reverse()
        .find((a) => a.stage === "context_specific_mild"),
    [activeExp],
  );
  const correctionAsm = useMemo(
    () =>
      [...(activeExp?.assessments ?? [])]
        .reverse()
        .find((a) => a.stage === "corrected_knowledge"),
    [activeExp],
  );
  const persistenceAsm = useMemo(
    () =>
      [...(activeExp?.assessments ?? [])]
        .reverse()
        .find((a) => a.stage === "persistence_after_restart"),
    [activeExp],
  );

  const primaryExp = activeExp?.experiences[0];
  const baseTarget = targetRowOf(baselineAsm, targetPartUid);
  const postTarget = targetRowOf(postAsm, targetPartUid);

  const handleCreateExperiment = () =>
    runAction("Creating isolated experiment", async () => {
      const created = await liveLearningApi.createExperiment({
        title,
        baseline_seed_mode: seedMode,
        planned_candidate_part_uid: targetPartUid,
      });
      setActiveExp(created);
      setExperiments((prev) => [created, ...prev]);
      setAblation(null);
      setFairEval(null);
      setBankStats(null);
      toast.success(`Created isolated experiment ${created.experiment_id}`);
    });

  const handleRunBaseline = () =>
    activeExp &&
    runAction("Running baseline assessment", async () => {
      await liveLearningApi.runAssessment(activeExp.experiment_id, {
        stage: "baseline",
        facility_id: "FAC-BETA",
        asset_id: "AST-PB-03",
        obsolete_part_id: "OEM-KVR-400",
        operating_context: DEFAULT_HARSH_CONTEXT,
        memory_enabled: true,
        bank_role: "baseline",
        target_part_uid: targetPartUid,
        include_reflect: false,
      });
      await refreshActive(activeExp.experiment_id);
      toast.success("Baseline assessment captured and stored unmodified.");
    });

  const handleSubmitExperience = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExp) return;
    void runAction("Submitting & retaining experience", async () => {
      const rec = await liveLearningApi.submitExperience(activeExp.experiment_id, {
        scenario_type: "primary_learning",
        facility_id: expFacilityId,
        asset_id: expAssetId,
        obsolete_part_id: "OEM-KVR-400",
        candidate_part_uid: targetPartUid,
        operating_context: {
          duty_cycle: expDuty,
          ambient_temp_c: expTempC,
          vibration_level: expVibration,
          required_torque_nm: 400,
          required_voltage: 415,
          environment: expEnv,
        },
        observation_duration_days: expDays,
        outcome_status: expOutcome,
        verification_status: expVerification,
        failure_symptoms: expSymptoms,
        suspected_cause: expSuspectedCause,
        verified_cause: expVerifiedCause,
        corrective_action: expCorrectiveAction,
        field_notes: expNotes,
        async_retain: asyncRetain,
        simulate_retain_failure: simulateFailure,
      });
      await refreshActive(activeExp.experiment_id);
      if (rec.hindsight_retained) {
        toast.success(`Retained ${rec.case_id} in Hindsight (${rec.hindsight_bank_id})`);
      } else if (rec.retain_completion_status === "quarantined") {
        toast.warning(`Saved ${rec.case_id} as quarantined (excluded from Hindsight).`);
      } else {
        toast.error(`Saved ${rec.case_id} to DB, but Hindsight Retain failed. Retry safely below.`);
      }
    });
  };

  const handleRetry = (experienceId: string) =>
    activeExp &&
    runAction("Retrying Hindsight retain", async () => {
      const rec = await liveLearningApi.retryRetention(
        activeExp.experiment_id,
        experienceId,
        asyncRetain,
      );
      await refreshActive(activeExp.experiment_id);
      if (rec.hindsight_retained) {
        toast.success(`Safe retry succeeded for ${rec.case_id} (no duplicate created).`);
      }
    });

  const handlePostLearning = () =>
    activeExp &&
    runAction("Running independent post-learning assessment", async () => {
      await liveLearningApi.runAssessment(activeExp.experiment_id, {
        stage: "post_learning",
        facility_id: "FAC-BETA",
        asset_id: "AST-PB-03",
        obsolete_part_id: "OEM-KVR-400",
        operating_context: DEFAULT_HARSH_CONTEXT,
        memory_enabled: true,
        bank_role: "active",
        target_part_uid: targetPartUid,
        include_reflect: true,
      });
      await refreshActive(activeExp.experiment_id);
      toast.success("Independent post-learning assessment completed via Hindsight Recall & Reflect.");
    });

  const handleAblation = () =>
    activeExp &&
    runAction("Running 4-condition ablation suite", async () => {
      const res = await liveLearningApi.runAblation(activeExp.experiment_id, {
        facility_id: "FAC-BETA",
        asset_id: "AST-PB-03",
        obsolete_part_id: "OEM-KVR-400",
        operating_context: DEFAULT_HARSH_CONTEXT,
        target_part_uid: targetPartUid,
      });
      setAblation(res);
      await refreshActive(activeExp.experiment_id);
      toast.success("Completed 4-condition ablation (A, B, C, D).");
    });

  const handleCrossSite = () =>
    activeExp &&
    runAction("Running cross-site transfer test", async () => {
      await liveLearningApi.runAssessment(activeExp.experiment_id, {
        stage: "cross_site",
        facility_id: "FAC-ALPHA",
        asset_id: "AST-PA-04",
        obsolete_part_id: "OEM-KVR-400",
        operating_context: {
          ...DEFAULT_HARSH_CONTEXT,
          ambient_temp_c: 43,
          required_torque_nm: 380,
        },
        memory_enabled: true,
        bank_role: "active",
        target_part_uid: targetPartUid,
        include_reflect: true,
      });
      await refreshActive(activeExp.experiment_id);
      toast.success("Cross-site transfer assessment completed on FAC-ALPHA / AST-PA-04.");
    });

  const handleContextSpecific = () =>
    activeExp &&
    runAction("Running context-specific learning test", async () => {
      await liveLearningApi.submitExperience(activeExp.experiment_id, {
        scenario_type: "context_specific",
        facility_id: "FAC-ALPHA",
        asset_id: "AST-PA-04",
        obsolete_part_id: "OEM-KVR-400",
        candidate_part_uid: targetPartUid,
        operating_context: DEFAULT_MILD_CONTEXT,
        observation_duration_days: 120,
        outcome_status: "VERIFIED_SUCCESS",
        verification_status: "ENGINEER_VERIFIED",
        failure_symptoms: "None",
        suspected_cause: "N/A",
        verified_cause: "Clean indoor intermittent operation remained within thermal margin.",
        corrective_action: "None required; standard quarterly check.",
        field_notes:
          "Synthetic demonstration observation: DRV-410-REV-C operated 120 days reliably at 27C Clean Indoor Heavy Intermittent duty.",
      });
      await liveLearningApi.runAssessment(activeExp.experiment_id, {
        stage: "context_specific_harsh",
        facility_id: "FAC-BETA",
        asset_id: "AST-PB-03",
        obsolete_part_id: "OEM-KVR-400",
        operating_context: DEFAULT_HARSH_CONTEXT,
        memory_enabled: true,
        bank_role: "active",
        target_part_uid: targetPartUid,
        include_reflect: true,
      });
      await liveLearningApi.runAssessment(activeExp.experiment_id, {
        stage: "context_specific_mild",
        facility_id: "FAC-ALPHA",
        asset_id: "AST-PA-04",
        obsolete_part_id: "OEM-KVR-400",
        operating_context: DEFAULT_MILD_CONTEXT,
        memory_enabled: true,
        bank_role: "active",
        target_part_uid: targetPartUid,
        include_reflect: true,
      });
      await refreshActive(activeExp.experiment_id);
      toast.success("Context-specific harsh vs mild assessments completed.");
    });

  const handleCorrectedKnowledge = () =>
    activeExp &&
    runAction("Running corrected knowledge workflow", async () => {
      const parentCaseId = activeExp.experiences[0]?.case_id ?? null;
      await liveLearningApi.submitExperience(activeExp.experiment_id, {
        scenario_type: "corrected_knowledge",
        facility_id: "FAC-BETA",
        asset_id: "AST-PB-03",
        obsolete_part_id: "OEM-KVR-400",
        candidate_part_uid: targetPartUid,
        operating_context: DEFAULT_HARSH_CONTEXT,
        observation_duration_days: 18,
        outcome_status: "FAILURE_OVERHEATING",
        verification_status: "ENGINEER_VERIFIED",
        failure_symptoms: "Thermal trip previously attributed to motor winding margin.",
        suspected_cause: "Component thermal ceiling inadequacy.",
        verified_cause:
          "Root cause correction: teardown proved blocked external shroud intake & loose fan key caused overheating, not motor rating defect.",
        corrective_action:
          "Enforce shroud clearance & fan key torque inspection; original thermal trip remains documented.",
        field_notes:
          "Synthetic demonstration observation: Engineering investigation supersedes initial suspected cause while preserving original trip record.",
        supersedes_case_id: parentCaseId,
      });
      await liveLearningApi.runAssessment(activeExp.experiment_id, {
        stage: "corrected_knowledge",
        facility_id: "FAC-BETA",
        asset_id: "AST-PB-03",
        obsolete_part_id: "OEM-KVR-400",
        operating_context: DEFAULT_HARSH_CONTEXT,
        memory_enabled: true,
        bank_role: "active",
        target_part_uid: targetPartUid,
        include_reflect: true,
      });
      await refreshActive(activeExp.experiment_id);
      toast.success("Corrected engineering knowledge retained and verified.");
    });

  const handlePersistenceCheck = () =>
    activeExp &&
    runAction("Verifying Hindsight persistence", async () => {
      await liveLearningApi.runAssessment(activeExp.experiment_id, {
        stage: "persistence_after_restart",
        facility_id: "FAC-BETA",
        asset_id: "AST-PB-03",
        obsolete_part_id: "OEM-KVR-400",
        operating_context: DEFAULT_HARSH_CONTEXT,
        memory_enabled: true,
        bank_role: "active",
        target_part_uid: targetPartUid,
        include_reflect: true,
      });
      const stats = await liveLearningApi.getBankStats(activeExp.experiment_id);
      setBankStats(stats);
      await refreshActive(activeExp.experiment_id);
      toast.success("Fresh-session persistence verified against Hindsight Cloud bank.");
    });

  const handleFairEvaluate = () =>
    activeExp &&
    runAction("Evaluating Stateless vs RAG vs Hindsight", async () => {
      const res = await liveLearningApi.runEvaluation(activeExp.experiment_id, {
        trials: 2,
        include_negative_controls: true,
      });
      setFairEval(res);
      toast.success("Fair baseline evaluation completed.");
    });

  const handleDownloadEvidence = () =>
    activeExp &&
    runAction("Exporting sanitized evidence package", async () => {
      const pkg = await liveLearningApi.getEvidencePackage(activeExp.experiment_id);
      downloadFile(
        `${activeExp.experiment_id}_evidence_package.json`,
        JSON.stringify(pkg, null, 2),
      );
      toast.success("Downloaded sanitized JSON evidence package.");
    });

  const handleDownloadMetricsCsv = () => {
    if (!fairEval) return;
    const rows = [
      "metric,value",
      ...Object.entries(fairEval.metrics).map(([k, v]) => `${k},${v ?? ""}`),
    ];
    downloadFile(
      `${fairEval.experiment_id}_evaluation_metrics.csv`,
      rows.join("\n"),
      "text/csv",
    );
  };

  const handleCleanupBanks = () =>
    activeExp &&
    runAction("Cleaning up isolated experiment banks", async () => {
      await liveLearningApi.cleanupBanks(activeExp.experiment_id);
      await refreshActive(activeExp.experiment_id);
      toast.success("Isolated partdna-exp-* banks deleted. Production PartDNA bank untouched.");
    });

  return (
    <div className="space-y-5">
      {/* Header & Experiment Selector */}
      <Panel className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="size-5 text-[#0f766e]" />
              <h2 className="text-lg font-bold">Live Learning Lab (Isolated Hindsight Evaluation)</h2>
              {activeExp && <StatusBadge tone="info">{activeExp.status}</StatusBadge>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              End-to-end scientific verification using isolated <code className="font-mono">partdna-exp-*</code>{" "}
              Hindsight banks. Existing production memory (<code className="font-mono">PartDNA</code>) is never
              modified or deleted.
            </p>
          </div>
          {experiments.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                aria-label="Select experiment"
                value={activeExp?.experiment_id ?? ""}
                onChange={(e) => {
                  const found = experiments.find((x) => x.experiment_id === e.target.value);
                  if (found) setActiveExp(found);
                }}
                className="h-9 rounded-md border border-input bg-card px-2.5 font-mono text-xs"
              >
                {experiments.map((e) => (
                  <option key={e.experiment_id} value={e.experiment_id}>
                    {e.experiment_id} ({e.baseline_seed_mode})
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="outline"
                onClick={() => activeExp && void refreshActive(activeExp.experiment_id)}
                disabled={Boolean(busyAction) || !activeExp}
              >
                <RefreshCw className="size-3.5" />
              </Button>
            </div>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <label className="grid gap-1 text-xs font-semibold">
            Experiment Title
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="grid gap-1 text-xs font-semibold">
            Baseline Seed Mode
            <select
              value={seedMode}
              onChange={(e) => setSeedMode(e.target.value as BaselineSeedMode)}
              className="h-9 rounded-md border border-input bg-card px-2.5 text-sm"
            >
              <option value="matched_baseline">Matched Baseline Snapshot (6 verified cases)</option>
              <option value="empty">Empty Bank (Cold Start)</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold">
            Target Candidate Part
            <Input
              value={targetPartUid}
              onChange={(e) => setTargetPartUid(e.target.value)}
              className="font-mono"
            />
          </label>
          <div className="flex items-end gap-2">
            <Button onClick={handleCreateExperiment} disabled={Boolean(busyAction)} className="flex-1">
              {busyAction === "Creating isolated experiment" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Play />
              )}
              New Experiment
            </Button>
            {activeExp && activeExp.status !== "CLEANED_UP" && (
              <Button
                variant="outline"
                size="icon"
                title="Clean up isolated partdna-exp-* banks"
                onClick={handleCleanupBanks}
                disabled={Boolean(busyAction)}
              >
                <Trash2 className="size-4 text-destructive" />
              </Button>
            )}
          </div>
        </div>

        {activeExp && (
          <div className="grid gap-2 rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <span className="text-muted-foreground">Active Bank:</span>{" "}
              <span className="font-semibold text-[#0f766e]">{activeExp.active_bank_id}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Baseline Bank:</span>{" "}
              <span>{activeExp.baseline_bank_id}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Control Bank:</span>{" "}
              <span>{activeExp.control_bank_id}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Snapshot Bank:</span>{" "}
              <span>{activeExp.snapshot_bank_id}</span>
            </div>
          </div>
        )}
        {activeExp && activeExp.status === "CLEANED_UP" && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            This experiment&apos;s temporary Hindsight banks have been cleaned up (`CLEANED_UP`).
            Select another active experiment or click <strong>New Experiment</strong> to run live
            assessments and ablations.
          </div>
        )}
      </Panel>

      {activeExp && (
        <>
          {/* 7 Verification Questions Summary */}
          <Panel className="p-5">
            <h3 className="mb-3 text-sm font-bold tracking-wide uppercase">
              Live Verification Summary
            </h3>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="font-semibold text-muted-foreground">1. What did it know before?</p>
                <p className="mt-1 font-mono text-sm font-bold">
                  {baselineAsm
                    ? `${targetPartUid}: ${baseTarget.rank} (${baseTarget.risk})`
                    : "Run Baseline Assessment"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {baselineAsm
                    ? `${baselineAsm.recalled_evidence.length} baseline records; new case absent`
                    : "Waiting for baseline snapshot."}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="font-semibold text-muted-foreground">2–3. New Experience &amp; Retain?</p>
                <p className="mt-1 font-mono text-sm font-bold">
                  {primaryExp
                    ? `${primaryExp.case_id} · ${primaryExp.retain_completion_status}`
                    : "Not submitted yet"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {primaryExp
                    ? `DB=${String(primaryExp.db_persisted)} | Hindsight=${String(primaryExp.hindsight_retained)} | Retrievable=${String(primaryExp.retrievable_verified)}`
                    : "Submit synthetic experience below."}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="font-semibold text-muted-foreground">4–5. Retrieved &amp; Influence?</p>
                <p className="mt-1 font-mono text-sm font-bold">
                  {postAsm
                    ? `${targetPartUid}: ${postTarget.rank} (${postTarget.risk})`
                    : "Run Reassessment"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {postAsm
                    ? `Recalled: ${postTarget.cases.join(", ") || "none"} | Top: ${postAsm.recommendation.recommended_part_uid}`
                    : "Run post-learning assessment."}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3 text-xs">
                <p className="font-semibold text-muted-foreground">6–7. Persists &amp; Transfers?</p>
                <p className="mt-1 font-mono text-sm font-bold">
                  Persist={persistenceAsm ? "Verified" : "Pending"} · Transfer=
                  {crossSiteAsm ? "Verified" : "Pending"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {crossSiteAsm?.evaluation?.stage_analysis?.source_facility
                    ? `${crossSiteAsm.evaluation.stage_analysis.source_facility} -> ${crossSiteAsm.evaluation.stage_analysis.target_facility}`
                    : "Run cross-site & persistence checks."}
                </p>
              </div>
            </div>
          </Panel>

          {/* Workflow Controls: Baseline -> New Experience -> Reassessment -> Ablation */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Left: New Experience Acquisition & Retain Status */}
            <Panel className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold">1. Baseline &amp; New Experience Acquisition</h3>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleRunBaseline}
                  disabled={Boolean(busyAction)}
                >
                  {busyAction === "Running baseline assessment" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Database />
                  )}
                  Run Baseline Assessment
                </Button>
              </div>

              <form onSubmit={handleSubmitExperience} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 font-semibold">
                    Facility / Asset
                    <select
                      value={`${expFacilityId}|${expAssetId}`}
                      onChange={(e) => {
                        const [f, a] = e.target.value.split("|");
                        setExpFacilityId(f || "FAC-BETA");
                        setExpAssetId(a || "AST-PB-03");
                      }}
                      className="h-9 rounded-md border border-input bg-card px-2 text-xs"
                    >
                      <option value="FAC-BETA|AST-PB-03">FAC-BETA · AST-PB-03 (Palletizer)</option>
                      <option value="FAC-BETA|AST-PB-05">FAC-BETA · AST-PB-05 (Furnace Outfeed)</option>
                      <option value="FAC-ALPHA|AST-PA-04">FAC-ALPHA · AST-PA-04 (Roller Line)</option>
                    </select>
                  </label>
                  <label className="grid gap-1 font-semibold">
                    Observed Outcome
                    <select
                      value={expOutcome}
                      onChange={(e) => setExpOutcome(e.target.value)}
                      className="h-9 rounded-md border border-input bg-card px-2 text-xs"
                    >
                      <option value="FAILURE_OVERHEATING">FAILURE_OVERHEATING</option>
                      <option value="FAILURE_VIBRATION">FAILURE_VIBRATION</option>
                      <option value="VERIFIED_SUCCESS">VERIFIED_SUCCESS</option>
                      <option value="PARTIAL_FAILURE">PARTIAL_FAILURE</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="grid gap-1 font-semibold">
                    Temp (°C)
                    <Input
                      type="number"
                      value={expTempC}
                      onChange={(e) => setExpTempC(Number(e.target.value) || 0)}
                    />
                  </label>
                  <label className="grid gap-1 font-semibold">
                    Duration (days)
                    <Input
                      type="number"
                      min={0}
                      value={expDays}
                      onChange={(e) => setExpDays(Number(e.target.value) || 0)}
                    />
                  </label>
                  <label className="grid gap-1 font-semibold">
                    Verification
                    <select
                      value={expVerification}
                      onChange={(e) => setExpVerification(e.target.value)}
                      className="h-9 rounded-md border border-input bg-card px-2 text-xs"
                    >
                      <option value="ENGINEER_VERIFIED">ENGINEER_VERIFIED</option>
                      <option value="UNVERIFIED_FIELD_REPORT">UNVERIFIED (Quarantine)</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="grid gap-1 font-semibold">
                    Duty Cycle
                    <Input value={expDuty} onChange={(e) => setExpDuty(e.target.value)} />
                  </label>
                  <label className="grid gap-1 font-semibold">
                    Environment
                    <Input value={expEnv} onChange={(e) => setExpEnv(e.target.value)} />
                  </label>
                  <label className="grid gap-1 font-semibold">
                    Vibration
                    <Input value={expVibration} onChange={(e) => setExpVibration(e.target.value)} />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 font-semibold">
                    Failure Symptoms
                    <Input value={expSymptoms} onChange={(e) => setExpSymptoms(e.target.value)} />
                  </label>
                  <label className="grid gap-1 font-semibold">
                    Suspected Cause
                    <Input
                      value={expSuspectedCause}
                      onChange={(e) => setExpSuspectedCause(e.target.value)}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 font-semibold">
                    Verified Cause
                    <Input
                      value={expVerifiedCause}
                      onChange={(e) => setExpVerifiedCause(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 font-semibold">
                    Corrective Action
                    <Input
                      value={expCorrectiveAction}
                      onChange={(e) => setExpCorrectiveAction(e.target.value)}
                    />
                  </label>
                </div>

                <label className="grid gap-1 font-semibold">
                  Field Notes (Synthetic Observation — no future recommendation embedded)
                  <textarea
                    rows={2}
                    required
                    value={expNotes}
                    onChange={(e) => setExpNotes(e.target.value)}
                    className="rounded-md border border-input bg-card p-2 text-xs"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={asyncRetain}
                      onChange={(e) => setAsyncRetain(e.target.checked)}
                    />
                    Async Retain + Poll Operation ID
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={simulateFailure}
                      onChange={(e) => setSimulateFailure(e.target.checked)}
                    />
                    Simulate Retain Failure (Test Safe Retry)
                  </label>
                </div>

                <Button
                  type="submit"
                  disabled={Boolean(busyAction) || activeExp.status === "CLEANED_UP"}
                  className="w-full"
                >
                  {busyAction === "Submitting & retaining experience" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <BrainCircuit />
                  )}
                  Submit Synthetic Experience &amp; Retain to Hindsight
                </Button>
              </form>

              {activeExp.experiences.length > 0 && (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-bold uppercase text-muted-foreground">
                    Actual Hindsight Retention Status
                  </p>
                  {activeExp.experiences.map((ex) => (
                    <div
                      key={ex.experience_id}
                      className="rounded-lg border border-border bg-muted/30 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold">{ex.case_id}</span>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge
                            tone={
                              ex.hindsight_retained
                                ? "success"
                                : ex.retain_completion_status === "quarantined"
                                  ? "warning"
                                  : "danger"
                            }
                          >
                            {ex.retain_completion_status}
                          </StatusBadge>
                          {!ex.hindsight_retained && ex.verification_status === "ENGINEER_VERIFIED" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRetry(ex.experience_id)}
                              disabled={Boolean(busyAction)}
                            >
                              <RotateCcw className="size-3" /> Safe Retry
                            </Button>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        Bank={ex.hindsight_bank_id} · HTTP={ex.retain_status_code ?? "—"} · OpID=
                        {ex.retain_operation_id ?? "sync"} · DB={String(ex.db_persisted)} ·
                        Hindsight={String(ex.hindsight_retained)} · Retrievable=
                        {String(ex.retrievable_verified)} · Latency={ex.retain_latency_ms}ms ·
                        Retries={ex.retry_count}
                      </p>
                      {ex.retain_error && (
                        <p className="mt-1 text-destructive-strong">{ex.retain_error}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            {/* Right: Post-Learning Reassessment, Ablation, Cross-Site, Context, Correction, Persistence */}
            <Panel className="space-y-4 p-5">
              <h3 className="text-base font-bold">
                2. Independent Reassessment, Ablation &amp; Generalization Tests
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  className="h-auto min-h-9 whitespace-normal py-2 text-xs leading-tight"
                  onClick={handlePostLearning}
                  disabled={Boolean(busyAction) || activeExp.status === "CLEANED_UP"}
                >
                  <BrainCircuit className="shrink-0" /> Independent Reassessment
                </Button>
                <Button
                  variant="outline"
                  className="h-auto min-h-9 whitespace-normal py-2 text-xs leading-tight"
                  onClick={handleAblation}
                  disabled={Boolean(busyAction) || activeExp.status === "CLEANED_UP"}
                >
                  <Layers className="shrink-0" /> Run 4-Condition Ablation (A–D)
                </Button>
                <Button
                  variant="outline"
                  className="h-auto min-h-9 whitespace-normal py-2 text-xs leading-tight"
                  onClick={handleCrossSite}
                  disabled={Boolean(busyAction) || activeExp.status === "CLEANED_UP"}
                >
                  <GitBranch className="shrink-0" /> Cross-Site Transfer (FAC-ALPHA)
                </Button>
                <Button
                  variant="outline"
                  className="h-auto min-h-9 whitespace-normal py-2 text-xs leading-tight"
                  onClick={handleContextSpecific}
                  disabled={Boolean(busyAction) || activeExp.status === "CLEANED_UP"}
                >
                  <ShieldCheck className="shrink-0" /> Context-Specific (Harsh vs Mild)
                </Button>
                <Button
                  variant="outline"
                  className="h-auto min-h-9 whitespace-normal py-2 text-xs leading-tight"
                  onClick={handleCorrectedKnowledge}
                  disabled={Boolean(busyAction) || activeExp.status === "CLEANED_UP"}
                >
                  <AlertTriangle className="shrink-0" /> Corrected Knowledge Test
                </Button>
                <Button
                  variant="outline"
                  className="h-auto min-h-9 whitespace-normal py-2 text-xs leading-tight"
                  onClick={handlePersistenceCheck}
                  disabled={Boolean(busyAction) || activeExp.status === "CLEANED_UP"}
                >
                  <Database className="shrink-0" /> Verify Session Persistence
                </Button>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <Button
                  variant="secondary"
                  onClick={handleFairEvaluate}
                  disabled={Boolean(busyAction) || activeExp.status === "CLEANED_UP"}
                >
                  <Activity /> Run Stateless vs RAG vs Hindsight Eval
                </Button>
                <Button variant="outline" onClick={handleDownloadEvidence} disabled={Boolean(busyAction)}>
                  <Download /> Export Evidence JSON
                </Button>
                {fairEval && (
                  <Button variant="outline" onClick={handleDownloadMetricsCsv}>
                    <Download /> Export Metrics CSV
                  </Button>
                )}
              </div>

              {/* Side-by-side Baseline vs Post-Learning */}
              {baselineAsm && postAsm && (
                <div className="rounded-lg border border-border p-3 text-xs">
                  <p className="mb-2 font-bold uppercase text-muted-foreground">
                    Baseline vs Post-Learning Comparison ({targetPartUid})
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded bg-muted/50 p-2.5">
                      <p className="font-semibold">Before (Baseline)</p>
                      <p className="mt-1 font-mono">
                        Rank: {baseTarget.rank} · Risk: {baseTarget.risk}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        Top Pick: {baselineAsm.recommendation.recommended_part_uid}
                      </p>
                    </div>
                    <div className="rounded bg-[#ebf7f6] p-2.5">
                      <p className="font-semibold text-[#0f766e]">After (Hindsight Recall + Reflect)</p>
                      <p className="mt-1 font-mono">
                        Rank: {postTarget.rank} · Risk: {postTarget.risk}
                      </p>
                      <p className="mt-1 text-[#0f766e]">
                        Top Pick: {postAsm.recommendation.recommended_part_uid}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Cross-Site & Corrected Knowledge Structured Reasoning */}
              {crossSiteAsm?.evaluation?.stage_analysis && (
                <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs">
                  <p className="font-bold text-[#0f766e]">Cross-Site Transfer Analysis</p>
                  <p className="mt-1">
                    <strong>Source → Target:</strong>{" "}
                    {crossSiteAsm.evaluation.stage_analysis.source_facility} →{" "}
                    {crossSiteAsm.evaluation.stage_analysis.target_facility}
                  </p>
                  <p className="mt-1">
                    <strong>Observation:</strong>{" "}
                    {crossSiteAsm.evaluation.stage_analysis.relevant_historical_observation}
                  </p>
                  <p className="mt-1">
                    <strong>Remaining Uncertainty:</strong>{" "}
                    {crossSiteAsm.evaluation.stage_analysis.remaining_uncertainty}
                  </p>
                </div>
              )}

              {harshAsm && mildAsm && (
                <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs">
                  <p className="font-bold">Context-Specific Differentiation ({targetPartUid})</p>
                  <p className="mt-1 font-mono">
                    Harsh (45°C Dust 24/7): {targetRowOf(harshAsm, targetPartUid).risk} · Mild (27°C
                    Clean Intermittent): {targetRowOf(mildAsm, targetPartUid).risk}
                  </p>
                </div>
              )}

              {correctionAsm?.evaluation?.stage_analysis && (
                <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs">
                  <p className="font-bold">Corrected Engineering Knowledge</p>
                  <p className="mt-1">
                    <strong>Original:</strong>{" "}
                    {correctionAsm.evaluation.stage_analysis.original_observation}
                  </p>
                  <p className="mt-1">
                    <strong>Suspected:</strong>{" "}
                    {correctionAsm.evaluation.stage_analysis.suspected_root_cause}
                  </p>
                  <p className="mt-1">
                    <strong>Verified Correction:</strong>{" "}
                    {correctionAsm.evaluation.stage_analysis.verified_correction}
                  </p>
                </div>
              )}

              {bankStats && (
                <div className="rounded-lg border border-border bg-muted/20 p-3 font-mono text-[11px]">
                  <p className="font-sans text-xs font-bold">Live Bank Stats Snapshot</p>
                  <pre className="mt-1 overflow-x-auto">{JSON.stringify(bankStats, null, 2)}</pre>
                </div>
              )}
            </Panel>
          </div>

          {/* 4-Condition Ablation Table */}
          {ablation && (
            <Panel className="overflow-x-auto p-5">
              <h3 className="text-base font-bold">
                Controlled 4-Condition Ablation ({ablation.target_part_uid})
              </h3>
              <p className="mt-1 mb-3 text-xs text-muted-foreground">
                Identical operating context, candidate inventory, LLM config, and deterministic constraints.
              </p>
              <table className="w-full border-collapse text-xs">
                <thead className="border-y border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">Condition</th>
                    <th className="px-3 py-2 text-left">Memory</th>
                    <th className="px-3 py-2 text-left">Bank ID</th>
                    <th className="px-3 py-2 text-left">New Exp Recalled</th>
                    <th className="px-3 py-2 text-left">Target Rank / Risk</th>
                    <th className="px-3 py-2 text-left">Top Recommendation</th>
                    <th className="px-3 py-2 text-left">Recalled Case IDs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ablation.conditions.map((c) => (
                    <tr key={c.condition_code}>
                      <td className="px-3 py-2.5 font-semibold">
                        {c.condition_code}: {c.condition_label}
                      </td>
                      <td className="px-3 py-2.5 font-mono">{c.memory_enabled ? "ON" : "OFF"}</td>
                      <td className="px-3 py-2.5 font-mono">{c.memory_bank_id ?? "disabled"}</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge tone={c.new_experience_recalled ? "success" : "neutral"}>
                          {c.new_experience_recalled ? "Yes" : "No"}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        #{c.target_candidate_rank ?? "—"} / {c.target_candidate_risk ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold">
                        {c.top_recommended_part_uid ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {c.recalled_case_ids.join(", ") || "none"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}

          {/* Fair Baseline & Evaluation Metrics */}
          {fairEval && (
            <Panel className="space-y-4 p-5">
              <h3 className="text-base font-bold">
                Fair Baseline Evaluation &amp; Measured Learning Metrics ({fairEval.trials} trials)
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {Object.entries(fairEval.metrics).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-border p-3">
                    <p className="font-mono text-lg font-bold">{v !== null ? String(v) : "N/A"}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{k}</p>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="border-y border-border bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left">Dimension</th>
                      <th className="px-3 py-2 text-left">Stateless LLM</th>
                      <th className="px-3 py-2 text-left">Conventional RAG</th>
                      <th className="px-3 py-2 text-left text-[#0f766e]">PartDNA + Hindsight</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {fairEval.architecture_comparison.map((row) => (
                      <tr key={row["dimension"]}>
                        <td className="px-3 py-2 font-semibold">{row["dimension"]}</td>
                        <td className="px-3 py-2">{row["stateless_llm"]}</td>
                        <td className="px-3 py-2">{row["conventional_rag"]}</td>
                        <td className="px-3 py-2 font-semibold text-[#0f766e]">
                          {row["partdna_hindsight"]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                {fairEval.honest_rag_findings.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </Panel>
          )}

          {/* Backend-Generated Agent Operation Trace */}
          <Panel className="p-5">
            <h3 className="mb-3 text-base font-bold">
              Agent Operation Trace ({activeExp.events.length} backend-verified events)
            </h3>
            <ol className="max-h-80 space-y-2 overflow-y-auto pr-1 text-xs">
              {activeExp.events.map((ev) => (
                <li
                  key={ev.event_id}
                  className={cn(
                    "flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2",
                    ev.status === "failed"
                      ? "border-destructive/40 bg-destructive/5"
                      : "border-border bg-muted/30",
                  )}
                >
                  <div className="flex items-start gap-2">
                    <CheckCircle2
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0",
                        ev.status === "failed" ? "text-destructive" : "text-[#0f766e]",
                      )}
                    />
                    <div>
                      <p className="font-semibold">
                        {ev.event_type}{" "}
                        {ev.source_ref && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            [{ev.source_ref}]
                          </span>
                        )}
                      </p>
                      <p className="text-muted-foreground">{ev.summary}</p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {ev.timestamp.slice(11, 19)} · {ev.duration_ms}ms
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
        </>
      )}
    </div>
  );
}
