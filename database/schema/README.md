# Schema references

The authoritative recovery SQL is stored in `../recovery/`. The preserved source snapshot is `live_schema_tables_and_constraints.sql`; the separate `live_schema_tables_and_constraints_executable.sql` is its syntax-checked equivalent with only line-break markers converted. Neither file is a future migration or should be applied to the populated Supabase project.
