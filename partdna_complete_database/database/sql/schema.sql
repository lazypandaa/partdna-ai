-- PartDNA AI — PostgreSQL Schema (Azure Database for PostgreSQL Flexible Server compatible)
-- Run this before import_csv_psql.sql or scripts/import_csv_to_postgres.py

CREATE TABLE IF NOT EXISTS facilities (
    facility_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    country TEXT NOT NULL,
    plant_profile TEXT,
    typical_ambient_min_c INT,
    typical_ambient_max_c INT,
    typical_duty_class TEXT,
    dust_moisture_zone TEXT,
    baseline_vibration_mm_s NUMERIC(5,2),
    shift_pattern TEXT,
    downtime_cost_inr_per_hr INT
);

CREATE TABLE IF NOT EXISTS parts (
    part_uid TEXT PRIMARY KEY,
    part_family TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    model_name TEXT NOT NULL,
    revision TEXT NOT NULL,
    is_candidate BOOLEAN NOT NULL DEFAULT TRUE,
    lifecycle_status TEXT NOT NULL,
    end_of_support_date DATE,
    rated_voltage_v INT,
    phase INT,
    power_kw NUMERIC(5,2),
    rated_torque_nm INT,
    max_ambient_temp_c INT,
    insulation_class TEXT,
    duty_class_rating TEXT,
    ip_rating TEXT,
    mounting_flange TEXT,
    cooling_method TEXT,
    unit_cost_inr INT,
    lead_time_days INT,
    supersedes_part_uid TEXT REFERENCES parts(part_uid),
    engineering_change_note TEXT,
    datasheet_ref TEXT
);

CREATE TABLE IF NOT EXISTS assets (
    asset_id TEXT PRIMARY KEY,
    facility_id TEXT NOT NULL REFERENCES facilities(facility_id),
    name TEXT NOT NULL,
    line_zone TEXT,
    current_obsolete_part_uid TEXT REFERENCES parts(part_uid),
    required_voltage_v INT NOT NULL,
    min_torque_nm INT NOT NULL,
    nominal_ambient_temp_c INT,
    peak_ambient_temp_c INT,
    duty_class TEXT NOT NULL,
    vfd_controlled BOOLEAN NOT NULL DEFAULT FALSE,
    vibration_mm_s NUMERIC(5,2),
    required_ip_rating TEXT,
    mounting_flange TEXT,
    criticality_tier TEXT
);

CREATE TABLE IF NOT EXISTS substitution_cases (
    case_id TEXT PRIMARY KEY,
    recorded_at TIMESTAMPTZ NOT NULL,
    facility_id TEXT NOT NULL REFERENCES facilities(facility_id),
    asset_id TEXT NOT NULL REFERENCES assets(asset_id),
    original_part_uid TEXT REFERENCES parts(part_uid),
    candidate_part_uid TEXT REFERENCES parts(part_uid),
    candidate_revision TEXT,
    operating_context JSONB NOT NULL,
    engineer_decision TEXT NOT NULL,
    engineer_name TEXT,
    source_document TEXT,
    demo_batch TEXT,
    is_anchor_demo_case BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS installation_outcomes (
    outcome_id TEXT PRIMARY KEY,
    case_id TEXT UNIQUE NOT NULL REFERENCES substitution_cases(case_id) ON DELETE CASCADE,
    recorded_at TIMESTAMPTZ NOT NULL,
    candidate_part_uid TEXT REFERENCES parts(part_uid),
    candidate_revision TEXT,
    facility_id TEXT REFERENCES facilities(facility_id),
    asset_id TEXT REFERENCES assets(asset_id),
    outcome_status TEXT NOT NULL,
    verification_status TEXT NOT NULL,
    observation_hours INT,
    observation_days INT,
    failure_code TEXT,
    root_cause TEXT,
    supersedes_case_id TEXT REFERENCES substitution_cases(case_id),
    supersedes_part_uid TEXT REFERENCES parts(part_uid),
    follow_up_due_date DATE,
    hindsight_eligible BOOLEAN NOT NULL DEFAULT FALSE,
    quarantine_reason TEXT,
    notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_cases_facility_asset ON substitution_cases (facility_id, asset_id);
CREATE INDEX IF NOT EXISTS idx_cases_candidate_part ON substitution_cases (candidate_part_uid);
CREATE INDEX IF NOT EXISTS idx_outcomes_part_verif ON installation_outcomes (candidate_part_uid, verification_status);
CREATE INDEX IF NOT EXISTS idx_outcomes_recorded_at ON installation_outcomes (recorded_at);
