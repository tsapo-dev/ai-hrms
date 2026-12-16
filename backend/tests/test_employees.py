from copy import deepcopy
from datetime import date
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.core.dependencies import get_active_user_roles, get_current_app_user, get_db
from app.main import app


PROFILE_ID = "11111111-1111-4111-8111-111111111111"
POSITION_ID = "22222222-2222-4222-8222-222222222222"
DEPARTMENT_ID = "33333333-3333-4333-8333-333333333333"
SBU_ID = "44444444-4444-4444-8444-444444444444"
NOW = "2026-01-01T00:00:00+00:00"


def profile():
    return {
        "id": PROFILE_ID, "employee_number": "TSG-0001", "first_name": "Ada",
        "surname": "Lovelace", "other_names": None, "date_of_birth": None,
        "gender": None, "email": "ada@example.test", "phone": None,
        "residential_address": None, "emergency_contact_name": None,
        "emergency_contact_phone": None, "emergency_contact_relationship": None,
        "hire_date": "2020-01-01", "employment_status": "active",
        "profile_photo_path": None, "is_active": True, "created_at": NOW,
        "updated_at": NOW,
    }


def assignment():
    return {
        "id": str(uuid4()), "position_id": POSITION_ID,
        "start_date": "2020-01-01", "end_date": None,
        "assignment_status": "active",
        "positions": {
            "id": POSITION_ID, "title": "Analyst", "sbu_id": SBU_ID,
            "department_id": DEPARTMENT_ID,
            "sbus": {"id": SBU_ID, "name": "Tsapo Group", "cluster_id": None},
            "departments": {"id": DEPARTMENT_ID, "name": "Operations"},
        },
    }


class Result:
    def __init__(self, data, count=None):
        self.data, self.count = data, count


class FakeDB:
    def __init__(self):
        self.calls = []
        self.profile = profile()
        self.profile["employee_assignments"] = [assignment()]
        self.assignment = assignment()
        self.fail_code = None
        self.fail_message = "mock denial"
        self.hide_profile_update = False

    def table(self, name):
        return Query(self, name)

    def rpc(self, name, params):
        self.calls.append(("rpc", name, deepcopy(params)))
        return RPC(self, name, params)


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters, self.action, self.payload = [], "select", None
        self.start = self.end = None

    def select(self, columns, **kwargs):
        self.db.calls.append(("select", self.table, columns, kwargs))
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value)); return self

    def neq(self, column, value):
        self.filters.append(("neq", column, value)); return self

    def or_(self, value):
        self.filters.append(("or", value)); return self

    def order(self, *_args, **_kwargs): return self
    def range(self, start, end): self.start, self.end = start, end; return self
    def limit(self, _limit): return self
    def update(self, payload): self.action, self.payload = "update", deepcopy(payload); return self

    async def execute(self):
        if self.db.fail_code:
            raise APIError({"code": self.db.fail_code, "message": self.db.fail_message})
        self.db.calls.append((self.action, self.table, deepcopy(self.payload), list(self.filters)))
        if self.table == "profiles":
            if self.action == "update":
                if self.db.hide_profile_update:
                    return Result([], count=0)
                self.db.profile.update(self.payload)
            return Result([deepcopy(self.db.profile)], count=1)
        if self.table == "employee_assignments":
            return Result([deepcopy(self.db.assignment)], count=1)
        return Result([])


class RPC:
    def __init__(self, db, name, params): self.db, self.name, self.params = db, name, params
    async def execute(self):
        if self.db.fail_code:
            raise APIError({"code": self.db.fail_code, "message": self.db.fail_message})
        return Result(str(uuid4()))


@pytest.fixture
def client():
    db = FakeDB()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_active_user_roles] = lambda: [
        {"role_code": "hr_manager"}
    ]
    app.dependency_overrides[get_current_app_user] = lambda: {
        "id": str(uuid4()), "profile_id": None, "account_status": "active"
    }
    with TestClient(app) as test_client:
        test_client.fake_db = db
        yield test_client
    app.dependency_overrides.clear()


def registration_body():
    return {
        "employee_number": "TSG-0002", "first_name": "Grace", "surname": "Hopper",
        "hire_date": "2026-01-01", "position_id": POSITION_ID,
        "national_id": "ID-002",
    }


def test_employee_list_pagination_search_and_filters(client):
    response = client.get(
        "/api/v1/employees?limit=10&offset=20&search=ada&sbu_id=" + SBU_ID
        + "&employment_status=active&active_employment=true"
    )
    assert response.status_code == 200
    assert response.json()["limit"] == 10
    assert response.json()["offset"] == 20
    assert response.json()["items"][0]["current_employment"]["position_title"] == "Analyst"
    selects = [call for call in client.fake_db.calls if call[0] == "select"]
    assert selects[0][1] == "profiles"
    assert "employee_assignments!employee_assignments_profile_id_fkey!inner" in selects[0][2]
    assert "employee_assignments.positions.sbu_id" in str(
        [call for call in client.fake_db.calls if call[0] == "select"]
    )


def test_employee_detail_and_employment_history(client):
    detail = client.get(f"/api/v1/employees/{PROFILE_ID}")
    history = client.get(f"/api/v1/employees/{PROFILE_ID}/employment-history")
    assert detail.status_code == history.status_code == 200
    assert detail.json()["current_employment"]["department_name"] == "Operations"
    assert history.json()[0]["assignment_status"] == "active"


def test_registration_uses_exact_rpc_arguments_without_direct_inserts(client):
    response = client.post("/api/v1/employees", json=registration_body())
    assert response.status_code == 201
    call = next(item for item in client.fake_db.calls if item[0] == "rpc")
    assert call[1] == "register_employee"
    assert set(call[2]) == {
        "p_employee_number", "p_first_name", "p_surname", "p_hire_date",
        "p_position_id", "p_other_names", "p_date_of_birth", "p_gender",
        "p_national_id", "p_passport_number", "p_email", "p_phone",
        "p_residential_address", "p_emergency_contact_name",
        "p_emergency_contact_phone", "p_emergency_contact_relationship",
        "p_profile_photo_path", "p_reporting_manager_id", "p_notes",
    }
    assert not any(item[0] in {"insert", "update"} and item[1] == "employee_assignments"
                   for item in client.fake_db.calls)


def test_registration_forwards_optional_reporting_manager_and_notes(client):
    manager_id = str(uuid4())
    body = registration_body()
    body.update({"reporting_manager_id": manager_id, "notes": "Initial assignment note"})

    response = client.post("/api/v1/employees", json=body)

    assert response.status_code == 201
    call = next(item for item in client.fake_db.calls if item[0] == "rpc")
    assert call[2]["p_reporting_manager_id"] == manager_id
    assert call[2]["p_notes"] == "Initial assignment note"


def test_registration_validation_and_missing_protected_fields(client):
    missing_id = registration_body(); missing_id.pop("national_id")
    assert client.post("/api/v1/employees", json=missing_id).status_code == 422
    body = registration_body(); body["id"] = str(uuid4())
    assert client.post("/api/v1/employees", json=body).status_code == 422


def test_duplicate_registration_identifier_returns_conflict(client):
    client.fake_db.fail_code = "23505"

    response = client.post("/api/v1/employees", json=registration_body())

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"


def test_inactive_or_invalid_position_is_rejected_by_database_function(client):
    client.fake_db.fail_code = "P0001"
    client.fake_db.fail_message = "The selected position does not exist or is inactive."

    response = client.post("/api/v1/employees", json=registration_body())

    assert response.status_code == 422


def test_profile_update_rejects_self_and_protected_fields(client):
    self_id = str(uuid4())
    app.dependency_overrides[get_current_app_user] = lambda: {
        "id": str(uuid4()), "profile_id": self_id, "account_status": "active"
    }
    assert client.patch(f"/api/v1/employees/{self_id}", json={"first_name": "Changed"}).status_code == 403
    assert client.patch(f"/api/v1/employees/{PROFILE_ID}", json={"employee_number": "X"}).status_code == 422
    response = client.patch(f"/api/v1/employees/{PROFILE_ID}", json={"first_name": "Augusta"})
    assert response.status_code == 200
    assert not any(item[0] in {"insert", "update"} and item[1] == "employee_assignments"
                   for item in client.fake_db.calls)


def test_super_administrator_cannot_update_own_linked_profile(client):
    self_id = str(uuid4())
    app.dependency_overrides[get_active_user_roles] = lambda: [
        {"role_code": "super_administrator"}
    ]
    app.dependency_overrides[get_current_app_user] = lambda: {
        "id": str(uuid4()), "profile_id": self_id, "account_status": "active"
    }

    response = client.patch(
        f"/api/v1/employees/{self_id}", json={"first_name": "Changed"}
    )

    assert response.status_code == 403
    assert not any(item[0] == "update" and item[1] == "profiles"
                   for item in client.fake_db.calls)


def test_hr_profile_update_respects_database_scope_filter(client):
    client.fake_db.hide_profile_update = True

    response = client.patch(
        f"/api/v1/employees/{PROFILE_ID}", json={"first_name": "Changed"}
    )

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
    assert client.fake_db.profile["first_name"] == "Ada"


def test_transfer_uses_exact_rpc_and_parameters_only(client):
    body = {
        "new_position_id": POSITION_ID, "transfer_date": "2026-02-01",
        "transfer_reason": "Organisational change", "reporting_manager_id": None,
        "notes": "Approved",
    }
    response = client.post(f"/api/v1/employees/{PROFILE_ID}/transfers", json=body)
    assert response.status_code == 201
    call = next(item for item in client.fake_db.calls if item[0] == "rpc")
    assert call[1] == "transfer_employee"
    assert set(call[2]) == {
        "p_profile_id", "p_new_position_id", "p_transfer_date",
        "p_transfer_reason", "p_reporting_manager_id", "p_notes",
    }
    assert call[2]["p_profile_id"] == PROFILE_ID
    assert not any(item[0] in {"insert", "update"} and item[1] == "employee_assignments"
                   for item in client.fake_db.calls)


def test_role_denial_and_database_error_format(client):
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "employee"}]
    assert client.post("/api/v1/employees", json=registration_body()).status_code == 403
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "hr_manager"}]
    client.fake_db.fail_code = "42501"
    response = client.get(f"/api/v1/employees/{PROFILE_ID}")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"


def test_rpc_scope_denial_is_forbidden(client):
    client.fake_db.fail_code = "P0001"
    client.fake_db.fail_message = "You do not have access to register employees in this SBU and department."
    response = client.post("/api/v1/employees", json=registration_body())
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"


def test_unauthenticated_employee_request_is_rejected(client):
    app.dependency_overrides.clear()
    response = TestClient(app).get("/api/v1/employees")
    assert response.status_code == 401
