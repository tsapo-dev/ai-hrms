
-- AI-HRMS
-- Restrict default privileges for future objects created by postgres
-- in the public schema.
--
-- This migration does not modify existing objects or their grants.

DO $$
BEGIN
    IF current_user <> 'postgres' THEN
        RAISE EXCEPTION
            'Migration aborted: expected current_user postgres, got %',
            current_user;
    END IF;
END
$$;

-- Remove broad default DML permissions from authenticated
-- for future tables created by postgres in public.
ALTER DEFAULT PRIVILEGES
    FOR ROLE postgres
    IN SCHEMA public
    REVOKE DELETE, INSERT, SELECT, UPDATE
    ON TABLES
    FROM authenticated;

-- Remove default access to future sequences created by postgres
-- in public.
ALTER DEFAULT PRIVILEGES
    FOR ROLE postgres
    IN SCHEMA public
    REVOKE SELECT, USAGE
    ON SEQUENCES
    FROM authenticated;
