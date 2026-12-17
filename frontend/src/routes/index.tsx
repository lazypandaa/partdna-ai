import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  Box,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Panel, StatusBadge } from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Command Center — PartDNA AI" },
      {
        name: "description",
        content:
          "Industrial Intelligence Command Center: monitor asset replacement risks, prevent repeat failures, and launch Replacement Studio assessments.",
      },
    ],
  }),
  component: CommandCenterPage,
});

function Blueprint() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 570 210"
      className="pointer-events-none absolute top-0 right-0 h-full w-[56%] opacity-70 max-sm:hidden"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern id="blueprint-grid" width="19" height="19" patternUnits="userSpaceOnUse">
          <path d="M19 0H0v19" fill="none" stroke="#46739b" strokeOpacity=".32" strokeWidth=".7" />
        </pattern>
        <linearGradient id="grid-fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".34" stopColor="white" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <mask id="motor-fade">
          <rect width="570" height="210" fill="url(#grid-fade)" />
        </mask>
      </defs>
      <g mask="url(#motor-fade)">
        <rect width="570" height="210" fill="url(#blueprint-grid)" />
        <g fill="none" stroke="#4cafbf" strokeWidth="1.05" strokeLinejoin="round">
          <path
            strokeDasharray="4 5"
            opacity=".65"
            d="M44 169 485 47M148 190h353M211 14v177M425 14v177M132 48h380"
          />
          <path
            opacity=".65"
            d="M172 175 429 100l45 32-247 68z M172 175v8l55 23 247-68v-6m-247 68v6 M219 161l1-23 30-8 11 21m123-37 4-23 21-7 17 17"
          />
          <path
            fill="#102942"
            d="M230 71 396 25c27-8 54 6 67 31s4 48-20 56l-166 48z"
          />
          <ellipse cx="413" cy="69" rx="51" ry="40" transform="rotate(45 413 69)" />
          {Array.from({ length: 7 }, (_, i) => (
            <path
              key={i}
              d={`M${234 + i * 4} ${73 + i * 11} ${393 + i * 5} ${29 + i * 10} q11 -3 16 1 l-163 46`}
            />
          ))}
          <ellipse
            cx="252"
            cy="115"
            rx="53"
            ry="42"
            transform="rotate(49 252 115)"
            fill="#132d44"
          />
          <ellipse cx="252" cy="115" rx="43" ry="34" transform="rotate(49 252 115)" />
          <ellipse cx="252" cy="115" rx="27" ry="21" transform="rotate(49 252 115)" />
          <path
            fill="#173850"
            d="m181 128 65-18c9-2 16 10 11 16l-68 19z"
          />
          <ellipse
            cx="184"
            cy="137"
            rx="10"
            ry="8"
            transform="rotate(55 184 137)"
            fill="#173850"
          />
          <path
            fill="#15334d"
            d="m284 59 57-16 30 15v23l-55 15-32-16z m0 0 32 16 55-17m-55 17v21 m-21-37 47-13 22 12-48 13z"
          />
          {[
            [226, 88],
            [271, 93],
            [276, 140],
            [230, 135],
            [428, 36],
            [448, 87],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="3" />
          ))}
          <path opacity=".7" d="M124 147h36m-32-4v8 M467 61h52m-6-4v8M290 23h55m-50-3v6" />
        </g>
        <g fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#83c4d0">
          <text x="104" y="140">
            A-01
          </text>
          <text x="477" y="54">
            DRIVE END
          </text>
          <text x="356" y="181">
            FIG 01 / DRIVE ASSEMBLY
          </text>
        </g>
      </g>
    </svg>
  );
}

function priorityOf(ambientTempC: number, dutyCycle: string) {
  if (ambientTempC >= 45 || (ambientTempC >= 40 && dutyCycle.toLowerCase().includes("continuous"))) {
    return "Critical" as const;
  }
  if (ambientTempC >= 38 || dutyCycle.toLowerCase().includes("continuous")) {
    return "High" as const;
  }
  return "Standard" as const;
}

function CommandCenterPage() {
  const navigate = useNavigate();
  const {
    facilities,
    assets,
    obsoleteComponents,
    memories,
    pending,
    facilityId,
    selectAsset,
    openCase,
    backendHealth,
    reconsiderations,
  } = usePartDna();

  const [scopeAll, setScopeAll] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState<"All" | "Critical" | "High" | "Standard">(
    "All",
  );
  const [sortDesc, setSortDesc] = useState(true);
  const [facilityFilter, setFacilityFilter] = useState<string>("");

  const scopedAssets = useMemo(
    () =>
      assets.filter(
        (a) =>
          (scopeAll || a.facilityId === facilityId) &&
          (!facilityFilter || a.facilityId === facilityFilter),
      ),
    [assets, scopeAll, facilityId, facilityFilter],
  );

  const criticalCount = useMemo(
    () => scopedAssets.filter((a) => priorityOf(a.ambientTempC, a.dutyCycle) === "Critical").length,
    [scopedAssets],
  );

  const verifiedMemories = useMemo(() => memories.filter((m) => m.verified), [memories]);
  const quarantinedMemories = useMemo(() => memories.filter((m) => !m.verified), [memories]);
  const failureMemories = useMemo(
    () =>
      verifiedMemories.filter(
        (m) => m.outcome === "failure_overheat" || m.outcome === "failure_wear",
      ),
    [verifiedMemories],
  );

  const filteredAssets = useMemo(() => {
    const list = scopedAssets.filter(
      (a) => priorityFilter === "All" || priorityOf(a.ambientTempC, a.dutyCycle) === priorityFilter,
    );
    return [...list].sort((a, b) =>
      sortDesc ? b.ambientTempC - a.ambientTempC : a.ambientTempC - b.ambientTempC,
    );
  }, [scopedAssets, priorityFilter, sortDesc]);

  const dutyBuckets = ["Continuous 24/7", "Heavy Intermittent", "Light Duty"] as const;

  const metrics = [
    {
      name: "Assets monitored",
      value: scopedAssets.length,
      detail: `${criticalCount} critical priority`,
      icon: Activity,
      tone: "bg-blue-50 text-blue-700",
      onClick: () => {
        setPriorityFilter("All");
        setFacilityFilter("");
        document.getElementById("attention")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      },
    },
    {
      name: "Obsolete components",
      value: obsoleteComponents.length,
      detail: "Requiring replacement",
      icon: Box,
      tone: "bg-amber-50 text-amber-800",
      onClick: () => void navigate({ to: "/registry" }),
    },
    {
      name: "Pending outcomes",
      value: pending.length,
      detail: "Awaiting field feedback",
      icon: Clock,
      tone: "bg-indigo-50 text-indigo-700",
      onClick: () => void navigate({ to: "/feedback" }),
    },
    {
      name: "Verified experiences",
      value: verifiedMemories.length,
      detail:
        backendHealth.memorySource === "hindsight_cloud"
          ? "Hindsight Cloud synced"
          : "Local verified memory",
      icon: ShieldCheck,
      tone: "bg-teal-50 text-teal-800",
      onClick: () => void navigate({ to: "/timeline" }),
    },
    {
      name: "Quarantined reports",
      value: quarantinedMemories.length,
      detail: "Excluded from recall",
      icon: ShieldAlert,
      tone: "bg-slate-100 text-slate-700",
      onClick: () => void navigate({ to: "/timeline" }),
    },
  ];

  const handleAssessAsset = (assetId: string) => {
    selectAsset(assetId);
    void navigate({ to: "/studio" });
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Industrial Intelligence Command Center
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor replacement risks across facilities, inspect verified Hindsight lessons, and launch
            Replacement Studio assessments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={scopeAll ? "default" : "outline"}
            size="sm"
            onClick={() => setScopeAll(true)}
          >
            All Facilities ({assets.length})
          </Button>
          <Button
            variant={!scopeAll ? "default" : "outline"}
            size="sm"
            onClick={() => setScopeAll(false)}
          >
            Active Facility
          </Button>
        </div>
      </div>

      {/* Operational Briefing Hero Banner */}
      <section className="relative isolate overflow-hidden rounded-xl border border-[#203952] bg-[#101f34] px-6 py-5 text-white sm:px-7">
        <Blueprint />
        <div className="relative max-w-[600px]">
          <p className="mb-2 flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-[#82e4d6] uppercase">
            <span className="size-2 rounded-full bg-[#56d4c4]" />
            Operational briefing
          </p>
          <h3 className="text-2xl leading-tight font-bold tracking-tight">
            {criticalCount > 0
              ? `${criticalCount} critical high-duty ${criticalCount === 1 ? "asset requires" : "assets require"} attention`
              : "All monitored assets within nominal thermal bands"}
          </h3>
          <p className="mt-2 max-w-[520px] text-sm leading-relaxed text-[#c5d3e5]">
            Hindsight holds {verifiedMemories.length} engineer-verified outcomes across{" "}
            {facilities.length} plants ({failureMemories.length} verified failure patterns flagged).
            Review experiential evidence in Replacement Studio before approving candidates.
          </p>
          <button
            type="button"
            onClick={() => {
              setPriorityFilter(criticalCount > 0 ? "Critical" : "All");
              setFacilityFilter("");
              document
                .getElementById("attention")
                ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }}
            className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#83ecdf] hover:text-white"
          >
            Review priority assets <ArrowRight className="size-4" />
          </button>
        </div>
      </section>

      {/* D. Recommendation Reconsideration Alert */}
      {reconsiderations.length > 0 && (
        <Panel className="border-l-4 border-l-amber-600 bg-amber-50/70 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-amber-900 uppercase">
                <AlertTriangle className="size-4" />
                Recommendation Reconsideration Advised ({reconsiderations.length})
              </p>
              {reconsiderations.slice(0, 2).map((r) => (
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
            <Button
              size="sm"
              variant="outline"
              onClick={() => void navigate({ to: "/history" })}
            >
              Review Affected Cases
            </Button>
          </div>
        </Panel>
      )}

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {metrics.map((m) => (
          <button
            key={m.name}
            type="button"
            onClick={m.onClick}
            className="group flex min-w-0 cursor-pointer flex-col rounded-xl border border-border bg-card p-3.5 text-left shadow-xs transition-colors hover:border-primary/50"
          >
            <span className="flex w-full items-center justify-between">
              <span className={cn("grid size-8 place-items-center rounded-lg", m.tone)}>
                <m.icon className="size-4" />
              </span>
              <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-primary" />
            </span>
            <span className="mt-2 text-2xl leading-tight font-bold tracking-tight tabular-nums">
              {m.value}
            </span>
            <span className="mt-1 text-sm font-semibold text-foreground">{m.name}</span>
            <span className="mt-0.5 text-xs text-muted-foreground">{m.detail}</span>
          </button>
        ))}
      </div>

      {/* Attention Table + What Your Organization Has Learned */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2.1fr)_minmax(320px,1fr)]">
        <Panel id="attention" className="min-w-0 overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold tracking-tight">Requires Your Attention</h3>
                <StatusBadge tone="danger">{scopedAssets.length} assets</StatusBadge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Select any asset to launch Replacement Studio with pre-filled operating context
              </p>
            </div>
            <div className="flex items-center gap-2">
              {facilityFilter && (
                <Button variant="ghost" size="sm" onClick={() => setFacilityFilter("")}>
                  Clear facility filter
                </Button>
              )}
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(e.target.value as "All" | "Critical" | "High" | "Standard")
                }
                className="h-9 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
              >
                <option value="All">All priorities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Standard">Standard</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">
                    <button
                      type="button"
                      onClick={() => setSortDesc(!sortDesc)}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                    >
                      Priority <ArrowUpDown className="size-3.5" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-left font-semibold">Asset / Obsolete Part</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Facility</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Operating Context</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredAssets.map((asset) => {
                  const prio = priorityOf(asset.ambientTempC, asset.dutyCycle);
                  const fac = facilities.find((f) => f.id === asset.facilityId);
                  return (
                    <tr key={asset.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={
                            prio === "Critical"
                              ? "danger"
                              : prio === "High"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {prio}
                        </StatusBadge>
                      </td>
                      <td className="min-w-[180px] px-4 py-3">
                        <div className="font-semibold text-foreground">{asset.name}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {asset.id} · {asset.obsoletePartId}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {fac?.name ?? asset.facilityId}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-foreground">
                        {asset.ambientTempC}°C · {asset.requiredTorqueNm} Nm · {asset.dutyCycle}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleAssessAsset(asset.id)}
                          className="inline-flex cursor-pointer items-center gap-1 font-semibold text-primary hover:underline"
                        >
                          Assess <ArrowRight className="size-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredAssets.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      No assets match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              Showing {filteredAssets.length} of {scopedAssets.length} assets
            </span>
            <button
              type="button"
              onClick={() => void navigate({ to: "/registry" })}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold text-primary hover:underline"
            >
              View registry <ArrowRight className="size-3.5" />
            </button>
          </div>
        </Panel>

        {/* What Your Organization Has Learned */}
        <Panel className="overflow-hidden border-t-[3px] border-t-teal-600 p-0">
          <div className="flex items-start gap-3 border-b border-border bg-teal-50/70 p-4 dark:bg-teal-950/20">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-100 text-teal-800">
              <Sparkles className="size-4" />
            </span>
            <div>
              <h3 className="text-base font-bold tracking-tight">
                What Your Organization Has Learned
              </h3>
              <p className="mt-0.5 text-xs text-teal-800 dark:text-teal-300">
                Hindsight verified experiential intelligence
              </p>
            </div>
          </div>

          <div className="divide-y divide-border">
            {verifiedMemories.slice(0, 4).map((m) => {
              const isFail = m.outcome === "failure_overheat" || m.outcome === "failure_wear";
              return (
                <article key={m.caseId} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-teal-800 dark:text-teal-300">
                      {m.partKey.replace("|", " ")}
                    </span>
                    <StatusBadge tone={isFail ? "warning" : m.supersedes ? "info" : "success"}>
                      {isFail ? "Risk pattern" : m.supersedes ? "Revision fix" : "Verified"}
                    </StatusBadge>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-foreground">{m.headline}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {m.notes}
                  </p>
                  <button
                    type="button"
                    onClick={() => openCase(m.caseId)}
                    className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    Inspect {m.caseId} <ArrowRight className="size-3" />
                  </button>
                </article>
              );
            })}
          </div>
          <div className="border-t border-border px-4 py-2.5">
            <button
              type="button"
              onClick={() => void navigate({ to: "/timeline" })}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Explore memory intelligence <ArrowRight className="size-3.5" />
            </button>
          </div>
        </Panel>
      </div>

      {/* Facility Risk Overview + Recent Learning */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel className="p-4">
          <h3 className="text-base font-bold">Facility risk overview</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Click a facility row to filter the attention queue above.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 text-left font-semibold">Facility</th>
                  {dutyBuckets.map((d) => (
                    <th key={d} className="px-2 py-2 text-center font-semibold">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {facilities.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 pr-3 font-medium text-foreground">{f.name}</td>
                    {dutyBuckets.map((d) => {
                      const hits = assets.filter(
                        (a) => a.facilityId === f.id && a.dutyCycle === d,
                      );
                      const hasCrit = hits.some(
                        (a) => priorityOf(a.ambientTempC, a.dutyCycle) === "Critical",
                      );
                      return (
                        <td key={d} className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setScopeAll(true);
                              setFacilityFilter(f.id);
                              document
                                .getElementById("attention")
                                ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                            }}
                            className={cn(
                              "h-9 w-full cursor-pointer rounded-md font-mono text-xs font-semibold",
                              hasCrit
                                ? "bg-red-100 text-red-900"
                                : hits.length > 0
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-muted text-muted-foreground",
                            )}
                          >
                            {hits.length}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="p-4">
          <h3 className="text-base font-bold">Recent organizational learning</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Latest verified and quarantined outcome records
          </p>
          <div className="mt-2 divide-y divide-border">
            {memories.slice(0, 4).map((m) => (
              <button
                key={m.caseId}
                type="button"
                onClick={() => openCase(m.caseId)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 py-2.5 text-left text-sm hover:text-primary"
              >
                <StatusBadge tone={m.verified ? "info" : "warning"}>
                  {m.verified ? "Verified" : "Quarantined"}
                </StatusBadge>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-mono text-xs font-semibold">{m.caseId}</span> ·{" "}
                  {m.partKey.replace("|", " ")} ({m.observationDays}d)
                </span>
                {!m.verified && <AlertTriangle className="size-4 shrink-0 text-amber-600" />}
                <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
