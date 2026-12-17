import { describe, expect, it } from "vitest";

import {
  computeAnalysis,
  computeComparison,
  evaluateSpecGate,
  type EngineData,
} from "@/services/partdnaEngine";
import {
  ASSETS,
  CASE_REV_A_OVERHEAT,
  FACILITIES,
  OBSOLETE_COMPONENTS,
  PARTS,
  SEED_MEMORIES,
} from "@/services/partdnaSeed";
import type { AnalysisRequest, MemoryRecord } from "@/services/partdnaTypes";

const dataWith = (memories: MemoryRecord[]): EngineData => ({
  facilities: FACILITIES,
  obsoleteComponents: OBSOLETE_COMPONENTS,
  parts: PARTS,
  memories,
});

function requestFor(assetId: string): AnalysisRequest {
  const asset = ASSETS.find((a) => a.id === assetId);
  if (!asset) throw new Error(`missing asset ${assetId}`);
  const { id, name, obsoletePartId, facilityId, ...context } = asset;
  void name;
  return { ...context, assetId: id, obsoletePartId, facilityId, notes: "" };
}

const line3 = requestFor("AST-PB-03"); // Plant Beta, 48°C, Continuous 24/7, 415V, 180 Nm

function candidate(result: ReturnType<typeof computeAnalysis>, key: string) {
  const found = result.candidates.find((c) => c.part.key === key);
  if (!found) throw new Error(`missing candidate ${key}`);
  return found;
}

describe("deterministic spec gate", () => {
  it("hard-blocks a 240V part on a 415V asset with the stated reason", () => {
    const part = PARTS.find((p) => p.key === "DRV-300|Rev A");
    if (!part) throw new Error("missing part");
    const gate = evaluateSpecGate(part, line3);
    expect(gate.pass).toBe(false);
    expect(gate.violations).toEqual(["Rated for 240V, but asset requires 415V 3-Phase."]);
  });

  it("keeps the block when memory holds a verified success for that part", () => {
    const result = computeAnalysis(line3, dataWith(SEED_MEMORIES), true);
    const blocked = candidate(result, "DRV-300|Rev A");
    expect(blocked.verdict).toBe("blocked");
    expect(blocked.rank).toBe(result.candidates.length);
  });
});

describe("experiential memory", () => {
  it("without memory, ranks DRV-520 Rev A first on datasheet fit", () => {
    const result = computeAnalysis(line3, dataWith(SEED_MEMORIES), false);
    expect(result.candidates[0]?.part.key).toBe("DRV-520|Rev A");
    expect(result.status).toBe("memory_off");
    expect(result.recalledCaseIds).toEqual([]);
  });

  it("reports high uncertainty when the memory bank is empty", () => {
    const result = computeAnalysis(line3, dataWith([]), true);
    expect(result.status).toBe("uncertain");
  });

  it("recalls the Plant Alpha overheat at Plant Beta and demotes Rev A", () => {
    const result = computeAnalysis(line3, dataWith([CASE_REV_A_OVERHEAT]), true);
    const revA = candidate(result, "DRV-520|Rev A");
    expect(revA.verdict).toBe("demoted");
    const failure = revA.evidence.find((e) => e.tone === "failure");
    expect(failure?.caseIds).toEqual(["CASE-2025-014"]);
    expect(failure?.crossSite).toBe(true);
  });

  it("does not let Rev B inherit the Rev A failure", () => {
    const result = computeAnalysis(line3, dataWith(SEED_MEMORIES), true);
    const revB = candidate(result, "DRV-520|Rev B");
    expect(revB.verdict).toBe("review");
    const note = revB.evidence.find((e) => e.tone === "revision");
    expect(note?.caseIds).toEqual(["CASE-2025-014", "CASE-2026-002"]);
  });

  it("recommends DRV-610 Rev C first with the full memory bank", () => {
    const result = computeAnalysis(line3, dataWith(SEED_MEMORIES), true);
    expect(result.status).toBe("evidence");
    expect(result.candidates[0]?.part.key).toBe("DRV-610|Rev C");
    expect(result.candidates[0]?.verdict).toBe("proven");
  });

  it("quarantines an unverified report instead of treating it as a failure", () => {
    const bulk = requestFor("AST-PB-01"); // where the unverified bearing-noise report came from
    const result = computeAnalysis(bulk, dataWith(SEED_MEMORIES), true);
    const drv610 = candidate(result, "DRV-610|Rev C");
    expect(drv610.verdict).not.toBe("demoted");
    expect(drv610.evidence.some((e) => e.tone === "quarantined")).toBe(true);
  });
});

describe("memory on vs. off comparison", () => {
  it("shows the repeat failure prevented and the revision handled", () => {
    const { kpis, risk } = computeComparison(line3, dataWith(SEED_MEMORIES));
    expect(risk.missedFailure).toBe(true);
    expect(kpis.hardConstraintViolations).toBe("0");
    expect(kpis.evidenceTraceability).toBe("100%");
    expect(kpis.repeatFailurePrevented).toBe("Yes (CASE-2025-014)");
    expect(kpis.temporalRevisionHandled).toBe("Rev A → Rev B");
  });
});
