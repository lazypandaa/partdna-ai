import { createFileRoute, useNavigate as useRouterNavigate } from "@tanstack/react-router";
import { ArrowRight, ArrowUpDown, X } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";

import {
  Panel,
  RevisionPill,
  StatusBadge,
  leadTimeLabel,
  type Tone,
} from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePartDna } from "@/state/partdna-store";

const searchSchema = z.object({ tab: z.string().optional() });

export const Route = createFileRoute("/registry")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Asset & Component Registry — PartDNA AI" },
      {
        name: "description",
        content:
          "Browse equipment, engineering specifications, and component obsolescence exposure across facilities.",
      },
    ],
  }),
  component: RegistryPage,
});

function lifecycleTone(lifecycle: string): Tone {
  const l = lifecycle.toLowerCase();
  if (l.includes("active")) return "success";
  if (l.includes("superseded")) return "warning";
  if (l.includes("obsolete") || l.includes("end")) return "danger";
  return "info";
}

const mono = "font-mono text-[13px]";

function RegistryPage() {
  const { assets, parts, obsoleteComponents, facilities, memories, selectAsset } = usePartDna();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const routerNavigate = useRouterNavigate();

  const tab =
    search.tab === "parts"
      ? "parts"
      : search.tab === "obsolescence"
        ? "obsolescence"
        : "assets";

  const [query, setQuery] = useState("");
  const [reverse, setReverse] = useState(false);
  const [page, setPage] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const matchingAssets = useMemo(() => {
    const list = assets.filter((a) =>
      `${a.id} ${a.name} ${a.obsoletePartId} ${a.facilityId} ${a.environment}`
        .toLowerCase()
        .includes(q),
    );
    return reverse ? [...list].reverse() : list;
  }, [assets, q, reverse]);

  const matchingParts = useMemo(() => {
    const list = parts.filter((p) =>
      `${p.key} ${p.id} ${p.revision} ${p.manufacturer} ${p.lifecycle}`
        .toLowerCase()
        .includes(q),
    );
    return reverse ? [...list].reverse() : list;
  }, [parts, q, reverse]);

  const matchingObsolete = useMemo(() => {
    const list = obsoleteComponents.filter((o) =>
      `${o.id} ${o.name} ${o.status}`.toLowerCase().includes(q),
    );
    return reverse ? [...list].reverse() : list;
  }, [obsoleteComponents, q, reverse]);

  const totalCount =
    tab === "parts"
      ? matchingParts.length
      : tab === "obsolescence"
        ? matchingObsolete.length
        : matchingAssets.length;

  const pageSize = 10;
  const detailAsset = assets.find((a) => a.id === detailId);
  const detailPart = parts.find((p) => p.key === detailId);

  const handleAssess = (assetId: string) => {
    setDetailId(null);
    selectAsset(assetId);
    void routerNavigate({ to: "/studio" });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Asset &amp; Component Registry</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Browse plant equipment, candidate drive specifications, and component obsolescence exposure.
        </p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setPage(0);
          setQuery("");
          void navigate({
            to: ".",
            replace: true,
            search: (prev) => ({
              ...prev,
              tab: value === "assets" ? undefined : value,
            }),
          });
        }}
        className="mx-auto max-w-[1600px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="assets">Assets ({assets.length})</TabsTrigger>
            <TabsTrigger value="parts">Components ({parts.length})</TabsTrigger>
            <TabsTrigger value="obsolescence">
              Obsolescence ({obsoleteComponents.length})
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-2">
            <Input
              aria-label="Search registry"
              placeholder="Search registry…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              className="h-9 w-52 bg-white"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setReverse(!reverse);
                setPage(0);
              }}
            >
              <ArrowUpDown className="mr-1 size-3.5" /> Sort
            </Button>
          </div>
        </div>

        <TabsContent value="assets">
          <Panel className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Asset</TableHead>
                  <TableHead>Facility</TableHead>
                  <TableHead>Obsolete Part</TableHead>
                  <TableHead>Duty &amp; Ambient</TableHead>
                  <TableHead>Torque / Voltage</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {matchingAssets.slice(page * pageSize, (page + 1) * pageSize).map((asset) => {
                  const facility = facilities.find((f) => f.id === asset.facilityId);
                  return (
                    <TableRow key={asset.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setDetailId(asset.id)}
                          className="cursor-pointer text-left font-semibold text-[#2563eb] hover:underline"
                        >
                          {asset.name}
                        </button>
                        <div className="font-mono text-xs text-muted-foreground">{asset.id}</div>
                      </TableCell>
                      <TableCell>{facility?.name ?? asset.facilityId}</TableCell>
                      <TableCell className={mono}>{asset.obsoletePartId}</TableCell>
                      <TableCell className={mono}>
                        {asset.dutyCycle} · {asset.ambientTempC}°C
                      </TableCell>
                      <TableCell className={mono}>
                        {asset.requiredTorqueNm} Nm · {asset.voltage}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-[#2563eb]"
                          onClick={() => handleAssess(asset.id)}
                        >
                          Assess <ArrowRight className="ml-1 size-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>

        <TabsContent value="parts">
          <Panel className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Component</TableHead>
                  <TableHead>Revision</TableHead>
                  <TableHead>Manufacturer</TableHead>
                  <TableHead>Voltage</TableHead>
                  <TableHead>Max Temp</TableHead>
                  <TableHead>Torque</TableHead>
                  <TableHead>Lead Time</TableHead>
                  <TableHead>Lifecycle</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {matchingParts.slice(page * pageSize, (page + 1) * pageSize).map((part) => (
                  <TableRow key={part.key}>
                    <TableCell className={`${mono} font-semibold`}>{part.id}</TableCell>
                    <TableCell>
                      <RevisionPill revision={part.revision} />
                    </TableCell>
                    <TableCell>{part.manufacturer}</TableCell>
                    <TableCell className={mono}>{part.voltage}</TableCell>
                    <TableCell className={mono}>
                      {part.maxTempC != null ? `${part.maxTempC}°C` : "Unknown"}
                    </TableCell>
                    <TableCell className={mono}>{part.torqueNm} Nm</TableCell>
                    <TableCell>{leadTimeLabel(part)}</TableCell>
                    <TableCell>
                      <StatusBadge tone={lifecycleTone(part.lifecycle)}>
                        {part.lifecycle}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => setDetailId(part.key)}>
                        Details
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>

        <TabsContent value="obsolescence">
          <Panel className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Obsolete Part ID</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Affected Assets</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {matchingObsolete.slice(page * pageSize, (page + 1) * pageSize).map((obs) => {
                  const affected = assets.filter((a) => a.obsoletePartId === obs.id);
                  return (
                    <TableRow key={obs.id}>
                      <TableCell className={`${mono} font-semibold`}>{obs.id}</TableCell>
                      <TableCell>{obs.name}</TableCell>
                      <TableCell>
                        <StatusBadge tone="danger">{obs.status}</StatusBadge>
                      </TableCell>
                      <TableCell className={mono}>
                        {affected.length} {affected.length === 1 ? "asset" : "assets"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Panel>
        </TabsContent>
      </Tabs>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{totalCount} records</span>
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
            disabled={(page + 1) * pageSize >= totalCount}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {/* Details Drawer */}
      {detailId && (detailAsset || detailPart) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45">
          <div className="flex h-dvh w-full max-w-[520px] flex-col border-l border-border bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h3 className="text-base font-bold">
                {detailAsset?.name ?? `${detailPart?.id} ${detailPart?.revision}`}
              </h3>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setDetailId(null)}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
              {detailAsset && (
                <>
                  <p className="font-mono text-xs text-muted-foreground">
                    {detailAsset.id} · Obsolete: {detailAsset.obsoletePartId}
                  </p>
                  <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                    <div>
                      <span className="text-xs text-muted-foreground">Duty Cycle</span>
                      <p className="font-mono font-semibold">{detailAsset.dutyCycle}</p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Ambient Temp</span>
                      <p className="font-mono font-semibold">{detailAsset.ambientTempC}°C</p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Required Torque</span>
                      <p className="font-mono font-semibold">{detailAsset.requiredTorqueNm} Nm</p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Voltage</span>
                      <p className="font-mono font-semibold">{detailAsset.voltage}</p>
                    </div>
                  </div>
                  <Button className="w-full" onClick={() => handleAssess(detailAsset.id)}>
                    Start Replacement Assessment
                  </Button>
                </>
              )}
              {detailPart && (
                <>
                  <p className="text-muted-foreground">
                    {detailPart.manufacturer} · {detailPart.revision}
                  </p>
                  <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                    <div>
                      <span className="text-xs text-muted-foreground">Voltage</span>
                      <p className="font-mono font-semibold">{detailPart.voltage}</p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Max Temp</span>
                      <p className="font-mono font-semibold">
                        {detailPart.maxTempC != null ? `${detailPart.maxTempC}°C` : "Unknown"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Rated Torque</span>
                      <p className="font-mono font-semibold">{detailPart.torqueNm} Nm</p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Lifecycle</span>
                      <p className="font-semibold">{detailPart.lifecycle}</p>
                    </div>
                  </div>
                  {detailPart.revisionNote && (
                    <p className="rounded-lg border border-border p-3 text-xs leading-relaxed">
                      {detailPart.revisionNote}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {memories.filter((m) => m.partKey === detailPart.key).length} associated
                    observations in Hindsight memory.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
