import { createFileRoute } from "@tanstack/react-router";

import { Panel, StatusBadge } from "@/components/partdna/bits";
import { API_BASE } from "@/services/partdnaApi";
import { usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings — PartDNA AI" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { backendHealth, facilities, assets, parts } = usePartDna();

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Settings &amp; Environment</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Live backend, PostgreSQL, and Hindsight connectivity status.
        </p>
      </div>

      <Panel className="space-y-3 p-5 text-sm">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Backend Endpoint</span>
          <span className="font-mono text-xs text-muted-foreground">{API_BASE}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold">API Status</span>
          <StatusBadge tone={backendHealth.connected ? "success" : "danger"}>
            {backendHealth.status}
          </StatusBadge>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold">Hindsight Memory Source</span>
          <StatusBadge
            tone={backendHealth.memorySource === "hindsight_cloud" ? "info" : "warning"}
          >
            {backendHealth.memorySource}
          </StatusBadge>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold">Database Status</span>
          <span className="font-mono text-xs">{backendHealth.databaseStatus}</span>
        </div>
        <div className="flex items-center justify-between border-t border-border pt-3">
          <span className="font-semibold">Loaded Registry</span>
          <span className="font-mono text-xs">
            {facilities.length} facilities · {assets.length} assets · {parts.length} candidate parts
          </span>
        </div>
      </Panel>
    </div>
  );
}

