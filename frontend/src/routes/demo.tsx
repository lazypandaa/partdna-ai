import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, RotateCcw } from "lucide-react";

import { Panel, StatusBadge } from "@/components/partdna/bits";
import { Button } from "@/components/ui/button";
import { usePartDna, type DemoStep } from "@/state/partdna-store";

export const Route = createFileRoute("/demo")({
  head: () => ({ meta: [{ title: "Demo Studio — PartDNA AI" }] }),
  component: DemoStudioPage,
});

const STAGES: { step: DemoStep; title: string; description: string }[] = [
  {
    step: 1,
    title: "1. No Memory (Uncertainty)",
    description:
      "Evaluate AST-PB-03 with Hindsight Memory OFF to see static datasheet matching without field history.",
  },
  {
    step: 2,
    title: "2. Log Rev A Overheat",
    description:
      "Pre-fill a verified overheating failure for DRV-520 Rev A and retain it into Hindsight.",
  },
  {
    step: 3,
    title: "3. Cross-Site Recall",
    description:
      "Plant Beta recalls Plant Alpha's CASE-2025-014 failure in real time to prevent repeat downtime.",
  },
  {
    step: 4,
    title: "4. Rev B Temporal Fix",
    description:
      "Inspect DRV-520 Rev B (upgraded heat sink) and confirm it does not blindly inherit Rev A's failure verdict.",
  },
  {
    step: 5,
    title: "5. Hard-Block Guardrail",
    description:
      "Test deterministic safety: 240V DRV-300 Rev A is hard-blocked on 415V assets regardless of memory.",
  },
];

function DemoStudioPage() {
  const { activeDemoStep, runDemoStep, resetDemoData } = usePartDna();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Demo Studio</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Walk through the 5-stage experiential memory learning loop.
          </p>
        </div>
        <Button variant="outline" onClick={resetDemoData}>
          <RotateCcw className="mr-1.5 size-4" /> Reset Demo Data
        </Button>
      </div>

      <Panel className="overflow-hidden">
        <div className="bg-[#0b1526] p-6 text-white">
          <StatusBadge tone="info">Guided Hackathon Scenario</StatusBadge>
          <h3 className="mt-3 text-xl font-bold">
            Every replacement makes your organization smarter.
          </h3>
          <p className="mt-1 text-sm text-[#bfcbdd]">
            Specifications tell us what should work. Experience tells us what actually worked.
          </p>
        </div>
        <div className="divide-y divide-border">
          {STAGES.map((s) => (
            <div
              key={s.step}
              className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-muted/30"
            >
              <div className="max-w-2xl">
                <p className="font-semibold text-foreground">{s.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{s.description}</p>
              </div>
              <Button
                variant={activeDemoStep === s.step ? "default" : "outline"}
                onClick={() => runDemoStep(s.step)}
              >
                Launch Stage <ArrowRight className="ml-1.5 size-4" />
              </Button>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

