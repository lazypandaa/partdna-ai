#!/usr/bin/env python3
"""
Builds a local SQLite database (database/sqlite/partdna_local.db) directly from database/csv/*.csv.
Zero external dependencies — uses Python standard library only.
"""
import csv
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV_DIR = ROOT / "database" / "csv"
DB_PATH = ROOT / "database" / "sqlite" / "partdna_local.db"


def read_csv_rows(name: str):
    with open(CSV_DIR / name, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def to_int(v):
    return None if v in ("", None) else int(float(v))


def to_float(v):
    return None if v in ("", None) else float(v)


def to_bool_int(v):
    return 1 if str(v).strip().lower() in ("true", "1", "yes") else 0


def to_text(v):
    return None if v in ("", None) else str(v)


def main():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        DB_PATH.unlink()

    con = sqlite3.connect(DB_PATH)
    con.execute("PRAGMA foreign_keys = ON;")
    cur = con.cursor()

    cur.executescript("""
    CREATE TABLE facilities (
        facility_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        city TEXT NOT NULL,
        state TEXT NOT NULL,
        country TEXT NOT NULL,
        plant_profile TEXT,
        typical_ambient_min_c INTEGER,
        typical_ambient_max_c INTEGER,
        typical_duty_class TEXT,
        dust_moisture_zone TEXT,
        baseline_vibration_mm_s REAL,
        shift_pattern TEXT,
        downtime_cost_inr_per_hr INTEGER
    );
    CREATE TABLE parts (
        part_uid TEXT PRIMARY KEY,
        part_family TEXT NOT NULL,
        manufacturer TEXT NOT NULL,
        model_name TEXT NOT NULL,
        revision TEXT NOT NULL,
        is_candidate INTEGER NOT NULL,
        lifecycle_status TEXT NOT NULL,
        end_of_support_date TEXT,
        rated_voltage_v INTEGER,
        phase INTEGER,
        power_kw REAL,
        rated_torque_nm INTEGER,
        max_ambient_temp_c INTEGER,
        insulation_class TEXT,
        duty_class_rating TEXT,
        ip_rating TEXT,
        mounting_flange TEXT,
        cooling_method TEXT,
        unit_cost_inr INTEGER,
        lead_time_days INTEGER,
        supersedes_part_uid TEXT REFERENCES parts(part_uid),
        engineering_change_note TEXT,
        datasheet_ref TEXT
    );
    CREATE TABLE assets (
        asset_id TEXT PRIMARY KEY,
        facility_id TEXT NOT NULL REFERENCES facilities(facility_id),
        name TEXT NOT NULL,
        line_zone TEXT,
        current_obsolete_part_uid TEXT REFERENCES parts(part_uid),
        required_voltage_v INTEGER NOT NULL,
        min_torque_nm INTEGER NOT NULL,
        nominal_ambient_temp_c INTEGER,
        peak_ambient_temp_c INTEGER,
        duty_class TEXT NOT NULL,
        vfd_controlled INTEGER NOT NULL,
        vibration_mm_s REAL,
        required_ip_rating TEXT,
        mounting_flange TEXT,
        criticality_tier TEXT
    );
    CREATE TABLE substitution_cases (
        case_id TEXT PRIMARY KEY,
        recorded_at TEXT NOT NULL,
        facility_id TEXT NOT NULL REFERENCES facilities(facility_id),
        asset_id TEXT NOT NULL REFERENCES assets(asset_id),
        original_part_uid TEXT REFERENCES parts(part_uid),
        candidate_part_uid TEXT REFERENCES parts(part_uid),
        candidate_revision TEXT,
        operating_context_json TEXT NOT NULL,
        ambient_temp_c INTEGER,
        duty_class TEXT,
        vibration_mm_s REAL,
        vfd_controlled INTEGER,
        required_voltage_v INTEGER,
        min_torque_nm INTEGER,
        required_ip_rating TEXT,
        mounting_flange TEXT,
        engineer_decision TEXT NOT NULL,
        engineer_name TEXT,
        source_document TEXT,
        demo_batch TEXT,
        is_anchor_demo_case INTEGER NOT NULL
    );
    CREATE TABLE installation_outcomes (
        outcome_id TEXT PRIMARY KEY,
        case_id TEXT UNIQUE NOT NULL REFERENCES substitution_cases(case_id) ON DELETE CASCADE,
        recorded_at TEXT NOT NULL,
        candidate_part_uid TEXT REFERENCES parts(part_uid),
        candidate_revision TEXT,
        facility_id TEXT REFERENCES facilities(facility_id),
        asset_id TEXT REFERENCES assets(asset_id),
        outcome_status TEXT NOT NULL,
        verification_status TEXT NOT NULL,
        observation_hours INTEGER,
        observation_days INTEGER,
        failure_code TEXT,
        root_cause TEXT,
        supersedes_case_id TEXT REFERENCES substitution_cases(case_id),
        supersedes_part_uid TEXT REFERENCES parts(part_uid),
        follow_up_due_date TEXT,
        hindsight_eligible INTEGER NOT NULL,
        quarantine_reason TEXT,
        notes TEXT
    );
    """)

    for r in read_csv_rows("facilities.csv"):
        cur.execute(
            "INSERT INTO facilities VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                r["facility_id"], r["name"], r["city"], r["state"], r["country"],
                to_text(r["plant_profile"]), to_int(r["typical_ambient_min_c"]),
                to_int(r["typical_ambient_max_c"]), to_text(r["typical_duty_class"]),
                to_text(r["dust_moisture_zone"]), to_float(r["baseline_vibration_mm_s"]),
                to_text(r["shift_pattern"]), to_int(r["downtime_cost_inr_per_hr"]),
            ),
        )

    for r in read_csv_rows("parts.csv"):
        cur.execute(
            "INSERT INTO parts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                r["part_uid"], r["part_family"], r["manufacturer"], r["model_name"],
                r["revision"], to_bool_int(r["is_candidate"]), r["lifecycle_status"],
                to_text(r["end_of_support_date"]), to_int(r["rated_voltage_v"]),
                to_int(r["phase"]), to_float(r["power_kw"]), to_int(r["rated_torque_nm"]),
                to_int(r["max_ambient_temp_c"]), to_text(r["insulation_class"]),
                to_text(r["duty_class_rating"]), to_text(r["ip_rating"]),
                to_text(r["mounting_flange"]), to_text(r["cooling_method"]),
                to_int(r["unit_cost_inr"]), to_int(r["lead_time_days"]),
                to_text(r["supersedes_part_uid"]), to_text(r["engineering_change_note"]),
                to_text(r["datasheet_ref"]),
            ),
        )

    for r in read_csv_rows("assets.csv"):
        cur.execute(
            "INSERT INTO assets VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                r["asset_id"], r["facility_id"], r["name"], to_text(r["line_zone"]),
                to_text(r["current_obsolete_part_uid"]), to_int(r["required_voltage_v"]),
                to_int(r["min_torque_nm"]), to_int(r["nominal_ambient_temp_c"]),
                to_int(r["peak_ambient_temp_c"]), r["duty_class"],
                to_bool_int(r["vfd_controlled"]), to_float(r["vibration_mm_s"]),
                to_text(r["required_ip_rating"]), to_text(r["mounting_flange"]),
                to_text(r["criticality_tier"]),
            ),
        )

    for r in read_csv_rows("substitution_cases.csv"):
        ctx = {
            "ambient_temp_c": to_int(r["ambient_temp_c"]),
            "duty_class": to_text(r["duty_class"]),
            "vibration_mm_s": to_float(r["vibration_mm_s"]),
            "vfd_controlled": bool(to_bool_int(r["vfd_controlled"])),
            "required_voltage_v": to_int(r["required_voltage_v"]),
            "min_torque_nm": to_int(r["min_torque_nm"]),
            "required_ip_rating": to_text(r["required_ip_rating"]),
            "mounting_flange": to_text(r["mounting_flange"]),
        }
        cur.execute(
            "INSERT INTO substitution_cases VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                r["case_id"], r["recorded_at"], r["facility_id"], r["asset_id"],
                to_text(r["original_part_uid"]), to_text(r["candidate_part_uid"]),
                to_text(r["candidate_revision"]), json.dumps(ctx),
                ctx["ambient_temp_c"], ctx["duty_class"], ctx["vibration_mm_s"],
                to_bool_int(r["vfd_controlled"]), ctx["required_voltage_v"],
                ctx["min_torque_nm"], ctx["required_ip_rating"], ctx["mounting_flange"],
                r["engineer_decision"], to_text(r["engineer_name"]),
                to_text(r["source_document"]), to_text(r["demo_batch"]),
                to_bool_int(r["is_anchor_demo_case"]),
            ),
        )

    for r in read_csv_rows("installation_outcomes.csv"):
        cur.execute(
            "INSERT INTO installation_outcomes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                r["outcome_id"], r["case_id"], r["recorded_at"],
                to_text(r["candidate_part_uid"]), to_text(r["candidate_revision"]),
                to_text(r["facility_id"]), to_text(r["asset_id"]),
                r["outcome_status"], r["verification_status"],
                to_int(r["observation_hours"]), to_int(r["observation_days"]),
                to_text(r["failure_code"]), to_text(r["root_cause"]),
                to_text(r["supersedes_case_id"]), to_text(r["supersedes_part_uid"]),
                to_text(r["follow_up_due_date"]), to_bool_int(r["hindsight_eligible"]),
                to_text(r["quarantine_reason"]), to_text(r["notes"]),
            ),
        )

    con.commit()
    for tbl in ["facilities", "parts", "assets", "substitution_cases", "installation_outcomes"]:
        cnt = cur.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
        print(f"  SQLite {tbl}: {cnt} rows")
    con.close()
    print(f"Built local SQLite DB: {DB_PATH}")


if __name__ == "__main__":
    main()
