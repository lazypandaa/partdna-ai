// Mock of the backend's decision logic: the deterministic spec gate, Hindsight recall
// and the reflection summary. It is pure (no I/O, no state) so it is easy to test and
// easy to delete once FastAPI + Hindsight own these rules.
import type {
  AnalysisRequest,
  AnalysisResult,
  AnalysisStatus,
  CandidateResult,
  ComparisonResult,
  DutyCycle,
  EvidenceItem,
  Facility,
  MemoryRecord,
  ObsoleteComponent,
  OperatingContext,
  Outcome,
  Part,
  SpecCheck,
  SpecGateResult,
  Verdict,
  Vibration,
} from "./partdnaTypes";

export interface EngineData {
  facilities: Facility[];
  obsoleteComponents: ObsoleteComponent[];
  parts: Part[];
  memories: MemoryRecord[];
}

const DUTY_RANK: Record<DutyCycle, number> = {
  "Light Duty": 0,
  "Heavy Intermittent": 1,
  "Continuous 24/7": 2,
};
const VIBRATION_RANK: Record<Vibration, number> = { Low: 0, Medium: 1, High: 2, Unknown: 1 };

/** A verified success counts as proof only after this many days in comparable duty. */
export const PROVEN_MIN_DAYS = 90;

const shortVoltage = (voltage: string) => voltage.split(" ")[0] ?? voltage;
export const partName = (part: Part) => `${part.id} ${part.revision}`;

// ---------------------------------------------------------------------------
// 1. Deterministic spec gate. Memory can never override a failure here.
// ---------------------------------------------------------------------------
export function evaluateSpecGate(
  part: Part,
  ctx: Pick<OperatingContext, "voltage" | "requiredTorqueNm" | "ambientTempC">,
): SpecGateResult {
  const checks: SpecCheck[] = [];

  const voltageOk = part.voltage === ctx.voltage;
  checks.push({
    label: "Voltage",
    required: ctx.voltage,
    rated: part.voltage,
    pass: voltageOk,
    ...(voltageOk
      ? {}
      : {
          violation: `Rated for ${shortVoltage(part.voltage)}, but asset requires ${ctx.voltage}.`,
        }),
  });

  const torqueOk = part.torqueNm >= ctx.requiredTorqueNm;
  checks.push({
    label: "Torque",
    required: `≥ ${ctx.requiredTorqueNm} Nm`,
    rated: `${part.torqueNm} Nm`,
    pass: torqueOk,
    ...(torqueOk
      ? {}
      : {
          violation: `Rated torque ${part.torqueNm} Nm is below the required ${ctx.requiredTorqueNm} Nm.`,
        }),
  });

  const tempOk = part.maxTempC != null && part.maxTempC >= ctx.ambientTempC;
  checks.push({
    label: "Max ambient temp",
    required: `≥ ${ctx.ambientTempC}°C`,
    rated: part.maxTempC != null ? `${part.maxTempC}°C` : "Unknown",
    pass: tempOk,
    ...(tempOk
      ? {}
      : {
          violation:
            part.maxTempC == null
              ? "Maximum ambient temperature is unknown; requires engineering verification."
              : `Rated to ${part.maxTempC}°C, but ambient is ${ctx.ambientTempC}°C.`,
        }),
  });

  const violations = checks.flatMap((c) => (c.violation ? [c.violation] : []));
  return { pass: violations.length === 0, checks, violations };
}

// ---------------------------------------------------------------------------
// 2. Recall: which past outcomes apply to the conditions being asked about?
// ---------------------------------------------------------------------------
const isFailure = (outcome: Outcome) =>
  outcome === "failure_overheat" || outcome === "failure_wear";

/** A failure applies when the new duty is at least as harsh as where it failed. */
export function failureApplies(memory: MemoryRecord, ctx: OperatingContext): boolean {
  if (memory.outcome === "failure_overheat") {
    return (
      DUTY_RANK[ctx.dutyCycle] >= DUTY_RANK[memory.context.dutyCycle] &&
      ctx.ambientTempC >= memory.context.ambientTempC - 2
    );
  }
  if (memory.outcome === "failure_wear") {
    return VIBRATION_RANK[ctx.vibration] >= VIBRATION_RANK[memory.context.vibration];
  }
  return false;
}

/** A success covers the request when it was earned in comparable or harsher duty. */
export function successCovers(memory: MemoryRecord, ctx: OperatingContext): boolean {
  return (
    memory.outcome === "success" &&
    DUTY_RANK[memory.context.dutyCycle] >= DUTY_RANK[ctx.dutyCycle] &&
    memory.context.ambientTempC >= ctx.ambientTempC - 3
  );
}

function describeWhere(memory: MemoryRecord, facilities: Facility[]) {
  const facility = facilities.find((f) => f.id === memory.facilityId);
  return `${facility?.name ?? memory.facilityId} (${memory.context.ambientTempC}°C, ${memory.context.dutyCycle})`;
}

const ids = (memories: MemoryRecord[]) => memories.map((m) => m.caseId);
const bracketed = (memories: MemoryRecord[]) =>
  ids(memories)
    .map((id) => `[${id}]`)
    .join(" ");
const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;

interface Recall {
  verdict: Verdict;
  evidence: EvidenceItem[];
  failures: MemoryRecord[];
  successes: MemoryRecord[];
}

function recallForPart(part: Part, request: AnalysisRequest, data: EngineData): Recall {
  const own = data.memories.filter((m) => m.partKey === part.key);
  const verified = own.filter((m) => m.verified);
  const quarantined = own.filter((m) => !m.verified);

  const failures = verified.filter((m) => isFailure(m.outcome) && failureApplies(m, request));
  const otherFailures = verified.filter((m) => isFailure(m.outcome) && !failureApplies(m, request));
  const successes = verified.filter((m) => successCovers(m, request));
  const milderSuccesses = verified.filter(
    (m) => m.outcome === "success" && !successCovers(m, request),
  );
  const inconclusive = verified.filter((m) => m.outcome === "inconclusive");

  const evidence: EvidenceItem[] = [];
  const crossSite = (m: MemoryRecord) => m.facilityId !== request.facilityId;

  // Temporal revision handling: an earlier revision's failure is shown, never inherited.
  const earlierRevisionFailures = data.memories.filter((m) => {
    if (!m.verified || !isFailure(m.outcome)) return false;
    const other = data.parts.find((p) => p.key === m.partKey);
    return !!other && other.id === part.id && other.revision < part.revision;
  });
  const firstEarlier = earlierRevisionFailures[0];
  if (firstEarlier) {
    const from = data.parts.find((p) => p.key === firstEarlier.partKey)?.revision ?? "earlier";
    const change = part.revisionNote ?? "is a separate revision";
    const ownSuccesses = verified.filter((m) => m.outcome === "success");
    evidence.push({
      tone: "revision",
      revisionFrom: from,
      crossSite: false,
      caseIds: [...ids(earlierRevisionFailures), ...ids(ownSuccesses)],
      text:
        ownSuccesses.length > 0
          ? `Temporal Revision Update: ${part.revision} ${change}. Do not auto-inherit ${from} failure ${bracketed(earlierRevisionFailures)}; ${plural(ownSuccesses.length, "verified success")} logged ${bracketed(ownSuccesses)}.`
          : `Temporal Revision Note: ${from} failed ${bracketed(earlierRevisionFailures)}. ${part.revision} ${change} — the failure is not auto-inherited, but no field evidence exists for this revision yet.`,
    });
  }

  for (const m of failures) {
    evidence.push({
      tone: "failure",
      crossSite: crossSite(m),
      caseIds: [m.caseId],
      text: `Recalled Failure at ${describeWhere(m, data.facilities)}: ${m.headline} [${m.caseId}].`,
    });
  }
  for (const m of successes) {
    evidence.push({
      tone: "success",
      crossSite: crossSite(m),
      caseIds: [m.caseId],
      text: `Verified Success at ${describeWhere(m, data.facilities)}: ${m.headline} [${m.caseId}].`,
    });
  }
  for (const m of milderSuccesses) {
    evidence.push({
      tone: "info",
      crossSite: crossSite(m),
      caseIds: [m.caseId],
      text: `Success under milder conditions at ${describeWhere(m, data.facilities)} — does not cover this duty [${m.caseId}].`,
    });
  }
  for (const m of otherFailures) {
    evidence.push({
      tone: "info",
      crossSite: crossSite(m),
      caseIds: [m.caseId],
      text: `Failure on record under harsher conditions at ${describeWhere(m, data.facilities)} — not matched to this duty [${m.caseId}].`,
    });
  }
  for (const m of inconclusive) {
    evidence.push({
      tone: "info",
      crossSite: crossSite(m),
      caseIds: [m.caseId],
      text: `Inconclusive observation at ${describeWhere(m, data.facilities)}: ${m.headline} [${m.caseId}].`,
    });
  }
  for (const m of quarantined) {
    evidence.push({
      tone: "quarantined",
      crossSite: crossSite(m),
      caseIds: [m.caseId],
      text: `Unverified field report quarantined — not used as established fact [${m.caseId}].`,
    });
  }
  if (evidence.length === 0) {
    evidence.push({
      tone: "none",
      crossSite: false,
      caseIds: [],
      text: "No experiential memory for this part yet. Datasheet match only.",
    });
  }

  let verdict: Verdict = "unknown";
  if (failures.length > 0 && successes.length > 0) verdict = "conflicting";
  else if (failures.length > 0) verdict = "demoted";
  else if (successes.length > 0) {
    const longest = Math.max(...successes.map((m) => m.observationDays));
    verdict = longest >= PROVEN_MIN_DAYS ? "proven" : "review";
  }

  return { verdict, evidence, failures, successes };
}

const VERDICT_ORDER: Record<Verdict, number> = {
  proven: 0,
  review: 1,
  datasheet: 2,
  unknown: 2,
  conflicting: 3,
  demoted: 4,
  blocked: 5,
};

const VERDICT_LABELS: Record<Verdict, string> = {
  proven: "Recommended — field proven",
  review: "Review required — limited evidence",
  unknown: "No field history",
  conflicting: "Conflicting evidence",
  demoted: "Demoted by memory",
  blocked: "Blocked by spec gate",
  datasheet: "Datasheet match",
};

const leadTime = (part: Part) => part.leadTimeWeeks ?? Number.POSITIVE_INFINITY;

// ---------------------------------------------------------------------------
// 3. Analysis: gate, recall, rank, then a plain-English reflection.
// ---------------------------------------------------------------------------
export function computeAnalysis(
  request: AnalysisRequest,
  data: EngineData,
  memoryEnabled: boolean,
): AnalysisResult {
  const component = data.obsoleteComponents.find((c) => c.id === request.obsoletePartId);
  const parts = (component?.candidatePartKeys ?? []).flatMap((key) => {
    const part = data.parts.find((p) => p.key === key);
    return part ? [part] : [];
  });

  const unranked = parts.map((part) => {
    const gate = evaluateSpecGate(part, request);
    if (!memoryEnabled) {
      const verdict: Verdict = gate.pass ? "datasheet" : "blocked";
      const evidence: EvidenceItem[] = [
        {
          tone: "off",
          crossSite: false,
          caseIds: [],
          text: "Hindsight Memory disabled. Showing datasheet match only.",
        },
      ];
      return { part, gate, verdict, evidence, failures: [], successes: [] };
    }
    const recall = recallForPart(part, request, data);
    // The gate always wins: memory is shown for context but cannot lift a block.
    return { part, gate, ...recall, verdict: gate.pass ? recall.verdict : ("blocked" as Verdict) };
  });

  const sorted = [...unranked].sort(
    (a, b) =>
      VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] || leadTime(a.part) - leadTime(b.part),
  );

  const candidates: CandidateResult[] = sorted.map((c, index) => ({
    part: c.part,
    rank: index + 1,
    gate: c.gate,
    verdict: c.verdict,
    verdictLabel:
      c.verdict === "datasheet" && index === 0 ? "Top datasheet match" : VERDICT_LABELS[c.verdict],
    evidence: c.evidence,
  }));

  const recalledCaseIds = memoryEnabled
    ? [...new Set(candidates.flatMap((c) => c.evidence.flatMap((e) => e.caseIds)))]
    : [];

  const blocked = sorted.filter((c) => c.verdict === "blocked");
  const blockedSentence =
    blocked.length > 0
      ? ` ${blocked.map((c) => partName(c.part)).join(", ")} ${blocked.length === 1 ? "is" : "are"} hard-blocked by the spec gate and cannot be approved.`
      : "";

  let status: AnalysisStatus;
  let summary: string;

  if (!memoryEnabled) {
    status = "memory_off";
    const top = sorted.find((c) => c.verdict === "datasheet");
    summary = top
      ? `${partName(top.part)} is the top datasheet match (specs pass, shortest lead time). No field outcomes were consulted, so past failures or successes at any site are not reflected.${blockedSentence}`
      : `No candidate passes the deterministic spec gate for this asset.${blockedSentence}`;
  } else {
    const proven = sorted.filter((c) => c.verdict === "proven");
    const review = sorted.filter((c) => c.verdict === "review");
    const conflicting = sorted.filter((c) => c.verdict === "conflicting");
    const demoted = sorted.filter((c) => c.verdict === "demoted");

    const sentences: string[] = [];
    const top = proven[0];
    if (top) {
      sentences.push(
        `${partName(top.part)} is the strongest candidate: ${plural(top.successes.length, "verified success")} in comparable or harsher duty (${ids(top.successes).join(", ")}).`,
      );
    }
    for (const c of demoted) {
      const f = c.failures[0];
      if (!f) continue;
      const where = data.facilities.find((x) => x.id === f.facilityId)?.name ?? f.facilityId;
      sentences.push(
        `${partName(c.part)} is demoted: ${f.headline.toLowerCase()} at ${where} (${ids(c.failures).join(", ")}).`,
      );
    }
    for (const c of conflicting) {
      sentences.push(
        `${partName(c.part)} has conflicting outcomes in comparable duty (${[...ids(c.failures), ...ids(c.successes)].join(", ")}).`,
      );
    }
    for (const c of review) {
      const days = Math.max(...c.successes.map((m) => m.observationDays));
      sentences.push(
        `${partName(c.part)} has only ${days} days of verified evidence (${ids(c.successes).join(", ")}) and requires engineering review.`,
      );
    }

    if (top) status = "evidence";
    else if (conflicting.length > 0 || (demoted.length > 0 && review.length > 0))
      status = "conflicting";
    else status = "uncertain";

    if (status === "uncertain") {
      sentences.push(
        sentences.length === 0
          ? "No experiential memory matches this case. The ranking falls back to datasheet fit, so treat every candidate as unverified until a field outcome is retained."
          : "No verified success exists yet for any alternative, so the remaining candidates are datasheet matches only.",
      );
    }
    summary = sentences.join(" ") + blockedSentence;
  }

  return { request, memoryEnabled, status, summary, candidates, recalledCaseIds };
}

// ---------------------------------------------------------------------------
// 4. Memory On vs. Off comparison for the judge showcase.
// ---------------------------------------------------------------------------
export function computeComparison(request: AnalysisRequest, data: EngineData): ComparisonResult {
  const off = computeAnalysis(request, data, false);
  const on = computeAnalysis(request, data, true);

  const offTop = off.candidates.find((c) => c.verdict === "datasheet");
  const sameInOn = offTop ? on.candidates.find((c) => c.part.key === offTop.part.key) : undefined;
  const missedFailure =
    !!sameInOn && (sameInOn.verdict === "demoted" || sameInOn.verdict === "conflicting");
  const failureIds = sameInOn
    ? sameInOn.evidence.filter((e) => e.tone === "failure").flatMap((e) => e.caseIds)
    : [];
  const failureMemories = data.memories.filter((m) => failureIds.includes(m.caseId));
  const otherSite = failureMemories.some((m) => m.facilityId !== request.facilityId);
  const kind = failureMemories.some((m) => m.outcome === "failure_overheat") ? "thermal" : "wear";

  const claims = on.candidates.flatMap((c) =>
    c.evidence.filter((e) => e.tone !== "none" && e.tone !== "off"),
  );
  const traced = claims.filter((e) => e.caseIds.length > 0);
  const blockedCount = on.candidates.filter((c) => c.verdict === "blocked").length;
  const revision = on.candidates
    .filter((c) => c.verdict !== "blocked")
    .flatMap((c) =>
      c.evidence.flatMap((e) =>
        e.tone === "revision" && e.revisionFrom ? [`${e.revisionFrom} → ${c.part.revision}`] : [],
      ),
    )[0];

  return {
    off,
    on,
    risk: {
      missedFailure,
      text: missedFailure
        ? `Risk: Repeats known ${kind} failure from ${otherSite ? "another site" : "this site"}.`
        : "No known failure is missed in this scenario, but the ranking rests on datasheets alone.",
    },
    value: {
      text: missedFailure
        ? "Value: Avoided repeat failure; 100% claims traced to Case IDs."
        : claims.length > 0
          ? `Value: Recommendation backed by ${plural(on.recalledCaseIds.length, "recalled case")}; 100% claims traced to Case IDs.`
          : "No experiential memory for this scenario yet, so the result matches the stateless ranking.",
    },
    kpis: {
      hardConstraintViolations: "0",
      hardConstraintNote: `${plural(blockedCount, "candidate")} hard-blocked before ranking`,
      evidenceTraceability:
        claims.length > 0 ? `${Math.round((traced.length / claims.length) * 100)}%` : "—",
      evidenceNote:
        claims.length > 0
          ? `${plural(claims.length, "memory claim")} · ${plural(on.recalledCaseIds.length, "Case ID")}`
          : "No memory claims in this scenario",
      repeatFailurePrevented: missedFailure
        ? `Yes (${failureIds[0] ?? "see cases"})`
        : "Not needed",
      repeatFailureNote: missedFailure
        ? "Stateless top pick was demoted by memory"
        : "No known failure applies here",
      temporalRevisionHandled: revision ?? "None in scenario",
      temporalRevisionNote: revision
        ? "Earlier revision's failure not auto-inherited"
        : "No revision history applies here",
    },
  };
}

// ---------------------------------------------------------------------------
// 5. Helpers used when retaining a new outcome.
// ---------------------------------------------------------------------------
export function outcomeHeadline(outcome: Outcome, days: number): string {
  switch (outcome) {
    case "success":
      return `Stable for ${days} days`;
    case "failure_overheat":
      return `Thermal shutdown after ${days} days`;
    case "failure_wear":
      return `Vibration/wear failure after ${days} days`;
    case "inconclusive":
      return `Inconclusive after ${days} days`;
  }
}

/** A verified success on a later revision supersedes the earlier revision's failure. */
export function inferSupersedes(
  input: { caseId: string; partKey: string; outcome: Outcome; verified: boolean },
  data: Pick<EngineData, "parts" | "memories">,
): string | undefined {
  if (!input.verified || input.outcome !== "success") return undefined;
  const part = data.parts.find((p) => p.key === input.partKey);
  if (!part) return undefined;
  const earlier = data.memories
    .filter((m) => {
      if (m.caseId === input.caseId || !m.verified || !isFailure(m.outcome)) return false;
      const other = data.parts.find((p) => p.key === m.partKey);
      return !!other && other.id === part.id && other.revision < part.revision;
    })
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return earlier?.caseId;
}
