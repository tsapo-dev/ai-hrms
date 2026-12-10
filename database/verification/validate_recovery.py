"""Compare the supplied table/constraint SQL and rendered recovery files to the live catalog snapshot."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
RECOVERY = ROOT / "recovery"
VERIFY = ROOT / "verification"
CATALOG = json.loads((VERIFY / "live_catalog_export.json").read_text(encoding="utf-8-sig"))["rows"][0]["catalog"]
EXPECTED_TABLES = {
    "clusters", "sbus", "departments", "sbu_departments", "positions", "profiles",
    "employee_assignments", "contracts", "contract_compensation", "attendance",
    "leave_requests", "documents", "users", "roles", "user_roles", "user_access_scopes",
    "candidates", "candidate_number_counters", "candidate_access_scopes", "vacancies",
    "applications", "interviews", "interview_participants", "notifications", "automation_rules",
    "automation_logs", "email_integrations",
}


def normalize(value: str | None) -> str | None:
    if value is None:
        return None
    return re.sub(r"\s+", " ", value.strip()).lower()


def split_top_level(value: str) -> list[str]:
    parts: list[str] = []
    start = depth = 0
    quote: str | None = None
    i = 0
    while i < len(value):
        char = value[i]
        if quote:
            if char == quote:
                if quote == "'" and i + 1 < len(value) and value[i + 1] == "'":
                    i += 2
                    continue
                quote = None
        elif char in ("'", '"'):
            quote = char
        elif char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
        elif char == "," and depth == 0:
            parts.append(value[start:i].strip())
            start = i + 1
        i += 1
    tail = value[start:].strip()
    if tail:
        parts.append(tail)
    return parts


def parse_table_sql(sql: str) -> tuple[dict[str, dict[str, str]], list[str]]:
    tables: dict[str, dict[str, str]] = {}
    errors: list[str] = []
    pattern = re.compile(r"CREATE\s+TABLE\s+public\.([\w\"]+)\s*\(\\n(.*?)\\n\);", re.I | re.S)
    for match in pattern.finditer(sql):
        table = match.group(1).strip('"').lower()
        columns: dict[str, str] = {}
        for declaration in split_top_level(match.group(2)):
            declaration = declaration.strip().rstrip(",").strip()
            col = re.match(r'^([\w"]+)\s+(.+)$', declaration, re.S)
            if not col:
                errors.append(f"Could not parse a column declaration in {table}: {declaration[:100]}")
                continue
            name = col.group(1).strip('"').lower()
            columns[name] = col.group(2).strip()
        tables[table] = columns
    return tables, errors


def parse_executable_table_sql(sql: str) -> tuple[dict[str, dict[str, str]], list[str]]:
    tables: dict[str, dict[str, str]] = {}
    errors: list[str] = []
    pattern = re.compile(r"CREATE\s+TABLE\s+public\.([\w\"]+)\s*\((.*?)\);", re.I | re.S)
    for match in pattern.finditer(sql):
        table = match.group(1).strip('"').lower()
        columns: dict[str, str] = {}
        for declaration in split_top_level(match.group(2)):
            declaration = declaration.strip().rstrip(",").strip()
            col = re.match(r'^([\w"]+)\s+(.+)$', declaration, re.S)
            if not col:
                errors.append(f"Could not parse a column declaration in {table}: {declaration[:100]}")
                continue
            columns[col.group(1).strip('"').lower()] = col.group(2).strip()
        tables[table] = columns
    return tables, errors


def lexical_statement_check(sql: str) -> tuple[int, list[str]]:
    statements: list[str] = []
    errors: list[str] = []
    start = depth = 0
    quote: str | None = None
    line_comment = block_comment = False
    i = 0
    while i < len(sql):
        ch = sql[i]
        nxt = sql[i + 1] if i + 1 < len(sql) else ""
        if line_comment:
            if ch == "\n":
                line_comment = False
        elif block_comment:
            if ch == "*" and nxt == "/":
                block_comment = False
                i += 1
        elif quote:
            if ch == quote:
                if quote == "'" and nxt == "'":
                    i += 1
                else:
                    quote = None
        elif ch == "-" and nxt == "-":
            line_comment = True
            i += 1
        elif ch == "/" and nxt == "*":
            block_comment = True
            i += 1
        elif ch in ("'", '"'):
            quote = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth < 0:
                errors.append(f"Unmatched closing parenthesis at byte {i}")
                depth = 0
        elif ch == ";" and depth == 0:
            statement = sql[start : i + 1].strip()
            if statement:
                statements.append(statement)
            start = i + 1
        i += 1
    if quote:
        errors.append("Unterminated SQL quote")
    if block_comment:
        errors.append("Unterminated SQL block comment")
    if depth:
        errors.append(f"Unclosed parentheses: depth {depth}")
    if sql[start:].strip():
        errors.append("Trailing SQL text is not terminated by a semicolon")
    for number, statement in enumerate(statements, 1):
        command = re.sub(r"(?m)^\s*--.*$", "", statement).strip()
        if not re.match(r"^(CREATE\s+TABLE\s+public\.|ALTER\s+TABLE\s+public\.)", command, re.I):
            errors.append(f"Statement {number} has an unexpected command")
    return len(statements), errors


def parse_constraint_sql(sql: str) -> dict[tuple[str, str], str]:
    result: dict[tuple[str, str], str] = {}
    pattern = re.compile(
        r"^ALTER\s+TABLE\s+public\.([\w\"]+)\s+ADD\s+CONSTRAINT\s+([\w\"]+)\s+(.+);\s*$",
        re.I | re.M,
    )
    for match in pattern.finditer(sql):
        table = match.group(1).strip('"').lower()
        name = match.group(2).strip('"').lower()
        result[(table, name)] = match.group(3).strip()
    return result


def expected_policy_sql(policy: dict) -> str:
    def qid(value: str) -> str:
        return '"' + value.replace('"', '""') + '"'

    roles = ", ".join("PUBLIC" if r.upper() == "PUBLIC" else qid(r) for r in policy["roles"])
    statement = (
        f"CREATE POLICY {qid(policy['name'])} ON public.{qid(policy['table'])} "
        f"AS {policy['permissive'].upper()} FOR {policy['command']} TO {roles}"
    )
    if policy.get("using") is not None:
        statement += f" USING ({policy['using']})"
    if policy.get("check") is not None:
        statement += f" WITH CHECK ({policy['check']})"
    return statement + ";"


def qident(value: str) -> str:
    return '"' + value.replace('"', '""') + '"'


def qrole(value: str) -> str:
    return "PUBLIC" if value.upper() == "PUBLIC" else qident(value)


def main() -> None:
    table_path = RECOVERY / "live_schema_tables_and_constraints.sql"
    executable_path = RECOVERY / "live_schema_tables_and_constraints_executable.sql"
    table_sql = table_path.read_text(encoding="utf-8-sig")
    tables, parse_errors = parse_table_sql(table_sql)
    local_constraints = parse_constraint_sql(table_sql)
    executable_bytes = executable_path.read_bytes()
    source_bytes = table_path.read_bytes()
    marker = bytes((92, 110))
    marker_count = source_bytes.count(marker)
    expected_executable_bytes = source_bytes.replace(marker, bytes((13, 10)))
    executable_copy_exact = executable_bytes == expected_executable_bytes
    executable_sql = executable_bytes.decode("utf-8-sig")
    executable_tables, executable_parse_errors = parse_executable_table_sql(executable_sql)
    executable_constraints = parse_constraint_sql(executable_sql)
    statement_count, lexical_errors = lexical_statement_check(executable_sql)
    parser_status = "not installed"
    parser_errors: list[str] = []
    try:
        from pglast import parse_sql  # type: ignore[import-not-found]
        parse_sql(executable_sql)
        parser_status = "pglast PostgreSQL grammar parse passed"
    except ImportError:
        pass
    except Exception as exc:  # parser diagnostics are recorded, not swallowed as success
        parser_status = "pglast PostgreSQL grammar parse failed"
        parser_errors.append(str(exc))

    remote_columns = {(c["table"].lower(), c["name"].lower()): c for c in CATALOG["columns"]}
    remote_constraints = {(c["table"].lower(), c["name"].lower()): c for c in CATALOG["constraints"]}
    column_differences: list[str] = []
    local_column_keys = {(table, name) for table, cols in tables.items() for name in cols}
    for key in sorted(set(remote_columns) - local_column_keys):
        column_differences.append(f"Missing locally: {key[0]}.{key[1]}")
    for key in sorted(local_column_keys - set(remote_columns)):
        column_differences.append(f"Not live: {key[0]}.{key[1]}")
    for key in sorted(set(remote_columns) & local_column_keys):
        live = remote_columns[key]
        declaration = tables[key[0]][key[1]]
        actual_type = live["type"].lower()
        if not re.match(r"^" + re.escape(actual_type) + r"(?:\s|$)", declaration.lower()):
            column_differences.append(
                f"Type differs at {key[0]}.{key[1]}: supplied declaration begins {declaration[:90]!r}; live type {live['type']!r}"
            )
        local_not_null = bool(re.search(r"\bNOT\s+NULL\s*$", declaration, re.I))
        if local_not_null != live["not_null"]:
            column_differences.append(f"Nullability differs at {key[0]}.{key[1]}")
        local_default_match = re.search(r"\bDEFAULT\s+(.+?)(?:\s+NOT\s+NULL)?\s*$", declaration, re.I | re.S)
        local_default = local_default_match.group(1).strip() if local_default_match else None
        if normalize(local_default) != normalize(live["default"]):
            column_differences.append(
                f"Default differs at {key[0]}.{key[1]}: supplied={local_default!r}; live={live['default']!r}"
            )

    constraint_differences: list[str] = []
    for key in sorted(set(remote_constraints) - set(local_constraints)):
        constraint_differences.append(f"Missing locally: {key[0]}.{key[1]}")
    for key in sorted(set(local_constraints) - set(remote_constraints)):
        constraint_differences.append(f"Not live: {key[0]}.{key[1]}")
    for key in sorted(set(remote_constraints) & set(local_constraints)):
        if normalize(local_constraints[key]) != normalize(remote_constraints[key]["definition"]):
            constraint_differences.append(
                f"Definition differs at {key[0]}.{key[1]}: supplied={local_constraints[key]!r}; live={remote_constraints[key]['definition']!r}"
            )

    executable_differences: list[str] = []
    if not executable_copy_exact:
        executable_differences.append("Executable copy contains changes beyond replacement of the 54 literal newline markers")
    if executable_tables != tables:
        executable_differences.append("Parsed table/column declarations differ from the preserved source")
    if executable_constraints != local_constraints:
        executable_differences.append("Parsed constraint declarations differ from the preserved source")
    executable_differences.extend(executable_parse_errors)
    if marker_count != 54:
        executable_differences.append(f"Expected 54 literal markers in source, found {marker_count}")
    if lexical_errors:
        executable_differences.extend(lexical_errors)
    if parser_errors:
        executable_differences.extend(parser_errors)

    index_sql = (RECOVERY / "live_schema_indexes.sql").read_text(encoding="utf-8")
    function_sql = (RECOVERY / "live_schema_functions.sql").read_text(encoding="utf-8")
    trigger_sql = (RECOVERY / "live_schema_triggers.sql").read_text(encoding="utf-8")
    policy_sql = (RECOVERY / "live_schema_policies.sql").read_text(encoding="utf-8")
    grants_sql = (RECOVERY / "live_schema_grants.sql").read_text(encoding="utf-8")
    generated_differences: list[str] = []
    for idx in CATALOG["indexes"]:
        if idx["definition"].rstrip(";") not in index_sql:
            generated_differences.append(f"Index definition missing from recovery SQL: {idx['name']}")
    for fn in CATALOG["functions"]:
        expected_definition = fn["definition"].replace("\r\n", "\n").replace("\r", "\n").rstrip(";")
        if expected_definition not in function_sql:
            generated_differences.append(f"Function definition missing from recovery SQL: {fn['name']}")
    for trig in CATALOG["triggers"]:
        if trig["definition"].rstrip(";") not in trigger_sql:
            generated_differences.append(f"Trigger definition missing from recovery SQL: {trig['name']}")
    for policy in CATALOG["policies"]:
        if expected_policy_sql(policy) not in policy_sql:
            generated_differences.append(f"Policy definition missing from recovery SQL: {policy['table']}.{policy['name']}")
    expected_rls = sum(r["kind"] in ("r", "p") and r["rls_enabled"] for r in CATALOG["relations"])
    if policy_sql.count(" ENABLE ROW LEVEL SECURITY;") != expected_rls:
        generated_differences.append("RLS enablement statements do not match the live table count")

    def grant_present(privilege: str, object_fragment: str, grantee: str) -> bool:
        return any(
            line.startswith("GRANT ")
            and re.search(r"\b" + re.escape(privilege) + r"\b", line.split(" ON ", 1)[0][6:])
            and object_fragment in line
            and f" TO {qrole(grantee)}" in line
            for line in grants_sql.splitlines()
        )

    for grant in CATALOG["table_grants"]:
        fragment = f"ON TABLE public.{qident(grant['object'])} TO {qrole(grant['grantee'])}"
        if not grant_present(grant["privilege"], fragment, grant["grantee"]):
            generated_differences.append(f"Table grant missing: {grant['object']} {grant['privilege']} to {grant['grantee']}")
    for grant in CATALOG["column_grants"]:
        fragment = f"({qident(grant['column'])}) ON TABLE public.{qident(grant['table'])} TO {qrole(grant['grantee'])}"
        if not grant_present(grant["privilege"], fragment, grant["grantee"]):
            generated_differences.append(f"Column grant missing: {grant['table']}.{grant['column']} {grant['privilege']} to {grant['grantee']}")
    for grant in CATALOG["sequence_grants"]:
        fragment = f"ON SEQUENCE public.{qident(grant['object'])} TO {qrole(grant['grantee'])}"
        if not grant_present(grant["privilege"], fragment, grant["grantee"]):
            generated_differences.append(f"Sequence grant missing: {grant['object']} {grant['privilege']} to {grant['grantee']}")
    fn_by_name = {fn["name"]: fn for fn in CATALOG["functions"]}
    for grant in CATALOG["function_grants"]:
        fn = fn_by_name[grant["routine"]]
        kind = "PROCEDURE" if fn.get("kind") == "p" else "FUNCTION"
        fragment = f"ON {kind} public.{qident(fn['name'])}({fn.get('identity_types') or ''}) TO {qrole(grant['grantee'])}"
        if not grant_present(grant["privilege"], fragment, grant["grantee"]):
            generated_differences.append(f"Function grant missing: {fn['name']} {grant['privilege']} to {grant['grantee']}")
    for grant in CATALOG["schema_grants"]:
        fragment = f"ON SCHEMA {qident(grant['schema'])} TO {qrole(grant['grantee'])}"
        if not grant_present(grant["privilege"], fragment, grant["grantee"]):
            generated_differences.append(f"Schema grant missing: {grant['schema']} {grant['privilege']} to {grant['grantee']}")
    for default in CATALOG["default_privileges"]:
        for grant in default.get("grants", []):
            schema_part = f"IN SCHEMA {qident(default['schema'])} " if default.get("schema") else ""
            objtype = {"r": "TABLES", "S": "SEQUENCES", "f": "FUNCTIONS", "T": "TYPES"}.get(default["object_type"])
            expected = (
                f"ALTER DEFAULT PRIVILEGES FOR ROLE {qident(default['owner'])} {schema_part}"
                f"GRANT {grant['privilege']} ON {objtype} TO {qrole(grant['grantee'])}"
            )
            if expected not in grants_sql:
                generated_differences.append(f"Default privilege missing: {default['owner']} {objtype} to {grant['grantee']}")

    transfer = next((f for f in CATALOG["functions"] if f["name"] == "transfer_employee"), None)
    transfer_definition = transfer["definition"] if transfer else ""
    transfer_settings = transfer.get("settings") or [] if transfer else []
    transfer_acl = transfer.get("acl") or [] if transfer else []
    transfer_checks = {
        "present": transfer is not None,
        "security_definer": bool(transfer and transfer["security_definer"]),
        "empty_search_path": any('search_path=""' in setting for setting in transfer_settings),
        "required_hr_roles": all(f"has_role('{r}')" in transfer_definition for r in ("super_administrator", "hr_manager", "hr_officer")),
        "scope_checks": "can_access_department" in transfer_definition,
        "history_close_and_new_assignment": "end_date = p_transfer_date - 1" in transfer_definition and "INSERT INTO public.employee_assignments" in transfer_definition,
        "acl_captured": bool(transfer_acl) and all(entry in " ".join(transfer_acl) for entry in ("postgres=X", "authenticated=X")),
    }
    for check, passed in transfer_checks.items():
        if not passed:
            generated_differences.append(f"transfer_employee security/business check failed: {check}")

    summary = {
        "live_application_tables": len([r for r in CATALOG["relations"] if r["kind"] in ("r", "p")]),
        "expected_tables_missing_live": sorted(EXPECTED_TABLES - {r["name"] for r in CATALOG["relations"] if r["kind"] in ("r", "p")}),
        "unexpected_live_tables": sorted({r["name"] for r in CATALOG["relations"] if r["kind"] in ("r", "p")} - EXPECTED_TABLES),
        "live_columns": len(CATALOG["columns"]),
        "live_primary_keys": sum(c["type"] == "p" for c in CATALOG["constraints"]),
        "live_foreign_keys": sum(c["type"] == "f" for c in CATALOG["constraints"]),
        "live_unique_constraints": sum(c["type"] == "u" for c in CATALOG["constraints"]),
        "live_check_constraints": sum(c["type"] == "c" for c in CATALOG["constraints"]),
        "live_indexes": len(CATALOG["indexes"]),
        "constraint_backed_indexes": sum(i.get("constraint_type") in ("p", "u") for i in CATALOG["indexes"]),
        "standalone_indexes": sum(i.get("constraint_type") not in ("p", "u") for i in CATALOG["indexes"]),
        "live_rls_enabled_tables": sum(r["kind"] in ("r", "p") and r["rls_enabled"] for r in CATALOG["relations"]),
        "live_forced_rls_tables": sum(r["kind"] in ("r", "p") and r["rls_forced"] for r in CATALOG["relations"]),
        "live_policies": len(CATALOG["policies"]),
        "policy_table_count": len({p["table"] for p in CATALOG["policies"]}),
        "rls_tables_without_policies": sorted(
            {r["name"] for r in CATALOG["relations"] if r["kind"] in ("r", "p") and r["rls_enabled"]}
            - {p["table"] for p in CATALOG["policies"]}
        ),
        "live_functions": len(CATALOG["functions"]),
        "security_definer_functions": sum(bool(f["security_definer"]) for f in CATALOG["functions"]),
        "live_noninternal_triggers": len(CATALOG["triggers"]),
        "table_grant_rows": len(CATALOG["table_grants"]),
        "column_grant_rows": len(CATALOG["column_grants"]),
        "sequence_grant_rows": len(CATALOG["sequence_grants"]),
        "function_grant_rows": len(CATALOG["function_grants"]),
        "schema_grant_rows": len(CATALOG["schema_grants"]),
        "default_acl_grant_rows": sum(len(d.get("grants", [])) for d in CATALOG["default_privileges"]),
        "transfer_employee_checks": transfer_checks,
        "supplied_table_blocks": len(tables),
        "supplied_column_definitions": len(local_column_keys),
        "supplied_constraint_definitions": len(local_constraints),
        "verbatim_literal_backslash_n_tokens": table_sql.count("\\n"),
        "newline_markers_in_source": marker_count,
        "executable_copy_exact_marker_replacement": executable_copy_exact,
        "executable_tables": len(executable_tables),
        "executable_columns": sum(len(cols) for cols in executable_tables.values()),
        "executable_constraints": len(executable_constraints),
        "executable_statement_count": statement_count,
        "lexical_syntax_errors": lexical_errors,
        "postgresql_parser_status": parser_status,
        "postgresql_parser_errors": parser_errors,
        "executable_differences": executable_differences,
        "column_differences": column_differences,
        "constraint_differences": constraint_differences,
        "generated_definition_differences": generated_differences,
        "parse_errors": parse_errors,
        "source_sha256": hashlib.sha256(source_bytes).hexdigest(),
        "executable_sha256": hashlib.sha256(executable_bytes).hexdigest(),
    }
    (VERIFY / "recovery_validation.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")

    report = [
        "# Live schema recovery validation",
        "",
        "Generated from the read-only PostgreSQL catalog export. The SQL files are recovery records, not migrations.",
        "",
        "## Live object counts",
        "",
        "| Object | Count |",
        "| --- | ---: |",
    ]
    for key, label in [
        ("live_application_tables", "Application tables"), ("live_columns", "Columns"),
        ("live_primary_keys", "Primary keys"), ("live_foreign_keys", "Foreign keys"),
        ("live_unique_constraints", "Unique constraints"), ("live_check_constraints", "Check constraints"),
        ("live_indexes", "Indexes"), ("constraint_backed_indexes", "Constraint-backed indexes"),
        ("standalone_indexes", "Standalone indexes"), ("live_rls_enabled_tables", "RLS-enabled tables"),
        ("live_policies", "Policies"), ("live_functions", "Public functions/procedures"),
        ("policy_table_count", "Tables with policies"),
        ("security_definer_functions", "SECURITY DEFINER functions"), ("live_noninternal_triggers", "Non-internal triggers"),
        ("table_grant_rows", "Table grant rows"), ("column_grant_rows", "Column grant rows"),
        ("sequence_grant_rows", "Sequence grant rows"), ("function_grant_rows", "Function grant rows"),
        ("schema_grant_rows", "Schema grant rows"), ("default_acl_grant_rows", "Default ACL grant rows"),
    ]:
        report.append(f"| {label} | {summary[key]} |")
    report += ["", "## Supplied table and constraint SQL comparison", ""]
    report.append(
        f"The supplied file contains {summary['supplied_table_blocks']} parsed table blocks, "
        f"{summary['supplied_column_definitions']} column declarations and {summary['supplied_constraint_definitions']} constraints."
    )
    report.append(
        f"The executable copy contains {summary['executable_tables']} tables, {summary['executable_columns']} columns, "
        f"and {summary['executable_constraints']} constraints. It is byte-for-byte the preserved file with only the "
        f"{summary['newline_markers_in_source']} literal markers replaced by CRLF line breaks: "
        f"{'PASS' if summary['executable_copy_exact_marker_replacement'] else 'FAIL'}."
    )
    report.append("Because this exact transformation leaves every SQL definition unchanged, the executable copy was compared to the same captured live catalog definitions as the preserved source.")
    report.append(f"Literal `\\n` markers preserved verbatim in the source file: {summary['verbatim_literal_backslash_n_tokens']}.")
    report.append(f"SHA-256 of preserved supplied SQL: `{summary['source_sha256']}`.")
    report.append(f"SHA-256 of executable copy: `{summary['executable_sha256']}`.")
    report.append(f"PostgreSQL parser: {summary['postgresql_parser_status']}; lexical statement check found {len(lexical_errors)} errors across {statement_count} statements.")
    for title, key in [("Table inventory differences", "expected_tables_missing_live"), ("Unexpected tables", "unexpected_live_tables"), ("Column differences", "column_differences"), ("Constraint differences", "constraint_differences"), ("Executable-copy differences", "executable_differences"), ("Generated definition gaps", "generated_definition_differences"), ("Lexical syntax errors", "lexical_syntax_errors"), ("PostgreSQL parser errors", "postgresql_parser_errors"), ("Parse errors", "parse_errors")]:
        values = summary[key]
        report += ["", f"### {title}", ""]
        report.extend(f"- {value}" for value in values) if values else report.append("None.")
    report += ["", "## Transfer function security checks", ""]
    report.extend(f"- {'PASS' if passed else 'FAIL'}: `{check.replace('_', ' ')}`" for check, passed in transfer_checks.items())
    report += ["", "RLS-enabled tables without a policy: " + (", ".join(summary["rls_tables_without_policies"]) or "none") + "."]
    report += [
        "",
        "## Scope notes",
        "",
        "- Supabase migration history returned no entries in the linked CLI inspection.",
        "- The supplied source snapshot remains byte-for-byte unchanged; only the separate executable copy has its escaped newline markers converted.",
        "- No migrations were created or applied, and the live Supabase database has not been modified.",
        "- A direct `supabase db dump` was unavailable because Docker/Podman is not installed; definitions were recovered from catalog functions via SELECT-only SQL.",
    ]
    (VERIFY / "recovery_validation.md").write_text("\n".join(report) + "\n", encoding="utf-8")
    print(json.dumps({k: summary[k] for k in (
        "live_application_tables", "live_columns", "live_primary_keys", "live_foreign_keys",
        "live_unique_constraints", "live_check_constraints", "live_indexes", "constraint_backed_indexes",
        "standalone_indexes", "live_policies", "live_functions", "live_noninternal_triggers",
        "supplied_table_blocks", "supplied_column_definitions", "supplied_constraint_definitions",
        "executable_copy_exact_marker_replacement", "executable_tables", "executable_columns", "executable_constraints",
        "executable_statement_count", "lexical_syntax_errors", "postgresql_parser_status", "executable_differences",
        "column_differences", "constraint_differences", "generated_definition_differences", "parse_errors",
        "verbatim_literal_backslash_n_tokens",
    )}, indent=2))


if __name__ == "__main__":
    main()
