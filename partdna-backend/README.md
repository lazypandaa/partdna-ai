# PartDNA AI Backend

**Persistent Experiential Memory for Industrial Spare-Part Substitution**  
FastAPI + Azure Database for PostgreSQL + Hindsight (Vectorize) + Groq LLM.

## Architecture Separation

1. **Authoritative Relational Store (Azure Database for PostgreSQL)**: Facilities, assets, part specifications, deterministic rules, engineer decisions, and raw outcome records.
2. **Experiential Memory Layer (Hindsight)**: Persistent Retain, Recall, and Reflect across sessions for `ENGINEER_VERIFIED` post-installation outcomes (`UNVERIFIED_FIELD_REPORT` is quarantined in PostgreSQL).
3. **Deterministic Compatibility Gate**: Hard physical constraints (`voltage_rating == required_voltage`, `torque_rating_nm >= required_torque_nm`, `max_temp_c >= ambient_temp_c`) and missing-data abstention (`ABSTAIN_MISSING_DATA`). Hindsight memory **never** overrides a `HARD_BLOCK`.
4. **Groq LLM Synthesis**: Evidence-grounded reflection (`qwen/qwen3-32b` or `openai/gpt-oss-120b`) with strict Pydantic validation, `case_id` provenance verification, 2 retries, and deterministic fallback.

## Quick Local Run

```bash
cd partdna-backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Optional: copy .env.example to .env and configure Postgres / Hindsight / Groq keys
# Without .env, it runs out-of-the-box with local SQLite + local Hindsight/Groq fallbacks
uvicorn app.main:app --reload
```

Interactive API docs: [http://localhost:8000/docs](http://localhost:8000/docs)

Manual idempotent seed command:
```bash
python -m app.seed.seed_data
```

## Key Endpoints (`/api/v1`)

- `GET /api/v1/health` — FastAPI, PostgreSQL, Hindsight, and Groq health check
- `GET /api/v1/registry` — Facilities, 10 conveyor assets, and candidate parts
- `POST /api/v1/analyze` — Screen 1: Deterministic Gate + Hindsight Recall/Reflect + Groq synthesis
- `POST /api/v1/cases/decision` — Record engineer decision (HTTP 400 on `HARD_BLOCK` approval)
- `GET /api/v1/outcomes/pending` — Screen 2: Approved cases awaiting post-installation feedback
- `POST /api/v1/outcomes` — Screen 2: Save outcome & retain to Hindsight if `ENGINEER_VERIFIED`
- `GET /api/v1/memories/timeline` — Screen 3: Memory Timeline & Provenance Explorer
- `POST /api/v1/compare` — Screen 4: Side-by-side Memory OFF vs. Memory ON comparison & KPIs
- `POST /api/v1/demo/reset` — Reset database & Hindsight bank to clean baseline

## Azure Deployment

See [azure-deploy.md](./azure-deploy.md) for step-by-step `az` CLI commands to provision **Azure Database for PostgreSQL – Flexible Server** and deploy this `Dockerfile` to **Azure Container Apps**.

