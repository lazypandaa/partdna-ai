import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns2,
  FileText,
  FlaskConical,
  History,
  Layers,
  LayoutGrid,
  Menu,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { FacilityId } from "@/services/partdnaTypes";
import { usePartDna } from "@/state/partdna-store";

import { BrandMark } from "./brand-mark";
import { ProvenanceDrawer } from "./provenance-drawer";

const MAIN_NAV = [
  { to: "/", label: "Command Center", icon: LayoutGrid },
  { to: "/studio", label: "Replacement Studio", icon: FlaskConical },
  { to: "/feedback", label: "Outcome Feedback", icon: CheckCircle2 },
  { to: "/timeline", label: "Memory Intelligence", icon: History },
  { to: "/compare", label: "Memory ON vs OFF", icon: Columns2 },
  { to: "/registry", label: "Asset & Component Registry", icon: Layers },
] as const;

const UTILITY_NAV = [
  { to: "/history", label: "Assessment History", icon: RotateCcw },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/demo", label: "Demo Studio", icon: Play },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const ALL_NAV = [...MAIN_NAV, ...UTILITY_NAV];

type Overlay = "search" | "notifications" | "profile" | null;

function Sidebar({
  compact,
  onNavigate,
  onOpenProfile,
}: {
  compact: boolean;
  onNavigate: () => void;
  onOpenProfile: () => void;
}) {
  const { pending, memoryOn, backendHealth } = usePartDna();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const renderLink = (item: (typeof ALL_NAV)[number]) => {
    const active = pathname === item.to;
    return (
      <Link
        key={item.to}
        to={item.to}
        title={item.label}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-hidden",
          compact && "lg:justify-center lg:px-0",
          active
            ? "bg-[#1b3150] text-white before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:bg-[#56d1c7]"
            : "text-[#bfcbdd] hover:bg-[#17283f] hover:text-white",
        )}
      >
        <item.icon
          className={cn("size-[18px] shrink-0", active ? "text-[#80e0d4]" : "text-[#99abc4]")}
        />
        <span className={cn("min-w-0 flex-1 truncate leading-tight", compact && "lg:sr-only")}>
          {item.label}
        </span>
        {item.to === "/feedback" && pending.length > 0 && !compact && (
          <span
            className="rounded-full bg-[#edbd69] px-1.5 py-px font-mono text-[11px] font-bold text-[#0b1526]"
            aria-label={`${pending.length} pending follow-ups`}
          >
            {pending.length}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex h-full flex-col border-r border-[#21324a] bg-[#0b1526] text-white">
      <div
        className={cn(
          "flex min-h-[74px] items-center gap-3 border-b border-[#21324a] px-5",
          compact && "lg:justify-center lg:px-0",
        )}
      >
        <BrandMark className="size-9 shrink-0" />
        <div className={cn("min-w-0", compact && "lg:hidden")}>
          <div className="text-[20px] leading-none font-extrabold tracking-tight">
            PartDNA <span className="text-[#73ddd0]">AI</span>
          </div>
          <div className="mt-1.5 text-xs font-medium tracking-wide text-[#a8b9d1]">
            Industrial Intelligence
          </div>
        </div>
      </div>

      <nav aria-label="Application navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <p
          className={cn(
            "mb-2 px-3 text-xs font-bold tracking-[0.13em] text-[#a0b1ca] uppercase",
            compact && "lg:sr-only",
          )}
        >
          Workspaces
        </p>
        <div className="space-y-1">{MAIN_NAV.map(renderLink)}</div>

        <div className="my-4 border-t border-[#21324a]" />

        <p
          className={cn(
            "mb-2 px-3 text-xs font-bold tracking-[0.13em] text-[#a0b1ca] uppercase",
            compact && "lg:sr-only",
          )}
        >
          Utilities
        </p>
        <div className="space-y-1">{UTILITY_NAV.map(renderLink)}</div>
      </nav>

      <div className="space-y-2 px-3 pb-3">
        <div
          className={cn(
            "rounded-lg border border-[#284158] bg-[#112238] p-3",
            compact && "lg:grid lg:place-items-center lg:px-0",
          )}
          title={backendHealth.detail || "Hindsight Memory Connection"}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#85e2d6]">
            <Sparkles className="size-4 shrink-0" />
            <span className={cn(compact && "lg:sr-only")}>Hindsight Memory</span>
          </div>
          <div className={cn("mt-2 flex items-center gap-2 text-xs text-[#c1ccdc]", compact && "lg:hidden")}>
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                backendHealth.connected && memoryOn ? "bg-[#56d1c7]" : "bg-[#edbd69]",
              )}
            />
            <span>
              {backendHealth.memorySource === "hindsight_cloud"
                ? `Hindsight Cloud · ${memoryOn ? "ON" : "Paused"}`
                : `Local Fallback · ${memoryOn ? "ON" : "Paused"}`}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className={cn(
            "flex min-h-14 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left hover:bg-[#17283f]",
            compact && "lg:justify-center",
          )}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#273b59] text-xs font-bold text-[#dfebff]">
            AP
          </span>
          <span className={cn("min-w-0 flex-1", compact && "lg:sr-only")}>
            <b className="block truncate text-sm font-semibold">Arjun Patel</b>
            <span className="block truncate text-xs text-[#aebed3]">Reliability Engineer</span>
          </span>
          <ChevronDown className={cn("size-3.5 text-[#aebed3]", compact && "lg:hidden")} />
        </button>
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
        "inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
        memoryOn
          ? "border-[#0f766e]/30 bg-[#ebf7f6] text-[#0f766e]"
          : "border-[#e0e7ef] bg-slate-50 text-[#52637a]",
      )}
    >
      <span
        className={cn(
          "size-2 rounded-full",
          memoryOn ? "bg-[#0f766e]" : "bg-slate-400",
        )}
      />
      <span className="hidden xl:inline">Memory:</span>
      <span>{memoryOn ? "ON" : "OFF"}</span>
    </button>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const {
    facilities,
    facilityId,
    setFacility,
    assets,
    parts,
    memories,
    pending,
    selectAsset,
    openCase,
    apiError,
    backendHealth,
  } = usePartDna();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [search, setSearch] = useState("");
  const [unread, setUnread] = useState(true);

  const title = ALL_NAV.find((item) => item.to === pathname)?.label ?? "Workspace";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOverlay("search");
      } else if (event.key === "Escape") {
        setMenuOpen(false);
        setOverlay(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return { assets: [], parts: [], memories: [] };
    return {
      assets: assets
        .filter((a) => `${a.id} ${a.name} ${a.obsoletePartId}`.toLowerCase().includes(q))
        .slice(0, 5),
      parts: parts
        .filter((p) => `${p.key} ${p.id} ${p.manufacturer}`.toLowerCase().includes(q))
        .slice(0, 5),
      memories: memories
        .filter((m) => `${m.caseId} ${m.partKey} ${m.notes}`.toLowerCase().includes(q))
        .slice(0, 5),
    };
  }, [search, assets, parts, memories]);

  return (
    <div className="flex min-h-dvh bg-[#f4f6f9] text-[#172033]">
      <aside
        className={cn(
          "sticky top-0 z-30 hidden h-dvh shrink-0 transition-[width] duration-150 lg:block",
          compact ? "w-[72px]" : "w-[244px]",
        )}
      >
        <Sidebar
          compact={compact}
          onNavigate={() => undefined}
          onOpenProfile={() => setOverlay("profile")}
        />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-slate-950/55"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[244px] shadow-xl">
            <Sidebar
              compact={false}
              onNavigate={() => setMenuOpen(false)}
              onOpenProfile={() => {
                setMenuOpen(false);
                setOverlay("profile");
              }}
            />
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMenuOpen(false)}
              className="absolute top-4 right-3 rounded-md p-1 text-[#bfcbdd] hover:text-white"
            >
              <X className="size-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-[#e0e7ef] bg-white px-3 py-2 sm:px-5 xl:px-6">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMenuOpen(true)}
              className="grid size-10 place-items-center rounded-lg text-[#52637a] hover:bg-slate-100 lg:hidden"
            >
              <Menu className="size-5" />
            </button>
            <button
              type="button"
              aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!compact}
              onClick={() => setCompact(!compact)}
              className="hidden size-10 place-items-center rounded-lg text-[#52637a] hover:bg-slate-100 lg:grid"
            >
              <Menu className="size-4" />
            </button>
            <span className="hidden text-sm text-[#52637a] min-[1200px]:inline">Workspace</span>
            <ChevronRight className="hidden size-3.5 text-[#52637a] min-[1200px]:block" />
            <span className="truncate text-sm font-semibold text-[#172033]">{title}</span>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setOverlay("search")}
              aria-label="Global search"
              className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#e0e7ef] bg-slate-50 px-2.5 text-sm text-[#52637a] hover:border-slate-300 xl:w-[190px]"
            >
              <Search className="size-4 shrink-0" />
              <span className="hidden flex-1 text-left text-xs xl:inline">Search anything</span>
              <kbd className="hidden rounded border border-[#e0e7ef] bg-white px-1.5 py-0.5 font-mono text-[11px] xl:inline">
                ⌘ K
              </kbd>
            </button>

            <label className="flex h-10 items-center gap-1.5 rounded-lg border border-[#e0e7ef] bg-white pl-2.5 text-[#52637a]">
              <Building2 className="hidden size-4 shrink-0 sm:block" />
              <span className="sr-only">Facility</span>
              <select
                aria-label="Facility"
                value={facilityId}
                onChange={(e) => setFacility(e.target.value as FacilityId)}
                className="h-9 max-w-[150px] bg-transparent pr-2 text-xs font-medium text-[#172033] outline-none sm:max-w-[180px]"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>

            <MemoryToggle />

            <button
              type="button"
              aria-label={unread ? "Notifications, unread items" : "Notifications"}
              onClick={() => {
                setOverlay("notifications");
                setUnread(false);
              }}
              className="relative grid size-10 cursor-pointer place-items-center rounded-lg text-[#52637a] hover:bg-slate-100"
            >
              <Bell className="size-[18px]" />
              {unread && pending.length > 0 && (
                <span className="absolute top-2.5 right-2.5 size-2 rounded-full border border-white bg-[#2563eb]" />
              )}
            </button>

            <button
              type="button"
              aria-label="Open profile"
              onClick={() => setOverlay("profile")}
              className="hidden size-10 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 sm:grid"
            >
              <span className="grid size-8 place-items-center rounded-full bg-[#e8eefc] text-xs font-bold text-[#27467d]">
                AP
              </span>
            </button>

            <button
              type="button"
              onClick={() => void navigate({ to: "/studio" })}
              aria-label="New Replacement Assessment"
              className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563eb] px-3 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">New Assessment</span>
            </button>
          </div>
        </header>

        {apiError && (
          <div
            role="alert"
            className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800 sm:px-6"
          >
            <strong>Backend Connection Warning:</strong> {apiError}
          </div>
        )}

        <main className="mx-auto min-w-0 max-w-[1750px] p-4 sm:p-5 xl:px-6 xl:py-5">
          {children}
          <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#e0e7ef] pt-3 pb-1 text-xs text-[#52637a]">
            <span>
              PartDNA AI ·{" "}
              {backendHealth.connected
                ? `Connected (${backendHealth.memorySource})`
                : "Offline fallback"}
            </span>
            <span>Every replacement makes your organization smarter.</span>
          </footer>
        </main>
      </div>

      {/* Global Search Drawer */}
      {overlay === "search" && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45">
          <div className="flex h-dvh w-full max-w-[540px] flex-col border-l border-[#e0e7ef] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e0e7ef] px-5 py-3">
              <h2 className="text-base font-bold">Search PartDNA AI</h2>
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setOverlay(null)}
                className="rounded-md p-1.5 text-[#52637a] hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assets, components, case IDs or failure notes…"
                className="h-11 w-full rounded-lg border border-[#e0e7ef] px-3 text-sm outline-none focus:border-[#2563eb]"
              />
              {searchResults.assets.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-[#52637a] uppercase">Assets</p>
                  {searchResults.assets.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        selectAsset(a.id);
                        setOverlay(null);
                        void navigate({ to: "/studio" });
                      }}
                      className="flex w-full cursor-pointer items-center justify-between border-b border-[#e0e7ef] py-2.5 text-left text-sm hover:text-[#2563eb]"
                    >
                      <span>
                        <b>{a.name}</b>{" "}
                        <span className="font-mono text-xs text-[#52637a]">
                          {a.id} · {a.obsoletePartId}
                        </span>
                      </span>
                      <ArrowRight className="size-4" />
                    </button>
                  ))}
                </div>
              )}
              {searchResults.memories.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-[#52637a] uppercase">
                    Hindsight Memories
                  </p>
                  {searchResults.memories.map((m) => (
                    <button
                      key={m.caseId}
                      type="button"
                      onClick={() => {
                        setOverlay(null);
                        openCase(m.caseId);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between border-b border-[#e0e7ef] py-2.5 text-left text-sm hover:text-[#0f766e]"
                    >
                      <span className="truncate pr-2">
                        <span className="font-mono font-semibold">{m.caseId}</span> ·{" "}
                        {m.partKey.replace("|", " ")}
                      </span>
                      <ArrowRight className="size-4 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
              {search.trim() &&
                searchResults.assets.length === 0 &&
                searchResults.memories.length === 0 && (
                  <p className="py-6 text-center text-sm text-[#52637a]">
                    No matching assets or cases.
                  </p>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Notifications Drawer */}
      {overlay === "notifications" && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45">
          <div className="flex h-dvh w-full max-w-[460px] flex-col border-l border-[#e0e7ef] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e0e7ef] px-5 py-3">
              <h2 className="text-base font-bold">Notifications</h2>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setOverlay(null)}
                className="rounded-md p-1.5 text-[#52637a] hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 divide-y divide-[#e0e7ef] overflow-y-auto p-5">
              {pending.slice(0, 6).map((p) => (
                <button
                  key={p.caseId}
                  type="button"
                  onClick={() => {
                    setOverlay(null);
                    void navigate({ to: "/feedback" });
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left text-sm hover:text-[#2563eb]"
                >
                  <div>
                    <span className="inline-block rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                      Pending Feedback
                    </span>
                    <p className="mt-1 font-medium">
                      {p.caseId} · {p.partKey.replace("|", " ")} ({p.assetId})
                    </p>
                  </div>
                  <ArrowRight className="size-4 shrink-0" />
                </button>
              ))}
              {pending.length === 0 && (
                <p className="py-6 text-center text-sm text-[#52637a]">No pending notifications.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Profile Drawer */}
      {overlay === "profile" && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45">
          <div className="flex h-dvh w-full max-w-[420px] flex-col border-l border-[#e0e7ef] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e0e7ef] px-5 py-3">
              <h2 className="text-base font-bold">Engineer Profile</h2>
              <button
                type="button"
                aria-label="Close profile"
                onClick={() => setOverlay(null)}
                className="rounded-md p-1.5 text-[#52637a] hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-sm">
              <div className="flex items-center gap-3">
                <span className="grid size-12 place-items-center rounded-full bg-[#e8eefc] font-bold text-[#27467d]">
                  AP
                </span>
                <div>
                  <h3 className="font-bold">Arjun Patel</h3>
                  <p className="text-[#52637a]">Reliability Engineer · Human-in-the-Loop</p>
                </div>
              </div>
              <p className="text-[#52637a]">
                Every spare-part substitution requires deterministic spec verification and human
                engineer sign-off.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOverlay(null);
                  void navigate({ to: "/settings" });
                }}
                className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-[#e0e7ef] px-4 font-semibold hover:bg-slate-50"
              >
                Open Settings
              </button>
            </div>
          </div>
        </div>
      )}

      <ProvenanceDrawer />
    </div>
  );
}
