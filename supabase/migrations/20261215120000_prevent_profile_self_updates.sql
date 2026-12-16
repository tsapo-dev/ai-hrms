-- AI-HRMS
-- Prevent all users from editing their own employee profile.
-- Preserve authorised HR and super-administrator access to other profiles.

BEGIN;

DROP POLICY profiles_update_policy
ON public.profiles;

CREATE POLICY profiles_update_policy
ON public.profiles
FOR UPDATE
TO authenticated
USING (
    NOT EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.id = public.current_app_user_id()
          AND u.profile_id = profiles.id
    )
    AND (
        public.has_role('super_administrator')
        OR (
            (
                public.has_role('hr_manager')
                OR public.has_role('hr_officer')
            )
            AND public.can_access_profile(profiles.id)
        )
    )
)
WITH CHECK (
    NOT EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.id = public.current_app_user_id()
          AND u.profile_id = profiles.id
    )
    AND (
        public.has_role('super_administrator')
        OR (
            (
                public.has_role('hr_manager')
                OR public.has_role('hr_officer')
            )
            AND public.can_access_profile(profiles.id)
        )
    )
);

COMMIT;
