import { createFileRoute } from "@tanstack/react-router";

import { Panel, StatusBadge } from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/reports")({
  head: () => ({ meta: [{ title: "Reports — PartDNA AI" }] }),
  component: ReportsPage,
});

function ReportsPage() {
  const { memories, openCase } = usePartDna();
  const verified = memories.filter((m) => m.verified);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Engineering Audit Reports</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Traceable post-installation evidence reports retained in Hindsight memory.
        </p>
      </div>
      <Panel className="divide-y divide-border p-4">
        {verified.slice(0, 15).map((m) => (
          <div key={m.caseId} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="font-mono text-sm font-semibold">
                {m.caseId} — {m.partKey.replace("|", " ")}
              </p>
              <p className="text-xs text-muted-foreground">{m.notes}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge tone={m.outcome === "success" ? "success" : "danger"}>
                {m.outcome}
              </StatusBadge>
              <Button size="sm" variant="outline" onClick={() => openCase(m.caseId)}>
                View Report
              </Button>
            </div>
          </div>
        ))}
      </Panel>
    </div>
  );
}

