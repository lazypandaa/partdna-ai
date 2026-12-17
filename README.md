# PartDNA AI — Persistent Experiential Memory for Industrial Spare-Part Substitution

Built for **HackWithHyderabad 4.0**. PartDNA AI separates authoritative industrial specifications from experiential post-installation memory so plant engineers never repeat cross-site failures while never overriding hard physical constraints.

## Repository Structure

- `partdna-backend/` — Python 3.11+ FastAPI backend with:
  - **Deterministic Compatibility Gate** (`voltage`, `torque`, `max_ambient_temp_c`, missing-data abstention)
  - **Hindsight Experiential Memory** (`ENGINEER_VERIFIED`-only Retain/Recall/Reflect with quarantine for `UNVERIFIED` / `PENDING` reports)
  - **3-Key Groq LLM Synthesis** (`qwen/qwen3-32b` with automatic `GROQ_API_KEY -> GROQ_API_KEY1 -> GROQ_API_KEY2` quota/rate-limit rotation and deterministic template fallback)
  - **Azure Database for PostgreSQL** (SQLAlchemy 2.0 async + `asyncpg` SSL)
- `frontend/` — React + Vite + TanStack frontend deployed on **Azure Static Web Apps**
- `partdna_complete_database/` — Validated industrial dataset (2 facilities, 10 assets, 25 parts, 61 cases/outcomes, Hindsight & PostgreSQL seed scripts)

## Local Development

### Backend
```bash
cd partdna-backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Fill in DATABASE_URL, HINDSIGHT_API_KEY, and GROQ_API_KEY*
uvicorn app.main:app --reload
```

### Frontend
```bash
cd frontend
npm install
cp .env.example .env   # VITE_API_BASE_URL=http://127.0.0.1:8000
npm run dev
```

## Azure Deployment & CI/CD

- **Backend**: Azure Container Apps (`partdna-api`) built remotely via `az acr build` in `centralindia`
- **Database**: Azure Database for PostgreSQL Flexible Server in `centralindia`
- **Frontend**: Azure Static Web Apps (`partdna-web`)
- **CI/CD**: `.github/workflows/deploy-backend.yml` and `.github/workflows/deploy-frontend.yml` auto-deploy on push to `main`.
