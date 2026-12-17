import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  Cpu,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EvidenceText, Panel, StatusBadge } from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  DUTY_CYCLES,
  ENVIRONMENTS,
  VIBRATION_LEVELS,
  VOLTAGES,
  type CandidateResult,
  type DutyCycle,
  type Environment,
  type OperatingContext,
  type Vibration,
  type Voltage,
} from "@/services/partdnaTypes";
import { usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/studio")({
  head: () => ({
    meta: [
      { title: "Replacement Studio — PartDNA AI" },
      {
        name: "description",
        content:
          "Evaluate spare-part alternatives against deterministic engineering constraints and Hindsight experiential memory.",
      },
    ],
  }),
  component: ReplacementStudioPage,
});

function ContextStrip({ context }: { context: OperatingContext }) {
  const items = [
    ["Required torque", `${context.requiredTorqueNm} Nm`],
    ["Ambient temp.", `${context.ambientTempC} °C`],
    ["Voltage", context.voltage],
    ["Duty cycle", context.dutyCycle],
    ["Vibration", context.vibration],
    ["Environment", context.environment],
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {items.map(([k, v]) => (
        <div key={k}>
          <div className="text-xs text-[#52637a]">{k}</div>
          <div className="mt-1 font-mono text-sm font-semibold text-[#172033]">{v}</div>
        </div>
      ))}
    </div>
  );
}

function CandidateDrawer({
  candidate,
  onClose,
  initialTab = "Overview",
}: {
  candidate: CandidateResult;
  onClose: () => void;
  initialTab?: string;
}) {
  const { analysis, approve, decisions, openCase } = usePartDna();
  const [tab, setTab] = useState(initialTab);
  const [engineer, setEngineer] = useState("Arjun Patel");
  const [rationale, setRationale] = useState("");
  const [busy, setBusy] = useState(false);

  const existingDecision = decisions[candidate.part.key];
  const tabs = [
    "Overview",
    "Technical Compliance",
    "Historical Evidence",
    "Context Comparison",
    "Revision Intelligence",
    "Engineering Review",
  ];

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !candidate.gate.pass) return;
    setBusy(true);
    try {
      await approve(candidate.part.key, engineer, rationale);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record decision.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45">
      <div className="flex h-dvh w-full max-w-[640px] flex-col border-l border-[#e0e7ef] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#e0e7ef] px-6 py-3">
          <h2 className="font-mono text-lg font-bold text-[#172033]">
            {candidate.part.id} {candidate.part.revision}
          </h2>
          <button
            type="button"
            aria-label="Close panel"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#52637a] hover:bg-slate-100"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={candidate.gate.pass ? "success" : "danger"}>
              Technical: {candidate.gate.pass ? "Pass" : "Blocked"}
            </StatusBadge>
            <StatusBadge tone="info">{candidate.verdictLabel}</StatusBadge>
            <span className="text-xs text-[#52637a]">{candidate.part.manufacturer}</span>
          </div>

          <div className="flex flex-wrap gap-x-4 border-b border-[#e0e7ef]">
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={cn(
                  "min-h-10 cursor-pointer border-b-2 px-1 text-xs font-semibold",
                  tab === t
                    ? "border-[#2563eb] text-[#2563eb]"
                    : "border-transparent text-[#52637a] hover:text-[#172033]",
                )}
              >
                {t}
              </button>
            ))}
          </div>

          {tab === "Overview" && (
            <div className="space-y-4">
              <h3 className="text-base font-bold">Why this candidate?</h3>
              <div className="space-y-2">
                {candidate.evidence.map((ev, idx) => (
                  <p key={idx} className="leading-relaxed text-[#172033]">
                    <EvidenceText text={ev.text} />
                  </p>
                ))}
              </div>
              <p className="text-xs text-[#52637a]">
                Confirm the authoritative datasheet and validate performance on the target asset.
                This is not installation authorization.
              </p>
              <Button variant="outline" onClick={() => setTab("Historical Evidence")}>
                Inspect historical evidence <ArrowRight className="ml-1.5 size-4" />
              </Button>
            </div>
          )}

          {tab === "Technical Compliance" && (
            <div className="space-y-3">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#e0e7ef] text-xs text-[#52637a]">
                    <th className="py-2 text-left font-semibold">Requirement</th>
                    <th className="py-2 text-left font-semibold">Required</th>
                    <th className="py-2 text-left font-semibold">Candidate</th>
                    <th className="py-2 text-left font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0e7ef]">
                  {candidate.gate.checks.map((chk) => (
                    <tr key={chk.label}>
                      <td className="py-2.5 font-medium">{chk.label}</td>
                      <td className="py-2.5 font-mono text-xs">{chk.required}</td>
                      <td className="py-2.5 font-mono text-xs">{chk.rated}</td>
                      <td className="py-2.5">
                        <StatusBadge tone={chk.pass ? "success" : "danger"}>
                          {chk.pass ? "Pass" : "Fail"}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {candidate.gate.violations.length > 0 && (
                <p className="rounded-lg bg-red-50 p-3 text-xs font-medium text-red-900">
                  {candidate.gate.violations.join(" ")}
                </p>
              )}
            </div>
          )}

          {tab === "Historical Evidence" && (
            <div className="space-y-3">
              {candidate.evidence.map((ev, idx) => (
                <div key={idx} className="rounded-lg border border-[#e0e7ef] p-3.5">
                  <div className="mb-1 flex items-center gap-2">
                    <StatusBadge
                      tone={
                        ev.tone === "failure"
                          ? "danger"
                          : ev.tone === "success"
                            ? "success"
                            : ev.tone === "revision"
                              ? "info"
                              : "neutral"
                      }
                    >
                      {ev.tone}
                    </StatusBadge>
                    {ev.crossSite && <StatusBadge tone="cyan">Cross-site</StatusBadge>}
                  </div>
                  <p className="text-sm leading-relaxed">
                    <EvidenceText text={ev.text} />
                  </p>
                  {ev.caseIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openCase(ev.caseIds[0] ?? null)}
                      className="mt-2 cursor-pointer text-xs font-semibold text-[#2563eb] hover:underline"
                    >
                      Open {ev.caseIds[0]} provenance →
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === "Context Comparison" && analysis && (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#e0e7ef] text-xs text-[#52637a]">
                  <th className="py-2 text-left font-semibold">Condition</th>
                  <th className="py-2 text-left font-semibold">Target Asset</th>
                  <th className="py-2 text-left font-semibold">Candidate Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e0e7ef]">
                <tr>
                  <td className="py-2.5">Voltage</td>
                  <td className="py-2.5 font-mono">{analysis.request.voltage}</td>
                  <td className="py-2.5 font-mono">{candidate.part.voltage}</td>
                </tr>
                <tr>
                  <td className="py-2.5">Ambient / Max Temp</td>
                  <td className="py-2.5 font-mono">{analysis.request.ambientTempC} °C</td>
                  <td className="py-2.5 font-mono">
                    {candidate.part.maxTempC != null ? `${candidate.part.maxTempC} °C` : "Unknown"}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5">Torque</td>
                  <td className="py-2.5 font-mono">{analysis.request.requiredTorqueNm} Nm</td>
                  <td className="py-2.5 font-mono">{candidate.part.torqueNm} Nm</td>
                </tr>
              </tbody>
            </table>
          )}

          {tab === "Revision Intelligence" && (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#e0e7ef] p-4">
                <StatusBadge tone="info">Revision {candidate.part.revision}</StatusBadge>
                <p className="mt-2 text-sm">
                  {candidate.part.revisionNote || "No engineering change note supplied."}
                </p>
              </div>
              <p className="text-xs text-[#52637a]">
                Evaluate each revision independently. Upgraded revisions do not blindly inherit
                legacy revision failures.
              </p>
            </div>
          )}

          {tab === "Engineering Review" && (
            <div className="space-y-4">
              <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-900">
                Record a human engineering decision. Approving queues a post-installation follow-up
                in Outcome Feedback.
              </p>
              {!candidate.gate.pass && (
                <p className="rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-900">
                  Approval locked: candidate failed deterministic specification checks.
                </p>
              )}
              {existingDecision?.type === "approved" ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                  Approved for simulated review ({existingDecision.caseId}) by{" "}
                  {existingDecision.engineer}.
                </div>
              ) : (
                <form onSubmit={handleApprove} className="space-y-3">
                  <label className="grid gap-1 text-xs font-semibold">
                    Reviewer
                    <Input
                      required
                      value={engineer}
                      onChange={(e) => setEngineer(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold">
                    Engineering Rationale
                    <textarea
                      required
                      rows={3}
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                      placeholder="Document why this candidate is approved for field validation…"
                      className="rounded-lg border border-[#e0e7ef] p-2.5 text-sm"
                    />
                  </label>
                  <Button type="submit" disabled={!candidate.gate.pass || busy}>
                    {busy ? "Recording…" : "Approve for Simulated Review"}
                  </Button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ReplacementStudioPage() {
  const navigate = useNavigate();
  const {
    facilities,
    assets,
    obsoleteComponents,
    facilityId,
    form,
    updateForm,
    selectAsset,
    selectObsoleteComponent,
    memoryOn,
    setMemoryOn,
    analyze,
    analysis,
    phase,
  } = usePartDna();

  const [showForm, setShowForm] = useState(!analysis);
  const [filter, setFilter] = useState<"Active" | "All" | "Pass" | "Verify" | "Blocked">("Active");
  const [query, setQuery] = useState("");
  const [sortLead, setSortLead] = useState(false);
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [sideOpen, setSideOpen] = useState(false);
  const [drawer, setDrawer] = useState<{ candidate: CandidateResult; tab?: string } | null>(null);

  const facility = facilities.find((f) => f.id === facilityId);
  const asset = assets.find((a) => a.id === form.assetId);
  const busy = phase > 0;

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    setShowForm(false);
    setFilter("Active");
    setPage(0);
    setPicked([]);
    analyze();
  };

  const rows = useMemo(() => {
    const list = analysis?.candidates ?? [];
    const filtered = list.filter((c) => {
      const matchTab =
        filter === "All" ||
        (filter === "Active" && c.gate.pass) ||
        (filter === "Pass" && c.gate.pass) ||
        (filter === "Blocked" && !c.gate.pass) ||
        (filter === "Verify" &&
          (c.verdict === "unknown" || c.verdict === "review" || c.verdict === "conflicting"));
      const q = query.trim().toLowerCase();
      const matchQ =
        !q ||
        `${c.part.id} ${c.part.revision} ${c.part.manufacturer} ${c.verdictLabel}`
          .toLowerCase()
          .includes(q);
      return matchTab && matchQ;
    });
    if (sortLead) {
      return [...filtered].sort(
        (a, b) => (a.part.leadTimeWeeks ?? 999) - (b.part.leadTimeWeeks ?? 999),
      );
    }
    return filtered;
  }, [analysis?.candidates, filter, query, sortLead]);

  if (showForm || (!analysis && !busy)) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Replacement Studio</h2>
          <p className="mt-1 text-sm text-[#52637a]">
            Evaluate alternatives against deterministic engineering constraints and Hindsight
            operating experience.
          </p>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-5">
          <Panel className="p-5">
            <h3 className="mb-4 text-base font-bold">1. Select replacement context</h3>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Facility
                <input
                  readOnly
                  value={facility?.name ?? facilityId}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-slate-50 px-3 text-sm text-[#172033]"
                />
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Target asset
                <select
                  value={form.assetId}
                  onChange={(e) => selectAsset(e.target.value)}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 text-sm text-[#172033]"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.id})
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Obsolete component
                <select
                  value={form.obsoletePartId}
                  onChange={(e) => selectObsoleteComponent(e.target.value)}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 font-mono text-sm text-[#172033]"
                >
                  {obsoleteComponents.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Reason for replacement
                <input
                  value={form.notes || "Original component reaching end of service life"}
                  onChange={(e) => updateForm({ notes: e.target.value })}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 text-sm text-[#172033]"
                />
              </label>
            </div>
          </Panel>

          <Panel className="p-5">
            <h3 className="text-base font-bold">2. Review engineering requirements</h3>
            <p className="mt-1 mb-4 text-xs text-[#52637a]">
              Changes apply to this assessment only. Hard constraints are enforced deterministically.
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Required torque (Nm) *
                <input
                  required
                  type="number"
                  min={1}
                  value={form.requiredTorqueNm}
                  onChange={(e) => updateForm({ requiredTorqueNm: e.target.valueAsNumber || 0 })}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 font-mono text-sm text-[#172033]"
                />
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Ambient temperature (°C) *
                <input
                  required
                  type="number"
                  min={-40}
                  value={form.ambientTempC}
                  onChange={(e) => updateForm({ ambientTempC: e.target.valueAsNumber || 0 })}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 font-mono text-sm text-[#172033]"
                />
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Supply voltage *
                <select
                  value={form.voltage}
                  onChange={(e) => updateForm({ voltage: e.target.value as Voltage })}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 text-sm text-[#172033]"
                >
                  {VOLTAGES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Duty cycle
                <select
                  value={form.dutyCycle}
                  onChange={(e) => updateForm({ dutyCycle: e.target.value as DutyCycle })}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 text-sm text-[#172033]"
                >
                  {DUTY_CYCLES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Vibration level
                <select
                  value={form.vibration}
                  onChange={(e) => updateForm({ vibration: e.target.value as Vibration })}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 text-sm text-[#172033]"
                >
                  {VIBRATION_LEVELS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Environment
                <select
                  value={form.environment}
                  onChange={(e) => updateForm({ environment: e.target.value as Environment })}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 text-sm text-[#172033]"
                >
                  {ENVIRONMENTS.map((env) => (
                    <option key={env} value={env}>
                      {env}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </Panel>

          <Panel className="flex flex-wrap items-end justify-between gap-4 p-5">
            <div>
              <h3 className="mb-2 text-base font-bold">3. Analyze substitutions</h3>
              <label className="grid gap-1.5 text-xs font-semibold text-[#52637a]">
                Memory mode
                <select
                  value={memoryOn ? "on" : "off"}
                  onChange={(e) => setMemoryOn(e.target.value === "on")}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-3 text-sm text-[#172033]"
                >
                  <option value="on">Hindsight Memory enabled</option>
                  <option value="off">Hindsight Memory disabled</option>
                </select>
              </label>
            </div>
            <Button type="submit" disabled={busy} className="h-11 bg-[#2563eb] hover:bg-blue-700">
              <Sparkles className="mr-1.5 size-4" />
              {busy ? "Analyzing…" : "Analyze & Recall Substitutions"}
            </Button>
          </Panel>
        </form>
      </div>
    );
  }

  if (busy && !analysis) {
    return (
      <Panel className="flex items-center justify-center gap-3 py-24 text-sm text-[#52637a]">
        <Loader2 className="size-5 animate-spin text-[#2563eb]" />
        Running Deterministic Spec Gate → Hindsight Recall → Groq Reflection…
      </Panel>
    );
  }

  const res = analysis!;
  const preferred =
    res.candidates.find((c) => c.gate.pass && c.verdict === "proven") ??
    res.candidates.find((c) => c.gate.pass);
  const excluded = res.candidates.filter((c) => !c.gate.pass);
  const passCount = res.candidates.filter((c) => c.gate.pass).length;
  const verifyCount = res.candidates.filter(
    (c) => c.verdict === "unknown" || c.verdict === "review" || c.verdict === "conflicting",
  ).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Replacement Assessment</h2>
          <p className="mt-1 font-mono text-xs text-[#52637a]">
            {asset?.name ?? res.request.assetId} · {res.request.obsoletePartId} ·{" "}
            {facility?.name ?? res.request.facilityId}
          </p>
        </div>
        <Button variant="outline" onClick={() => setShowForm(true)}>
          Edit assessment
        </Button>
      </div>

      <Panel className="space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={res.memoryEnabled ? "info" : "neutral"}>
            Hindsight {res.memoryEnabled ? "ON" : "OFF"}
          </StatusBadge>
          <Button size="sm" variant="outline" onClick={analyze} disabled={busy}>
            {busy ? "Analyzing…" : "Re-run analysis"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void navigate({ to: "/compare" })}>
            Compare memory modes
          </Button>
        </div>
        <ContextStrip context={res.request} />
      </Panel>

      {/* B. Autonomous Clarification Banner */}
      {res.clarificationRequired && res.clarificationQuestion && (
        <Panel className="border-l-4 border-l-amber-500 bg-amber-50/70 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl space-y-1.5">
              <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-amber-900 uppercase">
                <AlertTriangle className="size-4" />
                Autonomous Clarification Required
              </p>
              <p className="text-sm font-medium text-amber-950">{res.clarificationQuestion}</p>
            </div>
            {res.missingCriticalFields?.includes("vibration_level") && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Provide operating vibration level"
                  value={form.vibration}
                  onChange={(e) => updateForm({ vibration: e.target.value as Vibration })}
                  className="h-9 rounded-md border border-amber-300 bg-white px-2.5 text-xs font-semibold text-[#172033]"
                >
                  {VIBRATION_LEVELS.map((v) => (
                    <option key={v} value={v}>
                      Vibration: {v}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  onClick={analyze}
                  disabled={form.vibration === "Unknown" || busy}
                  className="bg-amber-700 text-white hover:bg-amber-800"
                >
                  Provide &amp; Re-analyze
                </Button>
              </div>
            )}
          </div>
        </Panel>
      )}

      {/* E. Visible Agent Investigation Panel (Actual Tool Activity) */}
      {res.investigationSteps && res.investigationSteps.length > 0 && (
        <Panel className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold tracking-wide text-[#172033] uppercase">
              <Cpu className="size-4 text-[#0f766e]" />
              Agent Investigation
            </h3>
            <span className="font-mono text-xs text-[#52637a]">
              {res.investigationSteps.length} dynamic tool calls executed
            </span>
          </div>
          <ol className="space-y-2.5">
            {res.investigationSteps.map((step, idx) => (
              <li
                key={`${step.toolName}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[#e0e7ef] bg-slate-50/70 px-3.5 py-2.5"
              >
                <div className="flex items-start gap-2.5">
                  {step.status === "clarification_needed" ? (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#0f766e]" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-[#172033]">{step.title}</p>
                    <p className="text-xs text-[#52637a]">{step.summary}</p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[#52637a]">
                  {step.toolName} · {step.durationMs}ms
                </span>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {(
          [
            ["Evaluated", res.candidates.length, "All"],
            ["Mandatory pass", passCount, "Pass"],
            ["Require verification", verifyCount, "Verify"],
            ["Hard-blocked", excluded.length, "Blocked"],
            ["Experiences recalled", res.recalledCaseIds.length, "Active"],
          ] as const
        ).map(([label, n, target]) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              setFilter(target);
              setPage(0);
            }}
            className="cursor-pointer rounded-xl border border-[#e0e7ef] bg-white p-3.5 text-left hover:border-[#2563eb]"
          >
            <b className="block font-mono text-2xl text-[#172033]">{n}</b>
            <span className="text-xs text-[#52637a]">{label}</span>
          </button>
        ))}
      </div>

      {/* Agent Decision Summary */}
      <Panel className="border-l-4 border-l-[#0f766e] p-5">
        <p className="mb-1 text-xs font-bold tracking-wide text-[#0f766e] uppercase">
          Agent decision summary
        </p>
        <h3 className="text-xl font-bold">
          {preferred
            ? `Preferred Candidate: ${preferred.part.id} ${preferred.part.revision}`
            : "No preferred candidate justified"}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#172033]">
          <EvidenceText text={res.summary} />
        </p>
        {preferred && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDrawer({ candidate: preferred })}>
              Inspect Evidence
            </Button>
            <Button
              className="bg-[#2563eb] hover:bg-blue-700"
              onClick={() => setDrawer({ candidate: preferred, tab: "Engineering Review" })}
            >
              Submit for Engineering Review
            </Button>
          </div>
        )}
      </Panel>

      {/* Candidate Comparison Table */}
      <Panel className="min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0e7ef] p-4">
          <h3 className="text-base font-bold">Candidate comparison</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Search candidates"
              placeholder="Search candidates…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              className="h-9 w-44 bg-white"
            />
            <select
              aria-label="Filter candidates"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as typeof filter);
                setPage(0);
              }}
              className="h-9 rounded-md border border-[#e0e7ef] bg-white px-2.5 text-xs font-medium"
            >
              {(["Active", "All", "Pass", "Verify", "Blocked"] as const).map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" disabled={picked.length < 2} onClick={() => setSideOpen(true)}>
              Compare ({picked.length})
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="border-b border-[#e0e7ef] bg-slate-50 text-xs text-[#52637a]">
              <tr>
                <th className="px-3 py-2.5 text-left">Select</th>
                <th className="px-3 py-2.5 text-left">Rank</th>
                <th className="px-3 py-2.5 text-left">Component</th>
                <th className="px-3 py-2.5 text-left">Compliance</th>
                <th className="px-3 py-2.5 text-left">Torque</th>
                <th className="px-3 py-2.5 text-left">Thermal</th>
                <th className="px-3 py-2.5 text-left">Voltage</th>
                <th className="px-3 py-2.5 text-left">Experiential Verdict</th>
                <th className="px-3 py-2.5 text-left">
                  <button
                    type="button"
                    onClick={() => setSortLead(!sortLead)}
                    className="inline-flex cursor-pointer items-center gap-1"
                  >
                    Lead time <ArrowUpDown className="size-3.5" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e7ef]">
              {rows.slice(page * 8, page * 8 + 8).map((c) => (
                <tr key={c.part.key} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${c.part.key}`}
                      checked={picked.includes(c.part.key)}
                      onChange={(e) =>
                        setPicked(
                          e.target.checked
                            ? [...picked, c.part.key]
                            : picked.filter((x) => x !== c.part.key),
                        )
                      }
                    />
                  </td>
                  <td className="px-3 py-2.5 font-mono">{c.rank}</td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setDrawer({ candidate: c })}
                      className="cursor-pointer font-mono font-semibold text-[#2563eb] hover:underline"
                    >
                      {c.part.id} {c.part.revision}
                    </button>
                    <div className="text-xs text-[#52637a]">{c.part.manufacturer}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge tone={c.gate.pass ? "success" : "danger"}>
                      {c.gate.pass ? "Pass" : "Blocked"}
                    </StatusBadge>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs">{c.part.torqueNm} Nm</td>
                  <td className="px-3 py-2.5 font-mono text-xs">
                    {c.part.maxTempC != null ? `${c.part.maxTempC}°C` : "Unknown"}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs">{c.part.voltage}</td>
                  <td className="px-3 py-2.5">
                    <StatusBadge
                      tone={
                        c.verdict === "proven"
                          ? "success"
                          : c.verdict === "blocked" || c.verdict === "demoted"
                            ? "danger"
                            : c.verdict === "conflicting"
                              ? "warning"
                              : "info"
                      }
                    >
                      {c.verdictLabel}
                    </StatusBadge>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs">
                    {c.part.leadTimeWeeks != null ? `${c.part.leadTimeWeeks * 7} days` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[#e0e7ef] px-4 py-2.5 text-xs text-[#52637a]">
          <span>
            {rows.length} candidates · Page {page + 1} of {Math.max(1, Math.ceil(rows.length / 8))}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={(page + 1) * 8 >= rows.length}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Panel>

      {/* Excluded Candidates */}
      <details className="rounded-xl border border-[#e0e7ef] bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold text-[#172033]">
          Excluded Candidates ({excluded.length})
        </summary>
        <div className="mt-3 space-y-2">
          {excluded.map((c) => (
            <div
              key={c.part.key}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e0e7ef] pt-2 text-xs"
            >
              <span>
                <b className="font-mono">{c.part.id} {c.part.revision}</b> ·{" "}
                {c.gate.violations.join(" ")}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDrawer({ candidate: c, tab: "Technical Compliance" })}
              >
                Inspect exclusion
              </Button>
            </div>
          ))}
        </div>
      </details>

      {drawer && (
        <CandidateDrawer
          candidate={drawer.candidate}
          initialTab={drawer.tab ?? "Overview"}
          onClose={() => setDrawer(null)}
        />
      )}

      {sideOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45">
          <div className="flex h-dvh w-full max-w-[600px] flex-col border-l border-[#e0e7ef] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e0e7ef] px-5 py-3">
              <h3 className="text-base font-bold">Selected alternatives</h3>
              <button
                type="button"
                onClick={() => setSideOpen(false)}
                className="rounded-md p-1.5 text-[#52637a] hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="overflow-auto p-5">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#e0e7ef]">
                    <th className="py-2 text-left">Attribute</th>
                    {res.candidates
                      .filter((c) => picked.includes(c.part.key))
                      .map((c) => (
                        <th key={c.part.key} className="py-2 text-left font-mono">
                          {c.part.id} {c.part.revision}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0e7ef]">
                  <tr>
                    <td className="py-2 font-medium">Gate</td>
                    {res.candidates
                      .filter((c) => picked.includes(c.part.key))
                      .map((c) => (
                        <td key={c.part.key} className="py-2">
                          {c.gate.pass ? "Pass" : "Blocked"}
                        </td>
                      ))}
                  </tr>
                  <tr>
                    <td className="py-2 font-medium">Verdict</td>
                    {res.candidates
                      .filter((c) => picked.includes(c.part.key))
                      .map((c) => (
                        <td key={c.part.key} className="py-2">
                          {c.verdictLabel}
                        </td>
                      ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
