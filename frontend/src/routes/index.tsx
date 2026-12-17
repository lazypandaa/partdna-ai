import { createFileRoute } from "@tanstack/react-router";
import { BrainCircuit, CheckCircle2, Database, Loader2, ScanSearch, Sparkles } from "lucide-react";

import { CandidateCard } from "@/components/partdna/candidate-card";
import {
  EvidenceText,
  FieldLabel,
  Panel,
  SelectField,
  StatusBadge,
  type Tone,
} from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  DUTY_CYCLES,
  ENVIRONMENTS,
  STATUS_LABELS,
  VIBRATION_LEVELS,
  VOLTAGES,
  type AnalysisStatus,
  type DutyCycle,
  type Environment,
  type Voltage,
} from "@/services/partdnaTypes";
import { usePartDna, type AnalysisPhase } from "@/state/partdna-store";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Case Intake & Analysis — PartDNA AI" },
      {
        name: "description",
        content:
          "Request a substitute for an obsolete drive module and get spec-gated, memory-backed recommendations with Case ID provenance.",
      },
      { property: "og:title", content: "Case Intake & Analysis — PartDNA AI" },
      {
        property: "og:description",
        content:
          "Spec-gated, memory-backed spare-part substitution recommendations with Case ID provenance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CaseIntakePage,
});

const TEMP_MIN = 15;
const TEMP_MAX = 65;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const STEPS = [
  { icon: Database, label: "Running Deterministic Spec Gate (PostgreSQL)..." },
  { icon: BrainCircuit, label: "Recalling Experiential Memory (Hindsight)..." },
  { icon: Sparkles, label: "Synthesizing Evidence Brief (Reflect)..." },
];

const STATUS_TONE: Record<AnalysisStatus, Tone> = {
  evidence: "success",
  conflicting: "warning",
  uncertain: "warning",
  memory_off: "neutral",
};

function AdvisoryStrip() {
  return (
    <p className="rounded-b-lg border-t border-warning/40 bg-warning/15 px-4 py-2 text-xs font-medium text-warning-strong">
      Advisory Only: PartDNA does not authorize physical installation. Human engineering approval is
      required.
    </p>
  );
}

function ProgressSteps({ phase }: { phase: AnalysisPhase }) {
  return (
    <Panel>
      <ol className="space-y-3 p-5" aria-live="polite">
        {STEPS.map((step, index) => {
          const number = index + 1;
          const done = phase > number;
          const active = phase === number;
          return (
            <li
              key={step.label}
              className={cn(
                "flex items-center gap-3 text-sm",
                done
                  ? "text-success-strong"
                  : active
                    ? "text-foreground"
                    : "text-muted-foreground/60",
              )}
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full border",
                  done
                    ? "border-success/40 bg-success/10"
                    : active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-muted",
                )}
              >
                {done ? (
                  <CheckCircle2 className="size-4" />
                ) : active ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <step.icon className="size-4" />
                )}
              </span>
              <span className={cn(active && "font-medium")}>{step.label}</span>
            </li>
          );
        })}
      </ol>
      <AdvisoryStrip />
    </Panel>
  );
}

function IntakeFormCard() {
  const {
    facilityId,
    facilities,
    obsoleteComponents,
    assets,
    form,
    updateForm,
    selectAsset,
    selectObsoleteComponent,
    analyze,
    phase,
  } = usePartDna();
  const facility = facilities.find((f) => f.id === facilityId);
  const assetOptions = assets
    .filter((a) => a.facilityId === facilityId && a.obsoletePartId === form.obsoletePartId)
    .map((a) => ({ value: a.id, label: `${a.name} (${a.id})` }));
  const busy = phase > 0;
  const ready = form.assetId !== "" && form.requiredTorqueNm > 0;

  return (
    <Panel>
      <header className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-foreground">
          Obsolete Component Substitution Request
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {facility?.label}. Choosing an asset fills in its usual operating conditions.
        </p>
      </header>
      <form
        className="space-y-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !busy) analyze();
        }}
      >
        <div>
          <FieldLabel htmlFor="obsolete-component">Obsolete Component</FieldLabel>
          <SelectField
            id="obsolete-component"
            label="Obsolete Component"
            value={form.obsoletePartId}
            onChange={selectObsoleteComponent}
            options={obsoleteComponents.map((c) => ({
              value: c.id,
              label: `${c.name} (${c.status})`,
            }))}
          />
        </div>
        <div>
          <FieldLabel htmlFor="target-asset">Target Asset</FieldLabel>
          <SelectField
            id="target-asset"
            label="Target Asset"
            value={form.assetId}
            onChange={selectAsset}
            options={assetOptions}
            placeholder="No asset at this facility uses this component"
          />
        </div>

        <fieldset className="rounded-md border border-border p-4">
          <legend className="px-1.5 text-xs font-semibold tracking-wide text-foreground uppercase">
            Operating Context
          </legend>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            <div>
              <FieldLabel htmlFor="duty-cycle">Duty Cycle</FieldLabel>
              <SelectField
                id="duty-cycle"
                label="Duty Cycle"
                value={form.dutyCycle}
                onChange={(value) => updateForm({ dutyCycle: value as DutyCycle })}
                options={DUTY_CYCLES.map((d) => ({ value: d, label: d }))}
              />
            </div>
            <div>
              <FieldLabel htmlFor="ambient-temp">Ambient Temp (°C)</FieldLabel>
              <Input
                id="ambient-temp"
                type="number"
                inputMode="numeric"
                min={TEMP_MIN}
                max={TEMP_MAX}
                value={form.ambientTempC}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value) && event.target.value !== "") {
                    updateForm({ ambientTempC: clamp(Math.round(value), TEMP_MIN, TEMP_MAX) });
                  }
                }}
                className="h-9 bg-card font-mono"
              />
            </div>
            <div className="col-span-2 -mt-1">
              <Slider
                aria-label="Ambient temperature"
                min={TEMP_MIN}
                max={TEMP_MAX}
                step={1}
                value={[form.ambientTempC]}
                onValueChange={(values) => {
                  const value = values[0];
                  if (value !== undefined) updateForm({ ambientTempC: value });
                }}
              />
              <div className="mt-1.5 flex justify-between font-mono text-[11px] text-muted-foreground">
                <span>{TEMP_MIN}°C</span>
                <span>{TEMP_MAX}°C</span>
              </div>
            </div>
            <div className="col-span-2">
              <FieldLabel>Vibration Level</FieldLabel>
              <div
                role="radiogroup"
                aria-label="Vibration Level"
                className="grid grid-cols-3 overflow-hidden rounded-md border border-input"
              >
                {VIBRATION_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={form.vibration === level}
                    onClick={() => updateForm({ vibration: level })}
                    className={cn(
                      "h-9 cursor-pointer border-r border-input px-1 text-sm font-medium transition-colors last:border-r-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset",
                      form.vibration === level
                        ? "bg-primary text-primary-foreground"
                        : "bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    )}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="required-torque">Required Torque (Nm)</FieldLabel>
              <Input
                id="required-torque"
                type="number"
                inputMode="numeric"
                min={1}
                max={1000}
                value={form.requiredTorqueNm || ""}
                onChange={(event) =>
                  updateForm({
                    requiredTorqueNm: clamp(Math.round(Number(event.target.value) || 0), 0, 1000),
                  })
                }
                className="h-9 bg-card font-mono"
              />
            </div>
            <div>
              <FieldLabel htmlFor="voltage">Voltage Requirement</FieldLabel>
              <SelectField
                id="voltage"
                label="Voltage Requirement"
                value={form.voltage}
                onChange={(value) => updateForm({ voltage: value as Voltage })}
                options={VOLTAGES.map((v) => ({ value: v, label: v }))}
              />
            </div>
            <div className="col-span-2">
              <FieldLabel htmlFor="environment">Environment</FieldLabel>
              <SelectField
                id="environment"
                label="Environment"
                value={form.environment}
                onChange={(value) => updateForm({ environment: value as Environment })}
                options={ENVIRONMENTS.map((e) => ({ value: e, label: e }))}
              />
            </div>
          </div>
        </fieldset>

        <div>
          <FieldLabel htmlFor="notes">Additional Notes (optional)</FieldLabel>
          <Textarea
            id="notes"
            rows={3}
            maxLength={500}
            value={form.notes}
            onChange={(event) => updateForm({ notes: event.target.value })}
            placeholder="Anything the reviewing engineer should know"
            className="bg-card"
          />
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={!ready || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <ScanSearch />}
          {busy ? "Analyzing…" : "Analyze & Recall Substitutions"}
        </Button>
      </form>
    </Panel>
  );
}

function RecommendationColumn() {
  const { analysis, phase, assets, facilities, memoryOn } = usePartDna();

  if (phase > 0) return <ProgressSteps phase={phase} />;

  if (!analysis) {
    return (
      <Panel>
        <div className="flex flex-col items-center px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <BrainCircuit className="size-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-foreground">
            Recommendation & Evidence Brief
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Fill in the request and press “Analyze & Recall Substitutions”. Each candidate is
            checked against hard specs first, then against what actually happened in past
            installations.
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            Hindsight Memory is currently {memoryOn ? "ON" : "OFF"}.
          </p>
        </div>
        <AdvisoryStrip />
      </Panel>
    );
  }

  const asset = assets.find((a) => a.id === analysis.request.assetId);
  const facility = facilities.find((f) => f.id === analysis.request.facilityId);

  return (
    <div className="space-y-4">
      <Panel>
        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles className="size-4 text-primary" />
              Agent Reflection Summary
            </h2>
            <StatusBadge tone={STATUS_TONE[analysis.status]} className="px-3 py-1 text-sm">
              {STATUS_LABELS[analysis.status]}
            </StatusBadge>
          </div>
          <p className="mt-3 text-[15px] leading-relaxed text-foreground" data-testid="summary">
            <EvidenceText text={analysis.summary} />
          </p>
          <p className="mt-3 font-mono text-xs text-muted-foreground">
            {facility?.name} · {asset?.name ?? analysis.request.assetId} ({analysis.request.assetId}
            ) · {analysis.request.ambientTempC}°C · {analysis.request.dutyCycle} ·{" "}
            {analysis.request.voltage} · {analysis.request.requiredTorqueNm} Nm
          </p>
        </div>
        <AdvisoryStrip />
      </Panel>

      {analysis.candidates.map((candidate) => (
        <CandidateCard key={candidate.part.key} candidate={candidate} />
      ))}
    </div>
  );
}

function CaseIntakePage() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,38fr)_minmax(0,62fr)]">
      <IntakeFormCard />
      <RecommendationColumn />
    </div>
  );
}
