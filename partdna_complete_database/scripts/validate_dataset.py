#!/usr/bin/env python3
"""Verify referential, quarantine, and chronological integrity of partdna_complete_database."""
import csv
import json
import sqlite3
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parent.parent
J = ROOT / "database" / "json"
C = ROOT / "database" / "csv"
H = ROOT / "hindsight"
E = ROOT / "eval"
DB = ROOT / "database" / "sqlite" / "partdna_local.db"

facilities = json.loads((J / "facilities.json").read_text(encoding="utf-8"))
assets = json.loads((J / "assets.json").read_text(encoding="utf-8"))
parts = json.loads((J / "parts.json").read_text(encoding="utf-8"))
cases = json.loads((J / "substitution_cases.json").read_text(encoding="utf-8"))
outcomes = json.loads((J / "installation_outcomes.json").read_text(encoding="utf-8"))
retain_items = json.loads((H / "hindsight_retain_items.json").read_text(encoding="utf-8"))
quarantined = json.loads((H / "hindsight_quarantined_excluded.json").read_text(encoding="utf-8"))
eval_set = json.loads((E / "eval_dataset.json").read_text(encoding="utf-8"))

fac_ids = {f["facility_id"] for f in facilities}
asset_ids = {a["asset_id"] for a in assets}
part_ids = {p["part_uid"] for p in parts}
case_dates = {c["case_id"]: c["recorded_at"][:10] for c in cases}
verif_by_case = {o["case_id"]: o["verification_status"] for o in outcomes}

assert len(facilities) == 2
assert len(assets) == 10
assert sum(1 for p in parts if p["is_candidate"]) == 20
assert len(cases) == len(outcomes) == 61
assert len(eval_set) == 20

for a in assets:
    assert a["facility_id"] in fac_ids
    assert a["current_obsolete_part_uid"] in part_ids

for p in parts:
    if p["supersedes_part_uid"]:
        assert p["supersedes_part_uid"] in part_ids and p["supersedes_part_uid"] != p["part_uid"]

for c in cases:
    assert c["facility_id"] in fac_ids
    assert c["asset_id"] in asset_ids
    assert c["original_part_uid"] in part_ids
    assert c["candidate_part_uid"] in part_ids

for o in outcomes:
    assert o["case_id"] in case_dates
    if o["supersedes_case_id"]:
        assert o["supersedes_case_id"] in case_dates
        assert case_dates[o["supersedes_case_id"]] <= o["recorded_at"][:10]

assert len(retain_items) == 47 and len(quarantined) == 14
for it in retain_items:
    assert it["metadata"]["verification_status"] == "ENGINEER_VERIFIED"
    assert all(isinstance(v, str) for v in it["metadata"].values())

for ev in eval_set:
    for cid in ev["expected_cited_case_ids"]:
        assert cid in case_dates and case_dates[cid] <= ev["as_of_date"]
        assert verif_by_case[cid] == "ENGINEER_VERIFIED"

# Verify CSV row counts match JSON
for csv_name, expected in [
    ("facilities.csv", 2),
    ("assets.csv", 10),
    ("parts.csv", 25),
    ("substitution_cases.csv", 61),
    ("installation_outcomes.csv", 61),
    ("eval_dataset.csv", 20),
    ("demo_scenarios.csv", 5),
]:
    with open(C / csv_name, encoding="utf-8") as f:
        assert len(list(csv.DictReader(f))) == expected, f"Row mismatch in {csv_name}"

# Verify SQLite DB integrity if present
if DB.exists():
    con = sqlite3.connect(DB)
    assert con.execute("PRAGMA integrity_check;").fetchone()[0] == "ok"
    assert con.execute("PRAGMA foreign_key_check;").fetchall() == []
    assert con.execute("SELECT COUNT(*) FROM substitution_cases;").fetchone()[0] == 61
    con.close()

print("PASS: All checks passed (JSON, CSV, SQLite, Hindsight quarantine, Eval chronology).")
print("  Outcomes by verification:", dict(Counter(o["verification_status"] for o in outcomes)))
