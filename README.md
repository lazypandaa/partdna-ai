# PartDNA AI — Persistent Experiential Memory for Industrial Spare-Part Substitution

**Built for HackWithHyderabad 4.0** · **Live App:** [PartDNA AI Web](https://partdna-web.agreeablesea-7e084fda.centralindia.azurecontainerapps.io) · **API Docs:** [Swagger UI](https://partdna-api.agreeablesea-7e084fda.centralindia.azurecontainerapps.io/docs)

PartDNA AI helps plant reliability engineers replace obsolete industrial components without repeating cross-site failures. It strictly separates **authoritative specifications** (PostgreSQL + Deterministic Compatibility Gate) from **experiential post-installation memory** (Hindsight + Groq LLM synthesis), ensuring historical memory never overrides hard physical safety limits.

---

## Live Azure Deployment

| Service | Resource | URL |
| :--- | :--- | :--- |
| **Frontend (React + Vite + Nginx)** | Azure Container App (`partdna-web`, `centralindia`) | https://partdna-web.agreeablesea-7e084fda.centralindia.azurecontainerapps.io |
| **Backend (FastAPI + Uvicorn)** | Azure Container App (`partdna-api`, `centralindia`) | https://partdna-api.agreeablesea-7e084fda.centralindia.azurecontainerapps.io |
| **OpenAPI / Swagger Docs** | FastAPI | https://partdna-api.agreeablesea-7e084fda.centralindia.azurecontainerapps.io/docs |
| **Database** | Azure Database for PostgreSQL Flexible Server (`partdna-pg-bf2f62`, `malaysiawest`) | `partdna` (`ssl=require`) |
| **Experiential Memory** | Hindsight Cloud (`https://api.hindsight.ai`, bank `PartDNA`) | 47 `ENGINEER_VERIFIED` memories retained; 14 quarantined/pending excluded |

---

## Key Capabilities

1. **Deterministic Compatibility Gate**: Enforces `voltage_rating == required_voltage`, `torque_rating_nm >= required_torque_nm`, and `max_temp_c >= ambient_temp_c` (`HARD_BLOCK`), plus missing-data abstention (`ABSTAIN_MISSING_DATA`). Approving a `HARD_BLOCK` candidate is rejected with HTTP `400`.
2. **Hindsight Experiential Memory & Quarantine**: Only `ENGINEER_VERIFIED` post-installation outcomes are retained in and recalled from Hindsight. `UNVERIFIED` and `PENDING` field reports are quarantined in PostgreSQL.
3. **Temporal Revision Isolation**: Tracks `supersedes_part_uid` and `supersedes_case_id` so upgraded revisions (e.g., `DRV-520-REV-B` with an upgraded heat sink) do not blindly inherit legacy failures (`DRV-520-REV-A` in `CASE-2025-014`).
4. **Dynamic Investigation & Visible Agent Activity**: `AnalysisEngine` conditionally invokes only the tools needed for the scenario (`parse_operating_requirements`, `evaluate_deterministic_gate`, `recall_hindsight_experiences`, `investigate_conflicting_evidence`, `examine_revision_changes`, `filter_quarantined_reports`, `synthesize_engineering_assessment`) and surfaces actual tool names, findings, and latencies in the **Agent Investigation** panel.
5. **Autonomous Clarification**: If critical operating parameters are missing or `vibration_level` is `Unknown` when vibration-related failures exist in history, the agent pauses and asks the engineer for the missing requirement before issuing a recommendation.
6. **Recommendation Reconsideration**: Recording a new verified failure (`POST /api/v1/outcomes`) or querying `GET /api/v1/reconsiderations` proactively flags earlier approved substitutions that used the same candidate part.
7. **3-Key Groq LLM Rotation (`qwen/qwen3-32b`)**: Automatically rotates across `GROQ_API_KEY` → `GROQ_API_KEY1` → `GROQ_API_KEY2` on rate-limit (`429`), quota, auth, or `5xx`/timeout errors, validates strict Pydantic JSON + `case_id` citations, and falls back deterministically if all keys fail.

---

## Repository Structure

```text
hackwithhyd4/
├── partdna-backend/                 # Python 3.11+ FastAPI backend
│   ├── app/
│   │   ├── api/routes.py            # /api/v1/* REST endpoints
│   │   ├── core/config.py           # Settings, 3-key Groq rotation, Hindsight & CORS config
│   │   ├── core/database.py         # Async SQLAlchemy 2.0 + asyncpg (Azure PostgreSQL SSL)
│   │   ├── models/db_models.py      # Facility, Asset, Part, SubstitutionCase, InstallationOutcome
│   │   ├── schemas/api_schemas.py   # Pydantic v2 schemas
│   │   ├── seed/                    # Idempotent dataset loader + bundled JSON data
│   │   └── services/                # deterministic_gate, hindsight_service, llm_service, analysis_engine
│   ├── Dockerfile                   # Production container (port 8000)
│   ├── openapi.json                 # Exported OpenAPI specification
│   └── requirements.txt
├── frontend/                        # React + Vite + TanStack Router + Tailwind UI
│   ├── src/
│   │   ├── components/partdna/      # AppShell navigation, CandidateCard, ProvenanceDrawer
│   │   ├── routes/                  # Command Center (/), Replacement Studio (/studio),
│   │   │                            # Outcome Feedback (/feedback), Memory Intelligence (/timeline),
│   │   │                            # Memory ON vs OFF (/compare), Registry (/registry),
│   │   │                            # History, Reports, Demo Studio, Settings
│   │   ├── services/partdnaApi.ts   # Typed FastAPI client (VITE_API_BASE_URL)
│   │   └── state/partdna-store.tsx  # Shared application state
│   ├── Dockerfile                   # Multi-stage Node 20 + Nginx SPA container
│   └── nginx.conf
├── partdna_complete_database/       # Validated industrial dataset (2 facilities, 10 assets,
│                                    # 25 parts, 61 cases/outcomes) & Hindsight/PG seed scripts
└── .github/workflows/
    ├── deploy-backend.yml           # Auto-builds linux/amd64 image & updates partdna-api on push
    └── deploy-frontend.yml          # Auto-builds SPA & updates partdna-web on push
```

---

## API Endpoints (`/api/v1`)

| Method & Path | Purpose |
| :--- | :--- |
| `GET /api/v1/health` | Health check for PostgreSQL, Hindsight (`hindsight_cloud` vs `local_fallback`), and `groq_keys_configured` |
| `GET /api/v1/registry` | Facilities (`2`), assets (`10`), and parts (`25`: `20` candidates + `5` obsolete OEM) |
| `POST /api/v1/analyze` | Deterministic Gate + Dynamic Hindsight Investigation + Clarification + Groq Reflection |
| `POST /api/v1/cases/decision` | Record engineer review (`400 Bad Request` if approving a `HARD_BLOCK` candidate) |
| `GET /api/v1/outcomes/pending` | Approved cases awaiting post-installation field feedback |
| `POST /api/v1/outcomes` | Save outcome to PostgreSQL, retain in Hindsight if `ENGINEER_VERIFIED`, and return reconsideration alerts |
| `GET /api/v1/reconsiderations` | Earlier approved substitutions affected by newly verified failures |
| `GET /api/v1/memories/timeline` | Filterable provenance explorer across verified and quarantined records |
| `POST /api/v1/compare` | Side-by-side `Memory OFF` vs `Memory ON` comparison and KPIs |
| `POST /api/v1/demo/reset` | Restore database & Hindsight demo state to baseline |

---

## Run Locally

### 1. Backend (`http://127.0.0.1:8000`)
```bash
cd partdna-backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Configure DATABASE_URL (or keep SQLite fallback), HINDSIGHT_API_KEY, GROQ_API_KEY*
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
cp .env.example .env   # VITE_API_BASE_URL=http://127.0.0.1:8000
npm run dev
```

### 3. Tests & Checks
```bash
# Dataset validation
python3 partdna_complete_database/scripts/validate_dataset.py

# Frontend typecheck, unit tests, and production build
cd frontend && npx tsc --noEmit && npm run test && npm run build
```

---

## CI/CD & Azure Cleanup

Pushing to `main` automatically triggers GitHub Actions (`ubuntu-latest` native `linux/amd64` Docker builds pushed to Azure Container Registry `partdnaacrfa42d3.azurecr.io`, followed by `az containerapp update`).

To tear down all Azure resources after the hackathon:
```bash
az group delete --name hackwithhyderabad --yes --no-wait
```
