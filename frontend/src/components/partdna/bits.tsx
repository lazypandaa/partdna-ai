import type { ReactNode } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Outcome, Part } from "@/services/partdnaTypes";
import { usePartDna } from "@/state/partdna-store";

export type Tone = "success" | "warning" | "danger" | "memory" | "cyan" | "neutral" | "info";

export const TONE_CLASSES: Record<Tone, string> = {
  success: "border-success/35 bg-success/10 text-success-strong",
  warning: "border-warning/45 bg-warning/15 text-warning-strong",
  danger: "border-destructive/30 bg-destructive/10 text-destructive-strong",
  memory: "border-primary/25 bg-primary/8 text-memory-strong",
  cyan: "border-cyan/45 bg-cyan/10 text-cyan-strong",
  info: "border-cyan/45 bg-cyan/10 text-cyan-strong",
  neutral: "border-border bg-muted text-muted-foreground",
};

export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Panel({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={cn("rounded-lg border border-border bg-card shadow-xs", className)}>
      {children}
    </section>
  );
}

export function PartLabel({ part, className }: { part: Part; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="font-mono text-sm font-semibold text-foreground">{part.id}</span>
      <RevisionPill revision={part.revision} />
    </span>
  );
}

export function RevisionPill({ revision }: { revision: string }) {
  return (
    <span className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-medium text-secondary-foreground">
      {revision}
    </span>
  );
}

/** Clickable provenance pill. Opens the provenance drawer for that case. */
export function CaseIdPill({ caseId, className }: { caseId: string; className?: string }) {
  const { openCase } = usePartDna();
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        openCase(caseId);
      }}
      title={`Open provenance for ${caseId}`}
      className={cn(
        "inline-flex cursor-pointer items-center rounded border border-primary/30 bg-card px-1.5 py-px align-baseline font-mono text-[11px] font-semibold text-memory-strong transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
        className,
      )}
    >
      {caseId}
    </button>
  );
}

const CASE_ID_PATTERN = /\[?(CASE-[A-Z0-9-]{4,})\]?/g;

/** Renders text from the service layer, turning every Case ID into a provenance pill. */
export function EvidenceText({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(CASE_ID_PATTERN)) {
    const caseId = match[1];
    const start = match.index;
    if (!caseId) continue;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    nodes.push(<CaseIdPill key={`${caseId}-${start}`} caseId={caseId} />);
    cursor = start + match[0].length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return <>{nodes}</>;
}

const OUTCOME_TONES: Record<Outcome, Tone> = {
  success: "success",
  failure_overheat: "danger",
  failure_wear: "danger",
  inconclusive: "warning",
};

const OUTCOME_SHORT: Record<Outcome, string> = {
  success: "Verified Success",
  failure_overheat: "Failure — Overheating",
  failure_wear: "Failure — Vibration/Wear",
  inconclusive: "Inconclusive",
};

export function OutcomeBadge({ outcome, verified }: { outcome: Outcome; verified: boolean }) {
  if (!verified) {
    return (
      <StatusBadge tone="warning">
        Unverified — {outcome === "success" ? "Success" : OUTCOME_SHORT[outcome]}
      </StatusBadge>
    );
  }
  return <StatusBadge tone={OUTCOME_TONES[outcome]}>{OUTCOME_SHORT[outcome]}</StatusBadge>;
}

export function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-xs font-semibold tracking-wide text-muted-foreground uppercase"
    >
      {children}
    </label>
  );
}

export interface Option {
  value: string;
  label: string;
}

export function SelectField({
  id,
  label,
  value,
  options,
  onChange,
  placeholder,
  className,
  mono,
}: {
  id: string;
  /** Accessible name. Pair with a visible <FieldLabel htmlFor={id}> where there is room. */
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  mono?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        id={id}
        aria-label={label}
        className={cn("h-9 w-full bg-card", mono && "font-mono text-[13px]", className)}
      >
        <SelectValue placeholder={placeholder ?? "Select…"} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className={cn(mono && "font-mono text-[13px]")}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function leadTimeLabel(part: Part) {
  return part.leadTimeWeeks === null
    ? "Not available"
    : `${part.leadTimeWeeks} wk${part.leadTimeWeeks === 1 ? "" : "s"}`;
}

export function formatDate(iso: string) {
  const [year, month, day] = iso.split("-");
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const name = months[Number(month) - 1];
  return name && day && year ? `${Number(day)} ${name} ${year}` : iso;
}
