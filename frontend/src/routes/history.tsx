import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useState } from "react";

import { Panel, StatusBadge } from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/history")({
  head: () => ({ meta: [{ title: "Assessment History — PartDNA AI" }] }),
  component: HistoryPage,
});

function HistoryPage() {
  const { memories, openCase, selectAsset } = usePartDna();
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  const rows = memories.filter((m) =>
    `${m.caseId} ${m.partKey} ${m.assetId} ${m.notes}`.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Assessment History</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Browse recorded substitution cases and reopen provenance or target assets.
        </p>
      </div>
      <Panel className="space-y-4 p-4">
        <Input
          placeholder="Search case ID, asset, or component…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-sm bg-white"
        />
        <div className="divide-y divide-border">
          {rows.map((m) => (
            <div key={m.caseId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-mono text-sm font-semibold">
                  {m.caseId} · {m.partKey.replace("|", " ")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {m.assetId} · {m.date} · {m.observationDays} days observed
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge tone={m.verified ? "info" : "warning"}>
                  {m.verified ? "Verified" : "Quarantined"}
                </StatusBadge>
                <Button size="sm" variant="outline" onClick={() => openCase(m.caseId)}>
                  Inspect
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    selectAsset(m.assetId);
                    void navigate({ to: "/studio" });
                  }}
                >
                  Re-assess <ArrowRight className="ml-1 size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

