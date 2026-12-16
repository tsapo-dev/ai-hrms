-- Limit employee document objects to the existing employee-document metadata
-- visibility and the application's active HR/admin role and profile-scope checks.

BEGIN;

CREATE POLICY employee_documents_storage_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'employee-documents'
    AND name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](pdf|jpg|jpeg|png)$'
    AND (
        public.has_role('super_administrator')
        OR (
            (
                public.has_role('hr_manager')
                OR public.has_role('hr_officer')
            )
            AND CASE
                WHEN name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](pdf|jpg|jpeg|png)$'
                THEN public.can_access_profile(split_part(name, '/', 1)::uuid)
                ELSE false
            END
        )
    )
);

CREATE POLICY employee_documents_storage_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'employee-documents'
    AND EXISTS (
        SELECT 1
        FROM public.documents AS d
        WHERE d.storage_bucket = storage.objects.bucket_id
          AND d.storage_path = storage.objects.name
          AND d.profile_id IS NOT NULL
          AND d.candidate_id IS NULL
          AND split_part(storage.objects.name, '/', 1) = d.profile_id::text
    )
);

COMMIT;
