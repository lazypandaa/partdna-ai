# PartDNA AI — 60-Second Live Learning Demonstration Script

1. **[0:00–0:10] Open Live Learning Lab**  
   Navigate to **Memory ON vs OFF -> Live Learning Lab** (`http://localhost:5173/compare`). Click **New Experiment** (`matched_baseline` mode) to provision 4 isolated `partdna-exp-*` Hindsight banks without touching the production `PartDNA` bank.

2. **[0:10–0:20] Capture Baseline (Before New Experience)**  
   Click **Run Baseline Assessment** on `AST-PB-03` (45°C, High Dust, Continuous 24/7). Point out that `DRV-410-REV-C` passes deterministic specs with `UNKNOWN` experiential risk and zero recalled failures.

3. **[0:20–0:35] Acquire & Retain New Experience**  
   Submit the synthetic `DRV-410-REV-C` 18-day overheating observation (optionally toggle **Simulate Retain Failure** first, then click **Safe Retry** to show zero duplicates). Highlight the live `db_persisted=true`, `hindsight_retained=true`, `retrievable_verified=true`, HTTP status, and operation latency.

4. **[0:35–0:50] Controlled Ablation & Cross-Site Transfer**  
   Click **Run 4-Condition Ablation (A–D)**: show Condition **C** (Hindsight ON after retain) recalls the new `CASE-EXP-*` ID, raises risk to `HIGH`, and demotes `DRV-410-REV-C`, while **A** (before retain), **B** (Memory OFF), and **D** (isolated control bank) cannot access it—and `DRV-300-REV-A` remains `HARD_BLOCK`. Click **Cross-Site Transfer (FAC-ALPHA)** and **Context-Specific (Harsh vs Mild)** to show facility transfer with explicit uncertainty and context differentiation (`HIGH` at 45°C dusty vs `LOW` at 27°C clean).

5. **[0:50–1:00] Persistence, Trace & Evidence Export**  
   Click **Verify Session Persistence** and **Export Evidence JSON** to download the sanitized reproducible package and inspect the backend-verified **Agent Operation Trace**.
