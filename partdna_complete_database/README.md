# PartDNA AI — Complete Database Package (v1.1.0)

Ready-to-import synthetic database for **PartDNA AI** (HackWithHyderabad 4.0).
Includes **CSVs**, **JSON**, **PostgreSQL SQL**, a **prebuilt SQLite database**, **Hindsight Cloud Retain payloads**, **Excel Explorer**, and **20 evaluation scenarios**.

## What Is Inside

```text
partdna_complete_database/
├── README.md
├── IMPORT_PROMPT_FOR_CODING_AGENT.md   # Copy-paste prompt for Antigravity
├── .env.example                        # Hindsight, Azure Postgres, Groq variables
├── database/
│   ├── csv/                            # 7 CSV tables (Excel, pandas, psql \copy)
│   ├── json/                           # Normalized JSON for FastAPI seed_data.py
│   ├── sql/
│   │   ├── schema.sql                  # PostgreSQL DDL + indexes
│   │   ├── seed_postgres.sql           # Full DDL + idempotent INSERT script (Azure ready)
│   │   └── import_csv_psql.sql         # Direct psql \copy CSV import script
│   ├── sqlite/
│   │   └── partdna_local.db            # Ready-to-query local SQLite DB built from CSVs
│   └── excel/
│       └── PartDNA_Dataset_Explorer.xlsx
├── hindsight/
│   ├── hindsight_retain_items.json     # 47 ENGINEER_VERIFIED memories (string metadata)
│   ├── hindsight_quarantined_excluded.json # 14 excluded (7 UNVERIFIED + 7 PENDING)
│   ├── rag_corpus.jsonl                # All 61 raw logs for fair RAG baseline
│   └── seed_hindsight.py               # Uploads verified items to Hindsight Cloud
├── eval/
│   ├── eval_dataset.json               # 20 chronological evaluation cases
│   └── eval_summary_template.json
├── scripts/
│   ├── load_local_sqlite.py            # Rebuilds partdna_local.db from CSVs
│   ├── import_csv_to_postgres.py       # Python loader for Azure PostgreSQL (SSL)
│   └── validate_dataset.py             # Checks FKs, CSVs, SQLite, quarantine, dates
└── manifest.json                       # Row counts and SHA-256 checksums
```

## Exact Row Counts

- `facilities.csv`: **2** (`FAC-ALPHA` Pune, `FAC-BETA` Hyderabad)
- `assets.csv`: **10** (5 per plant; anchor `AST-PB-03`)
- `parts.csv`: **25** (20 candidate drives + 5 obsolete OEM drives)
- `substitution_cases.csv`: **61** (`2024-06-14` to `2026-12-14`)
- `installation_outcomes.csv`: **61** (**47** `ENGINEER_VERIFIED`, **7** `UNVERIFIED` quarantined, **7** `PENDING`)
- `eval_dataset.csv`: **20** chronological test scenarios
- `demo_scenarios.csv`: **5** live judge demo payloads

## 3-Step Migration Flow

### Step 1 — Import locally (coding agent / SQLite)
1. Unzip into your `partdna-backend/` directory.
2. Verify everything:
   ```bash
   python3 partdna_complete_database/scripts/validate_dataset.py
   ```
3. Paste `IMPORT_PROMPT_FOR_CODING_AGENT.md` into Antigravity.

### Step 2 — Migrate to Hindsight Cloud
1. Register at `https://ui.hindsight.vectorize.io`, create a bank (`partdna-demo`), and copy your API key (`hsk_...`).
2. Dry-run first, then push the 47 verified memories (14 rumors/pending stay excluded):
   ```bash
   export HINDSIGHT_API_URL="https://api.hindsight.vectorize.io"
   export HINDSIGHT_API_KEY="hsk_..."
   export HINDSIGHT_BANK_ID="partdna-demo"
   python3 hindsight/seed_hindsight.py --dry-run
   python3 hindsight/seed_hindsight.py
   ```
   *(Self-hosted Docker Hindsight OSS uses `HINDSIGHT_API_URL="http://localhost:8888"`.)*

### Step 3 — Migrate to Azure Database for PostgreSQL Flexible Server
Option A (`psql` direct SQL):
```bash
psql "$DATABASE_URL" -f database/sql/seed_postgres.sql
```
Option B (`psql` direct CSV `\copy`):
```bash
psql "$DATABASE_URL" -f database/sql/schema.sql
psql "$DATABASE_URL" -f database/sql/import_csv_psql.sql
```
Option C (Python script with automatic `sslmode=require`):
```bash
pip install "psycopg[binary]"
export DATABASE_URL="postgresql://admin:pass@yourserver.postgres.database.azure.com:5432/partdna?sslmode=require"
python3 scripts/import_csv_to_postgres.py
```

*All entities, facilities, parts, work orders, and engineer names in this dataset are 100% synthetic.*
