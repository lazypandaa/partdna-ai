import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus, X } from "lucide-react";
import { useState } from "react";

import { Panel, StatusBadge } from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OUTCOME_LABELS, type Outcome } from "@/services/partdnaTypes";
import { usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/feedback")({
  head: () => ({
    meta: [
      { title: "Outcome Feedback — PartDNA AI" },
      {
        name: "description",
        content:
          "Close the learning loop with post-installation performance and engineer-verified Hindsight retention.",
      },
    ],
  }),
  component: OutcomeFeedbackPage,
});

function OutcomeFeedbackPage() {
  const navigate = useNavigate();
  const {
    assets,
    parts,
    pending,
    memories,
    feedback,
    updateFeedback,
    loadPendingIntoFeedback,
    startNewFeedbackCase,
    retain,
    retaining,
    openCase,
    reconsiderations,
  } = usePartDna();

  const [drawerOpen, setDrawerOpen] = useState(false);

  const verifiedCount = memories.filter((m) => m.verified).length;
  const successCount = memories.filter((m) => m.outcome === "success").length;
  const failCount = memories.filter(
    (m) => m.outcome === "failure_overheat" || m.outcome === "failure_wear",
  ).length;
  const quarantinedCount = memories.filter((m) => !m.verified).length;

  const kpis = [
    ["Pending follow-up", pending.length],
    ["Successful outcomes", successCount],
    ["Failed outcomes", failCount],
    ["Verified & retained", verifiedCount],
    ["Quarantined reports", quarantinedCount],
    ["Total records", memories.length],
  ] as const;

  const handleOpenPending = (caseId: string) => {
    loadPendingIntoFeedback(caseId);
    setDrawerOpen(true);
  };

  const handleOpenNew = async () => {
    await startNewFeedbackCase();
    setDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await retain();
    setDrawerOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Outcome Feedback</h2>
          <p className="mt-1 text-sm text-[#52637a]">
            Close the learning loop with observed replacement performance. Only engineer-verified
            outcomes are retained in Hindsight.
          </p>
        </div>
        <Button onClick={() => void handleOpenNew()} className="bg-[#2563eb] hover:bg-blue-700">
          <Plus className="mr-1.5 size-4" /> Record Replacement Outcome
        </Button>
      </div>

      {/* D. Recommendation Reconsideration Alerts */}
      {reconsiderations.length > 0 && (
        <Panel className="border-l-4 border-l-amber-600 bg-amber-50/70 p-4">
          <p className="text-xs font-bold tracking-wide text-amber-900 uppercase">
            Recommendation Reconsideration Advised
          </p>
          <div className="mt-1 space-y-1">
            {reconsiderations.map((r) => (
              <p key={r.triggerCaseId} className="text-sm text-amber-950">
                {r.message}{" "}
                <button
                  type="button"
                  onClick={() => openCase(r.triggerCaseId)}
                  className="cursor-pointer font-mono text-xs font-semibold underline"
                >
                  Inspect {r.triggerCaseId}
                </button>
              </p>
            ))}
          </div>
        </Panel>
      )}

      {/* 6 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map(([label, n]) => (
          <Panel key={label} className="p-4">
            <p className="font-mono text-2xl font-bold text-[#172033]">{n}</p>
            <p className="mt-0.5 text-xs text-[#52637a]">{label}</p>
          </Panel>
        ))}
      </div>

      {/* Pending Follow-ups */}
      <Panel className="min-w-0 overflow-hidden">
        <div className="border-b border-[#e0e7ef] p-4">
          <h3 className="text-base font-bold">Pending Post-Installation Follow-Ups</h3>
          <p className="mt-0.5 text-xs text-[#52637a]">
            Approved substitutions awaiting field observation and verification.
          </p>
        </div>
        {pending.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="border-b border-[#e0e7ef] bg-slate-50 text-xs text-[#52637a]">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Case ID</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Component</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Asset</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Approved By</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e0e7ef]">
                {pending.map((p) => (
                  <tr key={p.caseId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold">{p.caseId}</td>
                    <td className="px-4 py-3 font-mono">{p.partKey.replace("|", " ")}</td>
                    <td className="px-4 py-3 font-mono text-xs">{p.assetId}</td>
                    <td className="px-4 py-3 text-xs text-[#52637a]">
                      {p.engineer} · {p.approvedOn}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => handleOpenPending(p.caseId)}>
                        Log Outcome
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 text-center text-sm text-[#52637a]">
            All approved cases have recorded outcomes.
          </div>
        )}
      </Panel>

      {/* Recorded Outcomes */}
      <Panel className="min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0e7ef] p-4">
          <div>
            <h3 className="text-base font-bold">Recorded Replacement Outcomes</h3>
            <p className="mt-0.5 text-xs text-[#52637a]">
              Verified records are retained in Hindsight; unverified reports are quarantined.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void navigate({ to: "/timeline" })}>
            Open Memory Intelligence →
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="border-b border-[#e0e7ef] bg-slate-50 text-xs text-[#52637a]">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Case ID</th>
                <th className="px-4 py-2.5 text-left font-semibold">Component</th>
                <th className="px-4 py-2.5 text-left font-semibold">Observed Outcome</th>
                <th className="px-4 py-2.5 text-left font-semibold">Verification</th>
                <th className="px-4 py-2.5 text-left font-semibold">Retention</th>
                <th className="px-4 py-2.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e7ef]">
              {memories.slice(0, 12).map((m) => (
                <tr key={m.caseId} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-semibold">{m.caseId}</td>
                  <td className="px-4 py-3 font-mono text-xs">{m.partKey.replace("|", " ")}</td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      tone={
                        m.outcome === "success"
                          ? "success"
                          : m.outcome === "inconclusive"
                            ? "neutral"
                            : "danger"
                      }
                    >
                      {OUTCOME_LABELS[m.outcome]}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={m.verified ? "info" : "warning"}>
                      {m.verified ? "Engineer Verified" : "Quarantined"}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#52637a]">
                    {m.verified ? "Retained in Hindsight" : "Excluded from recall"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="ghost" onClick={() => openCase(m.caseId)}>
                      View result
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Record Replacement Outcome Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45">
          <div className="flex h-dvh w-full max-w-[560px] flex-col border-l border-[#e0e7ef] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e0e7ef] px-5 py-3">
              <h3 className="text-base font-bold">Record Replacement Outcome</h3>
              <button
                type="button"
                aria-label="Close panel"
                onClick={() => !retaining && setDrawerOpen(false)}
                className="rounded-md p-1.5 text-[#52637a] hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
              <label className="grid gap-1 text-xs font-semibold">
                Case ID
                <Input
                  required
                  value={feedback.caseId}
                  onChange={(e) => updateFeedback({ caseId: e.target.value })}
                  className="font-mono"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-xs font-semibold">
                  Asset
                  <select
                    value={feedback.assetId}
                    onChange={(e) => updateFeedback({ assetId: e.target.value })}
                    className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-2.5 text-sm"
                  >
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.id})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold">
                  Replacement Part
                  <select
                    value={feedback.partKey}
                    onChange={(e) => updateFeedback({ partKey: e.target.value })}
                    className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-2.5 font-mono text-sm"
                  >
                    {parts.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.id} {p.revision}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-xs font-semibold">
                  Observation Duration (days)
                  <Input
                    required
                    type="number"
                    min={0}
                    value={feedback.observationDays}
                    onChange={(e) =>
                      updateFeedback({ observationDays: Number(e.target.value) || 0 })
                    }
                    className="font-mono"
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold">
                  Observed Outcome
                  <select
                    value={feedback.outcome}
                    onChange={(e) => updateFeedback({ outcome: e.target.value as Outcome })}
                    className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-2.5 text-sm"
                  >
                    {(Object.keys(OUTCOME_LABELS) as Outcome[]).map((k) => (
                      <option key={k} value={k}>
                        {OUTCOME_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="grid gap-1 text-xs font-semibold">
                Verification Status
                <select
                  value={feedback.verified ? "verified" : "unverified"}
                  onChange={(e) => updateFeedback({ verified: e.target.value === "verified" })}
                  className="h-10 rounded-lg border border-[#e0e7ef] bg-white px-2.5 text-sm"
                >
                  <option value="verified">Engineer Verified (Retain in Hindsight)</option>
                  <option value="unverified">Unverified Field Report (Quarantine in Postgres)</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Field Notes &amp; Root Cause
                <textarea
                  required
                  rows={4}
                  value={feedback.notes}
                  onChange={(e) => updateFeedback({ notes: e.target.value })}
                  placeholder="Describe thermal stability, vibration readings, or failure mode…"
                  className="rounded-lg border border-[#e0e7ef] p-2.5 text-sm"
                />
              </label>
              <Button type="submit" disabled={retaining} className="w-full bg-[#2563eb] hover:bg-blue-700">
                {retaining ? "Retaining…" : "Save & Retain Outcome"}
              </Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
