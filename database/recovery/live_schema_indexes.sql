-- AI-HRMS live Supabase recovery snapshot.
-- Generated only from PostgreSQL catalog definitions.
-- Archive/reference SQL: do not apply to the already populated live project.
-- Contents: all public indexes; constraint-backed indexes are documented but not duplicated.



-- Constraint-backed index applications_application_number_key on applications; created by constraint applications_application_number_key.
-- CREATE UNIQUE INDEX applications_application_number_key ON public.applications USING btree (application_number);

-- Constraint-backed index applications_candidate_vacancy_unique on applications; created by constraint applications_candidate_vacancy_unique.
-- CREATE UNIQUE INDEX applications_candidate_vacancy_unique ON public.applications USING btree (candidate_id, vacancy_id);

-- Constraint-backed index applications_pkey on applications; created by constraint applications_pkey.
-- CREATE UNIQUE INDEX applications_pkey ON public.applications USING btree (id);

CREATE INDEX idx_applications_candidate ON public.applications USING btree (candidate_id);

CREATE INDEX idx_applications_date ON public.applications USING btree (application_date);

CREATE INDEX idx_applications_reviewed_by ON public.applications USING btree (reviewed_by);

CREATE INDEX idx_applications_status ON public.applications USING btree (application_status);

CREATE INDEX idx_applications_vacancy ON public.applications USING btree (vacancy_id);

-- Constraint-backed index attendance_one_record_per_day on attendance; created by constraint attendance_one_record_per_day.
-- CREATE UNIQUE INDEX attendance_one_record_per_day ON public.attendance USING btree (profile_id, attendance_date);

-- Constraint-backed index attendance_pkey on attendance; created by constraint attendance_pkey.
-- CREATE UNIQUE INDEX attendance_pkey ON public.attendance USING btree (id);

CREATE INDEX idx_attendance_corrected_by_fk ON public.attendance USING btree (corrected_by);

CREATE INDEX idx_attendance_correction ON public.attendance USING btree (correction_status);

CREATE INDEX idx_attendance_date ON public.attendance USING btree (attendance_date);

CREATE INDEX idx_attendance_profile ON public.attendance USING btree (profile_id);

CREATE INDEX idx_attendance_status ON public.attendance USING btree (attendance_status);

-- Constraint-backed index automation_logs_pkey on automation_logs; created by constraint automation_logs_pkey.
-- CREATE UNIQUE INDEX automation_logs_pkey ON public.automation_logs USING btree (id);

CREATE INDEX idx_automation_logs_rule ON public.automation_logs USING btree (automation_rule_id);

CREATE INDEX idx_automation_logs_started ON public.automation_logs USING btree (started_at DESC);

CREATE INDEX idx_automation_logs_status ON public.automation_logs USING btree (execution_status);

CREATE INDEX idx_automation_logs_triggered_by ON public.automation_logs USING btree (triggered_by);

-- Constraint-backed index automation_rules_pkey on automation_rules; created by constraint automation_rules_pkey.
-- CREATE UNIQUE INDEX automation_rules_pkey ON public.automation_rules USING btree (id);

-- Constraint-backed index automation_rules_rule_code_key on automation_rules; created by constraint automation_rules_rule_code_key.
-- CREATE UNIQUE INDEX automation_rules_rule_code_key ON public.automation_rules USING btree (rule_code);

CREATE INDEX idx_automation_rules_active ON public.automation_rules USING btree (is_active);

CREATE INDEX idx_automation_rules_created_by_fk ON public.automation_rules USING btree (created_by);

CREATE INDEX idx_automation_rules_module ON public.automation_rules USING btree (module);

CREATE INDEX idx_automation_rules_next_execution ON public.automation_rules USING btree (next_execution_at);

CREATE UNIQUE INDEX candidate_access_scopes_active_unique ON public.candidate_access_scopes USING btree (candidate_id, sbu_id, department_id) WHERE (revoked_at IS NULL);

CREATE INDEX candidate_access_scopes_candidate_idx ON public.candidate_access_scopes USING btree (candidate_id);

CREATE INDEX candidate_access_scopes_department_idx ON public.candidate_access_scopes USING btree (sbu_id, department_id) WHERE (revoked_at IS NULL);

-- Constraint-backed index candidate_access_scopes_pkey on candidate_access_scopes; created by constraint candidate_access_scopes_pkey.
-- CREATE UNIQUE INDEX candidate_access_scopes_pkey ON public.candidate_access_scopes USING btree (id);

CREATE INDEX idx_candidate_access_scopes_assigned_by_fk ON public.candidate_access_scopes USING btree (assigned_by);

CREATE INDEX idx_candidate_access_scopes_sbu_department_fk ON public.candidate_access_scopes USING btree (sbu_id, department_id);

-- Constraint-backed index candidate_number_counters_pkey on candidate_number_counters; created by constraint candidate_number_counters_pkey.
-- CREATE UNIQUE INDEX candidate_number_counters_pkey ON public.candidate_number_counters USING btree (year);

-- Constraint-backed index candidates_candidate_number_key on candidates; created by constraint candidates_candidate_number_key.
-- CREATE UNIQUE INDEX candidates_candidate_number_key ON public.candidates USING btree (candidate_number);

-- Constraint-backed index candidates_pkey on candidates; created by constraint candidates_pkey.
-- CREATE UNIQUE INDEX candidates_pkey ON public.candidates USING btree (id);

CREATE INDEX idx_candidates_converted_profile ON public.candidates USING btree (converted_profile_id);

CREATE INDEX idx_candidates_email ON public.candidates USING btree (email);

CREATE INDEX idx_candidates_name ON public.candidates USING btree (last_name, first_name);

CREATE INDEX idx_candidates_phone ON public.candidates USING btree (phone);

CREATE INDEX idx_candidates_status ON public.candidates USING btree (candidate_status);

-- Constraint-backed index clusters_code_key on clusters; created by constraint clusters_code_key.
-- CREATE UNIQUE INDEX clusters_code_key ON public.clusters USING btree (code);

-- Constraint-backed index clusters_pkey on clusters; created by constraint clusters_pkey.
-- CREATE UNIQUE INDEX clusters_pkey ON public.clusters USING btree (id);

-- Constraint-backed index contract_compensation_pkey on contract_compensation; created by constraint contract_compensation_pkey.
-- CREATE UNIQUE INDEX contract_compensation_pkey ON public.contract_compensation USING btree (contract_id);

-- Constraint-backed index contracts_contract_number_key on contracts; created by constraint contracts_contract_number_key.
-- CREATE UNIQUE INDEX contracts_contract_number_key ON public.contracts USING btree (contract_number);

-- Constraint-backed index contracts_id_profile_unique on contracts; created by constraint contracts_id_profile_unique.
-- CREATE UNIQUE INDEX contracts_id_profile_unique ON public.contracts USING btree (id, profile_id);

-- Constraint-backed index contracts_pkey on contracts; created by constraint contracts_pkey.
-- CREATE UNIQUE INDEX contracts_pkey ON public.contracts USING btree (id);

CREATE INDEX idx_contracts_expiry_date ON public.contracts USING btree (expiry_date);

CREATE INDEX idx_contracts_profile_id ON public.contracts USING btree (profile_id);

CREATE INDEX idx_contracts_status ON public.contracts USING btree (contract_status);

-- Constraint-backed index departments_code_key on departments; created by constraint departments_code_key.
-- CREATE UNIQUE INDEX departments_code_key ON public.departments USING btree (code);

-- Constraint-backed index departments_pkey on departments; created by constraint departments_pkey.
-- CREATE UNIQUE INDEX departments_pkey ON public.departments USING btree (id);

-- Constraint-backed index documents_pkey on documents; created by constraint documents_pkey.
-- CREATE UNIQUE INDEX documents_pkey ON public.documents USING btree (id);

-- Constraint-backed index documents_storage_path_unique on documents; created by constraint documents_storage_path_unique.
-- CREATE UNIQUE INDEX documents_storage_path_unique ON public.documents USING btree (storage_bucket, storage_path);

CREATE INDEX idx_documents_candidate ON public.documents USING btree (candidate_id);

CREATE INDEX idx_documents_contract_id ON public.documents USING btree (contract_id);

CREATE INDEX idx_documents_contract_profile_fk ON public.documents USING btree (contract_id, profile_id);

CREATE INDEX idx_documents_expiry_date ON public.documents USING btree (expiry_date);

CREATE INDEX idx_documents_profile_id ON public.documents USING btree (profile_id);

-- Constraint-backed index email_integrations_pkey on email_integrations; created by constraint email_integrations_pkey.
-- CREATE UNIQUE INDEX email_integrations_pkey ON public.email_integrations USING btree (id);

CREATE INDEX idx_email_integrations_active ON public.email_integrations USING btree (is_active);

CREATE INDEX idx_email_integrations_connected_by ON public.email_integrations USING btree (connected_by);

CREATE UNIQUE INDEX idx_email_integrations_provider_address ON public.email_integrations USING btree (email_provider, lower((email_address)::text));

CREATE INDEX idx_email_integrations_status ON public.email_integrations USING btree (connection_status);

-- Constraint-backed index employee_assignments_pkey on employee_assignments; created by constraint employee_assignments_pkey.
-- CREATE UNIQUE INDEX employee_assignments_pkey ON public.employee_assignments USING btree (id);

CREATE INDEX idx_assignments_manager_id ON public.employee_assignments USING btree (reporting_manager_id);

CREATE INDEX idx_assignments_position_id ON public.employee_assignments USING btree (position_id);

CREATE INDEX idx_assignments_profile_id ON public.employee_assignments USING btree (profile_id);

CREATE UNIQUE INDEX idx_one_active_assignment_per_employee ON public.employee_assignments USING btree (profile_id) WHERE ((assignment_status)::text = 'active'::text);

CREATE UNIQUE INDEX idx_interview_participants_internal_unique ON public.interview_participants USING btree (interview_id, user_id) WHERE (user_id IS NOT NULL);

CREATE INDEX idx_interview_participants_interview ON public.interview_participants USING btree (interview_id);

CREATE INDEX idx_interview_participants_invited_by_fk ON public.interview_participants USING btree (invited_by);

CREATE INDEX idx_interview_participants_status ON public.interview_participants USING btree (participation_status);

CREATE INDEX idx_interview_participants_user ON public.interview_participants USING btree (user_id);

-- Constraint-backed index interview_participants_pkey on interview_participants; created by constraint interview_participants_pkey.
-- CREATE UNIQUE INDEX interview_participants_pkey ON public.interview_participants USING btree (id);

CREATE INDEX idx_interviews_application ON public.interviews USING btree (application_id);

CREATE INDEX idx_interviews_created_by ON public.interviews USING btree (created_by);

CREATE INDEX idx_interviews_schedule ON public.interviews USING btree (scheduled_start);

CREATE INDEX idx_interviews_status ON public.interviews USING btree (interview_status);

-- Constraint-backed index interviews_application_number_unique on interviews; created by constraint interviews_application_number_unique.
-- CREATE UNIQUE INDEX interviews_application_number_unique ON public.interviews USING btree (application_id, interview_number);

-- Constraint-backed index interviews_pkey on interviews; created by constraint interviews_pkey.
-- CREATE UNIQUE INDEX interviews_pkey ON public.interviews USING btree (id);

CREATE INDEX idx_leave_requests_approver_id ON public.leave_requests USING btree (approver_id);

CREATE INDEX idx_leave_requests_dates ON public.leave_requests USING btree (start_date, end_date);

CREATE INDEX idx_leave_requests_profile_id ON public.leave_requests USING btree (profile_id);

CREATE INDEX idx_leave_requests_status ON public.leave_requests USING btree (approval_status);

CREATE INDEX idx_leave_requests_supporting_document_fk ON public.leave_requests USING btree (supporting_document_id);

-- Constraint-backed index leave_requests_pkey on leave_requests; created by constraint leave_requests_pkey.
-- CREATE UNIQUE INDEX leave_requests_pkey ON public.leave_requests USING btree (id);

CREATE INDEX idx_notifications_scheduled ON public.notifications USING btree (scheduled_at);

CREATE INDEX idx_notifications_status ON public.notifications USING btree (delivery_status);

CREATE INDEX idx_notifications_unread ON public.notifications USING btree (user_id, is_read);

CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id);

-- Constraint-backed index notifications_pkey on notifications; created by constraint notifications_pkey.
-- CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id);

CREATE INDEX idx_positions_department_id ON public.positions USING btree (department_id);

CREATE INDEX idx_positions_sbu_department_fk ON public.positions USING btree (sbu_id, department_id);

CREATE INDEX idx_positions_sbu_id ON public.positions USING btree (sbu_id);

-- Constraint-backed index positions_pkey on positions; created by constraint positions_pkey.
-- CREATE UNIQUE INDEX positions_pkey ON public.positions USING btree (id);

-- Constraint-backed index positions_sbu_code_unique on positions; created by constraint positions_sbu_code_unique.
-- CREATE UNIQUE INDEX positions_sbu_code_unique ON public.positions USING btree (sbu_id, position_code);

CREATE INDEX idx_profiles_employee_name ON public.profiles USING btree (surname, first_name);

CREATE INDEX idx_profiles_employment_status ON public.profiles USING btree (employment_status);

-- Constraint-backed index profiles_employee_number_key on profiles; created by constraint profiles_employee_number_key.
-- CREATE UNIQUE INDEX profiles_employee_number_key ON public.profiles USING btree (employee_number);

-- Constraint-backed index profiles_national_id_key on profiles; created by constraint profiles_national_id_key.
-- CREATE UNIQUE INDEX profiles_national_id_key ON public.profiles USING btree (national_id);

-- Constraint-backed index profiles_passport_number_key on profiles; created by constraint profiles_passport_number_key.
-- CREATE UNIQUE INDEX profiles_passport_number_key ON public.profiles USING btree (passport_number);

-- Constraint-backed index profiles_pkey on profiles; created by constraint profiles_pkey.
-- CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id);

-- Constraint-backed index roles_pkey on roles; created by constraint roles_pkey.
-- CREATE UNIQUE INDEX roles_pkey ON public.roles USING btree (id);

-- Constraint-backed index roles_role_code_key on roles; created by constraint roles_role_code_key.
-- CREATE UNIQUE INDEX roles_role_code_key ON public.roles USING btree (role_code);

-- Constraint-backed index roles_role_name_key on roles; created by constraint roles_role_name_key.
-- CREATE UNIQUE INDEX roles_role_name_key ON public.roles USING btree (role_name);

CREATE INDEX idx_sbu_departments_department ON public.sbu_departments USING btree (department_id);

CREATE INDEX idx_sbu_departments_sbu ON public.sbu_departments USING btree (sbu_id);

-- Constraint-backed index sbu_departments_id_pair_unique on sbu_departments; created by constraint sbu_departments_id_pair_unique.
-- CREATE UNIQUE INDEX sbu_departments_id_pair_unique ON public.sbu_departments USING btree (id, sbu_id, department_id);

-- Constraint-backed index sbu_departments_pkey on sbu_departments; created by constraint sbu_departments_pkey.
-- CREATE UNIQUE INDEX sbu_departments_pkey ON public.sbu_departments USING btree (id);

-- Constraint-backed index sbu_departments_unique on sbu_departments; created by constraint sbu_departments_unique.
-- CREATE UNIQUE INDEX sbu_departments_unique ON public.sbu_departments USING btree (sbu_id, department_id);

CREATE INDEX idx_sbus_cluster_id ON public.sbus USING btree (cluster_id);

-- Constraint-backed index sbus_code_key on sbus; created by constraint sbus_code_key.
-- CREATE UNIQUE INDEX sbus_code_key ON public.sbus USING btree (code);

-- Constraint-backed index sbus_pkey on sbus; created by constraint sbus_pkey.
-- CREATE UNIQUE INDEX sbus_pkey ON public.sbus USING btree (id);

CREATE INDEX idx_user_access_scopes_assigned_by_fk ON public.user_access_scopes USING btree (assigned_by);

CREATE INDEX idx_user_access_scopes_cluster_id ON public.user_access_scopes USING btree (cluster_id);

CREATE INDEX idx_user_access_scopes_department_id ON public.user_access_scopes USING btree (department_id);

CREATE INDEX idx_user_access_scopes_sbu_department_fk ON public.user_access_scopes USING btree (sbu_id, department_id);

CREATE INDEX idx_user_access_scopes_sbu_id ON public.user_access_scopes USING btree (sbu_id);

CREATE INDEX idx_user_access_scopes_user_id ON public.user_access_scopes USING btree (user_id);

CREATE UNIQUE INDEX idx_user_scope_cluster_unique ON public.user_access_scopes USING btree (user_id, cluster_id) WHERE (((scope_type)::text = 'cluster'::text) AND (revoked_at IS NULL));

CREATE UNIQUE INDEX idx_user_scope_company_unique ON public.user_access_scopes USING btree (user_id) WHERE (((scope_type)::text = 'company'::text) AND (revoked_at IS NULL));

CREATE UNIQUE INDEX idx_user_scope_department_unique ON public.user_access_scopes USING btree (user_id, sbu_id, department_id) WHERE (((scope_type)::text = 'department'::text) AND (revoked_at IS NULL));

CREATE UNIQUE INDEX idx_user_scope_sbu_unique ON public.user_access_scopes USING btree (user_id, sbu_id) WHERE (((scope_type)::text = 'sbu'::text) AND (revoked_at IS NULL));

-- Constraint-backed index user_access_scopes_pkey on user_access_scopes; created by constraint user_access_scopes_pkey.
-- CREATE UNIQUE INDEX user_access_scopes_pkey ON public.user_access_scopes USING btree (id);

CREATE UNIQUE INDEX idx_user_roles_active_unique ON public.user_roles USING btree (user_id, role_id) WHERE (revoked_at IS NULL);

CREATE INDEX idx_user_roles_assigned_by_fk ON public.user_roles USING btree (assigned_by);

CREATE INDEX idx_user_roles_role_id ON public.user_roles USING btree (role_id);

CREATE INDEX idx_user_roles_user_id ON public.user_roles USING btree (user_id);

-- Constraint-backed index user_roles_pkey on user_roles; created by constraint user_roles_pkey.
-- CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (id);

CREATE INDEX idx_users_account_status ON public.users USING btree (account_status);

CREATE INDEX idx_users_profile_id ON public.users USING btree (profile_id);

-- Constraint-backed index users_auth_user_id_key on users; created by constraint users_auth_user_id_key.
-- CREATE UNIQUE INDEX users_auth_user_id_key ON public.users USING btree (auth_user_id);

-- Constraint-backed index users_pkey on users; created by constraint users_pkey.
-- CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id);

-- Constraint-backed index users_profile_id_key on users; created by constraint users_profile_id_key.
-- CREATE UNIQUE INDEX users_profile_id_key ON public.users USING btree (profile_id);

CREATE INDEX idx_vacancies_approved_by_fk ON public.vacancies USING btree (approved_by);

CREATE INDEX idx_vacancies_closing_date ON public.vacancies USING btree (closing_date);

CREATE INDEX idx_vacancies_created_by_fk ON public.vacancies USING btree (created_by);

CREATE INDEX idx_vacancies_department ON public.vacancies USING btree (department_id);

CREATE INDEX idx_vacancies_position ON public.vacancies USING btree (position_id);

CREATE INDEX idx_vacancies_sbu ON public.vacancies USING btree (sbu_id);

CREATE INDEX idx_vacancies_sbu_department ON public.vacancies USING btree (sbu_id, department_id);

CREATE INDEX idx_vacancies_status ON public.vacancies USING btree (vacancy_status);

-- Constraint-backed index vacancies_pkey on vacancies; created by constraint vacancies_pkey.
-- CREATE UNIQUE INDEX vacancies_pkey ON public.vacancies USING btree (id);

-- Constraint-backed index vacancies_vacancy_code_key on vacancies; created by constraint vacancies_vacancy_code_key.
-- CREATE UNIQUE INDEX vacancies_vacancy_code_key ON public.vacancies USING btree (vacancy_code);
