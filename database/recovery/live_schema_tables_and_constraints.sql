CREATE TABLE public.applications (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
application_number character varying(50) NOT NULL,
candidate_id uuid NOT NULL,
vacancy_id uuid NOT NULL,
application_date date DEFAULT CURRENT_DATE NOT NULL,
application_source character varying(100),
application_status character varying(30) DEFAULT 'submitted'::character varying NOT NULL,
cv_file_path text,
cover_letter_file_path text,
screening_score numeric(5,2),
screening_summary text,
ai_score numeric(5,2),
ai_assessment jsonb DEFAULT '{}'::jsonb NOT NULL,
shortlisted_at timestamp with time zone,
rejected_at timestamp with time zone,
withdrawn_at timestamp with time zone,
reviewed_by uuid,
review_notes text,
additional_information jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.attendance (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
profile_id uuid NOT NULL,
attendance_date date NOT NULL,
clock_in timestamp with time zone,
clock_out timestamp with time zone,
clocking_method character varying(50) DEFAULT 'manual'::character varying NOT NULL,
attendance_status character varying(40) DEFAULT 'present'::character varying NOT NULL,
late_minutes integer DEFAULT 0 NOT NULL,
early_departure_minutes integer DEFAULT 0 NOT NULL,
overtime_minutes integer DEFAULT 0 NOT NULL,
original_clock_in timestamp with time zone,
original_clock_out timestamp with time zone,
correction_status character varying(20) DEFAULT 'none'::character varying NOT NULL,
correction_reason text,
correction_history jsonb DEFAULT '[]'::jsonb NOT NULL,
corrected_by uuid,
corrected_at timestamp with time zone,
notes text,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.automation_logs (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
automation_rule_id uuid,
rule_code character varying(100),
execution_status character varying(30) DEFAULT 'running'::character varying NOT NULL,
started_at timestamp with time zone DEFAULT now() NOT NULL,
completed_at timestamp with time zone,
duration_ms bigint,
records_processed integer DEFAULT 0 NOT NULL,
error_message text,
execution_details jsonb DEFAULT '{}'::jsonb NOT NULL,
triggered_by uuid,
created_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.automation_rules (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
rule_code character varying(100) NOT NULL,
rule_name character varying(200) NOT NULL,
description text,
module character varying(100) NOT NULL,
trigger_type character varying(50) NOT NULL,
trigger_configuration jsonb DEFAULT '{}'::jsonb NOT NULL,
conditions jsonb DEFAULT '{}'::jsonb NOT NULL,
actions jsonb DEFAULT '[]'::jsonb NOT NULL,
is_active boolean DEFAULT true NOT NULL,
execution_frequency character varying(30),
last_executed_at timestamp with time zone,
next_execution_at timestamp with time zone,
created_by uuid,
additional_information jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.candidate_access_scopes (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
candidate_id uuid NOT NULL,
sbu_id uuid NOT NULL,
department_id uuid NOT NULL,
assigned_by uuid,
assigned_at timestamp with time zone DEFAULT now() NOT NULL,
revoked_at timestamp with time zone,
created_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.candidate_number_counters (\nyear integer NOT NULL,
last_number integer DEFAULT 0 NOT NULL\n);

CREATE TABLE public.candidates (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
candidate_number character varying(50) NOT NULL,
first_name character varying(100) NOT NULL,
middle_name character varying(100),
last_name character varying(100) NOT NULL,
email character varying(255),
phone character varying(50),
alternative_phone character varying(50),
date_of_birth date,
gender character varying(30),
national_id character varying(100),
passport_number character varying(100),
residential_address text,
city character varying(100),
country_code character varying(2),
current_employer character varying(200),
current_job_title character varying(200),
highest_qualification character varying(200),
years_of_experience numeric(5,2),
candidate_status character varying(30) DEFAULT 'new'::character varying NOT NULL,
source character varying(100),
notes text,
converted_profile_id uuid,
additional_information jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.clusters (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
name character varying(150) NOT NULL,
code character varying(30) NOT NULL,
description text,
address text,
city character varying(100),
country_code character(2),
is_active boolean DEFAULT true NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.contract_compensation (\ncontract_id uuid NOT NULL,
salary_amount numeric,
salary_currency character varying(3),
terms jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.contracts (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
profile_id uuid NOT NULL,
contract_number character varying(50) NOT NULL,
contract_type character varying(50) NOT NULL,
start_date date NOT NULL,
expiry_date date,
probation_start_date date,
probation_end_date date,
renewal_status character varying(30) DEFAULT 'not_due'::character varying NOT NULL,
notice_period_days integer DEFAULT 30 NOT NULL,
contract_status character varying(30) DEFAULT 'active'::character varying NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.departments (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
name character varying(150) NOT NULL,
code character varying(30) NOT NULL,
description text,
is_active boolean DEFAULT true NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.documents (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
profile_id uuid,
contract_id uuid,
document_type character varying(60) NOT NULL,
document_title character varying(200),
file_name character varying(255) NOT NULL,
storage_bucket character varying(100) NOT NULL,
storage_path text NOT NULL,
mime_type character varying(100),
file_size bigint,
issue_date date,
expiry_date date,
verification_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL,
candidate_id uuid\n);

CREATE TABLE public.email_integrations (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
integration_name character varying(200) NOT NULL,
email_address character varying(255) NOT NULL,
email_provider character varying(30) NOT NULL,
mailbox_purpose character varying(100),
connection_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
oauth_credential_reference text,
granted_scopes jsonb DEFAULT '[]'::jsonb NOT NULL,
connected_by uuid,
connected_at timestamp with time zone,
last_sync_at timestamp with time zone,
last_sync_status character varying(30),
last_sync_error text,
is_active boolean DEFAULT true NOT NULL,
additional_information jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.employee_assignments (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
profile_id uuid NOT NULL,
position_id uuid NOT NULL,
start_date date NOT NULL,
end_date date,
assignment_status character varying(30) DEFAULT 'active'::character varying NOT NULL,
reporting_manager_id uuid,
transfer_reason text,
notes text,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.interview_participants (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
interview_id uuid NOT NULL,
user_id uuid,
external_name character varying(200),
external_email character varying(255),
participant_role character varying(50) DEFAULT 'interviewer'::character varying NOT NULL,
participation_status character varying(30) DEFAULT 'invited'::character varying NOT NULL,
evaluation_score numeric(5,2),
feedback text,
recommendation character varying(30),
evaluation_submitted_at timestamp with time zone,
invited_by uuid,
additional_information jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.interviews (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
application_id uuid NOT NULL,
interview_number integer DEFAULT 1 NOT NULL,
interview_type character varying(50) NOT NULL,
interview_title character varying(200),
scheduled_start timestamp with time zone NOT NULL,
scheduled_end timestamp with time zone,
interview_location text,
meeting_link text,
interview_status character varying(30) DEFAULT 'scheduled'::character varying NOT NULL,
overall_score numeric(5,2),
overall_feedback text,
overall_recommendation character varying(30),
outcome_notes text,
created_by uuid,
additional_information jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.leave_requests (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
profile_id uuid NOT NULL,
leave_type character varying(60) NOT NULL,
start_date date NOT NULL,
end_date date NOT NULL,
leave_days numeric(6,2) NOT NULL,
reason text,
supporting_document_id uuid,
approval_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
approver_id uuid,
approval_date timestamp with time zone,
rejection_reason text,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.notifications (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
user_id uuid NOT NULL,
notification_type character varying(100) NOT NULL,
title character varying(200) NOT NULL,
message text NOT NULL,
reference_table character varying(100),
reference_id uuid,
delivery_channel character varying(30) DEFAULT 'in_app'::character varying NOT NULL,
delivery_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
is_read boolean DEFAULT false NOT NULL,
read_at timestamp with time zone,
scheduled_at timestamp with time zone,
sent_at timestamp with time zone,
error_message text,
additional_information jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.positions (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
sbu_id uuid NOT NULL,
department_id uuid NOT NULL,
title character varying(150) NOT NULL,
position_code character varying(50) NOT NULL,
description text,
employment_category character varying(50),
is_active boolean DEFAULT true NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.profiles (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
employee_number character varying(30) NOT NULL,
first_name character varying(100) NOT NULL,
surname character varying(100) NOT NULL,
other_names character varying(150),
date_of_birth date,
gender character varying(30),
national_id character varying(50),
passport_number character varying(50),
email character varying(255),
phone character varying(30),
residential_address text,
emergency_contact_name character varying(150),
emergency_contact_phone character varying(30),
emergency_contact_relationship character varying(50),
hire_date date NOT NULL,
employment_status character varying(30) DEFAULT 'active'::character varying NOT NULL,
profile_photo_path text,
leave_entitlements jsonb DEFAULT '{}'::jsonb NOT NULL,
basic_employment_info jsonb DEFAULT '{}'::jsonb NOT NULL,
is_active boolean DEFAULT true NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.roles (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
role_code character varying(50) NOT NULL,
role_name character varying(100) NOT NULL,
description text,
permissions jsonb DEFAULT '{}'::jsonb NOT NULL,
is_system_role boolean DEFAULT false NOT NULL,
is_active boolean DEFAULT true NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.sbu_departments (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
sbu_id uuid NOT NULL,
department_id uuid NOT NULL,
is_active boolean DEFAULT true NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.sbus (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
cluster_id uuid NOT NULL,
name character varying(150) NOT NULL,
code character varying(30) NOT NULL,
description text,
is_active boolean DEFAULT true NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.user_access_scopes (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
user_id uuid NOT NULL,
scope_type character varying(30) NOT NULL,
cluster_id uuid,
sbu_id uuid,
department_id uuid,
assigned_by uuid,
assigned_at timestamp with time zone DEFAULT now() NOT NULL,
revoked_at timestamp with time zone,
created_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.user_roles (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
user_id uuid NOT NULL,
role_id uuid NOT NULL,
assigned_by uuid,
assigned_at timestamp with time zone DEFAULT now() NOT NULL,
revoked_at timestamp with time zone\n);

CREATE TABLE public.users (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
auth_user_id uuid NOT NULL,
profile_id uuid,
account_status character varying(30) DEFAULT 'active'::character varying NOT NULL,
last_login_at timestamp with time zone,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

CREATE TABLE public.vacancies (\nid uuid DEFAULT gen_random_uuid() NOT NULL,
vacancy_code character varying(50) NOT NULL,
title character varying(200) NOT NULL,
sbu_id uuid NOT NULL,
department_id uuid NOT NULL,
position_id uuid,
number_of_positions integer DEFAULT 1 NOT NULL,
employment_type character varying(50),
work_location text,
description text,
responsibilities text,
requirements text,
qualifications text,
salary_min numeric(14,2),
salary_max numeric(14,2),
currency_code character varying(3),
opening_date date,
closing_date date,
vacancy_status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
approved_by uuid,
approved_at timestamp with time zone,
created_by uuid,
additional_information jsonb DEFAULT '{}'::jsonb NOT NULL,
created_at timestamp with time zone DEFAULT now() NOT NULL,
updated_at timestamp with time zone DEFAULT now() NOT NULL\n);

ALTER TABLE public.employee_assignments ADD CONSTRAINT active_assignment_end_date_check CHECK (assignment_status::text <> 'active'::text OR end_date IS NULL);

ALTER TABLE public.applications ADD CONSTRAINT applications_additional_info_check CHECK (jsonb_typeof(additional_information) = 'object'::text);

ALTER TABLE public.applications ADD CONSTRAINT applications_ai_assessment_check CHECK (jsonb_typeof(ai_assessment) = 'object'::text);

ALTER TABLE public.applications ADD CONSTRAINT applications_ai_score_check CHECK (ai_score IS NULL OR ai_score >= 0::numeric AND ai_score <= 100::numeric);

ALTER TABLE public.applications ADD CONSTRAINT applications_application_number_key UNIQUE (application_number);

ALTER TABLE public.applications ADD CONSTRAINT applications_candidate_id_fkey FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE RESTRICT;

ALTER TABLE public.applications ADD CONSTRAINT applications_candidate_vacancy_unique UNIQUE (candidate_id, vacancy_id);

ALTER TABLE public.applications ADD CONSTRAINT applications_pkey PRIMARY KEY (id);

ALTER TABLE public.applications ADD CONSTRAINT applications_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.applications ADD CONSTRAINT applications_screening_score_check CHECK (screening_score IS NULL OR screening_score >= 0::numeric AND screening_score <= 100::numeric);

ALTER TABLE public.applications ADD CONSTRAINT applications_status_check CHECK (application_status::text = ANY (ARRAY['submitted'::character varying, 'screening'::character varying, 'shortlisted'::character varying, 'interviewing'::character varying, 'offered'::character varying, 'hired'::character varying, 'rejected'::character varying, 'withdrawn'::character varying]::text[]));

ALTER TABLE public.applications ADD CONSTRAINT applications_vacancy_id_fkey FOREIGN KEY (vacancy_id) REFERENCES vacancies(id) ON DELETE RESTRICT;

ALTER TABLE public.employee_assignments ADD CONSTRAINT assignment_dates_check CHECK (end_date IS NULL OR end_date >= start_date);

ALTER TABLE public.employee_assignments ADD CONSTRAINT assignment_manager_check CHECK (reporting_manager_id IS NULL OR reporting_manager_id <> profile_id);

ALTER TABLE public.employee_assignments ADD CONSTRAINT assignment_status_check CHECK (assignment_status::text = ANY (ARRAY['active'::character varying, 'completed'::character varying, 'cancelled'::character varying]::text[]));

ALTER TABLE public.attendance ADD CONSTRAINT attendance_clock_time_check CHECK (clock_in IS NULL OR clock_out IS NULL OR clock_out >= clock_in);

ALTER TABLE public.attendance ADD CONSTRAINT attendance_clocking_method_check CHECK (clocking_method::text = ANY (ARRAY['tap_card'::character varying, 'fingerprint'::character varying, 'face_recognition'::character varying, 'mobile'::character varying, 'web'::character varying, 'manual'::character varying]::text[]));

ALTER TABLE public.attendance ADD CONSTRAINT attendance_corrected_by_fkey FOREIGN KEY (corrected_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.attendance ADD CONSTRAINT attendance_correction_history_check CHECK (jsonb_typeof(correction_history) = 'array'::text);

ALTER TABLE public.attendance ADD CONSTRAINT attendance_correction_status_check CHECK (correction_status::text = ANY (ARRAY['none'::character varying, 'pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[]));

ALTER TABLE public.attendance ADD CONSTRAINT attendance_minutes_check CHECK (late_minutes >= 0 AND early_departure_minutes >= 0 AND overtime_minutes >= 0);

ALTER TABLE public.attendance ADD CONSTRAINT attendance_one_record_per_day UNIQUE (profile_id, attendance_date);

ALTER TABLE public.attendance ADD CONSTRAINT attendance_pkey PRIMARY KEY (id);

ALTER TABLE public.attendance ADD CONSTRAINT attendance_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.attendance ADD CONSTRAINT attendance_status_check CHECK (attendance_status::text = ANY (ARRAY['present'::character varying, 'absent'::character varying, 'late'::character varying, 'half_day'::character varying, 'on_leave'::character varying, 'holiday'::character varying, 'weekend'::character varying, 'rest_day'::character varying]::text[]));

ALTER TABLE public.automation_rules ADD CONSTRAINT automation_configuration_check CHECK (jsonb_typeof(trigger_configuration) = 'object'::text AND jsonb_typeof(conditions) = 'object'::text AND jsonb_typeof(actions) = 'array'::text AND jsonb_typeof(additional_information) = 'object'::text);

ALTER TABLE public.automation_rules ADD CONSTRAINT automation_frequency_check CHECK (execution_frequency IS NULL OR (execution_frequency::text = ANY (ARRAY['once'::character varying, 'hourly'::character varying, 'daily'::character varying, 'weekly'::character varying, 'monthly'::character varying]::text[])));

ALTER TABLE public.automation_logs ADD CONSTRAINT automation_logs_automation_rule_id_fkey FOREIGN KEY (automation_rule_id) REFERENCES automation_rules(id) ON DELETE SET NULL;

ALTER TABLE public.automation_logs ADD CONSTRAINT automation_logs_dates_check CHECK (completed_at IS NULL OR completed_at >= started_at);

ALTER TABLE public.automation_logs ADD CONSTRAINT automation_logs_details_check CHECK (jsonb_typeof(execution_details) = 'object'::text);

ALTER TABLE public.automation_logs ADD CONSTRAINT automation_logs_duration_check CHECK (duration_ms IS NULL OR duration_ms >= 0);

ALTER TABLE public.automation_logs ADD CONSTRAINT automation_logs_pkey PRIMARY KEY (id);

ALTER TABLE public.automation_logs ADD CONSTRAINT automation_logs_records_check CHECK (records_processed >= 0);

ALTER TABLE public.automation_logs ADD CONSTRAINT automation_logs_status_check CHECK (execution_status::text = ANY (ARRAY['running'::character varying, 'succeeded'::character varying, 'failed'::character varying, 'skipped'::character varying]::text[]));

ALTER TABLE public.automation_logs ADD CONSTRAINT automation_logs_triggered_by_fkey FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.automation_rules ADD CONSTRAINT automation_rules_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.automation_rules ADD CONSTRAINT automation_rules_pkey PRIMARY KEY (id);

ALTER TABLE public.automation_rules ADD CONSTRAINT automation_rules_rule_code_key UNIQUE (rule_code);

ALTER TABLE public.automation_rules ADD CONSTRAINT automation_trigger_type_check CHECK (trigger_type::text = ANY (ARRAY['event'::character varying, 'scheduled'::character varying, 'condition'::character varying, 'manual'::character varying]::text[]));

ALTER TABLE public.candidate_access_scopes ADD CONSTRAINT candidate_access_scopes_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.candidate_access_scopes ADD CONSTRAINT candidate_access_scopes_candidate_id_fkey FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE RESTRICT;

ALTER TABLE public.candidate_access_scopes ADD CONSTRAINT candidate_access_scopes_dates_check CHECK (revoked_at IS NULL OR revoked_at >= assigned_at);

ALTER TABLE public.candidate_access_scopes ADD CONSTRAINT candidate_access_scopes_pkey PRIMARY KEY (id);

ALTER TABLE public.candidate_access_scopes ADD CONSTRAINT candidate_access_scopes_sbu_department_fkey FOREIGN KEY (sbu_id, department_id) REFERENCES sbu_departments(sbu_id, department_id) ON DELETE RESTRICT;

ALTER TABLE public.candidate_number_counters ADD CONSTRAINT candidate_number_counters_number_check CHECK (last_number >= 0);

ALTER TABLE public.candidate_number_counters ADD CONSTRAINT candidate_number_counters_pkey PRIMARY KEY (year);

ALTER TABLE public.candidate_number_counters ADD CONSTRAINT candidate_number_counters_year_check CHECK (year >= 2026);

ALTER TABLE public.candidates ADD CONSTRAINT candidates_additional_info_check CHECK (jsonb_typeof(additional_information) = 'object'::text);

ALTER TABLE public.candidates ADD CONSTRAINT candidates_candidate_number_key UNIQUE (candidate_number);

ALTER TABLE public.candidates ADD CONSTRAINT candidates_converted_profile_id_fkey FOREIGN KEY (converted_profile_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE public.candidates ADD CONSTRAINT candidates_experience_check CHECK (years_of_experience IS NULL OR years_of_experience >= 0::numeric);

ALTER TABLE public.candidates ADD CONSTRAINT candidates_gender_check CHECK (gender IS NULL OR (gender::text = ANY (ARRAY['male'::character varying, 'female'::character varying, 'other'::character varying, 'prefer_not_to_say'::character varying]::text[])));

ALTER TABLE public.candidates ADD CONSTRAINT candidates_pkey PRIMARY KEY (id);

ALTER TABLE public.candidates ADD CONSTRAINT candidates_status_check CHECK (candidate_status::text = ANY (ARRAY['new'::character varying, 'screening'::character varying, 'shortlisted'::character varying, 'interviewing'::character varying, 'offered'::character varying, 'hired'::character varying, 'rejected'::character varying, 'withdrawn'::character varying]::text[]));

ALTER TABLE public.clusters ADD CONSTRAINT clusters_code_key UNIQUE (code);

ALTER TABLE public.clusters ADD CONSTRAINT clusters_pkey PRIMARY KEY (id);

ALTER TABLE public.contract_compensation ADD CONSTRAINT contract_compensation_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE;

ALTER TABLE public.contract_compensation ADD CONSTRAINT contract_compensation_pkey PRIMARY KEY (contract_id);

ALTER TABLE public.contract_compensation ADD CONSTRAINT contract_compensation_salary_amount_check CHECK (salary_amount IS NULL OR salary_amount >= 0::numeric);

ALTER TABLE public.contract_compensation ADD CONSTRAINT contract_compensation_terms_check CHECK (jsonb_typeof(terms) = 'object'::text);

ALTER TABLE public.contracts ADD CONSTRAINT contract_dates_check CHECK (expiry_date IS NULL OR expiry_date >= start_date);

ALTER TABLE public.contracts ADD CONSTRAINT contract_notice_period_check CHECK (notice_period_days >= 0);

ALTER TABLE public.contracts ADD CONSTRAINT contract_renewal_status_check CHECK (renewal_status::text = ANY (ARRAY['not_due'::character varying, 'upcoming'::character varying, 'due'::character varying, 'renewed'::character varying, 'not_renewed'::character varying]::text[]));

ALTER TABLE public.contracts ADD CONSTRAINT contract_status_check CHECK (contract_status::text = ANY (ARRAY['draft'::character varying, 'active'::character varying, 'expired'::character varying, 'terminated'::character varying, 'renewed'::character varying, 'cancelled'::character varying]::text[]));

ALTER TABLE public.contracts ADD CONSTRAINT contract_type_check CHECK (contract_type::text = ANY (ARRAY['permanent'::character varying, 'fixed_term'::character varying, 'temporary'::character varying, 'casual'::character varying, 'internship'::character varying, 'consultancy'::character varying, 'other'::character varying]::text[]));

ALTER TABLE public.contracts ADD CONSTRAINT contracts_contract_number_key UNIQUE (contract_number);

ALTER TABLE public.contracts ADD CONSTRAINT contracts_id_profile_unique UNIQUE (id, profile_id);

ALTER TABLE public.contracts ADD CONSTRAINT contracts_pkey PRIMARY KEY (id);

ALTER TABLE public.contracts ADD CONSTRAINT contracts_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.departments ADD CONSTRAINT departments_code_key UNIQUE (code);

ALTER TABLE public.departments ADD CONSTRAINT departments_pkey PRIMARY KEY (id);

ALTER TABLE public.documents ADD CONSTRAINT documents_candidate_id_fkey FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE RESTRICT;

ALTER TABLE public.documents ADD CONSTRAINT documents_contract_employee_fk FOREIGN KEY (contract_id, profile_id) REFERENCES contracts(id, profile_id) ON DELETE RESTRICT;

ALTER TABLE public.documents ADD CONSTRAINT documents_contract_owner_check CHECK (contract_id IS NULL OR profile_id IS NOT NULL);

ALTER TABLE public.documents ADD CONSTRAINT documents_expiry_date_check CHECK (expiry_date IS NULL OR issue_date IS NULL OR expiry_date >= issue_date);

ALTER TABLE public.documents ADD CONSTRAINT documents_file_size_check CHECK (file_size IS NULL OR file_size >= 0);

ALTER TABLE public.documents ADD CONSTRAINT documents_owner_check CHECK (profile_id IS NOT NULL AND candidate_id IS NULL OR profile_id IS NULL AND candidate_id IS NOT NULL);

ALTER TABLE public.documents ADD CONSTRAINT documents_pkey PRIMARY KEY (id);

ALTER TABLE public.documents ADD CONSTRAINT documents_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.documents ADD CONSTRAINT documents_storage_path_unique UNIQUE (storage_bucket, storage_path);

ALTER TABLE public.documents ADD CONSTRAINT documents_verification_status_check CHECK (verification_status::text = ANY (ARRAY['pending'::character varying, 'verified'::character varying, 'rejected'::character varying, 'expired'::character varying]::text[]));

ALTER TABLE public.email_integrations ADD CONSTRAINT email_integrations_additional_info_check CHECK (jsonb_typeof(additional_information) = 'object'::text);

ALTER TABLE public.email_integrations ADD CONSTRAINT email_integrations_connected_by_fkey FOREIGN KEY (connected_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.email_integrations ADD CONSTRAINT email_integrations_pkey PRIMARY KEY (id);

ALTER TABLE public.email_integrations ADD CONSTRAINT email_integrations_provider_check CHECK (email_provider::text = ANY (ARRAY['gmail'::character varying, 'microsoft365'::character varying]::text[]));

ALTER TABLE public.email_integrations ADD CONSTRAINT email_integrations_scopes_check CHECK (jsonb_typeof(granted_scopes) = 'array'::text);

ALTER TABLE public.email_integrations ADD CONSTRAINT email_integrations_status_check CHECK (connection_status::text = ANY (ARRAY['pending'::character varying, 'connected'::character varying, 'expired'::character varying, 'disconnected'::character varying, 'error'::character varying]::text[]));

ALTER TABLE public.email_integrations ADD CONSTRAINT email_integrations_sync_status_check CHECK (last_sync_status IS NULL OR (last_sync_status::text = ANY (ARRAY['successful'::character varying, 'failed'::character varying, 'in_progress'::character varying]::text[])));

ALTER TABLE public.employee_assignments ADD CONSTRAINT employee_assignments_pkey PRIMARY KEY (id);

ALTER TABLE public.employee_assignments ADD CONSTRAINT employee_assignments_position_id_fkey FOREIGN KEY (position_id) REFERENCES positions(id) ON DELETE RESTRICT;

ALTER TABLE public.employee_assignments ADD CONSTRAINT employee_assignments_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.employee_assignments ADD CONSTRAINT employee_assignments_reporting_manager_id_fkey FOREIGN KEY (reporting_manager_id) REFERENCES profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participant_additional_info_check CHECK (jsonb_typeof(additional_information) = 'object'::text);

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participant_identity_check CHECK (user_id IS NOT NULL AND external_name IS NULL AND external_email IS NULL OR user_id IS NULL AND (external_name IS NOT NULL OR external_email IS NOT NULL));

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participant_recommendation_check CHECK (recommendation IS NULL OR (recommendation::text = ANY (ARRAY['strongly_recommend'::character varying, 'recommend'::character varying, 'neutral'::character varying, 'not_recommend'::character varying, 'strongly_not_recommend'::character varying]::text[])));

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participant_role_check CHECK (participant_role::text = ANY (ARRAY['interviewer'::character varying, 'panel_chair'::character varying, 'observer'::character varying, 'technical_assessor'::character varying]::text[]));

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participant_score_check CHECK (evaluation_score IS NULL OR evaluation_score >= 0::numeric AND evaluation_score <= 100::numeric);

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participant_status_check CHECK (participation_status::text = ANY (ARRAY['invited'::character varying, 'confirmed'::character varying, 'attended'::character varying, 'declined'::character varying, 'absent'::character varying]::text[]));

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participants_interview_id_fkey FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE RESTRICT;

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participants_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participants_pkey PRIMARY KEY (id);

ALTER TABLE public.interview_participants ADD CONSTRAINT interview_participants_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;

ALTER TABLE public.interviews ADD CONSTRAINT interviews_additional_info_check CHECK (jsonb_typeof(additional_information) = 'object'::text);

ALTER TABLE public.interviews ADD CONSTRAINT interviews_application_id_fkey FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE RESTRICT;

ALTER TABLE public.interviews ADD CONSTRAINT interviews_application_number_unique UNIQUE (application_id, interview_number);

ALTER TABLE public.interviews ADD CONSTRAINT interviews_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.interviews ADD CONSTRAINT interviews_dates_check CHECK (scheduled_end IS NULL OR scheduled_end > scheduled_start);

ALTER TABLE public.interviews ADD CONSTRAINT interviews_number_check CHECK (interview_number > 0);

ALTER TABLE public.interviews ADD CONSTRAINT interviews_pkey PRIMARY KEY (id);

ALTER TABLE public.interviews ADD CONSTRAINT interviews_recommendation_check CHECK (overall_recommendation IS NULL OR (overall_recommendation::text = ANY (ARRAY['strongly_recommend'::character varying, 'recommend'::character varying, 'neutral'::character varying, 'not_recommend'::character varying, 'strongly_not_recommend'::character varying]::text[])));

ALTER TABLE public.interviews ADD CONSTRAINT interviews_score_check CHECK (overall_score IS NULL OR overall_score >= 0::numeric AND overall_score <= 100::numeric);

ALTER TABLE public.interviews ADD CONSTRAINT interviews_status_check CHECK (interview_status::text = ANY (ARRAY['scheduled'::character varying, 'confirmed'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'rescheduled'::character varying, 'missed'::character varying]::text[]));

ALTER TABLE public.interviews ADD CONSTRAINT interviews_type_check CHECK (interview_type::text = ANY (ARRAY['phone'::character varying, 'virtual'::character varying, 'technical'::character varying, 'panel'::character varying, 'in_person'::character varying, 'other'::character varying]::text[]));

ALTER TABLE public.leave_requests ADD CONSTRAINT leave_approval_status_check CHECK (approval_status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'cancelled'::character varying]::text[]));

ALTER TABLE public.leave_requests ADD CONSTRAINT leave_dates_check CHECK (end_date >= start_date);

ALTER TABLE public.leave_requests ADD CONSTRAINT leave_days_check CHECK (leave_days > 0::numeric);

ALTER TABLE public.leave_requests ADD CONSTRAINT leave_requests_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.leave_requests ADD CONSTRAINT leave_requests_pkey PRIMARY KEY (id);

ALTER TABLE public.leave_requests ADD CONSTRAINT leave_requests_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.leave_requests ADD CONSTRAINT leave_requests_supporting_document_id_fkey FOREIGN KEY (supporting_document_id) REFERENCES documents(id) ON DELETE RESTRICT;

ALTER TABLE public.notifications ADD CONSTRAINT notifications_additional_info_check CHECK (jsonb_typeof(additional_information) = 'object'::text);

ALTER TABLE public.notifications ADD CONSTRAINT notifications_channel_check CHECK (delivery_channel::text = ANY (ARRAY['in_app'::character varying, 'email'::character varying, 'sms'::character varying, 'push'::character varying]::text[]));

ALTER TABLE public.notifications ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

ALTER TABLE public.notifications ADD CONSTRAINT notifications_read_check CHECK (is_read = false AND read_at IS NULL OR is_read = true AND read_at IS NOT NULL);

ALTER TABLE public.notifications ADD CONSTRAINT notifications_status_check CHECK (delivery_status::text = ANY (ARRAY['pending'::character varying, 'processing'::character varying, 'sent'::character varying, 'failed'::character varying, 'cancelled'::character varying]::text[]));

ALTER TABLE public.notifications ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE public.positions ADD CONSTRAINT positions_department_id_fkey FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;

ALTER TABLE public.positions ADD CONSTRAINT positions_pkey PRIMARY KEY (id);

ALTER TABLE public.positions ADD CONSTRAINT positions_sbu_code_unique UNIQUE (sbu_id, position_code);

ALTER TABLE public.positions ADD CONSTRAINT positions_sbu_department_fk FOREIGN KEY (sbu_id, department_id) REFERENCES sbu_departments(sbu_id, department_id) ON DELETE RESTRICT;

ALTER TABLE public.positions ADD CONSTRAINT positions_sbu_id_fkey FOREIGN KEY (sbu_id) REFERENCES sbus(id) ON DELETE RESTRICT;

ALTER TABLE public.contracts ADD CONSTRAINT probation_dates_check CHECK (probation_end_date IS NULL OR probation_start_date IS NOT NULL AND probation_end_date >= probation_start_date);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_employee_number_key UNIQUE (employee_number);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_employment_status_check CHECK (employment_status::text = ANY (ARRAY['active'::character varying, 'probation'::character varying, 'suspended'::character varying, 'resigned'::character varying, 'terminated'::character varying, 'retired'::character varying, 'deceased'::character varying]::text[]));

ALTER TABLE public.profiles ADD CONSTRAINT profiles_gender_check CHECK (gender IS NULL OR (gender::text = ANY (ARRAY['male'::character varying, 'female'::character varying, 'other'::character varying, 'prefer_not_to_say'::character varying]::text[])));

ALTER TABLE public.profiles ADD CONSTRAINT profiles_identification_required_check CHECK (NULLIF(btrim(national_id::text), ''::text) IS NOT NULL OR NULLIF(btrim(passport_number::text), ''::text) IS NOT NULL);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_national_id_key UNIQUE (national_id);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_passport_number_key UNIQUE (passport_number);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

ALTER TABLE public.roles ADD CONSTRAINT roles_pkey PRIMARY KEY (id);

ALTER TABLE public.roles ADD CONSTRAINT roles_role_code_key UNIQUE (role_code);

ALTER TABLE public.roles ADD CONSTRAINT roles_role_name_key UNIQUE (role_name);

ALTER TABLE public.sbu_departments ADD CONSTRAINT sbu_departments_department_id_fkey FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;

ALTER TABLE public.sbu_departments ADD CONSTRAINT sbu_departments_id_pair_unique UNIQUE (id, sbu_id, department_id);

ALTER TABLE public.sbu_departments ADD CONSTRAINT sbu_departments_pkey PRIMARY KEY (id);

ALTER TABLE public.sbu_departments ADD CONSTRAINT sbu_departments_sbu_id_fkey FOREIGN KEY (sbu_id) REFERENCES sbus(id) ON DELETE RESTRICT;

ALTER TABLE public.sbu_departments ADD CONSTRAINT sbu_departments_unique UNIQUE (sbu_id, department_id);

ALTER TABLE public.sbus ADD CONSTRAINT sbus_cluster_id_fkey FOREIGN KEY (cluster_id) REFERENCES clusters(id) ON DELETE RESTRICT;

ALTER TABLE public.sbus ADD CONSTRAINT sbus_code_key UNIQUE (code);

ALTER TABLE public.sbus ADD CONSTRAINT sbus_pkey PRIMARY KEY (id);

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_access_scopes_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_access_scopes_cluster_id_fkey FOREIGN KEY (cluster_id) REFERENCES clusters(id) ON DELETE RESTRICT;

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_access_scopes_department_id_fkey FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_access_scopes_pkey PRIMARY KEY (id);

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_access_scopes_sbu_department_fk FOREIGN KEY (sbu_id, department_id) REFERENCES sbu_departments(sbu_id, department_id) ON DELETE RESTRICT;

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_access_scopes_sbu_id_fkey FOREIGN KEY (sbu_id) REFERENCES sbus(id) ON DELETE RESTRICT;

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_access_scopes_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_dates_check CHECK (revoked_at IS NULL OR revoked_at >= assigned_at);

ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);

ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT;

ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_scope_dates_check CHECK (revoked_at IS NULL OR revoked_at >= assigned_at);

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_scope_reference_check CHECK (scope_type::text = 'company'::text AND cluster_id IS NULL AND sbu_id IS NULL AND department_id IS NULL OR scope_type::text = 'cluster'::text AND cluster_id IS NOT NULL AND sbu_id IS NULL AND department_id IS NULL OR scope_type::text = 'sbu'::text AND cluster_id IS NULL AND sbu_id IS NOT NULL AND department_id IS NULL OR scope_type::text = 'department'::text AND cluster_id IS NULL AND sbu_id IS NOT NULL AND department_id IS NOT NULL);

ALTER TABLE public.user_access_scopes ADD CONSTRAINT user_scope_type_check CHECK (scope_type::text = ANY (ARRAY['company'::character varying, 'cluster'::character varying, 'sbu'::character varying, 'department'::character varying]::text[]));

ALTER TABLE public.users ADD CONSTRAINT users_account_status_check CHECK (account_status::text = ANY (ARRAY['active'::character varying, 'suspended'::character varying, 'disabled'::character varying]::text[]));

ALTER TABLE public.users ADD CONSTRAINT users_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.users ADD CONSTRAINT users_auth_user_id_key UNIQUE (auth_user_id);

ALTER TABLE public.users ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE public.users ADD CONSTRAINT users_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT;

ALTER TABLE public.users ADD CONSTRAINT users_profile_id_key UNIQUE (profile_id);

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_additional_info_check CHECK (jsonb_typeof(additional_information) = 'object'::text);

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_dates_check CHECK (opening_date IS NULL OR closing_date IS NULL OR closing_date >= opening_date);

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_department_id_fkey FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_pkey PRIMARY KEY (id);

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_position_id_fkey FOREIGN KEY (position_id) REFERENCES positions(id) ON DELETE RESTRICT;

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_positions_check CHECK (number_of_positions > 0);

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_salary_check CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_max >= salary_min);

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_sbu_department_fk FOREIGN KEY (sbu_id, department_id) REFERENCES sbu_departments(sbu_id, department_id) ON DELETE RESTRICT;

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_sbu_id_fkey FOREIGN KEY (sbu_id) REFERENCES sbus(id) ON DELETE RESTRICT;

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_status_check CHECK (vacancy_status::text = ANY (ARRAY['draft'::character varying, 'pending_approval'::character varying, 'approved'::character varying, 'published'::character varying, 'on_hold'::character varying, 'closed'::character varying, 'cancelled'::character varying]::text[]));

ALTER TABLE public.vacancies ADD CONSTRAINT vacancies_vacancy_code_key UNIQUE (vacancy_code);