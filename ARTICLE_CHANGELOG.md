# PartDNA AI Technical Article — Changelog

**Comparison:** `article_medium_original_backup.md` (`article.md`) → `article_medium_final.md`  
**Date:** `2026-12-19`

---

## 1. Original Content Preserved
- **Title:** Kept `# Researchers Published 188 Papers. What If Agents Remembered Mistakes Instead?` unchanged.
- **Core Insights Preserved:** Retained *"Compatibility and reliability are different questions"*, *"Memory should never override physics"*, *"A successful memory API call is not proof of learning"*, *"Integration is not causation"*, and the distinction between remembering yesterday's recommendation vs. remembering what happened afterward.
- **Verified Experiment (`EXP-20261217-144500-B6A9A2`):** Kept the core experiment, isolated bank design, 4-condition ablation (`A`, `B`, `C`, `D`), quarantine negative control (`CASE-EXP-2026-36DC`), `uvicorn` restart persistence, and `DRV-300-REV-A` `HARD_BLOCK` invariance.

## 2. Content Improved
- **Subtitle Added:** Added the clear technical subtitle positioning Hindsight experiential learning without model retraining.
- **Stronger Opening Hook:** Condensed the opening to surface the 18-day failure scenario, its synthetic-experiment grounding, and the `#2 UNKNOWN` → `#13 HIGH` result immediately in the lead paragraphs.
- **Deeper Hindsight Walkthrough:** Structured Retain, Recall, and Reflect explicitly with operational mechanics (`document_id=case.case_id`, quarantine gate, async `operation_id` polling, SQL hydration of Hindsight-selected IDs, and `strict_no_db_fallback=True`).
- **Context, Revision & Correction Evidence:** Expanded `Same component, different operating environment` with verified experiment evidence from `CASE-EXP-2026-7474` (harsh vs. mild differentiation), `DRV-520-REV-B` revision isolation, and `CASE-EXP-2026-FDD0` root-cause correction preserving provenance.
- **Honest BM25 Comparison:** Clarified that `2 ms` local BM25 vs `835.8 ms` cloud Recall is not an apples-to-apples latency race, and that `rag_quarantine_leak_count=1` reflected corpus eligibility policy rather than an inherent BM25 defect.

## 3. New Sections & Additions
- **Cover & Continuous Learning Loop Visuals:** Added editorial cover image (`01_cover.jpg`), system architecture diagram (`04_system_architecture.png`), 4-condition ablation UI screenshot (`03_four_condition_experiment.png`), and continuous learning loop diagram (`06_continuous_learning_loop.png`), all stored under `article_assets/` with alt text and numbered figure captions.
- **Surprising Discovery Reflection:** Added the author reflection immediately following the controlled 4-condition experiment explaining why changing what the agent knew changed its engineering judgment without changing model weights.
- **`Explore PartDNA AI` Section:** Added links to the live application, GitHub repository (`https://github.com/lazypandaa/partdna-ai`), `PARTDNA_LIVE_LEARNING_REPORT.md`, Hindsight GitHub/Docs, and Team OneByZero acknowledgment.

## 4. Repetitive Content Removed
- Removed the duplicated **"How do I know the agent learned anything?"** heading and duplicated 4-condition ablation/BM25 paragraphs that appeared twice in `article.md` (lines 25–46 and lines 123–145 of `article_medium_original_backup.md`).

## 5. Unsupported Claims Corrected
- **Liu & Zolghadri (2026) Citation Precision:** Open bibliographic records verified 188 papers across 1993–2023 in *Research in Engineering Design* and seven topics including *upgrade and replacement*, but the exact sub-count `"31"` and verbatim phrase `"post-replacement performance and reliability"` could not be re-verified from open abstract snippets behind Springer's paywall. Replaced that unverified sub-count with verified abstract/taxonomy findings.
- **Synthetic Asset Clarification (`AST-PB-01` vs `AST-PB-02`):** Corrected `CASE-2025-015` context—authoritative `installation_outcomes.json` places `CASE-2025-015` (65-day bearing seizure) on `AST-PB-01`, while `CASE-2026-012` (55 days) and `CASE-2025-007` (120 days) occurred on `AST-PB-02`. Documented frontend fallback (`partdnaSeed.ts`) vs backend (`parts.json`/`assets.json`) discrepancies in `ARTICLE_FACT_CHECK_REPORT.md`.

## 6. Team Attribution Changes
- Updated authorship framing from solo `"I"` throughout to collaborative ownership by **Team OneByZero** (three AI Engineer interns, authored by **Jahnavi**), introducing collaboration naturally once in the lead (`"Together with two fellow AI Engineer interns from Team OneByZero, I built PartDNA AI..."`), using `"we"` for shared design/experiments and `"I"` for personal reflections, plus one brief acknowledgment in `Explore PartDNA AI`.

## 7. Visual Improvements
- Replaced broken/relative `docs/screenshots/*` references with a self-contained `article_assets/` directory containing 6 verified, publication-ready image assets (`01_cover.jpg`, `02_live_learning_lab.png`, `03_four_condition_experiment.png`, `04_system_architecture.png`, `05_replacement_studio.png`, `06_continuous_learning_loop.png`), each paired with descriptive alt text and figure captions.

## 8. Remaining Publication Blockers
1. **Live Medium Publication (`Requirement 9`):** Author needs to paste `article_medium_final.md`, upload the 6 files from `article_assets/`, and publish publicly on Medium (see `MEDIUM_PUBLISHING_GUIDE.md`).
2. **Demo Video URL:** No public video link exists in the repo (`docs/DEMO_VIDEO_SCRIPT_FULL.md` is text-only). Record/upload the demo video and insert its public URL in `Explore PartDNA AI` if desired before publishing.
3. **GitHub Push Sync:** Ensure recent local artifacts/docs (`PARTDNA_LIVE_LEARNING_REPORT.md`) are pushed to `https://github.com/lazypandaa/partdna-ai` (`main`) so repository blob links resolve live.
