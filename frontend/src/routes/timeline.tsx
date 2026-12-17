import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, ArrowUpDown } from "lucide-react";
import { useMemo, useState } from "react";

import { Panel, StatusBadge } from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OUTCOME_LABELS } from "@/services/partdnaTypes";
import { usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/timeline")({
  head: () => ({
    meta: [
      { title: "Memory Intelligence — PartDNA AI" },
      {
        name: "description",
        content:
          "Explore the verified experiences, revision updates, and quarantine guardrails in Hindsight memory.",
      },
    ],
  }),
  component: MemoryIntelligencePage,
});

function MemoryIntelligencePage() {
  const { memories, facilities, parts, openCase, backendHealth } = usePartDna();
  const [query, setQuery] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState("All");
  const [verificationFilter, setVerificationFilter] = useState("All");
  const [reverse, setReverse] = useState(false);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = memories.filter((m) => {
      const matchOutcome = outcomeFilter === "All" || m.outcome === outcomeFilter;
      const matchVer =
        verificationFilter === "All" ||
        (verificationFilter === "Verified" && m.verified) ||
        (verificationFilter === "Quarantined" && !m.verified);
      const matchQ =
        !q ||
        `${m.caseId} ${m.partKey} ${m.assetId} ${m.notes} ${m.date}`
          .toLowerCase()
          .includes(q);
      return matchOutcome && matchVer && matchQ;
    });
    return [...list].sort((a, b) =>
      reverse ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
    );
  }, [memories, query, outcomeFilter, verificationFilter, reverse]);

  const verifiedCount = memories.filter((m) => m.verified).length;
  const quarantinedCount = memories.filter((m) => !m.verified).length;
  const revisionUpdates = memories.filter((m) => Boolean(m.supersedes));
  const failureCount = memories.filter(
    (m) => m.outcome === "failure_overheat" || m.outcome === "failure_wear",
  ).length;

  const pageSize = 8;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Memory Intelligence</h2>
          <p className="mt-1 text-sm text-[#52637a]">
            Explore the evidence, lessons, and temporal revision updates that inform replacement
            decisions.
          </p>
        </div>
        <StatusBadge tone="info">
          {backendHealth.memorySource === "hindsight_cloud"
            ? "Hindsight Cloud Live"
            : "Verified Local Store"}
        </StatusBadge>
      </div>

      <Tabs defaultValue="library" className="space-y-5">
        <TabsList>
          <TabsTrigger value="library">Experience Library</TabsTrigger>
          <TabsTrigger value="timeline">Memory Timeline</TabsTrigger>
          <TabsTrigger value="evolution">Knowledge Evolution</TabsTrigger>
          <TabsTrigger value="analytics">Learning Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="library">
          <Panel className="min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-[#e0e7ef] p-4">
              <Input
                aria-label="Search experience library"
                placeholder="Search case, component, or failure mechanism…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                className="max-w-sm bg-white"
              />
              <select
                aria-label="Filter by outcome"
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value);
                  setPage(0);
                }}
                className="h-9 rounded-md border border-[#e0e7ef] bg-white px-2.5 text-xs font-medium"
              >
                <option value="All">All outcomes</option>
                <option value="success">Verified Success</option>
                <option value="failure_overheat">Failure — Overheating</option>
                <option value="failure_wear">Failure — Vibration/Wear</option>
                <option value="inconclusive">Inconclusive</option>
              </select>
              <select
                aria-label="Filter by verification"
                value={verificationFilter}
                onChange={(e) => {
                  setVerificationFilter(e.target.value);
                  setPage(0);
                }}
                className="h-9 rounded-md border border-[#e0e7ef] bg-white px-2.5 text-xs font-medium"
              >
                <option value="All">All verification</option>
                <option value="Verified">Engineer Verified</option>
                <option value="Quarantined">Quarantined</option>
              </select>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setReverse(!reverse);
                  setPage(0);
                }}
              >
                <ArrowUpDown className="mr-1 size-3.5" />
                {reverse ? "Oldest first" : "Newest first"}
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="border-b border-[#e0e7ef] bg-slate-50 text-xs text-[#52637a]">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Case / Component</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Observation</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Facility / Asset</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Outcome</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Duration</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Verification</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e0e7ef]">
                  {filtered.slice(page * pageSize, (page + 1) * pageSize).map((m) => {
                    const fac = facilities.find((f) => f.id === m.facilityId);
                    return (
                      <tr key={m.caseId} className="hover:bg-slate-50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openCase(m.caseId)}
                            className="cursor-pointer font-mono font-semibold text-[#2563eb] hover:underline"
                          >
                            {m.caseId}
                          </button>
                          <div className="font-mono text-xs text-[#52637a]">
                            {m.partKey.replace("|", " ")}
                          </div>
                        </td>
                        <td className="max-w-md px-4 py-3">
                          <p className="line-clamp-2 text-xs text-[#172033]">{m.notes}</p>
                          <span className="text-[11px] text-[#52637a]">{m.date}</span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div>{fac?.name ?? m.facilityId}</div>
                          <div className="font-mono text-[#52637a]">{m.assetId}</div>
                        </td>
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
                        <td className="px-4 py-3 font-mono text-xs">{m.observationDays} days</td>
                        <td className="px-4 py-3">
                          <StatusBadge tone={m.verified ? "info" : "warning"}>
                            {m.verified ? "Verified" : "Quarantined"}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="ghost" onClick={() => openCase(m.caseId)}>
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-[#e0e7ef] px-4 py-2.5 text-xs text-[#52637a]">
              <span>{filtered.length} records</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={(page + 1) * pageSize >= filtered.length}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="timeline">
          <Panel className="space-y-3 p-5">
            <h3 className="text-base font-bold">Chronological Retain &amp; Quarantine Log</h3>
            <div className="divide-y divide-[#e0e7ef]">
              {filtered.slice(0, 15).map((m) => (
                <details key={m.caseId} className="py-2.5">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                    <StatusBadge tone={m.verified ? "info" : "warning"}>
                      {m.verified ? "Retain" : "Quarantined"}
                    </StatusBadge>
                    <b className="font-mono">{m.caseId}</b>
                    <span>{m.partKey.replace("|", " ")}</span>
                    <span className="font-mono text-xs text-[#52637a]">{m.date}</span>
                  </summary>
                  <div className="mt-2 ml-4 space-y-1.5 text-xs text-[#52637a]">
                    <p className="text-[#172033]">{m.notes}</p>
                    <p>
                      Asset: {m.assetId} · Observed: {m.observationDays} days · Engineer: {m.engineer}
                    </p>
                    <Button size="sm" variant="ghost" onClick={() => openCase(m.caseId)}>
                      Inspect provenance <ArrowRight className="ml-1 size-3.5" />
                    </Button>
                  </div>
                </details>
              ))}
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="evolution">
          <Panel className="space-y-4 p-5">
            <h3 className="text-base font-bold">Temporal Revision &amp; Supersession Tracking</h3>
            {revisionUpdates.length > 0 ? (
              <div className="space-y-3">
                {revisionUpdates.map((m) => (
                  <article key={m.caseId} className="border-l-2 border-[#0f766e] pl-4">
                    <span className="font-mono text-xs text-[#52637a]">
                      {m.date} · {m.partKey.replace("|", " ")} supersedes {m.supersedes}
                    </span>
                    <p className="mt-1 text-sm font-semibold">{m.headline}</p>
                    <p className="mt-0.5 text-xs text-[#52637a]">{m.notes}</p>
                    <button
                      type="button"
                      onClick={() => openCase(m.caseId)}
                      className="mt-1.5 cursor-pointer text-xs font-semibold text-[#0f766e] hover:underline"
                    >
                      Inspect {m.caseId} →
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#52637a]">No revision supersession records loaded.</p>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ["Experiences retained", verifiedCount],
              ["Quarantined reports", quarantinedCount],
              ["Verified failure patterns", failureCount],
              ["Revision-linked updates", revisionUpdates.length],
              ["Candidate parts tracked", parts.length],
            ].map(([label, n]) => (
              <Panel key={label} className="p-4">
                <div className="font-mono text-2xl font-bold text-[#172033]">{n}</div>
                <div className="mt-0.5 text-xs text-[#52637a]">{label}</div>
              </Panel>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
