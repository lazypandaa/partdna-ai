# IFF UC02 — State 2 synthetic foundation v2
Prepared for Calibo | Synthetic only, not IFF records or approved accounting/tax policy.

## Start here
- `data/csv/`: **55 canonical tables**, 31 original SME D-series, 8 E-series and 16 X-series. Load these together using staging/deferred keys. Values are fictional. The operational pilot covers 2023–2025 actuals and 2026 planning, five demo legal entities, eight plants, 110 materials and 195 material–plant combinations. USD/KG is the canonical pilot basis; multi-currency/UoM is tested separately.
- `schema.json`: all 55 field contracts (types, examples, primary keys; X-series reference guidance). `table_index.csv`: file, count, grain.
- `data/manifest.json`: hashes and row counts. `data/validation_report.json` and `data/validation_v2_report.json`: executed checks on final CSV data.
- `scenarios/`: 16 **isolated** business-case tables with SC-* scenario keys. These are controlled test inputs/expected outcomes, not rows to append to normal operational tables. They use local scope/identifiers, not pilot FKs. Ingest through a scenario adapter or translate to fixture-specific canonical tables.
- `invalid_fixtures/invalid_cases.json`: 12 deliberately invalid row mutations; apply one at a time to a disposable database, verify rejection/exception, then discard. Never import into the clean pilot.
- `golden_cases.json`: original numeric test specifications; not facts.
- Generator and verification scripts: `build.py`, `generate.py`, `enrich.py`, `scenarios.py`, `schema_finalize.py`, `validate.py`, `validate_v2.py`, `export_parquet.py`, `stress_generate.py`.

## Key changes from v1
1. Production output movement timestamp agrees with order completion. Reporting publication is no later than the source availability timestamp.
2. Actual multi-supplier sourcing introduced for five materials; active US group 06 policy, while legacy 05 maintained. Group 08, external-to-IC switch and request rejection are isolated fixtures. New sourcing relationships intentionally have no prior purchase baseline; never manufacture one.
3. R2 changes actual three-component BOM quantities; 17 production orders use alternative B. More elaborate split/rework, component replacement, credit/return, standard cost revision and inactive master cases are isolated.
4. Work-centre signed variance derived independently from standard and actual conversion cost; material variance excludes these when analyzing TP. GL contains positive and negative variance contributions. GL debit and credit are reconstructed from positive and negative diagnostic variance lines; debit minus credit reconciles to net.
5. Long-running inventory buffers produce explicit P1 and P2 recommendations. E07 is a **seller-specific closing stock heuristic**, not approved phases or a full purchasing/downstream recognition model. SC-PHASE demonstrates differing lifecycles and explicit downstream transition criteria.
6. E04 remains a batch-cost shadow/reference ledger, not legacy Phase 1/2 results. The separate method comparison and manual finance reference cases test legacy formulas. D29 ties source outputs but is not an independent implementation or actual Finance workbook.
7. Separate consolidated group GP with external cost, internal elimination and unrealized profit roll-forward; 2% illustrative duty on a selected lane, excluded from normalization. D26 lane_id removes ambiguous keys. All rates and policy assumptions synthetic.
8. Actual FX rates vary; operational facts remain USD/KG. Currency and price-unit fixtures exercise EUR, IDR, THB, PHP, gram and EA/kilogram conversions. Historical forecasts use a prespecified seasonal pattern rather than actual randomly realized production.
9. Every D-series row has source hash and availability time; run membership captures cumulative eligible close-source rows; planning/oracle/audit rows are excluded from close hash. E05 path registry and recognition links connect to batch and revision evidence.
10. All X-series have schema contracts. D14 repeats FG quantity by root material path; aggregate actual FG quantities from D20/X_production_output, never sum D14.output_qty across roots.

## Load order
D16,D17,D15,E01,E02,E15 → D24,D25,D26,D12,D18,D30,D06,D05 → D04,D13,D21,D22,D03,D20 and batch/output evidence → D08,D09,D10,D11,D01,D02,D07,D14,D19,D23,D29,D27,D28 → E03,E04,E05,E06,E07,D31 and remaining X evidence. Defer cyclic references. Keep scenario and invalid fixtures in separate test partitions.

## Rebuild and validate
Use Python 3.12, NumPy 2.3.5. `python build.py --path data` regenerates CSVs, scenarios, schemas and both validation reports. Run `python validate.py --path data` and `python validate_v2.py --path data` for existing files. Use a fresh destination for rebuilding; do not run enrich/scenarios twice on an existing dataset.

CSV is authoritative. PyArrow was unavailable when this ZIP was created; stale v1 Parquet copies have deliberately been removed. To regenerate typed Parquet, install pyarrow and run `python export_parquet.py --path data`, then validate again. No Parquet parity is claimed for this version.
Stress: `python stress_generate.py --edges 100000 --events 1000000 --out stress` creates a standalone scalable graph/replay fixture (not a full financial dataset). No runtime benchmark implied.

Only the supplied synthetic integrity and arithmetic checks have been performed; the application must still implement, test and obtain Finance/Tax approvals for policies, normalization, actual ERP mappings, phase decisions, workflow, forecasts and recommendations.
