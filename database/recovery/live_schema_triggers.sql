-- AI-HRMS live Supabase recovery snapshot.
-- Generated only from PostgreSQL catalog definitions.
-- Archive/reference SQL: do not apply to the already populated live project.
-- Contents: all non-internal public triggers.



-- Table: applications
CREATE TRIGGER trg_applications_updated_at BEFORE UPDATE ON applications FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: attendance
CREATE TRIGGER trg_attendance_updated_at BEFORE UPDATE ON attendance FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: automation_rules
CREATE TRIGGER trg_automation_rules_updated_at BEFORE UPDATE ON automation_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: candidates
CREATE TRIGGER trg_candidates_updated_at BEFORE UPDATE ON candidates FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: clusters
CREATE TRIGGER set_clusters_updated_at BEFORE UPDATE ON clusters FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: contract_compensation
CREATE TRIGGER trg_contract_compensation_updated_at BEFORE UPDATE ON contract_compensation FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: contracts
CREATE TRIGGER set_contracts_updated_at BEFORE UPDATE ON contracts FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: departments
CREATE TRIGGER set_departments_updated_at BEFORE UPDATE ON departments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: documents
CREATE TRIGGER set_documents_updated_at BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: email_integrations
CREATE TRIGGER trg_email_integrations_updated_at BEFORE UPDATE ON email_integrations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: employee_assignments
CREATE TRIGGER set_employee_assignments_updated_at BEFORE UPDATE ON employee_assignments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: interview_participants
CREATE TRIGGER trg_interview_participants_updated_at BEFORE UPDATE ON interview_participants FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: interviews
CREATE TRIGGER trg_interviews_updated_at BEFORE UPDATE ON interviews FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: leave_requests
CREATE TRIGGER set_leave_requests_updated_at BEFORE UPDATE ON leave_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: notifications
CREATE TRIGGER trg_notifications_updated_at BEFORE UPDATE ON notifications FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: positions
CREATE TRIGGER set_positions_updated_at BEFORE UPDATE ON positions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: profiles
CREATE TRIGGER set_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: roles
CREATE TRIGGER set_roles_updated_at BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: sbu_departments
CREATE TRIGGER trg_sbu_departments_updated_at BEFORE UPDATE ON sbu_departments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: sbus
CREATE TRIGGER set_sbus_updated_at BEFORE UPDATE ON sbus FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: users
CREATE TRIGGER set_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: vacancies
CREATE TRIGGER trg_vacancies_updated_at BEFORE UPDATE ON vacancies FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Table: vacancies
CREATE TRIGGER trg_validate_vacancy_position BEFORE INSERT OR UPDATE OF position_id, sbu_id, department_id ON vacancies FOR EACH ROW EXECUTE FUNCTION validate_vacancy_position();
