import {
  AlertOctagon,
  BrainCircuit,
  CheckCircle2,
  CircleSlash,
  GitBranch,
  Info,
  Lock,
  ShieldAlert,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { CandidateResult, EvidenceTone, Verdict } from "@/services/partdnaTypes";
import { usePartDna } from "@/state/partdna-store";

import { EvidenceText, FieldLabel, PartLabel, StatusBadge, leadTimeLabel, type Tone } from "./bits";

const EVIDENCE_STYLE: Record<EvidenceTone, { box: string; icon: typeof Info }> = {
  failure: {
    box: "border-destructive/30 bg-destructive/10 text-destructive-strong",
    icon: TriangleAlert,
  },
  success: { box: "border-success/35 bg-success/10 text-success-strong", icon: CheckCircle2 },
  revision: { box: "border-cyan/45 bg-cyan/10 text-cyan-strong", icon: GitBranch },
  quarantined: { box: "border-warning/45 bg-warning/15 text-warning-strong", icon: ShieldAlert },
  info: { box: "border-border bg-card text-muted-foreground", icon: Info },
  none: { box: "border-border bg-card text-muted-foreground", icon: Info },
  off: { box: "border-transparent bg-transparent text-muted-foreground", icon: CircleSlash },
};

const VERDICT_TONE: Record<Verdict, Tone> = {
  proven: "success",
  review: "cyan",
  unknown: "neutral",
  datasheet: "neutral",
  conflicting: "warning",
  demoted: "danger",
  blocked: "danger",
};

const APPROVE_BLOCKED_REASON = "Cannot approve a part that failed deterministic spec checks.";

function ApproveDialog({
  candidate,
  open,
  onOpenChange,
}: {
  candidate: CandidateResult;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { approve } = usePartDna();
  const [engineer, setEngineer] = useState("");
  const [rationale, setRationale] = useState("");
  const [saving, setSaving] = useState(false);
  const valid = engineer.trim().length > 1 && rationale.trim().length > 4;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Approve for Simulated Review</DialogTitle>
          <DialogDescription>
            Records your approval of{" "}
            <span className="font-mono font-semibold text-foreground">
              {candidate.part.id} {candidate.part.revision}
            </span>{" "}
            and opens a post-installation follow-up. This does not authorize physical installation.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!valid || saving) return;
            setSaving(true);
            approve(candidate.part.key, engineer.trim(), rationale.trim())
              .then(() => {
                onOpenChange(false);
                setEngineer("");
                setRationale("");
              })
              .catch(() => undefined)
              .finally(() => setSaving(false));
          }}
        >
          <div>
            <FieldLabel htmlFor="approve-engineer">Engineer Name</FieldLabel>
            <Input
              id="approve-engineer"
              value={engineer}
              onChange={(event) => setEngineer(event.target.value)}
              placeholder="e.g. R. Kulkarni"
              maxLength={80}
              autoComplete="name"
            />
          </div>
          <div>
            <FieldLabel htmlFor="approve-rationale">Rationale</FieldLabel>
            <Textarea
              id="approve-rationale"
              value={rationale}
              onChange={(event) => setRationale(event.target.value)}
              placeholder="Why is this substitution acceptable for this asset?"
              rows={4}
              maxLength={600}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || saving}>
              {saving ? "Recording…" : "Confirm Approval"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CandidateCard({ candidate }: { candidate: CandidateResult }) {
  const { analysis, memoryOn, highlightKey, decisions, setDecision } = usePartDna();
  const [dialogOpen, setDialogOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const { part, gate } = candidate;
  const decision = decisions[part.key];
  const highlighted = highlightKey === part.key;
  const blocked = !gate.pass;
  const request = analysis?.request;
  const name = `${part.id} ${part.revision}`;

  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlighted]);

  const failing = new Set(gate.checks.filter((c) => !c.pass).map((c) => c.label));
  const specs = [
    { label: "Voltage", value: part.voltage, bad: failing.has("Voltage") },
    { label: "Max Temp", value: `${part.maxTempC}°C`, bad: failing.has("Max ambient temp") },
    { label: "Torque", value: `${part.torqueNm} Nm`, bad: failing.has("Torque") },
    { label: "Lead Time", value: leadTimeLabel(part), bad: false },
  ];

  return (
    <article
      ref={ref}
      data-testid={`candidate-${part.key}`}
      aria-label={`Candidate ${name}`}
      className={cn(
        "rounded-lg border bg-card shadow-xs transition-shadow",
        blocked ? "border-destructive/40" : "border-border",
        highlighted && "ring-2 ring-cyan ring-offset-2 ring-offset-background",
        decision?.type === "rejected" && "opacity-60",
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-mono text-xs text-muted-foreground">#{candidate.rank}</span>
          <PartLabel part={part} className="[&>span:first-child]:text-base" />
          <span className="text-sm text-muted-foreground">{part.manufacturer}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!blocked && (
            <StatusBadge tone={VERDICT_TONE[candidate.verdict]}>
              {candidate.verdictLabel}
            </StatusBadge>
          )}
          <StatusBadge tone={blocked ? "danger" : "success"} className="font-mono tracking-wide">
            {blocked ? "HARD BLOCK" : "SPEC PASS"}
          </StatusBadge>
        </div>
      </header>

      <div className="space-y-3 p-4">
        {blocked && (
          <div
            role="alert"
            className="flex gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive-strong"
          >
            <AlertOctagon className="mt-0.5 size-4 shrink-0" />
            <p>
              <span className="font-semibold">Mandatory Constraint Violation:</span>{" "}
              {gate.violations.join(" ")} Hindsight memory cannot override deterministic safety/spec
              blocks.
            </p>
          </div>
        )}

        <div
          className={cn(
            "rounded-md border p-3",
            memoryOn ? "border-primary/20 bg-primary/5" : "border-border bg-muted/60",
          )}
        >
          <p
            className={cn(
              "mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase",
              memoryOn ? "text-memory-strong" : "text-muted-foreground",
            )}
          >
            <BrainCircuit className="size-3.5" />
            Hindsight Memory
          </p>
          <ul className="space-y-1.5">
            {candidate.evidence.map((item, index) => {
              const style = EVIDENCE_STYLE[item.tone];
              return (
                <li
                  key={index}
                  className={cn(
                    "flex gap-2 rounded border text-sm leading-relaxed",
                    item.tone === "off" ? "px-0 py-0" : "px-2.5 py-1.5",
                    style.box,
                  )}
                >
                  <style.icon className="mt-1 size-3.5 shrink-0" />
                  <p className="min-w-0">
                    {item.crossSite && (
                      <span className="mr-1.5 rounded bg-primary px-1.5 py-px text-[10px] font-bold tracking-wide text-primary-foreground uppercase">
                        Cross-site
                      </span>
                    )}
                    <EvidenceText text={item.text} />
                  </p>
                </li>
              );
            })}
          </ul>
        </div>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-4">
          {specs.map((spec) => (
            <div
              key={spec.label}
              className={cn("bg-card px-3 py-2", spec.bad && "bg-destructive/10")}
            >
              <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                {spec.label}
              </dt>
              <dd
                className={cn(
                  "font-mono text-sm font-medium",
                  spec.bad ? "text-destructive-strong" : "text-foreground",
                )}
              >
                {spec.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/40 px-4 py-3">
        {decision?.type === "approved" ? (
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-success-strong">
            <CheckCircle2 className="size-4 shrink-0" />
            Approved for simulated review by {decision.engineer}. Follow-up
            <span className="rounded border border-success/35 bg-card px-1.5 py-px font-mono text-xs font-semibold">
              {decision.caseId}
            </span>
            is awaiting a field outcome.
          </p>
        ) : decision?.type === "rejected" ? (
          <>
            <p className="text-sm text-muted-foreground">Rejected by engineer for this case.</p>
            <Button size="sm" variant="ghost" onClick={() => setDecision(part.key, null)}>
              <Undo2 /> Undo
            </Button>
          </>
        ) : (
          <>
            {blocked ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    tabIndex={0}
                    className="inline-flex rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                  >
                    <Button size="sm" disabled aria-describedby={`blocked-${part.key}`}>
                      <Lock /> Approve for Simulated Review
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{APPROVE_BLOCKED_REASON}</TooltipContent>
              </Tooltip>
            ) : (
              <Button size="sm" onClick={() => setDialogOpen(true)} disabled={!request}>
                Approve for Simulated Review
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setDecision(part.key, decision?.type === "info" ? null : { type: "info" })
              }
              aria-pressed={decision?.type === "info"}
            >
              {decision?.type === "info" ? "More Info Requested" : "Request More Info"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive-strong hover:bg-destructive/10 hover:text-destructive-strong"
              onClick={() => setDecision(part.key, { type: "rejected" })}
            >
              Reject
            </Button>
            {blocked && (
              <p id={`blocked-${part.key}`} className="w-full text-xs text-destructive-strong">
                {APPROVE_BLOCKED_REASON}
              </p>
            )}
            {decision?.type === "info" && (
              <p className="w-full text-xs text-muted-foreground">
                Information request noted for {name}. Approval stays open until it is answered.
              </p>
            )}
          </>
        )}
      </footer>

      {!blocked && (
        <ApproveDialog candidate={candidate} open={dialogOpen} onOpenChange={setDialogOpen} />
      )}
    </article>
  );
}
