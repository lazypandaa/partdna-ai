import { createFileRoute } from "@tanstack/react-router";
import {
  BrainCircuit,
  CircleSlash,
  GitBranch,
  Link2,
  Loader2,
  Play,
  ShieldCheck,
  ShieldOff,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
  EvidenceText,
  Panel,
  PartLabel,
  SelectField,
  StatusBadge,
  type Tone,
} from "@/components/partdna/bits";
import { LiveLearningLab } from "@/components/partdna/live-learning-lab";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { partdnaApi } from "@/services/partdnaApi";
import type {
  AnalysisResult,
  Asset,
  ComparisonResult,
  Facility,
  Verdict,
} from "@/services/partdnaTypes";
import { contextOfAsset, usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/compare")({
  head: () => ({
    meta: [
      { title: "Memory On vs. Off — PartDNA AI" },
      {
        name: "description",
        content:
          "Side-by-side comparison of a stateless datasheet match and PartDNA with Hindsight Memory on the same substitution request.",
      },
      { property: "og:title", content: "Memory On vs. Off — PartDNA AI" },
      {
        property: "og:description",
        content:
          "See what experiential memory changes: the same request, with and without Hindsight.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ComparePage,
});

const DEFAULT_SCENARIO = "AST-PB-03";

function scenarioLabel(asset: Asset, facilities: Facility[]) {
  const facility = facilities.find((f) => f.id === asset.facilityId);
  const duty = asset.dutyCycle === "Continuous 24/7" ? "24/7 Duty" : asset.dutyCycle;
  return `${facility?.name ?? asset.facilityId} — ${asset.name} (${asset.ambientTempC}°C, ${duty})`;
}

const VERDICT_TONE: Record<Verdict, Tone> = {
  proven: "success",
  review: "cyan",
  unknown: "neutral",
  datasheet: "neutral",
  conflicting: "warning",
  demoted: "danger",
  blocked: "danger",
};

function ResultList({ result }: { result: AnalysisResult }) {
  return (
    <ol className="divide-y divide-border">
      {result.candidates.map((candidate) => {
        const blocked = candidate.verdict === "blocked";
        const top = candidate.rank === 1 && !blocked;
        const lines = candidate.evidence.filter((e) => e.tone !== "off" && e.tone !== "none");
        return (
          <li key={candidate.part.key} className={cn("px-4 py-3", top && "bg-accent/60")}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="font-mono text-xs text-muted-foreground">#{candidate.rank}</span>
              <PartLabel part={candidate.part} />
              <span className="ml-auto flex flex-wrap items-center gap-1.5">
                {top && !result.memoryEnabled && (
                  <StatusBadge tone="neutral">Top Match</StatusBadge>
                )}
                {!blocked && candidate.verdict !== "datasheet" && (
                  <StatusBadge tone={VERDICT_TONE[candidate.verdict]}>
                    {candidate.verdictLabel}
                  </StatusBadge>
                )}
                <StatusBadge tone={blocked ? "danger" : "success"} className="font-mono">
                  {blocked ? "HARD BLOCK" : "SPEC PASS"}
                </StatusBadge>
              </span>
            </div>
            {blocked && (
              <p className="mt-1.5 text-sm text-destructive-strong">
                {candidate.gate.violations.join(" ")}
              </p>
            )}
            {!result.memoryEnabled && !blocked && (
              <p className="mt-1.5 text-sm text-muted-foreground">
                {top
                  ? "Datasheet specs match and it has the shortest lead time. No field history consulted."
                  : "Datasheet specs match. No field history consulted."}
              </p>
            )}
            {lines.length > 0 && (
              <ul className="mt-1.5 space-y-1">
                {lines.map((line, index) => (
                  <li
                    key={index}
                    className={cn(
                      "text-sm leading-relaxed",
                      line.tone === "failure"
                        ? "text-destructive-strong"
                        : line.tone === "success"
                          ? "text-success-strong"
                          : line.tone === "revision"
                            ? "text-cyan-strong"
                            : line.tone === "quarantined"
                              ? "text-warning-strong"
                              : "text-muted-foreground",
                    )}
                  >
                    <EvidenceText text={line.text} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function BusinessImpactSimulator() {
  const inputs = [
    ["Annual assessments", 120],
    ["Assumed failure rate (%)", 12],
    ["Failed component cost ($)", 8500],
    ["Downtime duration (hours)", 8],
    ["Downtime cost per hour ($)", 3500],
    ["Assumed relative failure reduction (%)", 25],
    ["Annual platform cost ($)", 18000],
  ] as const;

  const [values, setValues] = useState<number[]>(inputs.map((x) => x[1]));
  const assessments = values[0] ?? 120;
  const rate = values[1] ?? 12;
  const partCost = values[2] ?? 8500;
  const hours = values[3] ?? 8;
  const rateHour = values[4] ?? 3500;
  const reduction = values[5] ?? 25;
  const platform = values[6] ?? 18000;
  const failures = ((assessments * rate) / 100) * (reduction / 100);
  const downtime = failures * hours;
  const gross = failures * partCost + downtime * rateHour;
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <Panel className="space-y-5 p-5">
      <div>
        <h2 className="text-lg font-bold">Business impact simulator</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Illustrative assumptions only. Adjust parameters to estimate avoided repeat-failure
          exposure.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {inputs.map(([label], i) => (
          <label key={label} className="grid gap-1.5 text-sm font-medium">
            {label}
            <input
              type="number"
              min={0}
              max={i === 1 || i === 5 ? 100 : undefined}
              value={values[i]}
              onChange={(e) => {
                const n = Math.max(0, Number(e.target.value));
                setValues(
                  values.map((x, j) => (j === i ? (i === 1 || i === 5 ? Math.min(100, n) : n) : x)),
                );
              }}
              className="h-10 rounded-lg border border-input bg-card px-3 font-mono text-sm"
            />
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          ["Potential failures avoided", failures.toLocaleString(undefined, { maximumFractionDigits: 1 })],
          ["Potential downtime avoided", `${downtime.toLocaleString(undefined, { maximumFractionDigits: 1 })} h`],
          ["Estimated gross avoidance", fmt(gross)],
          ["Estimated net annual benefit", fmt(gross - platform)],
        ].map(([label, val]) => (
          <div key={label} className="rounded-lg bg-[#ebf7f6] p-4">
            <p className="font-mono text-xl font-bold text-[#0f766e]">{val}</p>
            <p className="mt-1 text-xs text-[#52637a]">{label}</p>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function ComparePage() {
  const { assets, facilities, memories, resetDemoData } = usePartDna();
  const [scenarioId, setScenarioId] = useState(DEFAULT_SCENARIO);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [running, setRunning] = useState(false);
  const runId = useRef(0);

  const run = (assetId: string) => {
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) return;
    const id = ++runId.current;
    setRunning(true);
    partdnaApi
      .runComparison({
        ...contextOfAsset(asset),
        facilityId: asset.facilityId,
        assetId: asset.id,
        obsoletePartId: asset.obsoletePartId,
        notes: "",
      })
      .then((data) => {
        if (runId.current === id) setResult(data);
      })
      .catch(() => toast.error("The comparison could not be run. Please try again."))
      .finally(() => {
        if (runId.current === id) setRunning(false);
      });
  };

  // Show the default scenario straight away, and keep it current as memories change.
  const runRef = useRef(run);
  runRef.current = run;
  const scenarioRef = useRef(scenarioId);
  scenarioRef.current = scenarioId;
  useEffect(() => {
    runRef.current(scenarioRef.current);
  }, [memories]);

  const stale = result !== null && result.on.request.assetId !== scenarioId;
  const kpis = result
    ? [
        {
          icon: ShieldCheck,
          label: "Hard Constraint Violations",
          value: result.kpis.hardConstraintViolations,
          note: result.kpis.hardConstraintNote,
        },
        {
          icon: Link2,
          label: "Evidence Traceability",
          value: result.kpis.evidenceTraceability,
          note: result.kpis.evidenceNote,
        },
        {
          icon: Undo2,
          label: "Repeat Failure Prevented",
          value: result.kpis.repeatFailurePrevented,
          note: result.kpis.repeatFailureNote,
        },
        {
          icon: GitBranch,
          label: "Temporal Revision Handled",
          value: result.kpis.temporalRevisionHandled,
          note: result.kpis.temporalRevisionNote,
        },
      ]
    : [];

  return (
    <Tabs defaultValue="comparison" className="space-y-5">
      <TabsList>
        <TabsTrigger value="comparison">Comparison</TabsTrigger>
        <TabsTrigger value="live-lab">Live Learning Lab</TabsTrigger>
        <TabsTrigger value="impact">Business Impact</TabsTrigger>
        <TabsTrigger value="eval">Evaluation Results</TabsTrigger>
      </TabsList>

      <TabsContent value="comparison" className="space-y-5">
      <Panel className="flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-0 flex-1 basis-80">
          <label
            htmlFor="scenario"
            className="mb-1.5 block text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            Scenario
          </label>
          <SelectField
            id="scenario"
            label="Scenario"
            value={scenarioId}
            onChange={setScenarioId}
            options={assets.map((a) => ({ value: a.id, label: scenarioLabel(a, facilities) }))}
          />
        </div>
        <Button onClick={() => run(scenarioId)} disabled={running}>
          {running ? <Loader2 className="animate-spin" /> : <Play />}
          Run Side-by-Side Comparison
        </Button>
      </Panel>

      {memories.length === 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-warning/45 bg-warning/15 px-4 py-3 text-sm text-warning-strong">
          <TriangleAlert className="size-4 shrink-0" />
          <p className="min-w-0 flex-1">
            The memory bank is empty right now (the demo flow emptied it), so both sides look the
            same.
          </p>
          <Button size="sm" variant="outline" onClick={resetDemoData}>
            Restore sample memories
          </Button>
        </div>
      )}

      {stale && (
        <p className="text-sm text-muted-foreground">
          Showing the previous scenario. Press “Run Side-by-Side Comparison” to update.
        </p>
      )}

      {!result ? (
        <Panel className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Running the comparison…
        </Panel>
      ) : (
        <div className={cn("space-y-5 transition-opacity", running && "opacity-50")}>
          <div className="grid items-stretch gap-5 lg:grid-cols-2">
            <section
              aria-label="Stateless / Memory OFF"
              className="flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xs"
            >
              <header className="flex items-center gap-2 bg-secondary-foreground px-4 py-3 text-primary-foreground">
                <CircleSlash className="size-4" />
                <h2 className="text-sm font-semibold">Stateless / Memory OFF</h2>
              </header>
              <div className="flex-1">
                <ResultList result={result.off} />
              </div>
              <p
                className={cn(
                  "flex items-start gap-2 border-t px-4 py-3 text-sm font-medium",
                  result.risk.missedFailure
                    ? "border-destructive/30 bg-destructive/10 text-destructive-strong"
                    : "border-border bg-muted text-muted-foreground",
                )}
              >
                <ShieldOff className="mt-0.5 size-4 shrink-0" />
                {result.risk.text}
              </p>
            </section>

            <section
              aria-label="PartDNA with Hindsight Memory ON"
              className="flex flex-col overflow-hidden rounded-lg border border-primary/40 bg-card shadow-xs"
            >
              <header className="flex items-center gap-2 bg-primary px-4 py-3 text-primary-foreground">
                <BrainCircuit className="size-4" />
                <h2 className="text-sm font-semibold">PartDNA with Hindsight Memory ON</h2>
              </header>
              <div className="flex-1">
                <ResultList result={result.on} />
              </div>
              <p
                className={cn(
                  "flex items-start gap-2 border-t px-4 py-3 text-sm font-medium",
                  result.on.recalledCaseIds.length > 0
                    ? "border-success/35 bg-success/10 text-success-strong"
                    : "border-border bg-muted text-muted-foreground",
                )}
              >
                <ShieldCheck className="mt-0.5 size-4 shrink-0" />
                {result.value.text}
              </p>
            </section>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((kpi) => (
              <Panel key={kpi.label} className="p-4">
                <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <kpi.icon className="size-4 text-primary" />
                  {kpi.label}
                </p>
                <p className="mt-2 font-mono text-xl font-semibold text-foreground">{kpi.value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{kpi.note}</p>
              </Panel>
            ))}
          </div>
        </div>
      )}
      </TabsContent>

      <TabsContent value="live-lab">
        <LiveLearningLab />
      </TabsContent>

      <TabsContent value="impact">
        <BusinessImpactSimulator />
      </TabsContent>

      <TabsContent value="eval">
        <Panel className="overflow-x-auto p-5">
          <h2 className="text-lg font-bold">Architecture Benchmark (20 Held-Out Scenarios)</h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            Comparing Stateless LLM vs Conventional RAG vs PartDNA AI (Deterministic Gate + Hindsight).
          </p>
          <table className="w-full border-collapse text-sm">
            <thead className="border-y border-border bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Metric</th>
                <th className="px-4 py-2.5 text-left font-semibold">Stateless LLM</th>
                <th className="px-4 py-2.5 text-left font-semibold">Conventional RAG</th>
                <th className="px-4 py-2.5 text-left font-semibold text-[#0f766e]">PartDNA + Hindsight</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="px-4 py-3 font-medium">Hard Constraint Violations</td>
                <td className="px-4 py-3 font-mono">Occasional override</td>
                <td className="px-4 py-3 font-mono">Occasional override</td>
                <td className="px-4 py-3 font-mono font-semibold text-[#0f766e]">0% (Deterministic Gate)</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Cross-Site Failure Recall</td>
                <td className="px-4 py-3 font-mono">0%</td>
                <td className="px-4 py-3 font-mono">Mixed / unranked</td>
                <td className="px-4 py-3 font-mono font-semibold text-[#0f766e]">100% Case-ID cited</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Temporal Revision Isolation (Rev B vs Rev A)</td>
                <td className="px-4 py-3 font-mono">Not handled</td>
                <td className="px-4 py-3 font-mono">Conflates revisions</td>
                <td className="px-4 py-3 font-mono font-semibold text-[#0f766e]">Supersession-aware</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Unverified Field Report Quarantine</td>
                <td className="px-4 py-3 font-mono">None</td>
                <td className="px-4 py-3 font-mono">Pollutes chunks</td>
                <td className="px-4 py-3 font-mono font-semibold text-[#0f766e]">100% Quarantined</td>
              </tr>
            </tbody>
          </table>
        </Panel>
      </TabsContent>
    </Tabs>
  );
}
