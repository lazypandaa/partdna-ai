# PartDNA AI — 3.5-Minute Demo Video Script & Screen Flow (HackWithHyderabad 4.0)

**Target Length:** `3:20` (sweet spot inside the 2–5 min window)  
**Format:** 1080p screen recording + voiceover (picture-in-picture webcam optional)  
**Live Local URLs:** Frontend `http://localhost:5173` · Backend `http://127.0.0.1:8000`

---

## Pre-Recording Setup Checklist (2 Minutes)
1. Confirm backend (`127.0.0.1:8000`) and frontend (`localhost:5173`) are running with `Hindsight Cloud · ON` in the bottom-left sidebar.
2. Open browser at `1920x1080`, `100%` zoom, bookmarks bar hidden, Do Not Disturb ON.
3. Have 3 tabs ready or navigate via the left sidebar:
   - Tab/Route 1: `http://localhost:5173/` (**Command Center**)
   - Tab/Route 2: `http://localhost:5173/compare` (**Memory ON vs OFF** → `Comparison` & `Live Learning Lab` tabs)
   - Tab/Route 3: `http://localhost:5173/studio` (**Replacement Studio**)
4. *(Tip for a crisp 3-minute take)*: Pre-run one experiment (`EXP-...`) beforehand so you can either run live or immediately show populated Ablation/Metrics without waiting awkwardly during a 15s cloud call—or edit out wait spinners cleanly.

---

## Judging Criteria Coverage Map

| Criterion (Weight) | Where We Nail It in This Video |
| :--- | :--- |
| **Innovation (30%)** | Failure-first experiential memory + strict separation of deterministic physics (`HARD_BLOCK`) from probabilistic memory + pre-ingestion rumor quarantine |
| **Use of Hindsight Memory (25%)** | Live isolated Retain (with async polling & safe retry), Recall, Reflect, 4-condition ablation (`A–D`), cross-site transfer, and context differentiation |
| **Technical Implementation (20%)** | Real FastAPI + PostgreSQL/SQLite + Hindsight Cloud + Groq LLM with verified `CASE-*` citations and zero silent SQL fallback |
| **User Experience (15%)** | Visible 7-step Agent Investigation trace, clickable `CASE-*` provenance, side-by-side Memory OFF vs ON, Live Learning Lab |
| **Real-World Impact (10%)** | Cross-plant downtime prevention (Pune ↔ Hyderabad), recommendation reconsideration alerts, and zero safety-limit overrides |

---

## Full Timestamped Flow & Spoken Script

### Scene 1 — Quick Intro & Story Hook (`0:00 – 0:30`)
**Screen Action:**
- Start on **Command Center** (`http://localhost:5173/`).
- Hover briefly over **Godavari Heavy Bulk & Foundry — Unit 2** (`AST-PB-03`, `46°C`, `Continuous 24/7`) and the **What Your Organization Has Learned** card on the right.

**Voiceover:**
> "Hi, I'm [Your Name], and I built **PartDNA AI**—persistent experiential memory for industrial spare-part substitution.
>
> Imagine you're a reliability engineer in Hyderabad at 2 AM. A legacy motor drive on your 46-degree foundry palletizer just died. You open a catalog, find a drop-in replacement that passes every datasheet limit—voltage, torque, temperature—and install it. Eighteen days later, it burns out because fine foundry dust clogged its shallow cooling fins. Worse, your sister plant in Pune nearly approves that exact same drive next week because nobody turned that failure into reusable organizational memory."

---

### Scene 2 — The Problem: What Happens Without Memory (`0:30 – 1:05`)
**Screen Action:**
- Click **Memory ON vs OFF** in the left sidebar (`/compare`, default **Comparison** tab).
- Point cursor at the **Stateless / Memory OFF** column (left) vs **PartDNA with Hindsight Memory ON** column (right), then scroll down briefly to the 4 KPI cards (`Hard Constraint Violations`, `Evidence Traceability: 100%`, `Repeat Failure Prevented: Yes`, `Temporal Revision Handled: Yes`).

**Voiceover:**
> "Here's the problem side-by-side. On the left, **Stateless Memory OFF** behaves like a standard LLM or catalog lookup: every drive that passes datasheet specs gets a green `SPEC PASS`, and it ranks options blindly with zero operational history.
>
> On the right, **PartDNA with Hindsight Memory ON** pulls verified cross-plant outcomes in real time—flagging repeat overheating risks with exact `CASE-*` citations, while isolating newer hardware revisions like `DRV-520 Rev B` so they don't blindly inherit `Rev A`'s failure."

---

### Scene 3 — Live Learning Curve: Retain, Recall, Ablation & Context (`1:05 – 2:35`)
**Screen Action:**
- Click the **Live Learning Lab** tab at the top of **Memory ON vs OFF** (`/compare`).
- **Step 3A — Baseline (`1:05 – 1:25`):**
  - Click **New Experiment** (`Matched Baseline Snapshot`) → creates 4 isolated `partdna-exp-*` Hindsight banks (highlight that production bank `PartDNA` is untouched).
  - Click **Run Baseline Assessment**. Point to `Live Verification Summary` card #1: `DRV-410-REV-C: #2 (UNKNOWN)` (`0` new failures).
- **Step 3B — Acquire & Retain New Experience (`1:25 – 1:50`):**
  - Show the pre-filled synthetic observation (`FAC-BETA · AST-PB-03`, `45°C`, `18 days`, `FAILURE_OVERHEATING`, `ENGINEER_VERIFIED`).
  - Click **Submit Synthetic Experience & Retain to Hindsight**.
  - Point to card #2–3 (`CASE-EXP-2026-... · completed`, `DB=true | Hindsight=true | Retrievable=true`, real HTTP status & latency).
- **Step 3C — Controlled 4-Condition Ablation (`1:50 – 2:10`):**
  - Click **Run 4-Condition Ablation (A–D)** and scroll to the ablation table.
  - Point across rows **A, B, C, D**:
    - **A (Before Retain):** `No` → `#2 (UNKNOWN)`
    - **B (Memory OFF):** `No` → `#3 (UNKNOWN)`
    - **C (Hindsight ON, Active Bank):** `Yes` → **`#13 (HIGH)`**
    - **D (Isolated Control Bank):** `No` → `#2 (UNKNOWN)`
- **Step 3D — Cross-Site & Context Differentiation (`2:10 – 2:35`):**
  - Click **Cross-Site Transfer (FAC-ALPHA)** → point to `FAC-BETA → FAC-ALPHA` transfer with remaining uncertainty.
  - Click **Context-Specific (Harsh vs Mild)** → point to `Harsh (45°C Dust 24/7): HIGH` vs `Mild (27°C Clean Intermittent): LOW`.

**Voiceover:**
> "Now, anyone can preload a database and call it memory. To prove PartDNA actually *learns* from new experience, we built the **Live Learning Lab**.
>
> Watch the learning curve. First, I create an isolated experiment with four dedicated Hindsight banks—never touching production memory—and run a baseline assessment. Before learning, `DRV-410-REV-C` ranks **#2** with **`UNKNOWN`** risk.
>
> Next, I submit a brand-new verified 18-day overheating failure at 45 degrees and retain it live into Hindsight Cloud. You can see database persistence, Hindsight retention, and live retrievability verified separately—with safe idempotent retries if a cloud call fails.
>
> Now look at our four-condition ablation with identical inputs and constraints: before retention (`A`), with memory disabled (`B`), and on an isolated control bank (`D`), the agent cannot see the new failure. Only Condition `C` recalls the new `CASE-EXP` ID through Hindsight and immediately demotes `DRV-410-REV-C` from **#2** to **#13 (`HIGH` risk)**.
>
> Even better—it doesn't issue a dumb blanket ban. Cross-site transfer warns our Pune plant when conditions match, while context-specific learning still rates the exact same drive **`LOW` risk** in a cool 27-degree clean room."

---

### Scene 4 — Hard Safety Gates, Quarantine & Fair Benchmark (`2:35 – 3:05`)
**Screen Action:**
- Click **Replacement Studio** (`/studio`), click **Analyze & Recall Substitutions** (or show loaded results).
- Scroll over the **Agent Investigation** panel (`7 dynamic tool calls executed`: `evaluate_deterministic_gate`, `recall_hindsight_experiences`, `filter_quarantined_reports`, `synthesize_engineering_assessment`).
- Expand **Excluded Candidates** at the bottom (or show `DRV-300 Rev A` `HARD BLOCK` card with locked approval button).
- *(Optional quick switch back to Live Learning Lab)*: Point briefly to **Run Stateless vs RAG vs Hindsight Eval** metrics (`1.0` recall, `1.0` constraint compliance, `0%` rumor leakage vs BM25 RAG leaking unverified logs).

**Voiceover:**
> "Under the hood in **Replacement Studio**, you see every real backend tool call—not fake chain-of-thought. Notice two critical guardrails:
>
> First, `filter_quarantined_reports` blocks 14 unverified rumors and pending notes from entering Hindsight—in our fair benchmark against local BM25 RAG, RAG leaked unverified rumors while Hindsight stayed at zero percent leakage.
>
> Second, deterministic physics always wins: a 240-volt drive on a 415-volt asset is `HARD_BLOCK`ed in Python and its approval button stays locked—no amount of positive memory can override safety."

---

### Scene 5 — Wrap-Up & Key Takeaway (`3:05 – 3:25`)
**Screen Action:**
- End back on **Live Learning Lab** showing the **Live Verification Summary** cards + **Agent Operation Trace** + **Export Evidence JSON** button.

**Voiceover:**
> "What surprised me most building this was realizing that a `200 OK` from a memory API isn't proof of learning—you have to eliminate silent database fallbacks, quarantine rumors before retention, and test across isolated control banks and process restarts.
>
> Specifications tell an engineer what *should* work. With Hindsight, PartDNA AI remembers what *actually happened* afterward—so factories stop paying twice for the same mistake. Thank you."
