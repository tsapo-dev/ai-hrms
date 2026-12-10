# AI-HRMS database recovery

This directory records the existing Supabase database and separates that record from future changes. The recovery snapshot was collected on 2026-12-10 from PostgreSQL catalogs through the already linked Supabase CLI. Inspection queries were `SELECT` only. No migrations were applied, and the live Supabase database has not been modified.

## Recovery files

- `recovery/live_schema_tables_and_constraints.sql` is the supplied table and constraint SQL, copied byte-for-byte. The validation report confirms all 27 table definitions, 356 columns, and 184 constraints match the live catalog.
- `recovery/live_schema_tables_and_constraints_executable.sql` is a separate executable-form copy of those same definitions. Its only differences from the preserved source are replacement of the 54 literal `\\n` markers with CRLF line breaks. PostgreSQL grammar parsing and catalog comparison passed.
- `recovery/live_schema_indexes.sql` records all 144 index definitions. It marks the 50 indexes created by primary-key and unique constraints as constraint-backed; the remaining 94 are standalone `CREATE INDEX` statements.
- `recovery/live_schema_policies.sql` records RLS enablement on all 27 tables and all 63 policies, including their roles and `USING`/`WITH CHECK` expressions.
- `recovery/live_schema_functions.sql` contains all 21 public function definitions, with ownership, `SECURITY DEFINER`, settings, and ACL metadata in comments.
- `recovery/live_schema_triggers.sql` contains all 23 non-internal public trigger definitions.
- `recovery/live_schema_grants.sql` records table, column, sequence, function, schema, and default-privilege grants, plus ownership statements. The live catalog returned 346 table-grant rows, 2,705 column-grant rows, no sequence-grant rows, 39 function-grant rows, 7 schema-grant rows, and 66 default-ACL grant entries.
- `verification/live_catalog_export.json` is the machine-readable catalog result used to render and validate these files. It contains schema metadata and definitions, not application data or credentials.
- `verification/live_catalog_export.sql` is the read-only catalog query. `verification/render_live_catalog.py` renders recovery SQL from the captured export, and `verification/validate_recovery.py` compares it with the supplied SQL and checks generated-object coverage.
- `verification/recovery_validation.md` and `.json` record the comparison results.

## Source snapshots and executable recovery definitions

The supplied `live_schema_tables_and_constraints.sql` is the preserved source snapshot and remains unchanged. It has 54 literal `\\n` sequences (two per table block), so it is not directly executable. The separately named `_executable.sql` file fixes only those line-break markers; its SQL definitions still match the preserved source and live catalog.

The remaining recovery SQL files contain executable DDL and permission statements rendered from live catalog definitions. All files under `recovery/` are historical recovery records, not migrations. They describe objects that already exist and must not be applied to the populated linked project.

The live database has RLS enabled on every application table, with 63 policies on 26 tables. `candidate_number_counters` has RLS enabled and no policy. Nineteen of the 21 public functions are `SECURITY DEFINER`. `transfer_employee` was captured with its current role and scope checks, assignment-history behavior, empty `search_path`, and current function ACL.

The supplied SQL and live database both contain 53 foreign keys. This differs from an earlier handover count of 52; the live catalog is authoritative.

## Baseline and migration-history strategy

These files are a **recovery snapshot**, not migrations. No migrations have been created or applied. The linked Supabase CLI reported no migration-history entries, so do not create a baseline migration that replays the snapshot or attempt to push it. Before applying any future migration, review and establish a baseline/history strategy separately, then add only incremental changes under `database/migrations/`.

The repository's Supabase CLI configuration currently has no `supabase/migrations/` directory and uses the CLI's conventional migration location. Files under `database/migrations/` are therefore an archive until a separately reviewed workflow connects that directory to the CLI. This recovery did not change Supabase configuration.

The live Supabase database has not been modified. The pre-existing zero-byte `recovery/live_schema_snapshot.sql` was left untouched; the named recovery files above are authoritative.
