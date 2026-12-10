-- Read-only catalog export for the linked Supabase project.
-- Run with: supabase db query --linked --output-format json --file database/verification/live_catalog_export.sql
SELECT jsonb_build_object(
    'relations', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'name', c.relname,
            'kind', c.relkind,
            'owner', pg_get_userbyid(c.relowner),
            'rls_enabled', c.relrowsecurity,
            'rls_forced', c.relforcerowsecurity
        ) ORDER BY c.relname), '[]'::jsonb)
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'S')
    ),
    'columns', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'table', c.relname,
            'name', a.attname,
            'position', a.attnum,
            'type', format_type(a.atttypid, a.atttypmod),
            'not_null', a.attnotnull,
            'default', pg_get_expr(d.adbin, d.adrelid),
            'identity', a.attidentity,
            'generated', a.attgenerated,
            'comment', col_description(c.oid, a.attnum)
        ) ORDER BY c.relname, a.attnum), '[]'::jsonb)
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid
        LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
          AND a.attnum > 0 AND NOT a.attisdropped
    ),
    'constraints', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'table', c.relname,
            'name', con.conname,
            'type', con.contype,
            'definition', pg_get_constraintdef(con.oid, true)
        ) ORDER BY c.relname, con.conname), '[]'::jsonb)
        FROM pg_constraint con
        JOIN pg_class c ON c.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
    ),
    'indexes', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'table', tc.relname,
            'name', ic.relname,
            'definition', pg_get_indexdef(i.indexrelid),
            'constraint', con.conname,
            'constraint_type', con.contype
        ) ORDER BY tc.relname, ic.relname), '[]'::jsonb)
        FROM pg_index i
        JOIN pg_class ic ON ic.oid = i.indexrelid
        JOIN pg_class tc ON tc.oid = i.indrelid
        JOIN pg_namespace n ON n.oid = tc.relnamespace
        LEFT JOIN pg_constraint con ON con.conindid = i.indexrelid AND con.contype IN ('p', 'u')
        WHERE n.nspname = 'public'
    ),
    'policies', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'table', tablename,
            'name', policyname,
            'permissive', permissive,
            'command', cmd,
            'roles', roles,
            'using', qual,
            'check', with_check
        ) ORDER BY tablename, policyname), '[]'::jsonb)
        FROM pg_policies WHERE schemaname = 'public'
    ),
    'functions', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'name', p.proname,
            'identity_arguments', pg_get_function_identity_arguments(p.oid),
            'identity_types', (
                SELECT string_agg(format_type(arg.type_oid, NULL), ', ' ORDER BY arg.ordinality)
                FROM unnest(p.proargtypes) WITH ORDINALITY AS arg(type_oid, ordinality)
            ),
            'kind', p.prokind,
            'definition', pg_get_functiondef(p.oid),
            'owner', pg_get_userbyid(p.proowner),
            'security_definer', p.prosecdef,
            'settings', p.proconfig,
            'acl', p.proacl
        ) ORDER BY p.proname, pg_get_function_identity_arguments(p.oid)), '[]'::jsonb)
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p')
    ),
    'triggers', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'table', c.relname,
            'name', tr.tgname,
            'definition', pg_get_triggerdef(tr.oid, true)
        ) ORDER BY c.relname, tr.tgname), '[]'::jsonb)
        FROM pg_trigger tr
        JOIN pg_class c ON c.oid = tr.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND NOT tr.tgisinternal
    ),
    'table_grants', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'object', table_name,
            'grantee', grantee,
            'grantor', grantor,
            'privilege', privilege_type,
            'grantable', is_grantable
        ) ORDER BY table_name, grantee, privilege_type), '[]'::jsonb)
        FROM information_schema.table_privileges
        WHERE table_schema = 'public'
    ),
    'column_grants', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'table', table_name,
            'column', column_name,
            'grantee', grantee,
            'grantor', grantor,
            'privilege', privilege_type,
            'grantable', is_grantable
        ) ORDER BY table_name, column_name, grantee, privilege_type), '[]'::jsonb)
        FROM information_schema.column_privileges
        WHERE table_schema = 'public'
    ),
    'sequence_grants', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'object', c.relname,
            'grantee', CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END,
            'grantor', pg_get_userbyid(x.grantor),
            'privilege', x.privilege_type,
            'grantable', x.is_grantable
        ) ORDER BY c.relname, x.grantee, x.privilege_type), '[]'::jsonb)
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('S', c.relowner))) x
        WHERE n.nspname = 'public' AND c.relkind = 'S'
    ),
    'function_grants', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'routine', routine_name,
            'specific_name', specific_name,
            'grantee', grantee,
            'grantor', grantor,
            'privilege', privilege_type,
            'grantable', is_grantable
        ) ORDER BY routine_name, specific_name, grantee), '[]'::jsonb)
        FROM information_schema.routine_privileges
        WHERE specific_schema = 'public'
    ),
    'schema_grants', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'schema', n.nspname,
            'owner', pg_get_userbyid(n.nspowner),
            'grantee', CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END,
            'grantor', pg_get_userbyid(x.grantor),
            'privilege', x.privilege_type,
            'grantable', x.is_grantable
        ) ORDER BY n.nspname, x.grantee, x.privilege_type), '[]'::jsonb)
        FROM pg_namespace n
        CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) x
        WHERE n.nspname = 'public'
    ),
    'default_privileges', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'schema', n.nspname,
            'owner', pg_get_userbyid(d.defaclrole),
            'object_type', d.defaclobjtype,
            'acl', d.defaclacl,
            'grants', (
                SELECT coalesce(jsonb_agg(jsonb_build_object(
                    'grantee', CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(x.grantee) END,
                    'grantor', pg_get_userbyid(x.grantor),
                    'privilege', x.privilege_type,
                    'grantable', x.is_grantable
                ) ORDER BY x.grantee, x.privilege_type), '[]'::jsonb)
                FROM aclexplode(d.defaclacl) x
            )
        ) ORDER BY n.nspname, d.defaclrole, d.defaclobjtype), '[]'::jsonb)
        FROM pg_default_acl d
        LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
        WHERE d.defaclnamespace = 0 OR n.nspname = 'public'
    )
) AS catalog;
