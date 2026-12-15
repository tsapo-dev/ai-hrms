# AI-HRMS Supabase Database Guide

## 1. Purpose

This folder contains the Supabase database migrations and configuration for the AI-HRMS project.

All database structure, security, permissions, functions, and policy changes must be managed carefully and tracked through migrations.

The database uses PostgreSQL through Supabase.

## 2. Migration Rules

1. All permanent database changes must be recorded in a migration file under `supabase/migrations/`.
2. Use timestamp-based migration filenames:
   `YYYYMMDDHHMMSS_description.sql`
3. Review the complete SQL before applying a migration.
4. Never apply a migration without understanding its effect.
5. Do not make manual production database changes unless explicitly approved.
6. Do not modify existing tables, policies, functions, grants, or data as part of an unrelated migration.
7. Prefer small, focused migrations rather than combining unrelated changes.
8. Include verification queries or verification instructions for security-sensitive migrations.
9. Do not delete or rewrite previously applied migrations to change database history.
10. Never commit credentials, `.env` files, database passwords, or service-role keys.

## 3. Current Database Security Decisions

### Default privileges

The first security-hardening migration has been applied:

`20261215100000_tighten_public_default_privileges.sql`

It removes the default future table DML grants and future sequence SELECT/USAGE grants to `authenticated` for objects created by `postgres` in the `public` schema.

The migration does not modify existing objects or their permissions.

The migration was verified against the live database.

### Supabase-managed schemas

Do not modify default privileges in Supabase-managed schemas as part of ordinary AI-HRMS migrations.

Examples include:

- `auth`
- `storage`
- `realtime`
- `extensions`
- `graphql`
- `graphql_public`

Changes to Supabase-managed schemas require separate investigation and explicit approval.

### supabase_admin defaults

The broad `supabase_admin` default privileges in `public` have not been changed.

The normal CLI migration workflow runs using the `postgres` role. Do not attempt to change `supabase_admin` default privileges through an ordinary migration without first establishing a safe and authorised execution method.

### Existing function permissions

Existing public application functions were inspected.

The inspected functions are owned by `postgres`, use `SECURITY DEFINER`, have an empty `search_path`, and have explicit `authenticated` EXECUTE grants. No PUBLIC, anon, or service_role EXECUTE grants were found in that inspection.

Preserve existing permissions unless a separately reviewed migration requires a change.

## 4. Rules for Creating Database Functions

For every new function:

1. Use `SECURITY DEFINER` only when elevated database privileges are genuinely required.
2. For `SECURITY DEFINER` functions, use an empty search path:
   `SET search_path = ''`
3. Schema-qualify database objects, for example:
   `public.profiles`
4. Explicitly revoke `PUBLIC` execution.
5. Grant EXECUTE only to the database roles that require it.
6. Create the function and configure its permissions in the same migration.
7. Validate caller identity, account status, role, and organisational access inside privileged functions where relevant.
8. Do not rely on frontend checks as a substitute for database security.

Example permission pattern (illustrative only):

```sql
CREATE OR REPLACE FUNCTION public.example_function(
    p_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    -- Function implementation.
    -- Use fully qualified object names.
END;
$function$;

REVOKE EXECUTE
ON FUNCTION public.example_function(uuid)
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.example_function(uuid)
TO authenticated;
```

The actual function implementation, signature, and authorised roles must be reviewed for each new function.

## 5. Row-Level Security (RLS)

- All application tables in `public` must have RLS enabled.
- Policies must follow the approved AI-HRMS role and organisational access model.
- Do not grant broad table permissions merely because RLS is enabled.
- Do not assume that a user who can view a record can also modify it.
- Review SELECT, INSERT, UPDATE, and DELETE permissions separately.
- Test direct database/API access, not only frontend behaviour.

### Employee profile rule

Employees may view their own permitted profile information.

Employees must never edit their own profile fields, including when they also hold an HR role.

Authorised HR personnel are responsible for profile changes.

This restriction must be enforced at the database level as well as in the backend.

## 6. AI-HRMS Organisational Access Model

The organisational hierarchy is:

`clusters → sbus → departments → positions → profiles`

Important decisions:

- Each SBU belongs to one cluster.
- Departments may be shared across SBUs.
- The `sbu_departments` relationship identifies valid SBU/department combinations.
- Employee organisational access is derived through active employee assignments and their positions.
- Employees may have profiles without login accounts.
- A user account may optionally be linked to an employee profile.
- Users may have multiple roles and multiple access scopes.

Database functions and policies must preserve these relationships.

## 7. Applying Migrations

Before applying a migration:

1. Inspect the SQL file.
2. Confirm that the change has been approved.
3. Check the linked Supabase project.
4. Run a dry run:

```powershell
supabase db push --linked --dry-run
```

5. Review the migrations that will be applied.
6. Apply only after approval:

```powershell
supabase db push --linked
```

7. Verify the result in the live database.
8. Confirm migration history:

```powershell
supabase migration list --linked
```

Do not use `--include-all`, reset the remote database, or repair migration history without a separate investigation and approval.

## 8. Security Review Checklist

Before approving a security-sensitive migration, confirm:

- [ ] The migration changes only the intended objects.
- [ ] Existing permissions are not unintentionally broadened.
- [ ] RLS is enabled where required.
- [ ] Policies enforce the intended access rules.
- [ ] Functions validate authorisation internally.
- [ ] SECURITY DEFINER functions use an empty search path.
- [ ] Function execution is explicitly granted only to intended roles.
- [ ] PUBLIC execution is revoked where appropriate.
- [ ] No credentials or secrets are included.
- [ ] The migration has been reviewed and approved.
- [ ] Live database verification has been completed.

## 9. Outstanding Security Reviews

The following matters remain subject to investigation and approval:

- The live Supabase `auto_expose_new_tables` configuration.
- The broad `supabase_admin` default privileges in `public`.
- The profile UPDATE policy and prevention of employee self-editing at database level.
- The procedure for assigning or changing the `super_administrator` role.
- The exact organisational authority of department-scoped users.
- Whether inactive users should be able to read their own account metadata.
- Whether super-administrators may suspend or revoke one another's access.

Do not treat these items as resolved until they have been independently verified and approved.

---

**Important:** This README documents current decisions and working conventions. It does not itself change database permissions or apply migrations.