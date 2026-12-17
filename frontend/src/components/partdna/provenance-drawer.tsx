import { CheckCircle2, History, ShieldAlert, XCircle } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { evaluateSpecGate } from "@/services/partdnaEngine";
import { usePartDna } from "@/state/partdna-store";

import { CaseIdPill, OutcomeBadge, PartLabel, StatusBadge, formatDate } from "./bits";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-foreground">{children}</dd>
    </div>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mt-6 mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {children}
    </h3>
  );
}

export function ProvenanceDrawer() {
  const { drawerCaseId, openCase, memories, parts, assets, facilities } = usePartDna();
  const memory = memories.find((m) => m.caseId === drawerCaseId);
  const part = memory ? parts.find((p) => p.key === memory.partKey) : undefined;
  const asset = memory ? assets.find((a) => a.id === memory.assetId) : undefined;
  const facility = memory ? facilities.find((f) => f.id === memory.facilityId) : undefined;
  const supersededBy = memory ? memories.filter((m) => m.supersedes === memory.caseId) : [];
  const gate = memory && part ? evaluateSpecGate(part, memory.context) : undefined;

  return (
    <Sheet open={drawerCaseId !== null} onOpenChange={(open) => !open && openCase(null)}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-base">{drawerCaseId}</span>
            {memory && <OutcomeBadge outcome={memory.outcome} verified={memory.verified} />}
          </SheetTitle>
          <SheetDescription>
            Provenance record from Hindsight Memory. Every claim PartDNA makes links back to a
            record like this one.
          </SheetDescription>
        </SheetHeader>

        {!memory ? (
          <p className="mt-6 rounded-md border border-border bg-muted p-4 text-sm text-muted-foreground">
            This case is not in the current memory bank. It may have been removed by the demo flow.
            Use “Reset demo data” in the sidebar to restore the sample memories.
          </p>
        ) : (
          <div className="mt-2">
            {!memory.verified && (
              <div className="mt-4 flex gap-2 rounded-md border border-warning/45 bg-warning/15 p-3 text-sm text-warning-strong">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                <p>
                  Quarantined: this is an unverified field report. It is stored for traceability but
                  is not used as an established fact in recommendations.
                </p>
              </div>
            )}

            <Heading>Case</Heading>
            <dl className="divide-y divide-border rounded-md border border-border px-3">
              <Row label="Date">{formatDate(memory.date)}</Row>
              <Row label="Facility">{facility?.label ?? memory.facilityId}</Row>
              <Row label="Asset">
                {asset?.name ?? "Unknown asset"}{" "}
                <span className="font-mono text-xs text-muted-foreground">({memory.assetId})</span>
              </Row>
              <Row label="Part">{part ? <PartLabel part={part} /> : memory.partKey}</Row>
              <Row label="Observed for">{memory.observationDays} days</Row>
              <Row label="Outcome">{memory.headline}</Row>
              <Row label="Approving engineer">{memory.engineer}</Row>
              {memory.supersedes && (
                <Row label="Supersedes">
                  <CaseIdPill caseId={memory.supersedes} />
                </Row>
              )}
              {supersededBy.length > 0 && (
                <Row label="Corrected by">
                  <span className="flex flex-wrap gap-1.5">
                    {supersededBy.map((m) => (
                      <CaseIdPill key={m.caseId} caseId={m.caseId} />
                    ))}
                  </span>
                </Row>
              )}
            </dl>

            <Heading>Operating context</Heading>
            <div className="flex flex-wrap gap-1.5">
              {[
                `${memory.context.ambientTempC}°C`,
                memory.context.dutyCycle,
                `${memory.context.vibration} Vibration`,
                `${memory.context.requiredTorqueNm} Nm`,
                memory.context.voltage,
                memory.context.environment,
              ].map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-border bg-secondary px-2 py-0.5 font-mono text-xs text-secondary-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>

            <Heading>Work-order notes</Heading>
            <p className="rounded-md border border-border bg-muted/60 p-3 text-sm leading-relaxed text-foreground">
              {memory.notes || "No notes were recorded."}
            </p>

            <Heading>Deterministic spec snapshot</Heading>
            {gate ? (
              <div className="rounded-md border border-border">
                <div className="flex items-center justify-between border-b border-border px-3 py-2">
                  <span className="text-sm text-muted-foreground">Gate result at install</span>
                  <StatusBadge tone={gate.pass ? "success" : "danger"}>
                    {gate.pass ? "SPEC PASS" : "HARD BLOCK"}
                  </StatusBadge>
                </div>
                <ul className="divide-y divide-border">
                  {gate.checks.map((check) => (
                    <li
                      key={check.label}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-sm"
                    >
                      <span className="min-w-0">
                        <span className="text-foreground">{check.label}</span>
                        <span className="block font-mono text-xs text-muted-foreground">
                          required {check.required} · rated {check.rated}
                        </span>
                      </span>
                      {check.pass ? (
                        <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Pass" />
                      ) : (
                        <XCircle className="size-4 shrink-0 text-destructive" aria-label="Fail" />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Part is no longer in the registry.</p>
            )}

            <Heading>Later queries that recalled this memory</Heading>
            {memory.recalledBy.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not recalled by any query yet.</p>
            ) : (
              <ul className="space-y-2">
                {[...memory.recalledBy].reverse().map((entry, index) => (
                  <li
                    key={`${entry.date}-${index}`}
                    className="flex gap-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm"
                  >
                    <History className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block text-foreground">{entry.query}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {formatDate(entry.date)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
