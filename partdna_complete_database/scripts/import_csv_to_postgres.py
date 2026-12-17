#!/usr/bin/env python3
"""
Loads database/sql/seed_postgres.sql (idempotent) or database/csv/*.csv into
PostgreSQL / Azure Database for PostgreSQL Flexible Server.

Requires: pip install psycopg[binary]
Usage:
  export DATABASE_URL="postgresql://user:pass@myserver.postgres.database.azure.com:5432/partdna?sslmode=require"
  python3 scripts/import_csv_to_postgres.py
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED_SQL = ROOT / "database" / "sql" / "seed_postgres.sql"


def main():
    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        print("ERROR: Set DATABASE_URL environment variable first.", file=sys.stderr)
        print('Example: export DATABASE_URL="postgresql://admin:pass@server.postgres.database.azure.com:5432/partdna?sslmode=require"', file=sys.stderr)
        return 1

    if "azure.com" in dsn and "sslmode=" not in dsn:
        sep = "&" if "?" in dsn else "?"
        dsn = f"{dsn}{sep}sslmode=require"

    try:
        import psycopg
    except ImportError:
        print("Install psycopg first: pip install 'psycopg[binary]'", file=sys.stderr)
        return 1

    sql = SEED_SQL.read_text(encoding="utf-8")
    with psycopg.connect(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute(sql)
            for tbl in ["facilities", "parts", "assets", "substitution_cases", "installation_outcomes"]:
                cur.execute(f"SELECT COUNT(*) FROM {tbl}")
                print(f"  Postgres {tbl}: {cur.fetchone()[0]} rows")
        conn.commit()
    print("Done! Azure/PostgreSQL database seeded idempotently.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
