# Medium Publishing Guide — PartDNA AI Technical Article

## 1. Publishing Metadata (Keep Separate From Article Body)

- **Final Article Title:**  
  `Researchers Published 188 Papers. What If Agents Remembered Mistakes Instead?`
- **Subtitle:**  
  `How we used Hindsight to build an industrial AI agent that learns from failures, challenges its previous recommendations, and makes better-informed decisions without model retraining.`
- **SEO Title:** *(58 chars)*  
  `Industrial AI Agents With Hindsight Persistent Memory`
- **SEO Description:** *(153 chars)*  
  `How Team OneByZero built PartDNA AI using Hindsight Retain, Recall, and Reflect so industrial spare-part agents learn from failures without retraining.`
- **Short Social-Sharing Description (LinkedIn / X / Reddit):**  
  `A replacement motor passes every datasheet check and burns out 18 days later. We built PartDNA AI with Hindsight persistent memory so one factory's verified failure becomes another factory's warning—dropping a candidate from #2 to #13 without model retraining.`
- **Recommended Cover-Image Alt Text:**  
  `Editorial illustration of an industrial geared motor and spare coupling with subtle teal network lines connecting two factory silhouettes`
- **Estimated Reading Time:** ~10–11 minutes (`2,646` raw Markdown whitespace tokens including links, tables, and code blocks)
- **Author:** Jahnavi (Team OneByZero)
- **Five Recommended Medium Topics:**
  1. `Artificial Intelligence`
  2. `AI Agents`
  3. `Software Engineering`
  4. `Machine Learning`
  5. `Data Engineering` *(or `Generative AI` if Medium auto-suggests `Agentic AI`)*

---

## 2. Visual Assets & Exact Placement Instructions

Upload files directly from `article_assets/` into the Medium editor (do not rely on relative Markdown paths after pasting into Medium):

| Order | Local File | Placement in Medium Draft | Caption | Alt Text |
| :---: | :--- | :--- | :--- | :--- |
| **1** | `article_assets/01_cover.jpg` | Immediately below the title & subtitle (also set as Medium Story Preview / Featured Image) | *Figure 1: PartDNA AI connects verified component substitution outcomes across manufacturing plants without retraining the underlying language model.* | Editorial illustration of an industrial geared motor and spare coupling with subtle teal network lines connecting two factory silhouettes |
| **2** | `article_assets/04_system_architecture.png` | Under **Two kinds of knowledge, two different responsibilities**, right after the architectural stack paragraph | *Figure 2: System architecture diagram. Authoritative specifications and physical compatibility gates remain isolated from Hindsight experiential memory and Groq synthesis.* | PartDNA AI two-plane architecture separating PostgreSQL and the deterministic compatibility gate from Hindsight Retain, Recall, and Reflect |
| **3** | `article_assets/05_replacement_studio.png` | At the end of **Two kinds of knowledge, two different responsibilities** | *Figure 3: Replacement Studio (`docs/screenshots/replacement-studio.png`) displaying tool execution latencies, 20 evaluated candidates, 11 hard-blocked parts, and verified Hindsight recalls.* | PartDNA AI Replacement Studio showing dynamic investigation tool steps, candidate counts, and decision summary |
| **4** | `article_assets/02_live_learning_lab.png` | Under **How do we know the agent actually learned?**, right after introducing the Live Learning Lab | *Figure 4: Live Learning Lab UI (`EXP-20261217-144500-B6A9A2`) showing the four isolated banks and before/after shift for `DRV-410-REV-C` (`#2 UNKNOWN` to `#13 HIGH`).* | PartDNA AI Live Learning Lab displaying isolated memory banks, 7 verification summary cards, and Hindsight retention status |
| **5** | `article_assets/03_four_condition_experiment.png` | Immediately below the 4-condition ablation table | *Figure 5: Live Learning Lab 4-condition ablation view captured during an interactive UI verification run (`EXP-20261219-145413-983F23`, `CASE-EXP-2026-0E3E`), reproducing the identical `#2 UNKNOWN` to `#13 HIGH` shift exclusively in Condition C.* | Live Learning Lab controlled 4-condition ablation table and side-by-side baseline comparison |
| **6** | `article_assets/06_continuous_learning_loop.png` | At the end of **A successful memory API call is not proof of learning**, right before **What we learned building PartDNA** | *Figure 6: Continuous learning cycle implemented across PartDNA AI, separating SQL facts, human sign-off, quarantined rumors, and Hindsight memory.* | Continuous experiential learning loop from deterministic assessment through engineer review, field observation, Hindsight retention, and cross-site reuse |

---

## 3. Formatting Instructions for Medium

1. **Title & Subtitle:** Paste the Title as **H1** (large `T` icon in Medium) and the Subtitle directly below it as **Kicker / Subtitle** (`small T` icon, not italic prose).
2. **Tables (Important Medium Caveat):** Medium does **not** natively parse Markdown pipe tables cleanly when pasted directly. Convert the 4-Condition Ablation Markdown table into either:
   - An **embedded GitHub Gist** (cleanest for code & wide tables on Medium), or
   - Rely on **Figure 5 (`03_four_condition_experiment.png`)**, which renders the full 4-condition table crisply, paired with clean formatted bulleted lines for A–D.
3. **Code Blocks:** After pasting Python snippets, ensure Medium formats them in monospace code blocks (`Ctrl+Alt+6` / triple backticks) and verify syntax indentation is preserved.
4. **Links Verification Before Publishing:** Click every hyperlink in preview mode:
   - Springer DOI: `https://link.springer.com/article/10.1007/s00163-026-00470-8`
   - Live App: `https://partdna-web.agreeablesea-7e084fda.centralindia.azurecontainerapps.io/`
   - PartDNA GitHub: `https://github.com/lazypandaa/partdna-ai`
   - Live Learning Report: `https://github.com/lazypandaa/partdna-ai/blob/main/PARTDNA_LIVE_LEARNING_REPORT.md`
   - Hindsight GitHub: `https://github.com/vectorize-io/hindsight`
   - Hindsight Docs: `https://hindsight.vectorize.io/`
   - Agent Memory Overview: `https://vectorize.io/what-is-agent-memory`

---

## 4. Public Visibility & Verification Steps

1. In Medium, click **Publish** → set **Public** (do **not** put behind the Member-Only paywall if you want evaluators and open-web readers to view without login).
2. Open the resulting `https://medium.com/@.../researchers-published-188-papers-...` URL in an **incognito / private browser window** to confirm `HTTP 200`, full article visibility without paywall/login gate, crisp rendering of all 6 uploaded images, and working hyperlinks.

---

## 5. Remaining Manual Actions & Publication Blockers

1. **Public Publication Still Pending:** The article is finalized locally in `article_medium_final.md` and must still be pasted, formatted, and published to Medium (or DEV Community) by the author to obtain a live public URL.
2. **Demo Video URL Blocker:** No recorded demo video URL (`YouTube` / `Loom` / `Vimeo`) exists in the repository (`docs/DEMO_VIDEO_SCRIPT_FULL.md` is a recording script). Record and upload the walkthrough video, verify its public URL, and add `- **Demo Video:** [Watch Demo Walkthrough](<verified_url>)` under **Explore PartDNA AI** before publishing (or leave omitted until ready).
3. **Optional Git Push Sync:** Ensure local commits/files (`PARTDNA_LIVE_LEARNING_REPORT.md` and latest updates) are pushed to `https://github.com/lazypandaa/partdna-ai` (`main` branch) so all deep links into GitHub (`PARTDNA_LIVE_LEARNING_REPORT.md`, `hindsight_service.py`, `deterministic_gate.py`, `live_learning_service.py`) resolve to `HTTP 200`.
