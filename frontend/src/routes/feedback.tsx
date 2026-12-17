import { createFileRoute } from "@tanstack/react-router";
import {
  CheckCircle2,
  CircleHelp,
  ClipboardCheck,
  Flame,
  Loader2,
  Save,
  Waves,
} from "lucide-react";
import { useEffect } from "react";

import {
  FieldLabel,
  Panel,
  PartLabel,
  SelectField,
  StatusBadge,
  formatDate,
} from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { inferSupersedes } from "@/services/partdnaEngine";
import { OUTCOME_LABELS, type Outcome } from "@/services/partdnaTypes";
import { contextOfAsset, usePartDna } from "@/state/partdna-store";

export const Route = createFileRoute("/feedback")({
  head: () => ({
    meta: [
      { title: "Outcome Feedback — PartDNA AI" },
      {
        name: "description",
        content:
          "Record what happened after installation and retain the verified outcome to Hindsight Memory.",
      },
      { property: "og:title", content: "Outcome Feedback — PartDNA AI" },
      {
        property: "og:description",
        content: "Close the loop: retain verified post-installation outcomes to Hindsight Memory.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OutcomeFeedbackPage,
});

const NEW_CASE = "__new__";
const DURATIONS = [14, 30, 60, 90, 180];

const OUTCOME_CARDS: { value: Outcome; icon: typeof Flame; active: string }[] = [
  {
    value: "success",
    icon: CheckCircle2,
    active: "border-success bg-success/10 text-success-strong",
  },
  {
    value: "failure_overheat",
    icon: Flame,
    active: "border-destructive bg-destructive/10 text-destructive-strong",
  },
  {
    value: "failure_wear",
    icon: Waves,
    active: "border-destructive bg-destructive/10 text-destructive-strong",
  },
  {
    value: "inconclusive",
    icon: CircleHelp,
    active: "border-warning bg-warning/15 text-warning-strong",
  },
];

function OutcomeFeedbackPage() {
  const {
    pending,
    parts,
    assets,
    facilities,
    memories,
    feedback,
    updateFeedback,
    loadPendingIntoFeedback,
    startNewFeedbackCase,
    retain,
    retaining,
  } = usePartDna();

  // Today's date depends on the visitor's clock, so it is filled in after the page loads.
  useEffect(() => {
    if (!feedback.date) updateFeedback({ date: new Date().toISOString().slice(0, 10) });
  }, [feedback.date, updateFeedback]);

  const part = parts.find((p) => p.key === feedback.partKey);
  const asset = assets.find((a) => a.id === feedback.assetId);
  const facility = facilities.find((f) => f.id === asset?.facilityId);
  const isPending = pending.some((p) => p.caseId === feedback.caseId);

  const caseOptions = [
    ...pending.map((p) => ({ value: p.caseId, label: `${p.caseId} — pending follow-up` })),
    ...(feedback.caseId && !isPending ? [{ value: feedback.caseId, label: feedback.caseId }] : []),
    { value: NEW_CASE, label: "+ New case (no pending follow-up)" },
  ];

  const supersedes = inferSupersedes(
    {
      caseId: feedback.caseId,
      partKey: feedback.partKey,
      outcome: feedback.outcome,
      verified: feedback.verified,
    },
    { parts, memories },
  );

  const payload = {
    operation: "retain",
    memory_bank: "partdna-substitutions",
    case_id: feedback.caseId,
    facility: facility?.label ?? null,
    asset: { id: feedback.assetId, name: asset?.name ?? null },
    asset_context: {
      duty_cycle: feedback.context.dutyCycle,
      ambient_temp_c: feedback.context.ambientTempC,
      vibration: feedback.context.vibration,
      required_torque_nm: feedback.context.requiredTorqueNm,
      voltage: feedback.context.voltage,
      environment: feedback.context.environment,
    },
    part: { id: part?.id ?? null, revision: part?.revision ?? null },
    outcome: feedback.outcome,
    outcome_label: OUTCOME_LABELS[feedback.outcome],
    observation_days: feedback.observationDays,
    observed_on: feedback.date || null,
    verification_status: feedback.verified ? "engineer_verified" : "unverified_field_report",
    promote_to_established_fact: feedback.verified,
    quarantined: !feedback.verified,
    supersedes: supersedes ?? null,
    field_notes: feedback.notes,
  };

  const canRetain = feedback.caseId !== "" && !!part && !!asset && feedback.date !== "";

  return (
    <div className="space-y-6">
      <section aria-labelledby="pending-heading">
        <div className="mb-3 flex items-center gap-2">
          <h2 id="pending-heading" className="text-sm font-semibold text-foreground">
            Pending Post-Installation Follow-ups
          </h2>
          <StatusBadge tone="warning">{pending.length}</StatusBadge>
        </div>
        {pending.length === 0 ? (
          <Panel className="p-5 text-sm text-muted-foreground">
            No follow-ups are waiting. Approve a candidate on Case Intake & Analysis to open one.
          </Panel>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {pending.map((item) => {
              const itemPart = parts.find((p) => p.key === item.partKey);
              const itemAsset = assets.find((a) => a.id === item.assetId);
              const selected = item.caseId === feedback.caseId;
              return (
                <button
                  key={item.caseId}
                  type="button"
                  onClick={() => loadPendingIntoFeedback(item.caseId)}
                  aria-pressed={selected}
                  className={cn(
                    "w-72 shrink-0 cursor-pointer rounded-lg border bg-card p-4 text-left shadow-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
                    selected
                      ? "border-primary ring-1 ring-primary"
                      : "border-border hover:border-primary/50",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground">
                      {item.caseId}
                    </span>
                    <StatusBadge tone="warning">Awaiting outcome</StatusBadge>
                  </div>
                  <div className="mt-2">{itemPart && <PartLabel part={itemPart} />}</div>
                  <p className="mt-1 truncate text-sm text-muted-foreground">
                    {itemAsset?.name} <span className="font-mono text-xs">({item.assetId})</span>
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Approved {formatDate(item.approvedOn)} by {item.engineer}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <Panel className="mx-auto grid max-w-6xl lg:grid-cols-2">
        <form
          className="space-y-4 p-5 lg:border-r lg:border-border"
          onSubmit={(event) => {
            event.preventDefault();
            if (canRetain && !retaining) void retain();
          }}
        >
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <ClipboardCheck className="size-4 text-primary" />
            Record Post-Installation Outcome
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="feedback-case">Case ID</FieldLabel>
              <SelectField
                id="feedback-case"
                label="Case ID"
                mono
                value={feedback.caseId}
                onChange={(value) => {
                  if (value === NEW_CASE) void startNewFeedbackCase();
                  else if (pending.some((p) => p.caseId === value)) loadPendingIntoFeedback(value);
                }}
                options={caseOptions}
              />
            </div>
            <div>
              <FieldLabel htmlFor="feedback-part">Part / Revision</FieldLabel>
              <SelectField
                id="feedback-part"
                label="Part / Revision"
                mono
                value={feedback.partKey}
                onChange={(value) => updateFeedback({ partKey: value })}
                options={parts.map((p) => ({ value: p.key, label: `${p.id} ${p.revision}` }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="feedback-asset">Installed On</FieldLabel>
              <SelectField
                id="feedback-asset"
                label="Installed On"
                value={feedback.assetId}
                onChange={(value) => {
                  const next = assets.find((a) => a.id === value);
                  if (next) updateFeedback({ assetId: value, context: contextOfAsset(next) });
                }}
                options={assets.map((a) => ({ value: a.id, label: `${a.name} (${a.id})` }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="feedback-duration">Observation Duration</FieldLabel>
              <SelectField
                id="feedback-duration"
                label="Observation Duration"
                value={String(feedback.observationDays)}
                onChange={(value) => updateFeedback({ observationDays: Number(value) })}
                options={DURATIONS.map((d) => ({ value: String(d), label: `${d} days` }))}
              />
            </div>
          </div>

          <div>
            <FieldLabel>Observed Outcome</FieldLabel>
            <div role="radiogroup" aria-label="Observed Outcome" className="grid grid-cols-2 gap-2">
              {OUTCOME_CARDS.map((card) => {
                const checked = feedback.outcome === card.value;
                return (
                  <button
                    key={card.value}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => updateFeedback({ outcome: card.value })}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
                      checked
                        ? card.active
                        : "border-input bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    )}
                  >
                    <card.icon className="size-4 shrink-0" />
                    {OUTCOME_LABELS[card.value]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="feedback-verification">Verification Status</FieldLabel>
            <SelectField
              id="feedback-verification"
              label="Verification Status"
              value={feedback.verified ? "verified" : "unverified"}
              onChange={(value) => updateFeedback({ verified: value === "verified" })}
              options={[
                { value: "verified", label: "Engineer Verified (Promotes to Hindsight)" },
                {
                  value: "unverified",
                  label: "Unverified Field Report (Quarantined — Does not become established fact)",
                },
              ]}
            />
            {!feedback.verified && (
              <p className="mt-1.5 text-xs text-warning-strong">
                This report will be stored but quarantined. It will not change recommendations.
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <div>
              <FieldLabel htmlFor="feedback-date">Date</FieldLabel>
              <Input
                id="feedback-date"
                type="date"
                value={feedback.date}
                onChange={(event) => updateFeedback({ date: event.target.value })}
                className="h-9 bg-card font-mono text-[13px]"
              />
            </div>
            <div>
              <FieldLabel htmlFor="feedback-notes">Field Notes</FieldLabel>
              <Textarea
                id="feedback-notes"
                rows={4}
                maxLength={1000}
                value={feedback.notes}
                onChange={(event) => updateFeedback({ notes: event.target.value })}
                placeholder="Work-order number, what was observed, measurements taken"
                className="bg-card"
              />
            </div>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={!canRetain || retaining}>
            {retaining ? <Loader2 className="animate-spin" /> : <Save />}
            {retaining ? "Retaining…" : "Retain to Hindsight Memory"}
          </Button>
        </form>

        <div className="flex min-w-0 flex-col border-t border-border p-5 lg:border-t-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Hindsight Retain Preview</h2>
            <StatusBadge tone={feedback.verified ? "memory" : "warning"}>
              {feedback.verified ? "Will become established fact" : "Will be quarantined"}
            </StatusBadge>
          </div>
          <p className="mb-3 text-sm text-muted-foreground">
            The exact memory that will be stored when you press Retain.
          </p>
          <pre
            data-testid="retain-preview"
            className="min-h-64 flex-1 overflow-auto rounded-md bg-sidebar p-4 font-mono text-xs leading-relaxed text-sidebar-foreground"
          >
            {JSON.stringify(payload, null, 2)}
          </pre>
        </div>
      </Panel>
    </div>
  );
}
