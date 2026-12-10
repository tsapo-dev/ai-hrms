# Live schema recovery validation

Generated from the read-only PostgreSQL catalog export. The SQL files are recovery records, not migrations.

## Live object counts

| Object | Count |
| --- | ---: |
| Application tables | 27 |
| Columns | 356 |
| Primary keys | 27 |
| Foreign keys | 53 |
| Unique constraints | 23 |
| Check constraints | 81 |
| Indexes | 144 |
| Constraint-backed indexes | 50 |
| Standalone indexes | 94 |
| RLS-enabled tables | 27 |
| Policies | 63 |
| Public functions/procedures | 21 |
| Tables with policies | 26 |
| SECURITY DEFINER functions | 19 |
| Non-internal triggers | 23 |
| Table grant rows | 346 |
| Column grant rows | 2705 |
| Sequence grant rows | 0 |
| Function grant rows | 39 |
| Schema grant rows | 7 |
| Default ACL grant rows | 66 |

## Supplied table and constraint SQL comparison

The supplied file contains 27 parsed table blocks, 356 column declarations and 184 constraints.
The executable copy contains 27 tables, 356 columns, and 184 constraints. It is byte-for-byte the preserved file with only the 54 literal markers replaced by CRLF line breaks: PASS.
Because this exact transformation leaves every SQL definition unchanged, the executable copy was compared to the same captured live catalog definitions as the preserved source.
Literal `\n` markers preserved verbatim in the source file: 54.
SHA-256 of preserved supplied SQL: `12e3a3103fea0ccb7c0ee90fc4004fe70672eb96991ea439380638d905be54ec`.
SHA-256 of executable copy: `0b238c45c63de806e171b1cc277d7f17e228c5099cfa2c501497bc30750afd37`.
PostgreSQL parser: pglast PostgreSQL grammar parse passed; lexical statement check found 0 errors across 211 statements.

### Table inventory differences

None.

### Unexpected tables

None.

### Column differences

None.

### Constraint differences

None.

### Executable-copy differences

None.

### Generated definition gaps

None.

### Lexical syntax errors

None.

### PostgreSQL parser errors

None.

### Parse errors

None.

## Transfer function security checks

- PASS: `present`
- PASS: `security definer`
- PASS: `empty search path`
- PASS: `required hr roles`
- PASS: `scope checks`
- PASS: `history close and new assignment`
- PASS: `acl captured`

RLS-enabled tables without a policy: candidate_number_counters.

## Scope notes

- Supabase migration history returned no entries in the linked CLI inspection.
- The supplied source snapshot remains byte-for-byte unchanged; only the separate executable copy has its escaped newline markers converted.
- No migrations were created or applied, and the live Supabase database has not been modified.
- A direct `supabase db dump` was unavailable because Docker/Podman is not installed; definitions were recovered from catalog functions via SELECT-only SQL.
