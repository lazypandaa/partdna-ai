import { Link, useRouterState } from "@tanstack/react-router";
import {
  CheckCircle2,
  Columns2,
  Cpu,
  History,
  Layers,
  Menu,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { FacilityId } from "@/services/partdnaTypes";
import { CURRENT_USER_ROLE, usePartDna, type DemoStep } from "@/state/partdna-store";

import { SelectField } from "./bits";
import { BrandMark } from "./brand-mark";
import { ProvenanceDrawer } from "./provenance-drawer";

const NAV = [
  { to: "/", label: "Case Intake & Analysis", icon: Cpu },
  { to: "/feedback", label: "Outcome Feedback", icon: CheckCircle2 },
  { to: "/timeline", label: "Memory Timeline", icon: History },
  { to: "/compare", label: "Memory On vs. Off", icon: Columns2 },
  { to: "/registry", label: "Asset & Part Registry", icon: Layers },
] as const;

const DEMO_STEPS: { step: DemoStep; label: string }[] = [
  { step: 1, label: "1. No Memory (Uncertainty)" },
  { step: 2, label: "2. Log Rev A Overheat" },
  { step: 3, label: "3. Cross-Site Recall" },
  { step: 4, label: "4. Rev B Temporal Fix" },
  { step: 5, label: "5. Hard-Block Guardrail" },
];

function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const { pending, memoryOn, activeDemoStep, runDemoStep, resetDemoData, backendHealth } = usePartDna();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-3 border-b border-sidebar-border px-5 py-5">
        <BrandMark className="size-10 shrink-0" />
        <div className="min-w-0">
          <p className="text-base leading-tight font-semibold tracking-tight">PartDNA AI</p>
          <p className="text-xs text-sidebar-muted-foreground">Hindsight Memory Engine</p>
        </div>
      </div>

      <nav aria-label="Primary" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV.map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-hidden",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <item.icon className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.to === "/feedback" && pending.length > 0 && (
                <span
                  className="rounded-full bg-warning px-1.5 py-px font-mono text-[11px] font-bold text-sidebar"
                  aria-label={`${pending.length} pending follow-ups`}
                >
                  {pending.length}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-sidebar-border p-3">
        <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/50 p-3">
          <p className="mb-2 text-xs font-semibold tracking-wide text-sidebar-foreground uppercase">
            Hackathon Demo Flow
          </p>
          <div className="space-y-1">
            {DEMO_STEPS.map(({ step, label }) => (
              <button
                key={step}
                type="button"
                onClick={() => {
                  runDemoStep(step);
                  onNavigate();
                }}
                aria-pressed={activeDemoStep === step}
                className={cn(
                  "block w-full cursor-pointer rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-hidden",
                  activeDemoStep === step
                    ? "border-cyan bg-cyan/15 text-sidebar-foreground"
                    : "border-sidebar-border text-sidebar-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={resetDemoData}
            title="Restore the sample memories and follow-ups"
            className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded px-1 text-[11px] text-sidebar-muted-foreground hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-hidden"
          >
            <RotateCcw className="size-3" />
            Reset demo data
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2 rounded-full border border-sidebar-border px-3 py-1.5 text-xs">
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                memoryOn ? "bg-success" : "bg-sidebar-muted-foreground",
              )}
            />
            <span className="text-sidebar-foreground">
              Hindsight Memory: {memoryOn ? "Active" : "Paused"}
            </span>
          </div>
          <div
            className="flex items-center justify-between gap-2 rounded-full border border-sidebar-border px-3 py-1 text-[11px]"
            title={backendHealth.detail || "FastAPI Backend Connection"}
          >
            <span className="flex items-center gap-1.5 text-sidebar-muted-foreground">
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  backendHealth.connected ? "bg-success" : "bg-destructive",
                )}
              />
              {backendHealth.connected ? "API Live" : "API Offline"}
            </span>
            <span className="font-mono text-[10px] text-sidebar-foreground">
              {backendHealth.memorySource === "hindsight_cloud"
                ? "hindsight_cloud"
                : backendHealth.memorySource === "local_fallback"
                  ? "local_fallback"
                  : backendHealth.status}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function MemoryToggle() {
  const { memoryOn, setMemoryOn } = usePartDna();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={memoryOn}
      aria-label="Hindsight Memory"
      onClick={() => setMemoryOn(!memoryOn)}
      className={cn(
        "inline-flex h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-full border pr-3 pl-1.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden",
        memoryOn
          ? "border-primary bg-primary text-primary-foreground"
          : "border-input bg-secondary text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "relative h-6 w-10 rounded-full transition-colors",
          memoryOn ? "bg-primary-foreground/25" : "bg-muted-foreground/30",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-5 rounded-full bg-card shadow-sm transition-all",
            memoryOn ? "left-[1.125rem]" : "left-0.5",
          )}
        />
      </span>
      <span className="whitespace-nowrap">
        <span className="hidden sm:inline">Hindsight Memory: </span>
        {memoryOn ? "ON" : "OFF"}
      </span>
    </button>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { facilities, facilityId, setFacility, apiError } = usePartDna();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [menuOpen, setMenuOpen] = useState(false);
  const title = NAV.find((item) => item.to === pathname)?.label ?? "Page not found";

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar onNavigate={() => undefined} />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-foreground/50"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-64 shadow-xl">
            <Sidebar onNavigate={() => setMenuOpen(false)} />
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
              className="absolute top-4 right-3 rounded-md p-1 text-sidebar-muted-foreground hover:text-sidebar-foreground"
            >
              <X className="size-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-card px-4 sm:px-6">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="rounded-md border border-border p-2 text-foreground lg:hidden"
          >
            <Menu className="size-4" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              PartDNA AI <span aria-hidden="true">/</span> {title}
            </p>
            <h1 className="truncate text-base leading-tight font-semibold tracking-tight text-foreground sm:text-lg">
              {title}
            </h1>
          </div>

          <div className="hidden w-56 shrink-0 md:block">
            <SelectField
              id="facility-select"
              label="Facility"
              value={facilityId}
              onChange={(value) => setFacility(value as FacilityId)}
              options={facilities.map((f) => ({ value: f.id, label: f.label }))}
            />
          </div>

          <MemoryToggle />

          <div
            className="hidden shrink-0 items-center gap-2 rounded-md border border-border bg-secondary px-2.5 py-1.5 xl:flex"
            title="Human-in-the-Loop: every substitution needs engineer approval"
          >
            <ShieldCheck className="size-4 shrink-0 text-primary" />
            <span className="leading-tight">
              <span className="block text-xs font-semibold text-foreground">
                {CURRENT_USER_ROLE}
              </span>
              <span className="block text-[11px] text-muted-foreground">Human-in-the-Loop</span>
            </span>
          </div>
        </header>

        <div className="border-b border-border bg-card px-4 py-2 md:hidden">
          <SelectField
            id="facility-select-mobile"
            label="Facility"
            value={facilityId}
            onChange={(value) => setFacility(value as FacilityId)}
            options={facilities.map((f) => ({ value: f.id, label: f.label }))}
          />
        </div>

        {apiError && (
          <div
            role="alert"
            className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive sm:px-6"
          >
            <strong>Backend Connection Warning:</strong> {apiError}
          </div>
        )}

        <main className="px-4 py-6 sm:px-6">{children}</main>
      </div>

      <ProvenanceDrawer />
    </div>
  );
}
