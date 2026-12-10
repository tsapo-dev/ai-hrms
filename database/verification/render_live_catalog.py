"""Render recovery SQL from a SELECT-only Supabase catalog export."""

from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
RECOVERY = ROOT / "recovery"
SNAPSHOT = ROOT / "verification" / "live_catalog_export.json"


def ident(value: str) -> str:
    return '"' + value.replace('"', '""') + '"'


def role(value: str) -> str:
    return "PUBLIC" if value.upper() == "PUBLIC" else ident(value)


def relation(table: str) -> str:
    return f"public.{ident(table)}"


def header(title: str) -> str:
    return (
        "-- AI-HRMS live Supabase recovery snapshot.\n"
        "-- Generated only from PostgreSQL catalog definitions.\n"
        "-- Archive/reference SQL: do not apply to the already populated live project.\n"
        f"-- Contents: {title}.\n\n"
    )


def grouped_grants(rows: list[dict], keys: tuple[str, ...]) -> list[tuple[tuple, list[str]]]:
    grouped: dict[tuple, set[str]] = defaultdict(set)
    for row in rows:
        key = tuple(row[k] for k in keys)
        grouped[key].add(row["privilege"])
    return [(key, sorted(privileges)) for key, privileges in sorted(grouped.items(), key=lambda x: str(x[0]))]


def render_grants(catalog: dict) -> str:
    out = [header("table, sequence and function grants, ownership, schema ACLs, and default ACLs")]
    table_roles = {"PUBLIC"} | {g["grantee"] for g in catalog["table_grants"]}
    table_roles |= {g["grantee"] for g in catalog["column_grants"]}
    table_roles |= {
        g["grantee"] for d in catalog["default_privileges"] if d["object_type"] == "r"
        for g in d.get("grants", [])
    }
    sequence_roles = {g["grantee"] for g in catalog["sequence_grants"]}
    sequence_roles |= {
        g["grantee"] for d in catalog["default_privileges"] if d["object_type"] == "S"
        for g in d.get("grants", [])
    }
    for item in catalog["relations"]:
        if item["kind"] in ("r", "p"):
            kind = "TABLE"
        elif item["kind"] == "S":
            kind = "SEQUENCE"
        else:
            continue
        out.append(f"ALTER {kind} {relation(item['name'])} OWNER TO {ident(item['owner'])};")
    for fn in catalog["functions"]:
        kind = "PROCEDURE" if fn.get("kind") == "p" else "FUNCTION"
        out.append(
            f"ALTER {kind} public.{ident(fn['name'])}({fn.get('identity_types') or ''}) "
            f"OWNER TO {ident(fn['owner'])};"
        )
    schema_owner = next((g["owner"] for g in catalog["schema_grants"]), None)
    if schema_owner:
        out.append(f"ALTER SCHEMA public OWNER TO {ident(schema_owner)};")
    out.append("")

    out.append("-- Clear captured non-owner table ACLs before restoring catalog grants.")
    for item in catalog["relations"]:
        if item["kind"] in ("r", "p"):
            grantees = sorted(r for r in table_roles if r != item["owner"])
            if grantees:
                out.append(
                    f"REVOKE ALL PRIVILEGES ON TABLE {relation(item['name'])} FROM "
                    f"{', '.join(role(r) for r in grantees)};"
                )
    column_acl: dict[tuple[str, str, str], set[str]] = defaultdict(set)
    for grant in catalog["column_grants"]:
        column_acl[(grant["table"], grant["column"], grant["grantee"])].add(grant["privilege"])
    for (table, column, grantee), privileges in sorted(column_acl.items()):
        owner = next((r["owner"] for r in catalog["relations"] if r["name"] == table), None)
        if grantee != owner:
            specs = ", ".join(f"{priv} ({ident(column)})" for priv in sorted(privileges))
            out.append(f"REVOKE {specs} ON TABLE {relation(table)} FROM {role(grantee)};")
    out.append("-- Clear captured non-owner sequence ACLs before restoring catalog grants.")
    for item in catalog["relations"]:
        if item["kind"] == "S":
            grantees = sorted(r for r in sequence_roles if r != item["owner"])
            if grantees:
                out.append(
                    f"REVOKE ALL PRIVILEGES ON SEQUENCE {relation(item['name'])} FROM "
                    f"{', '.join(role(r) for r in grantees)};"
                )
    out.append("")

    for (obj, grantee, grantor, grantable), privileges in grouped_grants(
        catalog["table_grants"], ("object", "grantee", "grantor", "grantable")
    ):
        suffix = " WITH GRANT OPTION" if grantable == "YES" else ""
        granted_by = f" GRANTED BY {role(grantor)}" if grantor else ""
        out.append(
            f"GRANT {', '.join(privileges)} ON TABLE {relation(obj)} TO {role(grantee)}"
            f"{suffix}{granted_by};"
        )
    for (table, column, grantee, grantor, grantable), privileges in grouped_grants(
        catalog["column_grants"], ("table", "column", "grantee", "grantor", "grantable")
    ):
        suffix = " WITH GRANT OPTION" if grantable == "YES" else ""
        granted_by = f" GRANTED BY {role(grantor)}" if grantor else ""
        specs = ", ".join(f"{priv} ({ident(column)})" for priv in privileges)
        out.append(
            f"GRANT {specs} ON TABLE {relation(table)} "
            f"TO {role(grantee)}{suffix}{granted_by};"
        )
    for (obj, grantee, grantor, grantable), privileges in grouped_grants(
        catalog["sequence_grants"], ("object", "grantee", "grantor", "grantable")
    ):
        suffix = " WITH GRANT OPTION" if grantable == "YES" else ""
        granted_by = f" GRANTED BY {role(grantor)}" if grantor else ""
        out.append(
            f"GRANT {', '.join(privileges)} ON SEQUENCE {relation(obj)} TO {role(grantee)}"
            f"{suffix}{granted_by};"
        )

    fn_by_name = {fn["name"]: fn for fn in catalog["functions"]}
    function_roles = {"PUBLIC"} | {g["grantee"] for g in catalog["function_grants"]}
    function_roles |= {
        g["grantee"] for d in catalog["default_privileges"] if d["object_type"] == "f"
        for g in d.get("grants", [])
    }
    for fn in catalog["functions"]:
        kind = "PROCEDURE" if fn.get("kind") == "p" else "FUNCTION"
        signature = f"public.{ident(fn['name'])}({fn.get('identity_types') or ''})"
        # New functions receive default EXECUTE for PUBLIC in PostgreSQL. Revoke it
        # first, then restore only the privileges recorded in the catalog.
        grantees = sorted(r for r in function_roles if r != fn["owner"])
        if grantees:
            out.append(f"REVOKE ALL PRIVILEGES ON {kind} {signature} FROM {', '.join(role(r) for r in grantees)};")
    for grant in catalog["function_grants"]:
        fn = fn_by_name.get(grant["routine"])
        if not fn:
            out.append(f"-- Unmapped routine grant record: {grant!r}")
            continue
        kind = "PROCEDURE" if fn.get("kind") == "p" else "FUNCTION"
        signature = f"public.{ident(fn['name'])}({fn.get('identity_types') or ''})"
        suffix = " WITH GRANT OPTION" if grant["grantable"] == "YES" else ""
        granted_by = f" GRANTED BY {role(grant['grantor'])}" if grant.get("grantor") else ""
        out.append(
            f"GRANT {grant['privilege']} ON {kind} {signature} TO {role(grant['grantee'])}"
            f"{suffix}{granted_by};"
        )

    for grant in catalog["schema_grants"]:
        suffix = " WITH GRANT OPTION" if grant["grantable"] else ""
        granted_by = f" GRANTED BY {role(grant['grantor'])}" if grant.get("grantor") else ""
        out.append(
            f"GRANT {grant['privilege']} ON SCHEMA {ident(grant['schema'])} TO {role(grant['grantee'])}"
            f"{suffix}{granted_by};"
        )

    out.append("\n-- Default ACL grants captured from pg_default_acl.")
    object_types = {"r": "TABLES", "S": "SEQUENCES", "f": "FUNCTIONS", "T": "TYPES"}
    for default in catalog["default_privileges"]:
        objtype = object_types.get(default["object_type"])
        if not objtype:
            out.append(f"-- Unmapped default ACL object type: {default!r}")
            continue
        for grant in default.get("grants", []):
            suffix = " WITH GRANT OPTION" if grant["grantable"] else ""
            in_schema = f"IN SCHEMA {ident(default['schema'])} " if default.get("schema") else ""
            out.append(
                f"ALTER DEFAULT PRIVILEGES FOR ROLE {ident(default['owner'])} {in_schema}"
                f"GRANT {grant['privilege']} ON {objtype} "
                f"TO {role(grant['grantee'])}{suffix};"
            )
        out.append(f"-- Raw pg_default_acl: {default['acl']!r}")
    return "\n".join(out).rstrip() + "\n"


def main() -> None:
    exported = json.loads(SNAPSHOT.read_text(encoding="utf-8-sig"))
    catalog = exported["rows"][0]["catalog"]
    RECOVERY.mkdir(parents=True, exist_ok=True)

    indexes = [header("all public indexes; constraint-backed indexes are documented but not duplicated")]
    for item in catalog["indexes"]:
        definition = item["definition"].rstrip(";")
        if item.get("constraint_type") in ("p", "u"):
            indexes.append(
                f"-- Constraint-backed index {item['name']} on {item['table']}; "
                f"created by constraint {item['constraint']}.\n-- {definition};"
            )
        else:
            indexes.append(definition + ";")
    (RECOVERY / "live_schema_indexes.sql").write_text("\n\n".join(indexes) + "\n", encoding="utf-8")

    functions = [header("all public functions and procedures with catalog security metadata")]
    for fn in catalog["functions"]:
        definition = fn["definition"].replace("\r\n", "\n").replace("\r", "\n").rstrip(";")
        functions.append(
            f"-- Owner: {fn['owner']}; SECURITY DEFINER: {str(fn['security_definer']).lower()}; "
            f"settings: {fn.get('settings')!r}; ACL: {fn.get('acl')!r}\n"
            f"{definition};"
        )
    (RECOVERY / "live_schema_functions.sql").write_text("\n\n".join(functions) + "\n", encoding="utf-8")

    triggers = [header("all non-internal public triggers")]
    for trig in catalog["triggers"]:
        triggers.append(f"-- Table: {trig['table']}\n{trig['definition'].rstrip(';')};")
    (RECOVERY / "live_schema_triggers.sql").write_text("\n\n".join(triggers) + "\n", encoding="utf-8")

    policies = [header("RLS enablement and all public policies")]
    for rel in catalog["relations"]:
        if rel["kind"] in ("r", "p") and rel["rls_enabled"]:
            policies.append(f"ALTER TABLE {relation(rel['name'])} ENABLE ROW LEVEL SECURITY;")
            if rel["rls_forced"]:
                policies.append(f"ALTER TABLE {relation(rel['name'])} FORCE ROW LEVEL SECURITY;")
    for policy in catalog["policies"]:
        roles = ", ".join(role(r) for r in policy["roles"])
        statement = (
            f"CREATE POLICY {ident(policy['name'])} ON {relation(policy['table'])} "
            f"AS {policy['permissive'].upper()} FOR {policy['command']} TO {roles}"
        )
        if policy.get("using") is not None:
            statement += f" USING ({policy['using']})"
        if policy.get("check") is not None:
            statement += f" WITH CHECK ({policy['check']})"
        policies.append(statement + ";")
    (RECOVERY / "live_schema_policies.sql").write_text("\n\n".join(policies) + "\n", encoding="utf-8")

    (RECOVERY / "live_schema_grants.sql").write_text(render_grants(catalog), encoding="utf-8")

    print(json.dumps({
        "tables": len([r for r in catalog["relations"] if r["kind"] in ("r", "p")]),
        "columns": len(catalog["columns"]),
        "constraints": len(catalog["constraints"]),
        "indexes": len(catalog["indexes"]),
        "constraint_backed_indexes": len([i for i in catalog["indexes"] if i.get("constraint_type") in ("p", "u")]),
        "standalone_indexes": len([i for i in catalog["indexes"] if i.get("constraint_type") not in ("p", "u")]),
        "policies": len(catalog["policies"]),
        "functions": len(catalog["functions"]),
        "triggers": len(catalog["triggers"]),
        "table_grants": len(catalog["table_grants"]),
        "column_grants": len(catalog["column_grants"]),
        "sequence_grants": len(catalog["sequence_grants"]),
        "function_grants": len(catalog["function_grants"]),
        "schema_grants": len(catalog["schema_grants"]),
        "default_acl_entries": sum(len(x.get("grants", [])) for x in catalog["default_privileges"]),
        "functions_with_security_definer": sum(bool(f["security_definer"]) for f in catalog["functions"]),
        "unmapped_function_grants": sum(g["routine"] not in {f["name"] for f in catalog["functions"]} for g in catalog["function_grants"]),
    }, indent=2))


if __name__ == "__main__":
    main()
