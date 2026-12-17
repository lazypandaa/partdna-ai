import { createFileRoute } from "@tanstack/react-router";
import { GitBranch, RotateCcw, Search } from "lucide-react";
import { z } from "zod";

import {
  CaseIdPill,
  OutcomeBadge,
  Panel,
  PartLabel,
  SelectField,
  StatusBadge,
  formatDate,
} from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { MemoryRecord } from "@/services/partdnaTypes";
import { usePartDna } from "@/state/partdna-store";

const searchSchema = z.object({
  q: z.string().optional(),
  facility: z.string().optional(),
  part: z.string().optional(),
  outcome: z.string().optional(),
  verification: z.string().optional(),
});

export const Route = createFileRoute("/timeline")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Memory Timeline — PartDNA AI" },
      {
        name: "description",
        content:
          "Browse every outcome retained in Hindsight Memory, with filters and full provenance for each Case ID.",
      },
      { property: "og:title", content: "Memory Timeline — PartDNA AI" },
      {
        property: "og:description",
        content: "Every retained outcome, newest first, with full Case ID provenance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MemoryTimelinePage,
});

const ALL = "all";

function dotClass(memory: MemoryRecord) {
  if (!memory.verified) return "bg-warning";
  if (memory.outcome === "success") return "bg-success";
  if (memory.outcome === "inconclusive") return "bg-warning";
  return "bg-destructive";
}

function MemoryTimelinePage() {
  const { memories, facilities, parts, assets, openCase, resetDemoData } = usePartDna();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const setFilter = (key: keyof z.infer<typeof searchSchema>, value: string) =>
    void navigate({
      to: ".",
      replace: true,
      search: (prev) => ({ ...prev, [key]: value === ALL || value === "" ? undefined : value }),
    });

  const supersededIds = new Set(memories.flatMap((m) => (m.supersedes ? [m.supersedes] : [])));
  const partIds = [...new Set(parts.map((p) => p.id))].sort();
  const q = (search.q ?? "").trim().toLowerCase();

  const visible = memories
    .filter((m) => {
      const part = parts.find((p) => p.key === m.partKey);
      const asset = assets.find((a) => a.id === m.assetId);
      if (search.facility && m.facilityId !== search.facility) return false;
      if (search.part && part?.id !== search.part) return false;
      if (search.verification === "verified" && !m.verified) return false;
      if (search.verification === "unverified" && m.verified) return false;
      if (search.outcome === "success" && m.outcome !== "success") return false;
      if (
        search.outcome === "failure" &&
        m.outcome !== "failure_overheat" &&
        m.outcome !== "failure_wear"
      )
        return false;
      if (search.outcome === "corrected" && !m.supersedes && !supersededIds.has(m.caseId))
        return false;
      if (q) {
        const haystack = [
          m.caseId,
          part?.id,
          part?.revision,
          asset?.name,
          m.assetId,
          m.headline,
          m.notes,
          m.engineer,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.caseId.localeCompare(a.caseId));

  const filtersActive = Object.values(search).some((value) => value !== undefined);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Panel className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            aria-label="Search memories"
            value={search.q ?? ""}
            onChange={(event) => setFilter("q", event.target.value)}
            placeholder="Search case, part, notes…"
            className="h-9 bg-card pl-9"
          />
        </div>
        <SelectField
          id="filter-facility"
          label="Facility filter"
          value={search.facility ?? ALL}
          onChange={(value) => setFilter("facility", value)}
          options={[
            { value: ALL, label: "All facilities" },
            ...facilities.map((f) => ({ value: f.id, label: f.name })),
          ]}
        />
        <SelectField
          id="filter-part"
          label="Part ID"
          value={search.part ?? ALL}
          onChange={(value) => setFilter("part", value)}
          options={[
            { value: ALL, label: "All parts" },
            ...partIds.map((id) => ({ value: id, label: id })),
          ]}
        />
        <SelectField
          id="filter-outcome"
          label="Outcome Type"
          value={search.outcome ?? ALL}
          onChange={(value) => setFilter("outcome", value)}
          options={[
            { value: ALL, label: "All outcomes" },
            { value: "success", label: "Success" },
            { value: "failure", label: "Failure" },
            { value: "corrected", label: "Corrected/Superseded" },
          ]}
        />
        <SelectField
          id="filter-verification"
          label="Verification Status"
          value={search.verification ?? ALL}
          onChange={(value) => setFilter("verification", value)}
          options={[
            { value: ALL, label: "Any verification" },
            { value: "verified", label: "Engineer Verified" },
            { value: "unverified", label: "Unverified (Quarantined)" },
          ]}
        />
      </Panel>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        Showing <span className="font-semibold text-foreground">{visible.length}</span> of{" "}
        {memories.length} memories, newest first. Select one to see its full provenance.
      </p>

      {visible.length === 0 ? (
        <Panel className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <p className="text-sm text-muted-foreground">
            {memories.length === 0
              ? "The memory bank is empty. The demo flow emptied it to show how PartDNA behaves with no field history."
              : "No memories match these filters."}
          </p>
          {memories.length === 0 ? (
            <Button variant="outline" onClick={resetDemoData}>
              <RotateCcw /> Restore sample memories
            </Button>
          ) : (
            filtersActive && (
              <Button
                variant="outline"
                onClick={() => void navigate({ to: ".", replace: true, search: {} })}
              >
                Clear filters
              </Button>
            )
          )}
        </Panel>
      ) : (
        <ol className="relative space-y-4 pl-8 before:absolute before:top-2 before:bottom-2 before:left-[0.6875rem] before:w-px before:bg-border">
          {visible.map((memory) => {
            const part = parts.find((p) => p.key === memory.partKey);
            const facility = facilities.find((f) => f.id === memory.facilityId);
            const asset = assets.find((a) => a.id === memory.assetId);
            const correctedBy = memories.filter((m) => m.supersedes === memory.caseId);
            const tags = [
              `${memory.context.ambientTempC}°C`,
              memory.context.dutyCycle === "Continuous 24/7"
                ? "24/7 Duty"
                : memory.context.dutyCycle,
              `${memory.context.vibration} Vibration`,
              memory.context.environment,
            ];
            return (
              <li key={memory.caseId} className="relative">
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-5 -left-8 ml-[0.3125rem] size-3.5 rounded-full border-2 border-background ring-1 ring-border",
                    dotClass(memory),
                  )}
                />
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`Open provenance for ${memory.caseId}`}
                  onClick={() => openCase(memory.caseId)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openCase(memory.caseId);
                    }
                  }}
                  className="cursor-pointer rounded-lg border border-border bg-card p-4 shadow-xs transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <time
                      dateTime={memory.date}
                      className="font-mono text-xs text-muted-foreground"
                    >
                      {formatDate(memory.date)}
                    </time>
                    <span className="rounded border border-primary/30 bg-primary/8 px-1.5 py-px font-mono text-xs font-semibold text-memory-strong">
                      {memory.caseId}
                    </span>
                    <span className="text-sm text-muted-foreground">{facility?.label}</span>
                    <span className="ml-auto">
                      <OutcomeBadge outcome={memory.outcome} verified={memory.verified} />
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {part && <PartLabel part={part} />}
                    <span className="text-sm text-foreground">{memory.headline}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {asset?.name} <span className="font-mono text-xs">({memory.assetId})</span>
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-border bg-secondary px-2 py-0.5 font-mono text-[11px] text-secondary-foreground"
                      >
                        {tag}
                      </span>
                    ))}
                    {!memory.verified && <StatusBadge tone="warning">Quarantined</StatusBadge>}
                    {memory.supersedes && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan/45 bg-cyan/10 py-0.5 pr-1 pl-2.5 text-xs font-semibold text-cyan-strong">
                        <GitBranch className="size-3" />
                        Supersedes <CaseIdPill caseId={memory.supersedes} />
                      </span>
                    )}
                    {correctedBy.map((m) => (
                      <span
                        key={m.caseId}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted py-0.5 pr-1 pl-2.5 text-xs font-semibold text-muted-foreground"
                      >
                        Corrected for a later revision by <CaseIdPill caseId={m.caseId} />
                      </span>
                    ))}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
