import { useNavigate } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { INITIAL_BOOTSTRAP, partdnaApi, type BackendHealth } from "@/services/partdnaApi";
import type {
  AnalysisRequest,
  AnalysisResult,
  Asset,
  Bootstrap,
  FacilityId,
  MemoryRecord,
  OperatingContext,
  Outcome,
  PendingFollowUp,
  ReconsiderationAlert,
} from "@/services/partdnaTypes";

export const CURRENT_USER_ROLE = "Maintenance Engineer";

/** Everything on the intake form except the facility, which is chosen in the header. */
export type IntakeForm = Omit<AnalysisRequest, "facilityId">;

export interface FeedbackDraft {
  caseId: string;
  partKey: string;
  assetId: string;
  context: OperatingContext;
  observationDays: number;
  outcome: Outcome;
  verified: boolean;
  date: string;
  notes: string;
}

export type Decision =
  { type: "approved"; caseId: string; engineer: string } | { type: "info" } | { type: "rejected" };

export type DemoStep = 1 | 2 | 3 | 4 | 5;

/** 0 = idle, 1 = spec gate, 2 = recall, 3 = reflect. */
export type AnalysisPhase = 0 | 1 | 2 | 3;

const today = () => new Date().toISOString().slice(0, 10);

export function contextOfAsset(asset: Asset): OperatingContext {
  return {
    dutyCycle: asset.dutyCycle,
    ambientTempC: asset.ambientTempC,
    vibration: asset.vibration,
    requiredTorqueNm: asset.requiredTorqueNm,
    voltage: asset.voltage,
    environment: asset.environment,
  };
}

function formForAsset(asset: Asset): IntakeForm {
  return {
    obsoletePartId: asset.obsoletePartId,
    assetId: asset.id,
    ...contextOfAsset(asset),
    notes: "",
  };
}

function draftForPending(pending: PendingFollowUp): FeedbackDraft {
  return {
    caseId: pending.caseId,
    partKey: pending.partKey,
    assetId: pending.assetId,
    context: pending.context,
    observationDays: 30,
    outcome: "success",
    verified: true,
    date: "",
    notes: "",
  };
}

function mustFindAsset(assets: Asset[], id: string): Asset {
  const asset = assets.find((a) => a.id === id) ?? assets[0];
  if (!asset) throw new Error("PartDNA needs at least one asset");
  return asset;
}

interface Store extends Bootstrap {
  facilityId: FacilityId;
  setFacility: (id: FacilityId) => void;
  memoryOn: boolean;
  setMemoryOn: (on: boolean) => void;

  form: IntakeForm;
  updateForm: (patch: Partial<IntakeForm>) => void;
  selectAsset: (assetId: string) => void;
  selectObsoleteComponent: (id: string) => void;
  analysis: AnalysisResult | null;
  phase: AnalysisPhase;
  analyze: () => void;
  highlightKey: string | null;
  decisions: Record<string, Decision>;
  setDecision: (partKey: string, decision: Decision | null) => void;
  approve: (partKey: string, engineer: string, rationale: string) => Promise<void>;

  feedback: FeedbackDraft;
  updateFeedback: (patch: Partial<FeedbackDraft>) => void;
  loadPendingIntoFeedback: (caseId: string) => void;
  startNewFeedbackCase: () => Promise<void>;
  retain: () => Promise<void>;
  retaining: boolean;

  drawerCaseId: string | null;
  openCase: (caseId: string | null) => void;

  activeDemoStep: DemoStep | null;
  runDemoStep: (step: DemoStep) => void;
  resetDemoData: () => void;

  backendHealth: BackendHealth;
  apiError: string | null;
  reconsiderations: ReconsiderationAlert[];
}

const PartDnaContext = createContext<Store | null>(null);

export function usePartDna(): Store {
  const store = useContext(PartDnaContext);
  if (!store) throw new Error("usePartDna must be used inside <PartDnaProvider>");
  return store;
}

const DEFAULT_ASSET_ID = "AST-PB-03";

export function PartDnaProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();

  const [reference, setReference] =
    useState<Pick<Bootstrap, "facilities" | "obsoleteComponents" | "assets" | "parts">>(
      INITIAL_BOOTSTRAP,
    );
  const [memories, setMemories] = useState<MemoryRecord[]>(INITIAL_BOOTSTRAP.memories);
  const [pending, setPending] = useState<PendingFollowUp[]>(INITIAL_BOOTSTRAP.pending);

  const defaultAsset = mustFindAsset(INITIAL_BOOTSTRAP.assets, DEFAULT_ASSET_ID);
  const [facilityId, setFacilityId] = useState<FacilityId>(defaultAsset.facilityId);
  const [memoryOn, setMemoryOnState] = useState(true);
  const [form, setForm] = useState<IntakeForm>(() => formForAsset(defaultAsset));
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [phase, setPhase] = useState<AnalysisPhase>(0);
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [feedback, setFeedback] = useState<FeedbackDraft>(() => {
    const first = INITIAL_BOOTSTRAP.pending[0];
    if (first) return draftForPending(first);
    return {
      caseId: "",
      partKey: INITIAL_BOOTSTRAP.parts[0]?.key ?? "",
      assetId: defaultAsset.id,
      context: contextOfAsset(defaultAsset),
      observationDays: 30,
      outcome: "success",
      verified: true,
      date: "",
      notes: "",
    };
  });
  const [retaining, setRetaining] = useState(false);
  const [drawerCaseId, setDrawerCaseId] = useState<string | null>(null);
  const [activeDemoStep, setActiveDemoStep] = useState<DemoStep | null>(null);
  const [backendHealth, setBackendHealth] = useState<BackendHealth>({
    connected: false,
    status: "connecting",
    memorySource: "unknown",
    databaseStatus: "unknown",
  });
  const [apiError, setApiError] = useState<string | null>(null);
  const [reconsiderations, setReconsiderations] = useState<ReconsiderationAlert[]>([]);

  // Latest values for async handlers, so a slow response never reads stale state.
  const latest = useRef({ facilityId, memoryOn, form, analysis, feedback });
  latest.current = { facilityId, memoryOn, form, analysis, feedback };
  const runId = useRef(0);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      partdnaApi.getHealth(),
      partdnaApi.getBootstrap(),
      partdnaApi.listReconsiderations().catch(() => []),
    ])
      .then(([health, data, recon]) => {
        if (cancelled) return;
        setBackendHealth(health);
        setApiError(
          health.connected
            ? null
            : `Backend unreachable (${health.detail || "offline"}). Showing local fallback seed.`,
        );
        setReference({
          facilities: data.facilities,
          obsoleteComponents: data.obsoleteComponents,
          assets: data.assets,
          parts: data.parts,
        });
        setMemories(data.memories);
        setPending(data.pending);
        setReconsiderations(recon);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "Failed to connect to FastAPI backend.";
        setApiError(msg);
        setBackendHealth({
          connected: false,
          status: "offline",
          memorySource: "unknown",
          databaseStatus: "offline",
          detail: msg,
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const runAnalysis = useCallback(
    async (
      request: AnalysisRequest,
      options: { memoryEnabled: boolean; animate: boolean; highlight?: string | null },
    ) => {
      const id = ++runId.current;
      const isCurrent = () => runId.current === id;
      try {
        if (options.animate) {
          setAnalysis(null);
          setDecisions({});
          setPhase(1);
        }
        const result = await partdnaApi.analyzeCase(request, {
          memoryEnabled: options.memoryEnabled,
          logRecall: options.animate,
          today: today(),
        });
        if (!isCurrent()) return;
        setAnalysis(result);
        setHighlightKey(options.highlight ?? null);
        if (options.animate) setMemories(await partdnaApi.listMemories());
      } catch {
        if (isCurrent()) toast.error("The analysis could not be completed. Please try again.");
      } finally {
        if (isCurrent()) setPhase(0);
      }
    },
    [],
  );

  /** Re-runs the last analysis without the progress animation (memory toggle, new memory). */
  const refreshAnalysis = useCallback(
    (memoryEnabled: boolean) => {
      const current = latest.current.analysis;
      if (!current) return;
      void runAnalysis(current.request, {
        memoryEnabled,
        animate: false,
        highlight: null,
      });
    },
    [runAnalysis],
  );

  const applyAsset = useCallback((asset: Asset) => {
    setFacilityId(asset.facilityId);
    setForm(formForAsset(asset));
  }, []);

  const store = useMemo<Store>(() => {
    const { assets } = reference;

    const demoScenario = async (
      assetId: string,
      highlight: string | null,
      memoryState: "empty" | "after_rev_a_failure" | "full" | null,
    ) => {
      const asset = mustFindAsset(assets, assetId);
      if (memoryState) setMemories(await partdnaApi.setDemoMemoryState(memoryState));
      setMemoryOnState(true);
      applyAsset(asset);
      void navigate({ to: "/studio" });
      await runAnalysis(
        { ...formForAsset(asset), facilityId: asset.facilityId },
        { memoryEnabled: true, animate: true, highlight },
      );
    };

    return {
      ...reference,
      memories,
      pending,
      facilityId,
      setFacility: (id) => {
        if (id === facilityId) return;
        const next =
          assets.find((a) => a.facilityId === id && a.obsoletePartId === form.obsoletePartId) ??
          assets.find((a) => a.facilityId === id);
        runId.current++;
        setPhase(0);
        setAnalysis(null);
        setDecisions({});
        setActiveDemoStep(null);
        setFacilityId(id);
        if (next) setForm(formForAsset(next));
      },
      memoryOn,
      setMemoryOn: (on) => {
        setMemoryOnState(on);
        refreshAnalysis(on);
      },

      form,
      updateForm: (patch) => setForm((prev) => ({ ...prev, ...patch })),
      selectAsset: (assetId) => {
        const asset = assets.find((a) => a.id === assetId);
        if (asset) setForm((prev) => ({ ...formForAsset(asset), notes: prev.notes }));
      },
      selectObsoleteComponent: (id) => {
        const asset = assets.find((a) => a.facilityId === facilityId && a.obsoletePartId === id);
        setForm((prev) =>
          asset
            ? { ...formForAsset(asset), notes: prev.notes }
            : { ...prev, obsoletePartId: id, assetId: "" },
        );
      },
      analysis,
      phase,
      analyze: () => {
        setActiveDemoStep(null);
        void runAnalysis({ ...form, facilityId }, { memoryEnabled: memoryOn, animate: true });
      },
      highlightKey,
      decisions,
      setDecision: (partKey, decision) =>
        setDecisions((prev) => {
          const next = { ...prev };
          if (decision) next[partKey] = decision;
          else delete next[partKey];
          return next;
        }),
      approve: async (partKey, engineer, rationale) => {
        const request = latest.current.analysis?.request;
        if (!request) return;
        try {
          const followUp = await partdnaApi.approveCandidate({
            request,
            partKey,
            engineer,
            rationale,
            approvedOn: today(),
          });
          setPending(await partdnaApi.listPendingFollowUps());
          setDecisions((prev) => ({
            ...prev,
            [partKey]: { type: "approved", caseId: followUp.caseId, engineer },
          }));
          toast.success(`Approved for simulated review (${followUp.caseId}).`, {
            description: "Added to Pending Follow-ups on Outcome Feedback.",
          });
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Approval failed.");
          throw error;
        }
      },

      feedback,
      updateFeedback: (patch) => setFeedback((prev) => ({ ...prev, ...patch })),
      loadPendingIntoFeedback: (caseId) => {
        const item = pending.find((p) => p.caseId === caseId);
        if (item) setFeedback((prev) => ({ ...draftForPending(item), date: prev.date }));
      },
      startNewFeedbackCase: async () => {
        const date = latest.current.feedback.date || today();
        const caseId = await partdnaApi.previewNextCaseId(date.slice(0, 4));
        setFeedback((prev) => ({ ...prev, caseId, notes: "" }));
      },
      retain: async () => {
        const draft = latest.current.feedback;
        const followUp = pending.find((p) => p.caseId === draft.caseId);
        setRetaining(true);
        try {
          const record = await partdnaApi.retainOutcome({
            caseId: draft.caseId,
            partKey: draft.partKey,
            assetId: draft.assetId,
            context: draft.context,
            outcome: draft.outcome,
            verified: draft.verified,
            observationDays: draft.observationDays,
            date: draft.date || today(),
            notes: draft.notes,
            engineer: followUp?.engineer ?? CURRENT_USER_ROLE,
          });
          const [nextMemories, nextPending, nextRecon] = await Promise.all([
            partdnaApi.listMemories(),
            partdnaApi.listPendingFollowUps(),
            partdnaApi.listReconsiderations().catch(() => []),
          ]);
          setMemories(nextMemories);
          setPending(nextPending);
          setReconsiderations(nextRecon);
          if (record.verified) {
            toast.success(
              `Outcome retained in Hindsight Memory (${record.caseId}). Future recalls updated.`,
            );
            const triggered = nextRecon.find((r) => r.triggerCaseId === record.caseId);
            if (triggered) {
              toast.warning("Recommendation Reconsideration Advised", {
                description: triggered.message,
              });
            }
          } else {
            toast.warning(`Field report stored as quarantined (${record.caseId}).`, {
              description: "It is not used as established fact until an engineer verifies it.",
            });
          }
          const nextUp = nextPending[0];
          if (nextUp) setFeedback({ ...draftForPending(nextUp), date: draft.date });
          else setFeedback((prev) => ({ ...prev, notes: "" }));
          refreshAnalysis(latest.current.memoryOn);
        } catch {
          toast.error("The outcome could not be retained. Please try again.");
        } finally {
          setRetaining(false);
        }
      },
      retaining,

      drawerCaseId,
      openCase: setDrawerCaseId,

      activeDemoStep,
      runDemoStep: (step) => {
        setActiveDemoStep(step);
        setDrawerCaseId(null);
        if (step === 1) {
          void demoScenario("AST-PA-01", null, "empty");
          toast.info("Demo step 1: memory bank emptied.", {
            description: "PartDNA has no field history yet, so it reports uncertainty.",
          });
        } else if (step === 2) {
          const asset = mustFindAsset(assets, "AST-PA-01");
          setFacilityId(asset.facilityId);
          setFeedback({
            caseId: "CASE-2025-014",
            partKey: "DRV-520|Rev A",
            assetId: asset.id,
            context: contextOfAsset(asset),
            observationDays: 14,
            outcome: "failure_overheat",
            verified: true,
            date: "2025-08-22",
            notes:
              "WO-88213. Drive tripped on over-temperature after 14 days of continuous running at 46°C ambient. Heat sink saturated despite the 50°C datasheet rating. Line down 6 hours.",
          });
          void navigate({ to: "/feedback" });
          toast.info("Demo step 2: Rev A overheat pre-filled.", {
            description: "Press “Retain to Hindsight Memory” to store it.",
          });
        } else if (step === 3) {
          void demoScenario("AST-PB-03", "DRV-520|Rev A", "after_rev_a_failure");
          toast.info("Demo step 3: a different plant asks the same question.", {
            description: "Plant Beta recalls the Plant Alpha failure CASE-2025-014.",
          });
        } else if (step === 4) {
          void demoScenario("AST-PB-03", "DRV-520|Rev B", "full");
          toast.info("Demo step 4: later history loaded, including the Rev B fix.", {
            description: "Rev B does not inherit the Rev A failure (CASE-2026-002).",
          });
        } else {
          void demoScenario("AST-PB-03", "DRV-300|Rev A", null);
          toast.info("Demo step 5: a 240V part on a 415V asset.", {
            description: "The spec gate blocks it and approval stays locked.",
          });
        }
      },
      resetDemoData: () => {
        void partdnaApi.resetDemoData().then((data) => {
          setMemories(data.memories);
          setPending(data.pending);
          setActiveDemoStep(null);
          const first = data.pending[0];
          if (first) setFeedback(draftForPending(first));
          refreshAnalysis(latest.current.memoryOn);
          toast.success("Sample memories and follow-ups restored.");
        });
      },
      backendHealth,
      apiError,
      reconsiderations,
    };
  }, [
    reference,
    memories,
    pending,
    facilityId,
    memoryOn,
    form,
    analysis,
    phase,
    highlightKey,
    decisions,
    feedback,
    retaining,
    drawerCaseId,
    activeDemoStep,
    backendHealth,
    apiError,
    reconsiderations,
    navigate,
    runAnalysis,
    refreshAnalysis,
    applyAsset,
  ]);

  return <PartDnaContext.Provider value={store}>{children}</PartDnaContext.Provider>;
}
