# Researchers Published 188 Papers. What If Agents Remembered Mistakes Instead?

A replacement motor can pass every catalogue check and still seize after two months on a factory floor. The interesting question for me was not whether an AI agent could find another motor, but whether it could remember why the previous one failed when an engineer at another factory faced the same decision.

That question led me to build [PartDNA AI](https://partdna-web.agreeablesea-7e084fda.centralindia.azurecontainerapps.io), an industrial component replacement agent whose memory is organized around experiences rather than answers.

## The research gap that got me interested

Industrial equipment often outlives the availability of its original components. When a manufacturer discontinues a geared drive, replacing the entire production line is rarely the first option. Engineers look for alternatives that satisfy electrical, mechanical, and environmental requirements.

But compatibility and reliability are different questions.

In 2026, researchers Yan Liu and Marc Zolghadri published [a systematic review of three decades of product obsolescence management research](https://link.springer.com/article/10.1007/s00163-026-00470-8). They examined 188 papers published between 1993 and 2023, including 31 addressing upgrades and replacements. Among the research gaps was limited attention to predicting performance and reliability after replacement.

That does not mean 188 papers tried and failed to solve the same problem. Nor does it mean historical maintenance reasoning is new. It does suggest an interesting engineering direction: make the outcome of one replacement available as evidence for the next.

I wanted to explore a narrower question than predicting equipment lifetime: can an agent acquire a verified maintenance experience, retrieve it in a different operating context, and use it to reconsider a recommendation without retraining its language model?

## Two kinds of knowledge, two different responsibilities

I separated the system into two kinds of knowledge from the beginning.

The first is authoritative engineering data: component ratings, asset requirements, revision identifiers, installation records, and approvals. PostgreSQL owns these records. A language model has no business deciding that a motor rated for insufficient torque is compatible because another engineer once installed it successfully.

The second is experiential knowledge: what happened after installation, under which conditions, for how long, and with what diagnosis. This is where I use [Hindsight's persistent agent memory](https://github.com/vectorize-io/hindsight).

The application uses React and TypeScript for the interface, FastAPI and SQLAlchemy for the backend, PostgreSQL for structured records, and Groq for final language-model synthesis. `AnalysisEngine` orchestrates investigations dynamically according to the evidence available rather than running a fixed sequence of prompts for every candidate:

```text
React → FastAPI → AnalysisEngine
                     ├─ PostgreSQL: specifications and requirements
                     ├─ Compatibility gate: pass / block / abstain
                     ├─ Hindsight: Recall → Reflect
                     └─ Groq: evidence-grounded assessment
                                ↓
                         Engineer review
                                ↓
                      Verified installation outcome
                         ├─ PostgreSQL audit record
                         └─ Hindsight Retain
```

The important arrow is the last one. A recommendation is not the end of the workflow. Its eventual outcome becomes input to future decisions.

![PartDNA AI Replacement Studio showing dynamic Agent Investigation tool calls and decision summary](docs/screenshots/replacement-studio.png)

## Memory should never override physics

The first boundary is deliberately boring Python. In the repository's `deterministic_gate.py`, torque compatibility is evaluated independently of any retrieved memory:

```python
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

The gate also checks voltage and ambient temperature ratings. Known violations produce `HARD_BLOCK`; missing mandatory information produces `ABSTAIN_MISSING_DATA`. A pass means the implemented checks passed, not that every mechanical or electrical installation requirement has been validated.

This distinction matters because memory is inherently contextual. A historical success cannot establish that a component meets a new asset's requirements. Likewise, a failure does not automatically make a technically compatible component unsuitable everywhere.

I want the agent to explain those distinctions, not erase them with a confidence score.

## The difficult part: remembering an experience, not a verdict

A tempting way to implement memory would be to store something like "DRV-610 Rev B is unreliable." That is concise, searchable, and almost useless without context.

Was the bearing damaged by abrasive dust? Was the motor overloaded? Did the installation have inadequate sealing? Was the diagnosis confirmed? Did a later revision address the problem?

The repository's retention payload preserves a case identifier and structured context. Here is an excerpt from `hindsight_service.py`:

```python
        return {
            "items": [
                {
                    "content": content,
                    "metadata": metadata,
                    "document_id": case.case_id,
                }
            ]
        }
```

The content includes the facility, asset, component revision, operating conditions, observation duration, outcome, and maintenance notes. The metadata also includes the verification status and a reference to a superseded case where applicable.

A stable document identifier gives the application a way to connect retrieved knowledge back to its source record. The original observation remains in PostgreSQL; Hindsight holds the experience used for future reasoning.

Not every field report deserves that treatment. The retention service explicitly quarantines unverified outcomes (`verification_status != "ENGINEER_VERIFIED"`). A technician's suspicion may be useful during an investigation, but it should not silently become established organizational knowledge.

The [Hindsight developer documentation](https://hindsight.vectorize.io/) describes three operations that map naturally onto this workflow: Retain, Recall, and Reflect. Retain acquires experience. Recall retrieves relevant memories. Reflect helps reason over accumulated knowledge. The distinction is useful because storing a record and learning a transferable lesson from it are not the same operation.

## A successful memory API call is not proof of learning

One of the most instructive parts of reviewing my original implementation was discovering that it could call Hindsight successfully without actually relying on Hindsight's returned evidence as the sole selection boundary.

In an earlier `recall_experiences` implementation, a successful cloud status (`resp.status_code < 300`) could still coexist with local SQL fallback paths when running in relaxed mode. If a service falls back silently to database queries or cached context, removing the memory bank might not remove the agent's historical intelligence—hiding an architectural bug.

In the isolated experiment engine (`live_learning_service.py`), I made Recall the strict evidence-selection boundary (`strict_no_db_fallback=True`). Hindsight selects relevant experiences; PostgreSQL hydrates and validates their source references. An empty Recall result means insufficient retrieved evidence, not permission to silently substitute unrestricted database history.

Retention has a similar distinction. A database write (`db_persisted`), a successful HTTP response (`retain_status_code`), and completed, retrievable memory (`retrievable_verified`) are separate events. The production contract distinguishes those states, polls asynchronous Hindsight `operation_id` statuses until completion, and supports idempotent retry without duplicating the original outcome.

These are the parts of [persistent agent memory architecture](https://vectorize.io/what-is-agent-memory) that I find more interesting than adding another retrieval call to a prompt. Memory needs observable semantics, failure handling, and a causal role in the decision.

## Same component, different operating environment

Consider a casting shakeout feeder (`AST-PB-02`) requiring 625 Nm of torque, operating continuously at 49 °C in a dusty foundry with a 415 V supply.

The project's synthetic industrial case records contain an instructive example. `DRV-610-REV-B` is rated for 665 Nm and 50 °C. It passes the implemented torque and temperature checks. Its experiential history, however, includes bearing seizures after 55 and 65 days (`CASE-2026-012` and `CASE-2025-015`), alongside a 120-day successful observation (`CASE-2025-007`) following a brass IP66 gland installation.

The appropriate response is not simply "reject DRV-610." Nor is it "approve DRV-610 because it passed the specification checks." The evidence suggests that abrasive dust ingress and sealing conditions deserve further investigation. The successful observation does not establish that a cable gland intervention resolves every bearing-seal failure mechanism.

Now consider a cooler, cleaner packaging facility using the same revision intermittently. The foundry failures are still relevant background, but they are not equally predictive of the new operating environment.

This is the behavior Hindsight Recall and Reflect support: retrieve the experiences, compare their context, surface contradictions, and explain what remains uncertain. The output points to source cases rather than inventing a probability of failure.

These examples use synthetic records to illustrate the engineering workflow. They are not evidence of measured reliability improvements at actual factories.

## How do I know the agent learned anything?

A convincing assessment is not enough. The agent might have retrieved a preloaded record, received the answer in its prompt, or reused a cached response.

To test this cleanly, I built an isolated **Live Learning Lab** (`live_learning_service.py`) that provisions four dedicated Hindsight banks per experiment (`-active`, `-baseline`, `-control`, and `-snapshot`) without touching the main bank. I run a baseline assessment, retain a previously unseen verified observation, confirm it becomes retrievable, and repeat the assessment in a fresh session—including across a full FastAPI/`uvicorn` process restart.

![PartDNA AI Live Learning Lab showing isolated banks, before/after rank shift, and Hindsight retention status](docs/screenshots/live-learning-lab.png)

In an executed live experiment (`EXP-20261217-144500-B6A9A2`) evaluating `DRV-410-REV-C` on `AST-PB-03` (45 °C, Continuous 24/7, High Dust), retaining a new 18-day overheating failure (`CASE-EXP-2026-1466`) produced the following controlled 4-condition ablation:

| Condition | Memory Mode | Bank Used | New Case Recalled | `DRV-410-REV-C` Rank | Risk |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A (Before Retain)** | ON | `-baseline` | No | `#2` | `UNKNOWN` |
| **B (After Retain, Memory OFF)** | OFF | `disabled` | No | `#3` | `UNKNOWN` |
| **C (After Retain, Memory ON)** | ON | `-active` | **Yes (`CASE-EXP-2026-1466`)** | **`#13`** | **`HIGH`** |
| **D (Isolated Control Bank)** | ON | `-control` | No | `#2` | `UNKNOWN` |

In all four conditions, the incompatible 240 V unit (`DRV-300-REV-A`) remained `HARD_BLOCK`. After killing the backend process and starting a fresh `uvicorn` instance, a new session still recalled `CASE-EXP-2026-1466` directly from Hindsight Cloud.

A changed recommendation is not automatically success—a new validation requirement or a justified warning can be equally meaningful, and an irrelevant or unverified experience (`CASE-EXP-2026-36DC`, quarantined) did not alter the assessment at all.

I also tested a fair local BM25 RAG baseline given identical access to newly added synthetic cases. On simple single-hop lookup, local BM25 matched recall at 2 ms latency compared to 835.8 ms average Hindsight Cloud Recall latency—yet because standard RAG indexed raw records indiscriminately, it leaked quarantined rumors alongside verified logs (`rag_quarantine_leak_count = 1` per trial), whereas Hindsight kept unverified rumors completely excluded. Both results come from controlled synthetic evaluation trials rather than real factory deployments.

## What I learned building PartDNA

First, separate facts from experience. A component rating and an engineer's historical observation have different authority. Keeping that distinction in code makes the system easier to reason about.

Second, memory needs context and provenance. A failure without its revision, environment, and observation period becomes a misleading generalization. Corrections must preserve the original observation while superseding outdated interpretations.

Third, integration is not causation. A successful Recall request proves connectivity; it does not prove that retrieved memories influenced an assessment. Test the dependency explicitly with isolated control banks.

Fourth, an agent should be able to say it does not know. Sparse evidence, conflicting diagnoses, and missing specifications are legitimate outcomes. Forcing a confident recommendation makes the interface more decisive but the engineering less defensible.

Finally, the most valuable memory may be the one that changes a previous decision. When a newly verified failure becomes relevant to an earlier substitution, the system should flag that decision for engineering review rather than treating the old recommendation as permanently correct.

The research gap that motivated PartDNA remains larger than this application. Predicting industrial reliability requires field evidence, engineering models, and validation. Persistent memory does not replace any of them.

What it offers is a practical way to make experience available at the moment a decision is made. I do not want an agent that merely remembers what it recommended last time. I want one that remembers what happened afterward.

For teams building operational agents: how are you separating unverified field chatter from verified failure memory—and how do you verify that your memory layer is causally driving decisions rather than quietly falling back to database state?
