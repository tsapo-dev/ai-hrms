from copy import deepcopy
from datetime import datetime, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.core.dependencies import get_active_user_roles, get_current_app_user, get_db
from app.main import app


CID = "11111111-1111-4111-8111-111111111111"
VID = "22222222-2222-4222-8222-222222222222"
AID = "33333333-3333-4333-8333-333333333333"
IID = "44444444-4444-4444-8444-444444444444"
PID = "55555555-5555-4555-8555-555555555555"
SCOPE_ID = "99999999-9999-4999-8999-999999999999"
SBU = "66666666-6666-4666-8666-666666666666"
DEPT = "77777777-7777-4777-8777-777777777777"
NOW = "2026-06-01T10:00:00+00:00"


def candidate():
    return {
        "id": CID, "candidate_number": "CAN-2026-00001", "first_name": "Katherine",
        "middle_name": None, "last_name": "Johnson", "email": "kj@example.test",
        "phone": "+263000000", "alternative_phone": None, "city": "Harare",
        "country_code": "ZW", "current_employer": None, "current_job_title": None,
        "highest_qualification": "BSc", "years_of_experience": 3.5,
        "candidate_status": "new", "source": "referral", "created_at": NOW,
        "updated_at": NOW, "national_id": "SECRET-ID", "passport_number": "SECRET-PASS",
    }


def vacancy():
    return {
        "id": VID, "vacancy_code": "VAC-001", "title": "Analyst", "sbu_id": SBU,
        "department_id": DEPT, "position_id": None, "number_of_positions": 1,
        "employment_type": "Permanent", "work_location": "Harare", "description": None,
        "responsibilities": None, "requirements": None, "qualifications": None,
        "salary_min": None, "salary_max": None, "currency_code": None,
        "opening_date": "2026-06-01", "closing_date": None, "vacancy_status": "draft",
        "created_at": NOW, "updated_at": NOW,
    }


def application():
    return {
        "id": AID, "application_number": "APP-001", "candidate_id": CID,
        "vacancy_id": VID, "application_date": "2026-06-01",
        "application_source": "website", "application_status": "submitted",
        "created_at": NOW, "updated_at": NOW, "cv_file_path": "private/cv.pdf",
        "ai_assessment": {"secret": True},
    }


def interview():
    return {
        "id": IID, "application_id": AID, "interview_number": 1,
        "interview_type": "virtual", "interview_title": "First round",
        "scheduled_start": NOW, "scheduled_end": None, "interview_location": None,
        "meeting_link": "https://meet.example.test/secret", "interview_status": "scheduled",
        "created_at": NOW, "updated_at": NOW,
    }


def participant():
    return {
        "id": PID, "interview_id": IID, "user_id": "88888888-8888-4888-8888-888888888888",
        "external_name": None, "external_email": None, "participant_role": "interviewer",
        "participation_status": "attended", "evaluation_score": None, "feedback": None,
        "recommendation": None, "evaluation_submitted_at": None,
        "created_at": NOW, "updated_at": NOW,
    }


class Result:
    def __init__(self, data, count=None):
        self.data, self.count = data, count


class FakeDB:
    def __init__(self):
        self.rows = {
            "candidates": [candidate()], "vacancies": [vacancy()],
            "applications": [application()], "interviews": [interview()],
            "interview_participants": [participant()],
            "candidate_access_scopes": [{
                "id": SCOPE_ID, "candidate_id": CID, "sbu_id": SBU,
                "department_id": DEPT, "assigned_at": NOW, "revoked_at": None,
            }],
        }
        self.calls = []
        self.fail_code = None
        self.fail_message = "mock database failure"

    def table(self, name):
        return Query(self, name)

    def rpc(self, name, params):
        self.calls.append(("rpc", name, deepcopy(params)))
        return RPC(self, name)


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters, self.action, self.payload = [], "select", None
        self.start = self.end = self.max_rows = None

    def select(self, columns, **kwargs):
        self.db.calls.append(("select", self.table, columns, kwargs))
        return self

    def eq(self, column, value): self.filters.append(("eq", column, value)); return self
    def or_(self, value): self.filters.append(("or", value)); return self
    def order(self, *_args, **_kwargs): return self
    def range(self, start, end): self.start, self.end = start, end; return self
    def limit(self, n): self.max_rows = n; return self
    def insert(self, payload): self.action, self.payload = "insert", deepcopy(payload); return self
    def update(self, payload): self.action, self.payload = "update", deepcopy(payload); return self

    async def execute(self):
        if self.db.fail_code:
            raise APIError({"code": self.db.fail_code, "message": self.db.fail_message})
        self.db.calls.append((self.action, self.table, deepcopy(self.payload), list(self.filters)))
        rows = self.db.rows.get(self.table, [])
        if self.action == "insert":
            result = {**rows[0], **self.payload, "id": rows[0]["id"]}
            rows.insert(0, result)
            return Result([deepcopy(result)], 1)
        if self.action == "update":
            for row in rows:
                row.update(self.payload)
            return Result([deepcopy(rows[0])], 1)
        if self.max_rows:
            rows = rows[:self.max_rows]
        if self.start is not None:
            rows = rows[self.start:self.end + 1]
        return Result(deepcopy(rows), len(self.db.rows.get(self.table, [])))


class RPC:
    def __init__(self, db, name): self.db, self.name = db, name
    async def execute(self):
        if self.db.fail_code:
            raise APIError({"code": self.db.fail_code, "message": self.db.fail_message})
        if self.name == "create_candidate":
            return Result(CID)
        if self.name == "assign_candidate_scope":
            return Result(SCOPE_ID)
        return Result(True)


@pytest.fixture
def client():
    db = FakeDB()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "recruitment_officer"}]
    app.dependency_overrides[get_current_app_user] = lambda: {
        "id": str(uuid4()), "profile_id": None, "account_status": "active"
    }
    with TestClient(app) as tc:
        tc.fake_db = db
        yield tc
    app.dependency_overrides.clear()


def candidate_create():
    return {
        "sbu_id": SBU, "department_id": DEPT, "first_name": "Katherine",
        "last_name": "Johnson", "email": "kj@example.test", "gender": "female",
        "years_of_experience": "3.50", "additional_information": {"source_note": "test"},
    }


def test_candidate_list_search_pagination_filters_and_sensitive_fields(client):
    response = client.get("/api/v1/recruitment/candidates?limit=5&offset=0&search=katherine&candidate_status=new")
    assert response.status_code == 200
    assert response.json()["items"][0]["candidate_number"] == "CAN-2026-00001"
    assert "national_id" not in response.json()["items"][0]
    assert "passport_number" not in response.json()["items"][0]
    assert any(call[0] == "select" and call[1] == "candidates" and "national_id" not in call[2]
               for call in client.fake_db.calls)
    assert not any(call[1] == "candidate_number_counters" for call in client.fake_db.calls)


def test_candidate_detail_create_rpc_exact_parameters_and_candidate_number(client):
    assert client.get(f"/api/v1/recruitment/candidates/{CID}").status_code == 200
    response = client.post("/api/v1/recruitment/candidates", json=candidate_create())
    assert response.status_code == 201
    assert response.json()["candidate_number"] == "CAN-2026-00001"
    call = next(call for call in client.fake_db.calls if call[0] == "rpc")
    assert call[1] == "create_candidate"
    assert set(call[2]) == {
        "p_sbu_id", "p_department_id", "p_first_name", "p_last_name", "p_middle_name",
        "p_email", "p_phone", "p_alternative_phone", "p_date_of_birth", "p_gender",
        "p_national_id", "p_passport_number", "p_residential_address", "p_city",
        "p_country_code", "p_current_employer", "p_current_job_title",
        "p_highest_qualification", "p_years_of_experience", "p_source", "p_notes",
        "p_additional_information",
    }
    assert not any(call[0] in {"insert", "update"} and call[1] in {"candidates", "candidate_number_counters"}
                   for call in client.fake_db.calls)


def test_candidate_validation_protected_fields_and_scope_denial(client):
    assert client.get("/api/v1/recruitment/candidates/not-a-uuid").status_code == 422
    body = candidate_create(); body["email"] = "not-an-email"
    assert client.post("/api/v1/recruitment/candidates", json=body).status_code == 422
    assert client.patch(f"/api/v1/recruitment/candidates/{CID}", json={"candidate_number": "fake"}).status_code == 422
    client.fake_db.fail_code = "P0001"
    client.fake_db.fail_message = "You do not have access to this SBU and department"
    response = client.post("/api/v1/recruitment/candidates", json=candidate_create())
    assert response.status_code == 403


def test_candidate_scope_reads_and_rpc_writes(client):
    listed = client.get(f"/api/v1/recruitment/candidates/{CID}/scopes")
    assert listed.status_code == 200
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "hr_manager"}]
    body = {"sbu_id": SBU, "department_id": DEPT}
    assigned = client.post(f"/api/v1/recruitment/candidates/{CID}/scopes", json=body)
    assert assigned.status_code == 201
    call = next(call for call in client.fake_db.calls if call[0] == "rpc")
    assert call[1] == "assign_candidate_scope"
    assert call[2] == {"p_candidate_id": CID, "p_sbu_id": SBU, "p_department_id": DEPT}
    deleted = client.delete(f"/api/v1/recruitment/candidate-scopes/{SCOPE_ID}")
    assert deleted.status_code == 204
    revoke = [call for call in client.fake_db.calls if call[0] == "rpc"][-1]
    assert revoke[1:] == ("revoke_candidate_scope", {"p_scope_id": SCOPE_ID})
    assert not any(call[0] in {"insert", "update", "delete"} and call[1] == "candidate_access_scopes"
                   for call in client.fake_db.calls)


def test_vacancy_list_create_update_and_filter(client):
    listed = client.get(f"/api/v1/recruitment/vacancies?sbu_id={SBU}&vacancy_status=draft")
    assert listed.status_code == 200
    assert client.get(f"/api/v1/recruitment/vacancies/{VID}").status_code == 200
    body = {
        "vacancy_code": "VAC-002", "title": "Engineer", "sbu_id": SBU,
        "department_id": DEPT, "opening_date": "2026-06-01",
    }
    assert client.post("/api/v1/recruitment/vacancies", json=body).status_code == 201
    assert client.patch(f"/api/v1/recruitment/vacancies/{VID}", json={"vacancy_status": "published"}).status_code == 200
    assert client.patch(f"/api/v1/recruitment/vacancies/{VID}", json={"vacancy_code": "CHANGED"}).status_code == 422
    bad_dates = {**body, "closing_date": "2026-05-01"}
    assert client.post("/api/v1/recruitment/vacancies", json=bad_dates).status_code == 422
    assert client.patch(f"/api/v1/recruitment/vacancies/{VID}", json={"vacancy_status": None}).status_code == 422


def test_application_create_and_status_update(client):
    body = {"application_number": "APP-002", "candidate_id": CID, "vacancy_id": VID}
    response = client.post("/api/v1/recruitment/applications", json=body)
    assert response.status_code == 201
    assert "application_status" not in response.request.content.decode()
    assert response.json()["application_status"] == "submitted"
    assert client.get(f"/api/v1/recruitment/applications?candidate_id={CID}&application_status=submitted").status_code == 200
    assert client.get(f"/api/v1/recruitment/applications/{AID}").status_code == 200
    assert client.patch(f"/api/v1/recruitment/applications/{AID}/status", json={"application_status": "shortlisted"}).status_code == 200
    assert "cv_file_path" not in response.json()
    assert "ai_assessment" not in response.json()
    assert client.patch(f"/api/v1/recruitment/applications/{AID}/status", json={"application_status": "not_a_status"}).status_code == 422


def test_interview_scheduling_participants_attendance_and_feedback_rpc(client):
    start = "2026-06-03T10:00:00+03:00"
    create = {
        "application_id": AID, "interview_type": "virtual", "scheduled_start": start,
        "interview_title": "Technical interview",
    }
    assert client.post("/api/v1/recruitment/interviews", json=create).status_code == 201
    assert client.get(f"/api/v1/recruitment/interviews?application_id={AID}").status_code == 200
    assert client.get(f"/api/v1/recruitment/interviews/{IID}").status_code == 200
    assert client.patch(f"/api/v1/recruitment/interviews/{IID}", json={"interview_status": "rescheduled"}).status_code == 200
    assert client.post(f"/api/v1/recruitment/interviews/{IID}/participants", json={"user_id": "88888888-8888-4888-8888-888888888888"}).status_code == 201
    assert client.patch(f"/api/v1/recruitment/interviews/{IID}/participants/{PID}/attendance", json={"participation_status": "attended"}).status_code == 200
    assert client.get(f"/api/v1/recruitment/interviews/{IID}/participants").status_code == 200
    feedback = {"evaluation_score": "88.50", "feedback": "Strong evidence", "recommendation": "recommend"}
    response = client.post(f"/api/v1/recruitment/interview-participants/{PID}/feedback", json=feedback)
    assert response.status_code == 200
    call = next(call for call in client.fake_db.calls if call[0] == "rpc")
    assert call[1] == "submit_interview_feedback"
    assert call[2] == {
        "p_participant_id": PID, "p_evaluation_score": "88.50",
        "p_feedback": "Strong evidence", "p_recommendation": "recommend",
    }
    assert response.json() == {"submitted": True}


def test_interview_date_and_participant_identity_validation(client):
    bad = {"application_id": AID, "interview_type": "virtual", "scheduled_start": "2026-06-03T10:00:00"}
    assert client.post("/api/v1/recruitment/interviews", json=bad).status_code == 422
    bad_participant = {"user_id": "88888888-8888-4888-8888-888888888888", "external_name": "External"}
    assert client.post(f"/api/v1/recruitment/interviews/{IID}/participants", json=bad_participant).status_code == 422


def test_role_denial_rls_and_rpc_feedback_error_mapping(client):
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "hr_officer"}]
    assert client.post("/api/v1/recruitment/vacancies", json={
        "vacancy_code": "VAC-X", "title": "Role gate", "sbu_id": SBU, "department_id": DEPT,
    }).status_code == 403
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "recruitment_officer"}]
    client.fake_db.fail_code = "42501"
    denied = client.patch(f"/api/v1/recruitment/candidates/{CID}", json={"first_name": "Changed"})
    assert denied.status_code == 403
    client.fake_db.fail_code = "P0001"
    client.fake_db.fail_message = "No eligible attended interview assignment found for this user"
    feedback = client.post(f"/api/v1/recruitment/interview-participants/{PID}/feedback", json={"feedback": "Submitted"})
    assert feedback.status_code == 403
    assert feedback.json()["error"]["code"] == "forbidden"


def test_unauthenticated_recruitment_request_is_rejected(client):
    app.dependency_overrides.clear()
    response = TestClient(app).get("/api/v1/recruitment/candidates")
    assert response.status_code == 401
