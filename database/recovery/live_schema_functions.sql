-- AI-HRMS live Supabase recovery snapshot.
-- Generated only from PostgreSQL catalog definitions.
-- Archive/reference SQL: do not apply to the already populated live project.
-- Contents: all public functions and procedures with catalog security metadata.



-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.assign_candidate_scope(p_candidate_id uuid, p_sbu_id uuid, p_department_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
    v_scope_id UUID;
    v_is_super_admin BOOLEAN;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No active application user account found';
    END IF;

    v_is_super_admin :=
        public.has_role('super_administrator');

    IF NOT (
        v_is_super_admin
        OR public.has_role('hr_manager')
    ) THEN
        RAISE EXCEPTION 'You are not authorised to assign candidate ownership';
    END IF;

    -- HR managers must have access to the destination department.
    IF NOT v_is_super_admin
       AND NOT public.can_access_department(
           p_sbu_id,
           p_department_id
       ) THEN
        RAISE EXCEPTION 'You do not have access to the destination department';
    END IF;

    -- HR managers must already be authorised to access the candidate.
    IF NOT v_is_super_admin
       AND NOT (
           EXISTS (
               SELECT 1
               FROM public.candidate_access_scopes cas
               WHERE cas.candidate_id = p_candidate_id
                 AND cas.revoked_at IS NULL
                 AND public.can_access_department(
                     cas.sbu_id,
                     cas.department_id
                 )
           )
           OR EXISTS (
               SELECT 1
               FROM public.applications a
               JOIN public.vacancies v
                 ON v.id = a.vacancy_id
               WHERE a.candidate_id = p_candidate_id
                 AND public.can_access_department(
                     v.sbu_id,
                     v.department_id
                 )
           )
       ) THEN
        RAISE EXCEPTION 'You are not authorised to manage this candidate';
    END IF;

    INSERT INTO public.candidate_access_scopes (
        candidate_id,
        sbu_id,
        department_id,
        assigned_by
    )
    VALUES (
        p_candidate_id,
        p_sbu_id,
        p_department_id,
        v_user_id
    )
    ON CONFLICT (
        candidate_id,
        sbu_id,
        department_id
    )
    WHERE revoked_at IS NULL
    DO NOTHING
    RETURNING id INTO v_scope_id;

    -- Return the existing active assignment if it already exists.
    IF v_scope_id IS NULL THEN
        SELECT cas.id
        INTO v_scope_id
        FROM public.candidate_access_scopes cas
        WHERE cas.candidate_id = p_candidate_id
          AND cas.sbu_id = p_sbu_id
          AND cas.department_id = p_department_id
          AND cas.revoked_at IS NULL;
    END IF;

    RETURN v_scope_id;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.assign_user_access_scope(p_user_id uuid, p_scope_type character varying, p_cluster_id uuid DEFAULT NULL::uuid, p_sbu_id uuid DEFAULT NULL::uuid, p_department_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_assigning_user_id UUID;
    v_scope_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.';
    END IF;

    v_assigning_user_id := public.current_app_user_id();

    IF v_assigning_user_id IS NULL
       OR NOT public.has_role('super_administrator') THEN
        RAISE EXCEPTION 'Only a super administrator can assign access scopes.';
    END IF;

    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'Target user ID is required.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.users
        WHERE id = p_user_id
          AND account_status = 'active'
    ) THEN
        RAISE EXCEPTION 'The target user does not exist or is not active.';
    END IF;

    IF p_scope_type NOT IN ('company', 'cluster', 'sbu', 'department') THEN
        RAISE EXCEPTION 'Invalid access scope type.';
    END IF;

    IF p_scope_type = 'company' THEN
        IF p_cluster_id IS NOT NULL
           OR p_sbu_id IS NOT NULL
           OR p_department_id IS NOT NULL THEN
            RAISE EXCEPTION 'Company scope cannot contain organisational IDs.';
        END IF;

    ELSIF p_scope_type = 'cluster' THEN
        IF p_cluster_id IS NULL
           OR p_sbu_id IS NOT NULL
           OR p_department_id IS NOT NULL THEN
            RAISE EXCEPTION 'Cluster scope requires only a cluster ID.';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.clusters
            WHERE id = p_cluster_id AND is_active = true
        ) THEN
            RAISE EXCEPTION 'The selected cluster does not exist or is inactive.';
        END IF;

    ELSIF p_scope_type = 'sbu' THEN
        IF p_sbu_id IS NULL
           OR p_cluster_id IS NOT NULL
           OR p_department_id IS NOT NULL THEN
            RAISE EXCEPTION 'SBU scope requires only an SBU ID.';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.sbus
            WHERE id = p_sbu_id AND is_active = true
        ) THEN
            RAISE EXCEPTION 'The selected SBU does not exist or is inactive.';
        END IF;

    ELSIF p_scope_type = 'department' THEN
        IF p_sbu_id IS NULL
           OR p_department_id IS NULL
           OR p_cluster_id IS NOT NULL THEN
            RAISE EXCEPTION 'Department scope requires an SBU ID and department ID.';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM public.sbu_departments sd
            JOIN public.sbus s ON s.id = sd.sbu_id
            JOIN public.departments d ON d.id = sd.department_id
            WHERE sd.sbu_id = p_sbu_id
              AND sd.department_id = p_department_id
              AND sd.is_active = true
              AND s.is_active = true
              AND d.is_active = true
        ) THEN
            RAISE EXCEPTION 'The selected SBU-department combination does not exist or is inactive.';
        END IF;
    END IF;

    INSERT INTO public.user_access_scopes (
        user_id,
        scope_type,
        cluster_id,
        sbu_id,
        department_id,
        assigned_by
    )
    VALUES (
        p_user_id,
        p_scope_type,
        p_cluster_id,
        p_sbu_id,
        p_department_id,
        v_assigning_user_id
    )
    RETURNING id INTO v_scope_id;

    RETURN v_scope_id;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.assign_user_role(p_user_id uuid, p_role_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_assigning_user_id UUID;
    v_assignment_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.';
    END IF;

    v_assigning_user_id := public.current_app_user_id();

    IF v_assigning_user_id IS NULL
       OR NOT public.has_role('super_administrator') THEN
        RAISE EXCEPTION 'Only a super administrator can assign roles.';
    END IF;

    IF p_user_id IS NULL OR p_role_id IS NULL THEN
        RAISE EXCEPTION 'User ID and role ID are required.';
    END IF;

    IF p_user_id = v_assigning_user_id THEN
        RAISE EXCEPTION 'You cannot assign roles to yourself.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.users
        WHERE id = p_user_id
          AND account_status = 'active'
    ) THEN
        RAISE EXCEPTION 'The target user does not exist or is not active.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.roles
        WHERE id = p_role_id
          AND is_active = true
    ) THEN
        RAISE EXCEPTION 'The requested role does not exist or is inactive.';
    END IF;

    INSERT INTO public.user_roles (
        user_id,
        role_id,
        assigned_by
    )
    VALUES (
        p_user_id,
        p_role_id,
        v_assigning_user_id
    )
    RETURNING id INTO v_assignment_id;

    RETURN v_assignment_id;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.can_access_department(requested_sbu_id uuid, requested_department_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_access_scopes uas
        JOIN public.sbus s
          ON s.id = requested_sbu_id
        WHERE uas.user_id = public.current_app_user_id()
          AND uas.revoked_at IS NULL
          AND (
              uas.scope_type = 'company'
              OR (
                  uas.scope_type = 'cluster'
                  AND uas.cluster_id = s.cluster_id
              )
              OR (
                  uas.scope_type = 'sbu'
                  AND uas.sbu_id = requested_sbu_id
              )
              OR (
                  uas.scope_type = 'department'
                  AND uas.sbu_id = requested_sbu_id
                  AND uas.department_id = requested_department_id
              )
          )
    );
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.can_access_profile(requested_profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT
        EXISTS (
            SELECT 1
            FROM public.users u
            WHERE u.id = public.current_app_user_id()
              AND u.profile_id = requested_profile_id
        )
        OR
        EXISTS (
            SELECT 1
            FROM public.employee_assignments ea
            JOIN public.positions p
              ON p.id = ea.position_id
            WHERE ea.profile_id = requested_profile_id
              AND ea.assignment_status = 'active'
              AND ea.end_date IS NULL
              AND public.can_access_department(
                  p.sbu_id,
                  p.department_id
              )
        );
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.can_access_sbu(requested_sbu_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_access_scopes uas
        JOIN public.sbus s
          ON s.id = requested_sbu_id
        WHERE uas.user_id = public.current_app_user_id()
          AND uas.revoked_at IS NULL
          AND (
              uas.scope_type = 'company'
              OR (
                  uas.scope_type = 'cluster'
                  AND uas.cluster_id = s.cluster_id
              )
              OR (
                  uas.scope_type = 'sbu'
                  AND uas.sbu_id = requested_sbu_id
              )
              OR (
                  uas.scope_type = 'department'
                  AND uas.sbu_id = requested_sbu_id
              )
          )
    );
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.create_candidate(p_sbu_id uuid, p_department_id uuid, p_first_name character varying, p_last_name character varying, p_middle_name character varying DEFAULT NULL::character varying, p_email character varying DEFAULT NULL::character varying, p_phone character varying DEFAULT NULL::character varying, p_alternative_phone character varying DEFAULT NULL::character varying, p_date_of_birth date DEFAULT NULL::date, p_gender character varying DEFAULT NULL::character varying, p_national_id character varying DEFAULT NULL::character varying, p_passport_number character varying DEFAULT NULL::character varying, p_residential_address text DEFAULT NULL::text, p_city character varying DEFAULT NULL::character varying, p_country_code character varying DEFAULT NULL::character varying, p_current_employer character varying DEFAULT NULL::character varying, p_current_job_title character varying DEFAULT NULL::character varying, p_highest_qualification character varying DEFAULT NULL::character varying, p_years_of_experience numeric DEFAULT NULL::numeric, p_source character varying DEFAULT NULL::character varying, p_notes text DEFAULT NULL::text, p_additional_information jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
    v_candidate_id UUID;
    v_candidate_number VARCHAR;
    v_year INTEGER;
    v_next_number INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No active application user account found';
    END IF;

    IF NOT (
        public.has_role('super_administrator')
        OR public.has_role('hr_manager')
        OR public.has_role('hr_officer')
        OR public.has_role('recruitment_officer')
    ) THEN
        RAISE EXCEPTION 'You are not authorised to register candidates';
    END IF;

    -- Super administrators may use any valid SBU/department combination.
    IF NOT public.has_role('super_administrator')
       AND NOT public.can_access_department(
           p_sbu_id,
           p_department_id
       ) THEN
        RAISE EXCEPTION 'You do not have access to this SBU and department';
    END IF;

    IF p_first_name IS NULL OR pg_catalog.btrim(p_first_name) = '' THEN
        RAISE EXCEPTION 'First name is required';
    END IF;

    IF p_last_name IS NULL OR pg_catalog.btrim(p_last_name) = '' THEN
        RAISE EXCEPTION 'Last name is required';
    END IF;

    IF p_gender IS NOT NULL
       AND p_gender NOT IN (
           'male',
           'female',
           'other',
           'prefer_not_to_say'
       ) THEN
        RAISE EXCEPTION 'Invalid gender value';
    END IF;

    IF p_years_of_experience IS NOT NULL
       AND p_years_of_experience < 0 THEN
        RAISE EXCEPTION 'Years of experience cannot be negative';
    END IF;

    IF p_additional_information IS NULL
       OR pg_catalog.jsonb_typeof(p_additional_information) <> 'object' THEN
        RAISE EXCEPTION 'Additional information must be a JSON object';
    END IF;

    v_year := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;

    INSERT INTO public.candidate_number_counters AS counter (
        year,
        last_number
    )
    VALUES (
        v_year,
        1
    )
    ON CONFLICT (year)
    DO UPDATE SET
        last_number = counter.last_number + 1
    RETURNING last_number INTO v_next_number;

    IF v_next_number > 99999 THEN
        RAISE EXCEPTION 'Candidate number limit reached for year %', v_year;
    END IF;

    v_candidate_number :=
        'CAN-' || v_year::TEXT || '-' ||
        pg_catalog.lpad(v_next_number::TEXT, 5, '0');

    INSERT INTO public.candidates (
        candidate_number,
        first_name,
        middle_name,
        last_name,
        email,
        phone,
        alternative_phone,
        date_of_birth,
        gender,
        national_id,
        passport_number,
        residential_address,
        city,
        country_code,
        current_employer,
        current_job_title,
        highest_qualification,
        years_of_experience,
        source,
        notes,
        additional_information
    )
    VALUES (
        v_candidate_number,
        pg_catalog.btrim(p_first_name),
        p_middle_name,
        pg_catalog.btrim(p_last_name),
        p_email,
        p_phone,
        p_alternative_phone,
        p_date_of_birth,
        p_gender,
        p_national_id,
        p_passport_number,
        p_residential_address,
        p_city,
        p_country_code,
        p_current_employer,
        p_current_job_title,
        p_highest_qualification,
        p_years_of_experience,
        p_source,
        p_notes,
        p_additional_information
    )
    RETURNING id INTO v_candidate_id;

    INSERT INTO public.candidate_access_scopes (
        candidate_id,
        sbu_id,
        department_id,
        assigned_by
    )
    VALUES (
        v_candidate_id,
        p_sbu_id,
        p_department_id,
        v_user_id
    );

    RETURN v_candidate_id;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.current_app_user_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT u.id
    FROM public.users u
    WHERE u.auth_user_id = (SELECT auth.uid())
      AND u.account_status = 'active'
    LIMIT 1;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.has_role(requested_role_code text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r
          ON r.id = ur.role_id
        JOIN public.users u
          ON u.id = ur.user_id
        WHERE u.auth_user_id = (SELECT auth.uid())
          AND u.account_status = 'active'
          AND ur.revoked_at IS NULL
          AND r.role_code = requested_role_code
          AND r.is_active = TRUE
    );
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.link_employee_login(p_auth_user_id uuid, p_profile_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.';
    END IF;

    IF public.current_app_user_id() IS NULL
       OR NOT public.has_role('super_administrator') THEN
        RAISE EXCEPTION 'Only a super administrator can link employee login accounts.';
    END IF;

    IF p_auth_user_id IS NULL OR p_profile_id IS NULL THEN
        RAISE EXCEPTION 'Both Auth user ID and employee profile ID are required.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM auth.users
        WHERE id = p_auth_user_id
    ) THEN
        RAISE EXCEPTION 'The specified Supabase Auth account does not exist.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_profile_id
    ) THEN
        RAISE EXCEPTION 'The specified employee profile does not exist.';
    END IF;

    INSERT INTO public.users (
        auth_user_id,
        profile_id,
        account_status
    )
    VALUES (
        p_auth_user_id,
        p_profile_id,
        'active'
    )
    RETURNING id INTO v_user_id;

    RETURN v_user_id;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
    v_updated_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No active application user account found';
    END IF;

    UPDATE public.notifications n
    SET
        is_read = TRUE,
        read_at = COALESCE(n.read_at, pg_catalog.now()),
        updated_at = pg_catalog.now()
    WHERE n.id = p_notification_id
      AND n.user_id = v_user_id;

    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

    IF v_updated_count = 0 THEN
        RAISE EXCEPTION 'Notification not found or access denied';
    END IF;

    RETURN TRUE;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.register_employee(p_employee_number character varying, p_first_name character varying, p_surname character varying, p_hire_date date, p_position_id uuid, p_other_names character varying DEFAULT NULL::character varying, p_date_of_birth date DEFAULT NULL::date, p_gender character varying DEFAULT NULL::character varying, p_national_id character varying DEFAULT NULL::character varying, p_passport_number character varying DEFAULT NULL::character varying, p_email character varying DEFAULT NULL::character varying, p_phone character varying DEFAULT NULL::character varying, p_residential_address text DEFAULT NULL::text, p_emergency_contact_name character varying DEFAULT NULL::character varying, p_emergency_contact_phone character varying DEFAULT NULL::character varying, p_emergency_contact_relationship character varying DEFAULT NULL::character varying, p_profile_photo_path text DEFAULT NULL::text, p_reporting_manager_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
    v_profile_id UUID;
    v_sbu_id UUID;
    v_department_id UUID;
BEGIN
    -- 1. Verify authenticated application user.
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No active application user account was found.';
    END IF;

    -- 2. Verify registration permissions.
    IF NOT (
        public.has_role('super_administrator')
        OR public.has_role('hr_manager')
        OR public.has_role('hr_officer')
    ) THEN
        RAISE EXCEPTION 'You are not authorised to register employees.';
    END IF;

    -- 3. Validate mandatory employee details.
    IF NULLIF(pg_catalog.btrim(p_employee_number), '') IS NULL THEN
        RAISE EXCEPTION 'Employee number is required.';
    END IF;

    IF NULLIF(pg_catalog.btrim(p_first_name), '') IS NULL THEN
        RAISE EXCEPTION 'First name is required.';
    END IF;

    IF NULLIF(pg_catalog.btrim(p_surname), '') IS NULL THEN
        RAISE EXCEPTION 'Surname is required.';
    END IF;

    IF p_hire_date IS NULL THEN
        RAISE EXCEPTION 'Hire date is required.';
    END IF;

    IF p_position_id IS NULL THEN
        RAISE EXCEPTION 'An initial employment position is required.';
    END IF;

    IF NULLIF(pg_catalog.btrim(p_national_id), '') IS NULL
       AND NULLIF(pg_catalog.btrim(p_passport_number), '') IS NULL
    THEN
        RAISE EXCEPTION 'A national ID or passport number is required.';
    END IF;

    -- 4. Validate selected position.
    SELECT p.sbu_id, p.department_id
    INTO v_sbu_id, v_department_id
    FROM public.positions p
    WHERE p.id = p_position_id
      AND p.is_active = true;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The selected position does not exist or is inactive.';
    END IF;

    -- 5. Enforce organisational access for HR managers and officers.
    IF NOT public.has_role('super_administrator')
       AND NOT public.can_access_department(v_sbu_id, v_department_id)
    THEN
        RAISE EXCEPTION 'You do not have access to register employees in this SBU and department.';
    END IF;

    -- 6. Create employee profile.
    INSERT INTO public.profiles (
        employee_number,
        first_name,
        surname,
        other_names,
        date_of_birth,
        gender,
        national_id,
        passport_number,
        email,
        phone,
        residential_address,
        emergency_contact_name,
        emergency_contact_phone,
        emergency_contact_relationship,
        hire_date,
        profile_photo_path
    )
    VALUES (
        pg_catalog.btrim(p_employee_number),
        pg_catalog.btrim(p_first_name),
        pg_catalog.btrim(p_surname),
        NULLIF(pg_catalog.btrim(p_other_names), ''),
        p_date_of_birth,
        NULLIF(pg_catalog.btrim(p_gender), ''),
        NULLIF(pg_catalog.btrim(p_national_id), ''),
        NULLIF(pg_catalog.btrim(p_passport_number), ''),
        NULLIF(pg_catalog.btrim(p_email), ''),
        NULLIF(pg_catalog.btrim(p_phone), ''),
        NULLIF(pg_catalog.btrim(p_residential_address), ''),
        NULLIF(pg_catalog.btrim(p_emergency_contact_name), ''),
        NULLIF(pg_catalog.btrim(p_emergency_contact_phone), ''),
        NULLIF(pg_catalog.btrim(p_emergency_contact_relationship), ''),
        p_hire_date,
        NULLIF(pg_catalog.btrim(p_profile_photo_path), '')
    )
    RETURNING id INTO v_profile_id;

    -- 7. Create initial active employment assignment.
    INSERT INTO public.employee_assignments (
        profile_id,
        position_id,
        start_date,
        assignment_status,
        reporting_manager_id,
        notes
    )
    VALUES (
        v_profile_id,
        p_position_id,
        p_hire_date,
        'active',
        p_reporting_manager_id,
        p_notes
    );

    RETURN v_profile_id;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.revoke_candidate_scope(p_scope_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
    v_is_super_admin BOOLEAN;
    v_revoked_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No active application user account found';
    END IF;

    v_is_super_admin :=
        public.has_role('super_administrator');

    IF NOT (
        v_is_super_admin
        OR public.has_role('hr_manager')
    ) THEN
        RAISE EXCEPTION 'You are not authorised to revoke candidate ownership';
    END IF;

    UPDATE public.candidate_access_scopes cas
    SET revoked_at = pg_catalog.now()
    WHERE cas.id = p_scope_id
      AND cas.revoked_at IS NULL
      AND (
          v_is_super_admin
          OR public.can_access_department(
              cas.sbu_id,
              cas.department_id
          )
      );

    GET DIAGNOSTICS v_revoked_count = ROW_COUNT;

    IF v_revoked_count = 0 THEN
        RAISE EXCEPTION 'Active candidate assignment not found or access denied';
    END IF;

    RETURN TRUE;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.revoke_user_access_scope(p_scope_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL
       OR NOT public.has_role('super_administrator') THEN
        RAISE EXCEPTION 'Only a super administrator can revoke access scopes.';
    END IF;

    IF p_scope_id IS NULL THEN
        RAISE EXCEPTION 'Access scope ID is required.';
    END IF;

    UPDATE public.user_access_scopes
    SET revoked_at = pg_catalog.now()
    WHERE id = p_scope_id
      AND revoked_at IS NULL;

    RETURN FOUND;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.revoke_user_role(p_assignment_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL
       OR NOT public.has_role('super_administrator') THEN
        RAISE EXCEPTION 'Only a super administrator can revoke roles.';
    END IF;

    IF p_assignment_id IS NULL THEN
        RAISE EXCEPTION 'Role assignment ID is required.';
    END IF;

    UPDATE public.user_roles
    SET revoked_at = pg_catalog.now()
    WHERE id = p_assignment_id
      AND revoked_at IS NULL;

    RETURN FOUND;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=pg_catalog']; ACL: ['postgres=X/postgres']
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: false; settings: ['search_path=""']; ACL: ['postgres=X/postgres']
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    NEW.updated_at = pg_catalog.now();
    RETURN NEW;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.set_user_account_status(p_user_id uuid, p_account_status character varying)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_admin_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.';
    END IF;

    v_admin_id := public.current_app_user_id();

    IF v_admin_id IS NULL
       OR NOT public.has_role('super_administrator') THEN
        RAISE EXCEPTION 'Only a super administrator can change account status.';
    END IF;

    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'User ID is required.';
    END IF;

    IF p_account_status NOT IN ('active', 'suspended', 'disabled') THEN
        RAISE EXCEPTION 'Invalid account status.';
    END IF;

    UPDATE public.users
    SET account_status = p_account_status,
        updated_at = pg_catalog.now()
    WHERE id = p_user_id
      AND id <> v_admin_id;

    RETURN FOUND;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.submit_interview_feedback(p_participant_id uuid, p_evaluation_score numeric DEFAULT NULL::numeric, p_feedback text DEFAULT NULL::text, p_recommendation character varying DEFAULT NULL::character varying)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
    v_updated_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'No active application user account found';
    END IF;

    IF p_evaluation_score IS NOT NULL
       AND (p_evaluation_score < 0 OR p_evaluation_score > 100) THEN
        RAISE EXCEPTION 'Evaluation score must be between 0 and 100';
    END IF;

    IF p_recommendation IS NOT NULL
       AND p_recommendation NOT IN (
           'strongly_recommend',
           'recommend',
           'neutral',
           'not_recommend',
           'strongly_not_recommend'
       ) THEN
        RAISE EXCEPTION 'Invalid interview recommendation';
    END IF;

    IF p_evaluation_score IS NULL
       AND NULLIF(pg_catalog.btrim(p_feedback), '') IS NULL
       AND p_recommendation IS NULL THEN
        RAISE EXCEPTION 'At least one evaluation field must be provided';
    END IF;

    UPDATE public.interview_participants ip
    SET
        evaluation_score = p_evaluation_score,
        feedback = p_feedback,
        recommendation = p_recommendation,
        evaluation_submitted_at = pg_catalog.now(),
        updated_at = pg_catalog.now()
    WHERE ip.id = p_participant_id
      AND ip.user_id = v_user_id
      AND ip.participation_status = 'attended'
      AND ip.participant_role IN (
          'interviewer',
          'panel_chair',
          'technical_assessor'
      );

    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

    IF v_updated_count = 0 THEN
        RAISE EXCEPTION
            'No eligible attended interview assignment found for this user';
    END IF;

    RETURN TRUE;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: true; settings: ['search_path=""']; ACL: ['postgres=X/postgres', 'authenticated=X/postgres']
CREATE OR REPLACE FUNCTION public.transfer_employee(p_profile_id uuid, p_new_position_id uuid, p_transfer_date date, p_transfer_reason text, p_reporting_manager_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    v_user_id UUID;
    v_old_assignment RECORD;
    v_new_position RECORD;
    v_new_assignment_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    v_user_id := public.current_app_user_id();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Active application account required';
    END IF;

    IF NOT (
        public.has_role('super_administrator')
        OR public.has_role('hr_manager')
        OR public.has_role('hr_officer')
    ) THEN
        RAISE EXCEPTION 'Insufficient permissions to transfer employees';
    END IF;

    IF p_profile_id IS NULL
       OR p_new_position_id IS NULL
       OR p_transfer_date IS NULL
       OR NULLIF(pg_catalog.btrim(p_transfer_reason), '') IS NULL THEN
        RAISE EXCEPTION 'Employee, destination position, transfer date and reason are required';
    END IF;

    IF p_transfer_date > CURRENT_DATE THEN
        RAISE EXCEPTION 'Future-dated transfers are not currently allowed';
    END IF;

    PERFORM 1
    FROM public.profiles
    WHERE id = p_profile_id
      AND is_active = TRUE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active employee profile not found';
    END IF;

    SELECT
        ea.id,
        ea.position_id,
        ea.start_date,
        ea.reporting_manager_id,
        p.sbu_id,
        p.department_id
    INTO v_old_assignment
    FROM public.employee_assignments ea
    JOIN public.positions p ON p.id = ea.position_id
    WHERE ea.profile_id = p_profile_id
      AND ea.assignment_status = 'active'
    FOR UPDATE OF ea;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Employee has no active assignment';
    END IF;

    SELECT
        pos.id,
        pos.sbu_id,
        pos.department_id,
        pos.is_active
    INTO v_new_position
    FROM public.positions pos
    WHERE pos.id = p_new_position_id
    FOR SHARE;

    IF NOT FOUND OR v_new_position.is_active IS NOT TRUE THEN
        RAISE EXCEPTION 'Destination position does not exist or is inactive';
    END IF;

    IF p_transfer_date <= v_old_assignment.start_date THEN
        RAISE EXCEPTION 'Transfer date must be after the current assignment start date';
    END IF;

    IF v_old_assignment.position_id = p_new_position_id THEN
        RAISE EXCEPTION 'Employee is already assigned to this position';
    END IF;

    IF NOT public.has_role('super_administrator') THEN
        IF NOT public.can_access_department(
            v_old_assignment.sbu_id,
            v_old_assignment.department_id
        ) THEN
            RAISE EXCEPTION 'No access to the employee current department';
        END IF;

        IF NOT public.can_access_department(
            v_new_position.sbu_id,
            v_new_position.department_id
        ) THEN
            RAISE EXCEPTION 'No access to the destination department';
        END IF;
    END IF;

    IF p_reporting_manager_id IS NOT NULL THEN
        IF p_reporting_manager_id = p_profile_id THEN
            RAISE EXCEPTION 'Employee cannot report to themselves';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM public.employee_assignments ma
            WHERE ma.profile_id = p_reporting_manager_id
              AND ma.assignment_status = 'active'
        ) THEN
            RAISE EXCEPTION 'Reporting manager must have an active assignment';
        END IF;
    END IF;

    -- Complete the previous assignment the day before the transfer.
    UPDATE public.employee_assignments
    SET
        assignment_status = 'completed',
        end_date = p_transfer_date - 1,
        updated_at = pg_catalog.now()
    WHERE id = v_old_assignment.id;

    -- Start the new assignment on the transfer date.
    INSERT INTO public.employee_assignments (
        profile_id,
        position_id,
        start_date,
        end_date,
        assignment_status,
        reporting_manager_id,
        transfer_reason,
        notes
    )
    VALUES (
        p_profile_id,
        p_new_position_id,
        p_transfer_date,
        NULL,
        'active',
        p_reporting_manager_id,
        p_transfer_reason,
        p_notes
    )
    RETURNING id INTO v_new_assignment_id;

    RETURN v_new_assignment_id;
END;
$function$
;

-- Owner: postgres; SECURITY DEFINER: false; settings: ['search_path=""']; ACL: ['postgres=X/postgres']
CREATE OR REPLACE FUNCTION public.validate_vacancy_position()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    IF NEW.position_id IS NOT NULL
       AND NOT EXISTS (
           SELECT 1
           FROM public.positions p
           WHERE p.id = NEW.position_id
             AND p.sbu_id = NEW.sbu_id
             AND p.department_id = NEW.department_id
       )
    THEN
        RAISE EXCEPTION
            'The selected position must belong to the vacancy SBU and department.';
    END IF;

    RETURN NEW;
END;
$function$
;
