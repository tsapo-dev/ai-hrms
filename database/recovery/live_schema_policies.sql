-- AI-HRMS live Supabase recovery snapshot.
-- Generated only from PostgreSQL catalog definitions.
-- Archive/reference SQL: do not apply to the already populated live project.
-- Contents: RLS enablement and all public policies.



ALTER TABLE public."applications" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."attendance" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."automation_logs" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."automation_rules" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."candidate_access_scopes" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."candidate_number_counters" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."candidates" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."clusters" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."contract_compensation" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."contracts" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."departments" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."documents" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."email_integrations" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."employee_assignments" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."interview_participants" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."interviews" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."leave_requests" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."notifications" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."positions" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."profiles" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."roles" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."sbu_departments" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."sbus" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."user_access_scopes" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."user_roles" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."users" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."vacancies" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "applications_insert_policy" ON public."applications" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM vacancies v
  WHERE ((v.id = applications.vacancy_id) AND can_access_department(v.sbu_id, v.department_id)))))));

CREATE POLICY "applications_select_policy" ON public."applications" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM vacancies v
  WHERE ((v.id = applications.vacancy_id) AND can_access_department(v.sbu_id, v.department_id)))))));

CREATE POLICY "applications_update_policy" ON public."applications" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM vacancies v
  WHERE ((v.id = applications.vacancy_id) AND can_access_department(v.sbu_id, v.department_id))))))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM vacancies v
  WHERE ((v.id = applications.vacancy_id) AND can_access_department(v.sbu_id, v.department_id)))))));

CREATE POLICY "attendance_insert_policy" ON public."attendance" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id))));

CREATE POLICY "attendance_select_policy" ON public."attendance" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR can_access_profile(profile_id)));

CREATE POLICY "attendance_update_policy" ON public."attendance" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id)))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id))));

CREATE POLICY "automation_logs_select_policy" ON public."automation_logs" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR has_role('hr_manager'::text)));

CREATE POLICY "automation_rules_manage_policy" ON public."automation_rules" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "automation_rules_select_policy" ON public."automation_rules" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR has_role('hr_manager'::text)));

CREATE POLICY "candidate_access_scopes_select_policy" ON public."candidate_access_scopes" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text) OR has_role('recruitment_officer'::text)) AND can_access_department(sbu_id, department_id))));

CREATE POLICY "candidates_insert_policy" ON public."candidates" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "candidates_select_policy" ON public."candidates" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text) OR has_role('recruitment_officer'::text)) AND ((EXISTS ( SELECT 1
   FROM candidate_access_scopes cas
  WHERE ((cas.candidate_id = candidates.id) AND (cas.revoked_at IS NULL) AND can_access_department(cas.sbu_id, cas.department_id)))) OR (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.candidate_id = candidates.id) AND can_access_department(v.sbu_id, v.department_id))))))));

CREATE POLICY "candidates_update_policy" ON public."candidates" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text) OR has_role('recruitment_officer'::text)) AND ((EXISTS ( SELECT 1
   FROM candidate_access_scopes cas
  WHERE ((cas.candidate_id = candidates.id) AND (cas.revoked_at IS NULL) AND can_access_department(cas.sbu_id, cas.department_id)))) OR (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.candidate_id = candidates.id) AND can_access_department(v.sbu_id, v.department_id)))))))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text) OR has_role('recruitment_officer'::text)) AND ((EXISTS ( SELECT 1
   FROM candidate_access_scopes cas
  WHERE ((cas.candidate_id = candidates.id) AND (cas.revoked_at IS NULL) AND can_access_department(cas.sbu_id, cas.department_id)))) OR (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.candidate_id = candidates.id) AND can_access_department(v.sbu_id, v.department_id))))))));

CREATE POLICY "clusters_manage_policy" ON public."clusters" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "clusters_select_policy" ON public."clusters" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR (EXISTS ( SELECT 1
   FROM user_access_scopes uas
  WHERE ((uas.user_id = current_app_user_id()) AND (uas.revoked_at IS NULL) AND (((uas.scope_type)::text = 'company'::text) OR (((uas.scope_type)::text = 'cluster'::text) AND (uas.cluster_id = clusters.id)) OR (((uas.scope_type)::text = 'sbu'::text) AND (EXISTS ( SELECT 1
           FROM sbus s
          WHERE ((s.id = uas.sbu_id) AND (s.cluster_id = clusters.id))))) OR (((uas.scope_type)::text = 'department'::text) AND (EXISTS ( SELECT 1
           FROM sbus s
          WHERE ((s.id = uas.sbu_id) AND (s.cluster_id = clusters.id)))))))))));

CREATE POLICY "contract_compensation_insert_policy" ON public."contract_compensation" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND (EXISTS ( SELECT 1
   FROM contracts c
  WHERE ((c.id = contract_compensation.contract_id) AND can_access_profile(c.profile_id)))))));

CREATE POLICY "contract_compensation_select_policy" ON public."contract_compensation" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND (EXISTS ( SELECT 1
   FROM contracts c
  WHERE ((c.id = contract_compensation.contract_id) AND can_access_profile(c.profile_id))))) OR (EXISTS ( SELECT 1
   FROM (contracts c
     JOIN users u ON ((u.profile_id = c.profile_id)))
  WHERE ((c.id = contract_compensation.contract_id) AND (u.id = current_app_user_id()))))));

CREATE POLICY "contract_compensation_update_policy" ON public."contract_compensation" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND (EXISTS ( SELECT 1
   FROM contracts c
  WHERE ((c.id = contract_compensation.contract_id) AND can_access_profile(c.profile_id))))))) WITH CHECK ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND (EXISTS ( SELECT 1
   FROM contracts c
  WHERE ((c.id = contract_compensation.contract_id) AND can_access_profile(c.profile_id)))))));

CREATE POLICY "contracts_insert_policy" ON public."contracts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id))));

CREATE POLICY "contracts_select_policy" ON public."contracts" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR can_access_profile(profile_id)));

CREATE POLICY "contracts_update_policy" ON public."contracts" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id)))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id))));

CREATE POLICY "departments_manage_policy" ON public."departments" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "departments_select_policy" ON public."departments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR (EXISTS ( SELECT 1
   FROM sbu_departments sd
  WHERE ((sd.department_id = departments.id) AND (sd.is_active = true) AND can_access_sbu(sd.sbu_id))))));

CREATE POLICY "documents_insert_policy" ON public."documents" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR ((profile_id IS NOT NULL) AND (has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id)) OR ((candidate_id IS NOT NULL) AND ((storage_bucket)::text = 'candidate-documents'::text) AND (has_role('recruitment_officer'::text) OR has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND ((EXISTS ( SELECT 1
   FROM candidate_access_scopes cas
  WHERE ((cas.candidate_id = documents.candidate_id) AND (cas.revoked_at IS NULL) AND can_access_department(cas.sbu_id, cas.department_id)))) OR (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.candidate_id = documents.candidate_id) AND can_access_department(v.sbu_id, v.department_id))))))));

CREATE POLICY "documents_select_policy" ON public."documents" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR ((profile_id IS NOT NULL) AND can_access_profile(profile_id)) OR ((candidate_id IS NOT NULL) AND ((storage_bucket)::text = 'candidate-documents'::text) AND (has_role('recruitment_officer'::text) OR has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND ((EXISTS ( SELECT 1
   FROM candidate_access_scopes cas
  WHERE ((cas.candidate_id = documents.candidate_id) AND (cas.revoked_at IS NULL) AND can_access_department(cas.sbu_id, cas.department_id)))) OR (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.candidate_id = documents.candidate_id) AND can_access_department(v.sbu_id, v.department_id))))))));

CREATE POLICY "documents_update_policy" ON public."documents" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((profile_id IS NOT NULL) AND (has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id)) OR ((candidate_id IS NOT NULL) AND ((storage_bucket)::text = 'candidate-documents'::text) AND (has_role('recruitment_officer'::text) OR has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND ((EXISTS ( SELECT 1
   FROM candidate_access_scopes cas
  WHERE ((cas.candidate_id = documents.candidate_id) AND (cas.revoked_at IS NULL) AND can_access_department(cas.sbu_id, cas.department_id)))) OR (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.candidate_id = documents.candidate_id) AND can_access_department(v.sbu_id, v.department_id)))))))) WITH CHECK ((has_role('super_administrator'::text) OR ((profile_id IS NOT NULL) AND (has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id)) OR ((candidate_id IS NOT NULL) AND ((storage_bucket)::text = 'candidate-documents'::text) AND (has_role('recruitment_officer'::text) OR has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND ((EXISTS ( SELECT 1
   FROM candidate_access_scopes cas
  WHERE ((cas.candidate_id = documents.candidate_id) AND (cas.revoked_at IS NULL) AND can_access_department(cas.sbu_id, cas.department_id)))) OR (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.candidate_id = documents.candidate_id) AND can_access_department(v.sbu_id, v.department_id))))))));

CREATE POLICY "email_integrations_manage_policy" ON public."email_integrations" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "email_integrations_select_policy" ON public."email_integrations" AS PERMISSIVE FOR SELECT TO "authenticated" USING (has_role('super_administrator'::text));

CREATE POLICY "employee_assignments_insert_policy" ON public."employee_assignments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND (EXISTS ( SELECT 1
   FROM positions p
  WHERE ((p.id = employee_assignments.position_id) AND can_access_department(p.sbu_id, p.department_id)))))));

CREATE POLICY "employee_assignments_select_policy" ON public."employee_assignments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR (EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = current_app_user_id()) AND (u.profile_id = employee_assignments.profile_id)))) OR (EXISTS ( SELECT 1
   FROM positions p
  WHERE ((p.id = employee_assignments.position_id) AND can_access_department(p.sbu_id, p.department_id))))));

CREATE POLICY "employee_assignments_update_policy" ON public."employee_assignments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND (EXISTS ( SELECT 1
   FROM positions p
  WHERE ((p.id = employee_assignments.position_id) AND can_access_department(p.sbu_id, p.department_id))))))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND (EXISTS ( SELECT 1
   FROM positions p
  WHERE ((p.id = employee_assignments.position_id) AND can_access_department(p.sbu_id, p.department_id)))))));

CREATE POLICY "interview_participants_insert_policy" ON public."interview_participants" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM ((interviews i
     JOIN applications a ON ((a.id = i.application_id)))
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((i.id = interview_participants.interview_id) AND can_access_department(v.sbu_id, v.department_id)))))));

CREATE POLICY "interview_participants_select_policy" ON public."interview_participants" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR (EXISTS ( SELECT 1
   FROM ((interviews i
     JOIN applications a ON ((a.id = i.application_id)))
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((i.id = interview_participants.interview_id) AND (((has_role('hr_manager'::text) OR has_role('hr_officer'::text) OR has_role('recruitment_officer'::text)) AND can_access_department(v.sbu_id, v.department_id)) OR (interview_participants.user_id = current_app_user_id())))))));

CREATE POLICY "interview_participants_update_policy" ON public."interview_participants" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM ((interviews i
     JOIN applications a ON ((a.id = i.application_id)))
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((i.id = interview_participants.interview_id) AND can_access_department(v.sbu_id, v.department_id))))))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM ((interviews i
     JOIN applications a ON ((a.id = i.application_id)))
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((i.id = interview_participants.interview_id) AND can_access_department(v.sbu_id, v.department_id)))))));

CREATE POLICY "interviews_insert_policy" ON public."interviews" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.id = interviews.application_id) AND can_access_department(v.sbu_id, v.department_id)))))));

CREATE POLICY "interviews_select_policy" ON public."interviews" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.id = interviews.application_id) AND can_access_department(v.sbu_id, v.department_id)))))));

CREATE POLICY "interviews_update_policy" ON public."interviews" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.id = interviews.application_id) AND can_access_department(v.sbu_id, v.department_id))))))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND (EXISTS ( SELECT 1
   FROM (applications a
     JOIN vacancies v ON ((v.id = a.vacancy_id)))
  WHERE ((a.id = interviews.application_id) AND can_access_department(v.sbu_id, v.department_id)))))));

CREATE POLICY "leave_requests_insert_policy" ON public."leave_requests" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR (can_access_profile(profile_id) AND ((has_role('employee'::text) AND (EXISTS ( SELECT 1
   FROM users u
  WHERE ((u.id = current_app_user_id()) AND (u.profile_id = leave_requests.profile_id))))) OR has_role('hr_manager'::text) OR has_role('hr_officer'::text)))));

CREATE POLICY "leave_requests_select_policy" ON public."leave_requests" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR can_access_profile(profile_id)));

CREATE POLICY "leave_requests_update_policy" ON public."leave_requests" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id)))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(profile_id))));

CREATE POLICY "notifications_delete_policy" ON public."notifications" AS PERMISSIVE FOR DELETE TO "authenticated" USING (has_role('super_administrator'::text));

CREATE POLICY "notifications_insert_policy" ON public."notifications" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "notifications_select_policy" ON public."notifications" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = current_app_user_id()) OR has_role('super_administrator'::text)));

CREATE POLICY "notifications_update_policy" ON public."notifications" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "positions_manage_policy" ON public."positions" AS PERMISSIVE FOR ALL TO "authenticated" USING ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND can_access_department(sbu_id, department_id)))) WITH CHECK ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND can_access_department(sbu_id, department_id))));

CREATE POLICY "positions_select_policy" ON public."positions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR can_access_department(sbu_id, department_id)));

CREATE POLICY "profiles_select_policy" ON public."profiles" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR can_access_profile(id)));

CREATE POLICY "profiles_update_policy" ON public."profiles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(id)))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text)) AND can_access_profile(id))));

CREATE POLICY "roles_manage_policy" ON public."roles" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "roles_select_policy" ON public."roles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((is_active = true) OR has_role('super_administrator'::text)));

CREATE POLICY "sbu_departments_manage_policy" ON public."sbu_departments" AS PERMISSIVE FOR ALL TO "authenticated" USING ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND can_access_sbu(sbu_id)))) WITH CHECK ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND can_access_sbu(sbu_id))));

CREATE POLICY "sbu_departments_select_policy" ON public."sbu_departments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR can_access_sbu(sbu_id)));

CREATE POLICY "sbus_manage_policy" ON public."sbus" AS PERMISSIVE FOR ALL TO "authenticated" USING ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND can_access_sbu(id)))) WITH CHECK ((has_role('super_administrator'::text) OR (has_role('hr_manager'::text) AND can_access_sbu(id))));

CREATE POLICY "sbus_select_policy" ON public."sbus" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR can_access_sbu(id)));

CREATE POLICY "user_access_scopes_manage_policy" ON public."user_access_scopes" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "user_access_scopes_select_policy" ON public."user_access_scopes" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = current_app_user_id()) OR has_role('super_administrator'::text)));

CREATE POLICY "user_roles_manage_policy" ON public."user_roles" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "user_roles_select_policy" ON public."user_roles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = current_app_user_id()) OR has_role('super_administrator'::text)));

CREATE POLICY "users_manage_policy" ON public."users" AS PERMISSIVE FOR ALL TO "authenticated" USING (has_role('super_administrator'::text)) WITH CHECK (has_role('super_administrator'::text));

CREATE POLICY "users_select_policy" ON public."users" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((auth_user_id = ( SELECT auth.uid() AS uid)) OR has_role('super_administrator'::text)));

CREATE POLICY "vacancies_insert_policy" ON public."vacancies" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND can_access_department(sbu_id, department_id))));

CREATE POLICY "vacancies_select_policy" ON public."vacancies" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('hr_officer'::text) OR has_role('recruitment_officer'::text)) AND can_access_department(sbu_id, department_id))));

CREATE POLICY "vacancies_update_policy" ON public."vacancies" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND can_access_department(sbu_id, department_id)))) WITH CHECK ((has_role('super_administrator'::text) OR ((has_role('hr_manager'::text) OR has_role('recruitment_officer'::text)) AND can_access_department(sbu_id, department_id))));
