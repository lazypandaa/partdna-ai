-- PartDNA AI — Direct CSV import via psql \copy
-- Run from the root of partdna_complete_database/ against PostgreSQL / Azure Database for PostgreSQL:
--   psql "$DATABASE_URL" -f database/sql/schema.sql
--   psql "$DATABASE_URL" -f database/sql/import_csv_psql.sql

\copy facilities FROM 'database/csv/facilities.csv' WITH (FORMAT csv, HEADER true, NULL '');
\copy parts FROM 'database/csv/parts.csv' WITH (FORMAT csv, HEADER true, NULL '');
\copy assets FROM 'database/csv/assets.csv' WITH (FORMAT csv, HEADER true, NULL '');

CREATE TEMP TABLE _cases_stage (
    case_id TEXT,
    recorded_at TIMESTAMPTZ,
    facility_id TEXT,
    asset_id TEXT,
    original_part_uid TEXT,
    candidate_part_uid TEXT,
    candidate_revision TEXT,
    ambient_temp_c INT,
    duty_class TEXT,
    vibration_mm_s NUMERIC(5,2),
    vfd_controlled BOOLEAN,
    required_voltage_v INT,
    min_torque_nm INT,
    required_ip_rating TEXT,
    mounting_flange TEXT,
    engineer_decision TEXT,
    engineer_name TEXT,
    source_document TEXT,
    demo_batch TEXT,
    is_anchor_demo_case BOOLEAN
);

\copy _cases_stage FROM 'database/csv/substitution_cases.csv' WITH (FORMAT csv, HEADER true, NULL '');

INSERT INTO substitution_cases (
    case_id, recorded_at, facility_id, asset_id, original_part_uid, candidate_part_uid,
    candidate_revision, operating_context, engineer_decision, engineer_name,
    source_document, demo_batch, is_anchor_demo_case
)
SELECT
    case_id, recorded_at, facility_id, asset_id, original_part_uid, candidate_part_uid,
    candidate_revision,
    jsonb_build_object(
        'ambient_temp_c', ambient_temp_c,
        'duty_class', duty_class,
        'vibration_mm_s', vibration_mm_s,
        'vfd_controlled', vfd_controlled,
        'required_voltage_v', required_voltage_v,
        'min_torque_nm', min_torque_nm,
        'required_ip_rating', required_ip_rating,
        'mounting_flange', mounting_flange
    ),
    engineer_decision, engineer_name, source_document, demo_batch, is_anchor_demo_case
FROM _cases_stage
ON CONFLICT (case_id) DO NOTHING;

\copy installation_outcomes FROM 'database/csv/installation_outcomes.csv' WITH (FORMAT csv, HEADER true, NULL '');

ANALYZE facilities;
ANALYZE parts;
ANALYZE assets;
ANALYZE substitution_cases;
ANALYZE installation_outcomes;
