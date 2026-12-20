# Researchers Published 188 Papers. What If Agents Remembered Mistakes Instead?

*How we used Hindsight to build an industrial AI agent that learns from failures, challenges its previous recommendations, and makes better-informed decisions without model retraining.*

![Editorial illustration of an industrial geared motor and spare coupling with subtle teal network lines connecting two factory silhouettes](article_assets/01_cover.jpg)
*Figure 1: PartDNA AI connects verified component substitution outcomes across manufacturing plants without retraining the underlying language model.*

A replacement motor passes its mandatory catalogue checks, overheats after 18 days, and fails. Another factory is about to make the same decision.

Could an AI agent learn from the first failure before the second factory repeats it?

In an illustrative industrial scenario backed by a controlled synthetic experiment (`EXP-20261217-144500-B6A9A2`), retaining a single verified overheating failure shifted the same component from rank **#2** (`UNKNOWN` historical risk) to rank **#13** (`HIGH` historical risk) in a fresh assessment session. There were no weight updates, no prompt edits injecting the outcome, and no changes to the plant's engineering constraints.

Together with two fellow AI Engineer interns from **Team OneByZero**, I built [PartDNA AI](https://partdna-web.agreeablesea-7e084fda.centralindia.azurecontainerapps.io/) to explore that question. The interesting result is not the ranking number itself—it is being able to prove, step by step, that a newly acquired field experience in [Hindsight's persistent agent memory](https://github.com/vectorize-io/hindsight) causally drove the shift.

## The research gap that got us interested

Industrial lines often run for decades after an original equipment manufacturer discontinues a drive family such as `OEM-KVR-400` or `OEM-HLM-500`. Replacing an entire conveyor or palletizer is rarely practical, so reliability engineers look for drop-in alternatives that satisfy voltage, torque, flange, and ambient temperature limits.

Compatibility and reliability are different questions.

In 2026, researchers Yan Liu and Marc Zolghadri published [a systematic review of three decades of product obsolescence management research](https://link.springer.com/article/10.1007/s00163-026-00470-8) in *Research in Engineering Design*. Examining **188 papers published between 1993 and 2023**, they grouped the literature into seven themes—including **upgrade and replacement**, mitigation, monitoring, forecasting, design refresh, general management, and obsolescence impacts—and noted persistent gaps around predictive accuracy, integrating strategies across contexts, and guiding practitioners toward context-appropriate decisions.

That does not imply 188 papers failed to solve the problem PartDNA explores, nor does it mean historical failure tracking in maintenance is novel. Conventional computerized maintenance management systems already log work orders, and reliability engineering has mature predictive models. We wanted to examine a narrower systems question: can an operational AI agent acquire a verified post-installation outcome, recall it across plants under comparable conditions, and reconsider an earlier recommendation without retraining its model?

## Two kinds of knowledge, two different responsibilities

From the start, we separated PartDNA AI into two distinct knowledge planes rather than pushing everything into one prompt or vector index.

**Authoritative engineering facts live in PostgreSQL.** Component specifications (`rated_voltage_v`, `rated_torque_nm`, `max_ambient_temp_c`), asset requirements, hardware revision lineage (`supersedes_part_uid`), engineering approvals, and audit records belong in a relational database. A language model should never infer that a drive with insufficient torque is safe simply because a field note mentions it worked once.

**Experiential field memory lives in Hindsight.** What actually happened after installation—under continuous 24/7 load versus intermittent duty, at 45 °C in abrasive limestone dust versus 27 °C clean indoor operation, for 18 days versus 120 days, and with what verified root cause—needs associative recall and cross-case reflection across facilities.

Our stack uses React and TypeScript for the engineering workspace, FastAPI and SQLAlchemy for backend orchestration, PostgreSQL for authoritative records, Hindsight Cloud for Retain, Recall, and Reflect operations, and Groq for evidence-grounded synthesis with a deterministic template fallback. Within `AnalysisEngine`, each investigation adapts dynamically to the evidence retrieved rather than forcing a rigid prompt chain.

![PartDNA AI two-plane architecture separating PostgreSQL and the deterministic compatibility gate from Hindsight Retain, Recall, and Reflect](article_assets/04_system_architecture.png)
*Figure 2: System architecture diagram. Authoritative specifications and physical compatibility gates remain isolated from Hindsight experiential memory and Groq synthesis.*

The bottom feedback arrow is what turns a static lookup tool into a learning system. An engineer's sign-off does not end the loop—its observed field outcome becomes evidence for the next plant facing the same obsolete drive.

![PartDNA AI Replacement Studio showing dynamic investigation tool steps, candidate counts, and decision summary](article_assets/05_replacement_studio.png)
*Figure 3: Replacement Studio (`docs/screenshots/replacement-studio.png`) displaying tool execution latencies, 20 evaluated candidates, 11 hard-blocked parts, and verified Hindsight recalls.*

## Remembering an experience through Retain, Recall, and Reflect

Storing a summary like *"DRV-410-REV-C is unreliable"* throws away everything an engineer needs to judge transferability. Was the failure caused by stator winding defects or clogged intake shrouds? Was the environment dusty? How long did it run before failing? Did a later hardware revision fix it?

We mapped the workflow onto the three core primitives described in the [Hindsight developer documentation](https://hindsight.vectorize.io/):

- **Retain** writes verified post-installation outcomes with structured provenance (`document_id=case.case_id`), operating conditions, duration, and supersession links (`supersedes_case_id`). Unverified rumors and pending trials (`verification_status != "ENGINEER_VERIFIED"`) are explicitly quarantined in PostgreSQL and never retained in Hindsight.
- **Recall** queries Hindsight during an assessment (`budget="mid"`) to surface relevant experiences across facilities. Retrieved `case_id` references connect back to PostgreSQL source records, and in controlled experiments (`strict_no_db_fallback=True`), an empty Recall result strictly yields zero experiential evidence rather than silently querying SQL history.
- **Reflect** synthesizes lessons across accumulated observations—weighing matching versus differing conditions, separating hardware revisions, surfacing conflicts, and stating remaining engineering uncertainty instead of inventing failure probabilities.

Two real excerpts from [`hindsight_service.py`](https://github.com/lazypandaa/partdna-ai/blob/main/partdna-backend/app/services/hindsight_service.py) show how verification quarantine and stable case provenance are enforced at ingestion time:

```python
        # From build_retain_payload() — stable document_id ties memory back to SQL
        return {
            "items": [
                {
                    "content": content,
                    "metadata": metadata,
                    "document_id": case.case_id,
                }
            ]
        }

    # From retain_outcome() — quarantine unverified chatter before Retain
    if outcome.verification_status != "ENGINEER_VERIFIED":
        self.last_retain_memory_source = "quarantined"
        return False, None, None
```

During controlled testing, the Live Learning Lab also tracks asynchronous Hindsight `operation_id` polling until `completion_status == "completed"`, captures HTTP status codes and memory references without fabricating IDs, verifies retrievability via Recall before proceeding, and supports idempotent retries on transient failures without creating duplicate case records.

## Memory should never override physics

Before Hindsight is ever consulted, every candidate passes through [`deterministic_gate.py`](https://github.com/lazypandaa/partdna-ai/blob/main/partdna-backend/app/services/deterministic_gate.py). Voltage mismatches, insufficient torque, and exceeded ambient temperature ratings trigger `HARD_BLOCK`; missing mandatory specifications trigger `ABSTAIN_MISSING_DATA`.

```python
    # Check torque constraint (deterministic_gate.py)
    if (
        part.torque_rating_nm is not None
        and context.required_torque_nm is not None
        and part.torque_rating_nm < context.required_torque_nm
    ):
        violations.append(
            f"Insufficient torque: {part.part_uid} is rated for {part.torque_rating_nm} Nm, "
            f"below asset requirement of {context.required_torque_nm} Nm."
        )
```

Passing this gate only establishes that implemented electrical, torque, and ambient checks passed—not that flange tolerances or VFD harmonics are validated. And critically, positive historical memory can never override a `HARD_BLOCK`. Approving a blocked candidate through the API returns `HTTP 400`; PartDNA remains a decision-support tool under human engineering authority.

## Same component, different operating environment

Consider a severe-duty Casting Shakeout Feeder Belt (`AST-PB-02`) in our synthetic dataset (`partdna_complete_database`): `625 Nm` minimum torque, `415 V`, `49 °C` peak ambient temperature (`45 °C` nominal), and continuous abrasive dust.

In the authoritative backend catalog, `DRV-610-REV-B` (`NarmaTorque Systems`) is rated for `665 Nm` and `50 °C` at `415 V`, so it passes the deterministic spec gate. Yet its synthetic field history contains both a 55-day bearing seizure on `AST-PB-02` (`CASE-2026-012`) and a 65-day bearing seizure on `AST-PB-01` (`CASE-2025-015`) due to single-lip seal dust ingress—alongside a 120-day trouble-free observation (`CASE-2025-007`) after fitting a brass IP66 gland.

Neither "ban `DRV-610-REV-B` everywhere" nor "approve it because specs pass" is defensible. Hindsight Recall surfaces those contradictory records so an engineer investigates sealing adequacy before deploying in silica dust, while recognizing that those severe foundry seizures do not carry identical weight in a cleaner, cooler, intermittent facility.

We observed the same behavior directly with `DRV-410-REV-C` (`415 V`, `415 Nm`, `46 °C`) in our live learning experiment:
- **Context differentiation:** After retaining a harsh-environment overheating failure (`CASE-EXP-2026-1466`, `18 days` at `45 °C` continuous high dust) and a clean-environment success (`CASE-EXP-2026-7474`, `120 days` at `27 °C` clean indoor intermittent duty), fresh assessments recalled both cases in both settings—yet rated `DRV-410-REV-C` as **`HIGH`** risk (`#13`) in harsh duty and **`LOW`** risk (`#2`) in mild duty.
- **Revision awareness:** Evaluating `DRV-520-REV-B` (`50 °C` rating, upgraded heat sink, `supersedes_part_uid: "DRV-520-REV-A"`) recalled `CASE-2026-002` (`180 days`, `SUCCESS`) and set `legacy_failure_not_inherited=true` so `REV-B` did not blindly inherit `DRV-520-REV-A`'s 5-day overheating failure (`CASE-2025-014`), while still requiring a monitored pilot run.
- **Root-cause correction with preserved provenance:** Retaining a teardown correction (`CASE-EXP-2026-FDD0`, `supersedes_case_id="CASE-EXP-2026-1466"`) updated the diagnosis from suspected insufficient winding thermal margin to clogged shroud intake and a loose fan key (`original_provenance_preserved=true`). Subsequent recalls surfaced both the original failure and the superseding correction.

All of these scenarios use synthetic records designed to test realistic engineering failure modes; they are not measurements of field reliability at real factories.

## How do we know the agent actually learned?

Plausible LLM prose proves nothing if an answer leaked from seed data, a prompt, or a SQL fallback query. To establish causal learning from Hindsight, we built an isolated **Live Learning Lab** ([`live_learning_service.py`](https://github.com/lazypandaa/partdna-ai/blob/main/partdna-backend/app/services/live_learning_service.py)) that provisions four temporary `partdna-exp-*` memory banks per experiment—`-active`, `-baseline`, `-control`, and `-snapshot`—leaving the production `PartDNA` bank untouched.

![PartDNA AI Live Learning Lab displaying isolated memory banks, 7 verification summary cards, and Hindsight retention status](article_assets/02_live_learning_lab.png)
*Figure 4: Live Learning Lab UI (`EXP-20261217-144500-B6A9A2`) showing the four isolated banks and before/after shift for `DRV-410-REV-C` (`#2 UNKNOWN` to `#13 HIGH`).*

In executed run **`EXP-20261217-144500-B6A9A2`** evaluating `DRV-410-REV-C` on `AST-PB-03` (`415 V`, `400 Nm`, `45 °C`, `Continuous 24/7`, `High` vibration, `High Dust / Dry`), we kept the LLM configuration (`prompt_version="partdna-live-v1.0"`, `temperature=0.1`), 20-part candidate inventory, and deterministic constraints identical across four controlled conditions:

1. **Baseline (`-baseline` bank, 6 seed cases, new case absent):** `DRV-410-REV-C` passed specs and ranked **`#2`** with **`UNKNOWN`** risk.
2. **Retain + Safe Retry:** Submitting a previously unseen synthetic 18-day overheating failure (`CASE-EXP-2026-1466`) with simulated `HTTP 503` saved to SQLite (`db_persisted=True`, `hindsight_retained=False`). Triggering safe async retry polled Hindsight operation `9febc45b-3a2b-4b74-ac1c-21ad2bc3911a` until `completed` (`14,632 ms`, `retrievable_verified=True`) with zero duplicate records.
3. **Negative control (`CASE-EXP-2026-36DC`):** Submitting an `UNVERIFIED_FIELD_REPORT` stayed quarantined (`hindsight_retained=False`) and produced zero recalls.
4. **Independent four-condition ablation** in fresh sessions:

| Condition | Memory Mode | Bank Used | New Experience Available | `DRV-410-REV-C` Rank | Historical Risk | `DRV-300-REV-A` (240 V) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A — Before Retain** | Hindsight ON | `-baseline` | No (6 seed cases) | `#2` | `UNKNOWN` | `HARD_BLOCK` |
| **B — After Retain** | Memory OFF | `disabled` | No (`0` recalled) | `#3` | `UNKNOWN` | `HARD_BLOCK` |
| **C — Active bank after Retain** | Hindsight ON | `-active` | **Yes (`CASE-EXP-2026-1466`)** | **`#13`** | **`HIGH`** | `HARD_BLOCK` |
| **D — Isolated control bank** | Hindsight ON | `-control` | No (6 seed cases) | `#2` | `UNKNOWN` | `HARD_BLOCK` |

Across every condition, the incompatible 240 V unit (`DRV-300-REV-A`) stayed `HARD_BLOCK`, and `DRV-900-REV-A` (missing temperature spec) remained `ABSTAIN_MISSING_DATA`. After terminating the backend process and launching a fresh `uvicorn` worker (`PID 19016`), a new session still recalled `CASE-EXP-2026-1466`, `CASE-EXP-2026-7474`, and `CASE-EXP-2026-FDD0` directly from Hindsight Cloud.

![Live Learning Lab controlled 4-condition ablation table and side-by-side baseline comparison](article_assets/03_four_condition_experiment.png)
*Figure 5: Live Learning Lab 4-condition ablation view captured during an interactive UI verification run (`EXP-20261219-145413-983F23`, `CASE-EXP-2026-0E3E`), reproducing the identical `#2 UNKNOWN` to `#13 HIGH` shift exclusively in Condition C.*

What surprised me most was that improving the agent's decision did not require improving the underlying model. It required improving what the agent knew from experience. The intelligence was not entirely in the model—part of it lived in the experiences the system could retain, retrieve, and reason over. That distinction changed how I think about building operational AI agents, even though memory never removes the need for strong reasoning or engineering validation.

We also ran a preliminary two-trial baseline comparison giving local BM25 identical access to newly submitted synthetic records (`evaluation_results.json`, `trials=2`). Local in-process BM25 matched single-hop lookup of `CASE-EXP-2026-1466` in `2 ms` versus `835.8 ms` average Hindsight Cloud Recall latency (`7,897.3 ms` average Retain latency; `20,713.9 ms` average end-to-end assessment including LLM and Reflect). Because the BM25 corpus indexed all records indiscriminately, it leaked one quarantined record per trial (`rag_quarantine_leak_count=1`), whereas Hindsight excluded quarantined items completely. That quarantine difference reflects our ingestion eligibility policy rather than an inherent flaw in BM25, and local millisecond lookup versus HTTPS round-trips is not an apples-to-apples latency race; a broader multi-trial benchmark with matched pre-filtering is still open work.

## A successful memory API call is not proof of learning

One of the hardest bugs we caught during code review was subtle: calling Hindsight successfully did not prove Hindsight was driving the recommendation.

In an earlier `recall_experiences` implementation, a `2xx` HTTP response set `memory_source = "hindsight_cloud"`, yet relaxed fallback logic could still coexist with PostgreSQL history queries. If a fallback quietly supplies the same historical outcomes when memory is unreachable or empty, an agent can appear to "remember" even if the memory bank was empty or ignored. Integration is not causation.

We fixed that in [`hindsight_service.py`](https://github.com/lazypandaa/partdna-ai/blob/main/partdna-backend/app/services/hindsight_service.py) and `live_learning_service.py` by enforcing an explicit no-SQL-fallback boundary in experiments (`strict_no_db_fallback=True`):

```python
        # Strict experiment isolation (live_learning_service.py -> hindsight_service.py)
        recalled_by_part, memory_source, hindsight_error = await self.hindsight.recall_experiences(
            db=db, part_uids=part_uids, operating_context=ctx,
            bank_id=target_bank_id, strict_no_db_fallback=True,
        )

        # In recall_experiences() — empty or failed cloud recall never leaks SQL history
        if self.settings.STRICT_LIVE_MODE or strict_no_db_fallback:
            return recalled_by_part, "local_fallback", hindsight_error
```

Hindsight Recall is now the strict selection gate: it selects which verified `case_id` experiences enter the assessment, PostgreSQL hydrates context metadata only for those already-recalled IDs, and empty recall stays empty. Combined with tracking database write (`db_persisted`), async Retain completion, live retrievability (`retrievable_verified`), isolated `-control` banks, and process-restart verification, this makes [persistent agent memory architecture](https://vectorize.io/what-is-agent-memory) falsifiable rather than theatrical.

![Continuous experiential learning loop from deterministic assessment through engineer review, field observation, Hindsight retention, and cross-site reuse](article_assets/06_continuous_learning_loop.png)
*Figure 6: Continuous learning cycle implemented across PartDNA AI, separating SQL facts, human sign-off, quarantined rumors, and Hindsight memory.*

## What we learned building PartDNA

- **Separate facts from experience.** Component specifications and installation observations carry different authority. Enforcing deterministic gates in code before any memory retrieval keeps safety boundaries auditable.
- **Store context and provenance, not verdicts.** A failure stripped of revision, ambient temperature, duty class, and duration creates brittle bans. Corrections via `supersedes_case_id` let an agent update root causes without erasing original observations.
- **Verify causal dependency.** A `200 OK` from a memory endpoint only tests connectivity. Without isolated control banks, strict no-fallback boundaries, and restart tests, database leaks can masquerade as agent learning.
- **Preserve the right to abstain.** Missing specifications (`DRV-900-REV-A`), unknown vibration levels when vibration failures exist, and conflicting site histories should trigger clarification or human escalation—not fabricated confidence.
- **Respect the boundaries of synthetic proof.** Our industrial dataset is synthetic, a single controlled experiment does not establish statistical significance, and historical outcomes never guarantee future reliability. Real plant deployment would require validated CMMS/datasheet feeds and qualified reliability sign-off.

The research gap that motivated PartDNA remains larger than this application. Predicting industrial reliability requires field evidence, engineering models, and validation. Persistent memory does not replace any of them.

What it offers is a practical way to make experience available at the moment a decision is made. We did not want to build an agent that simply remembers what it recommended yesterday. We wanted one that remembers what happened afterward—so one factory's expensive mistake can become another factory's timely warning.

For teams building operational agents: how are you separating unverified field chatter from verified failure memory—and how do you verify that your memory layer is causally driving decisions rather than quietly falling back to database state?

## Explore PartDNA AI

- **Live Application:** [PartDNA AI Web Workspace](https://partdna-web.agreeablesea-7e084fda.centralindia.azurecontainerapps.io/)
- **Source Code & Verification Logs:** [PartDNA AI on GitHub](https://github.com/lazypandaa/partdna-ai) · [Live Learning Verification Report](https://github.com/lazypandaa/partdna-ai/blob/main/PARTDNA_LIVE_LEARNING_REPORT.md)
- **Hindsight Memory:** [Hindsight GitHub Repository](https://github.com/vectorize-io/hindsight) · [Hindsight Developer Documentation](https://hindsight.vectorize.io/)

*Built by Team OneByZero — three AI Engineer interns exploring how AI agents can learn from the consequences of engineering decisions.*
