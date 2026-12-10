import asyncio
from copy import deepcopy
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError
from pydantic import SecretStr

from app.core import database
from app.core.dependencies import get_active_user_roles, get_current_app_user, get_db
from app.main import app


EMPLOYEE = "11111111-1111-4111-8111-111111111111"
LEAVE_ID = "22222222-2222-4222-8222-222222222222"
DOC_ID = "33333333-3333-4333-8333-333333333333"
OTHER_EMPLOYEE = "44444444-4444-4444-8444-444444444444"
NOW = "2026-06-01T08:00:00+03:00"


def leave_row():
    return {
        "id": LEAVE_ID, "profile_id": EMPLOYEE, "leave_type": "Annual leave",
        "start_date": "2026-07-01", "end_date": "2026-07-05", "leave_days": "5.00",
        "reason": "Family travel", "supporting_document_id": None,
        "approval_status": "pending", "approver_id": None, "approval_date": None,
        "rejection_reason": None, "created_at": NOW, "updated_at": NOW,
        "profiles": {"id": EMPLOYEE, "employee_number": "TSG-001", "first_name": "Ada", "surname": "Lovelace"},
    }


class Result:
    def __init__(self, data, count=None): self.data, self.count = data, count


class FakeDB:
    def __init__(self):
        self.rows = {
            "leave_requests": [leave_row()],
            "documents": [
                {"id": DOC_ID, "profile_id": EMPLOYEE, "candidate_id": None},
                {"id": str(uuid4()), "profile_id": OTHER_EMPLOYEE, "candidate_id": None},
            ],
        }
        self.calls = []
        self.fail_code = None
        self.fail_message = "mock database failure"

    def table(self, name): return Query(self, name)


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters, self.action, self.payload = [], "select", None
        self.start = self.end = self.limit_value = None

    def select(self, columns, **kwargs):
        self.db.calls.append(("select", self.table, columns, kwargs)); return self
    def eq(self, field, value): self.filters.append(("eq", field, value)); return self
    def gte(self, field, value): self.filters.append(("gte", field, value)); return self
    def lte(self, field, value): self.filters.append(("lte", field, value)); return self
    def is_(self, field, value): self.filters.append(("is", field, value)); return self
    def order(self, *_args, **_kwargs): return self
    def range(self, start, end): self.start, self.end = start, end; return self
    def limit(self, value): self.limit_value = value; return self
    def insert(self, payload): self.action, self.payload = "insert", deepcopy(payload); return self
    def update(self, payload): self.action, self.payload = "update", deepcopy(payload); return self

    async def execute(self):
        if self.db.fail_code:
            raise APIError({"code": self.db.fail_code, "message": self.db.fail_message})
        self.db.calls.append((self.action, self.table, deepcopy(self.payload), list(self.filters)))
        rows = self.db.rows.get(self.table, [])
        if self.action == "insert":
            result = {**rows[0], **self.payload, "id": str(uuid4())}
            rows.insert(0, result)
            return Result([deepcopy(result)], 1)
        if self.action == "update":
            for row in rows:
                if all("." in field or row.get(field) == value for kind, field, value in self.filters if kind == "eq"):
                    row.update(self.payload)
                    return Result([deepcopy(row)], 1)
            return Result([], 0)
        matches = []
        for row in rows:
            okay = True
            for kind, field, value in self.filters:
                if "." in field: continue
                actual = row.get(field)
                if kind == "eq" and actual != value: okay = False
                if kind == "gte" and str(actual) < str(value): okay = False
                if kind == "lte" and str(actual) > str(value): okay = False
            if okay: matches.append(row)
        total = len(matches)
        if self.limit_value is not None: matches = matches[:self.limit_value]
        if self.start is not None: matches = matches[self.start:self.end + 1]
        return Result(deepcopy(matches), total)


def app_user(profile_id=EMPLOYEE):
    return {"id": "88888888-8888-4888-8888-888888888888", "profile_id": profile_id, "account_status": "active"}


def roles(*codes):
    return [{"role_code": code} for code in codes]


@pytest.fixture
def client():
    db = FakeDB()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_active_user_roles] = lambda: roles("hr_manager")
    app.dependency_overrides[get_current_app_user] = lambda: app_user()
    with TestClient(app) as tc:
        tc.fake_db = db
        yield tc
    app.dependency_overrides.clear()


def self_payload():
    return {
        "leave_type": "Annual leave", "start_date": "2026-07-01",
        "end_date": "2026-07-05", "leave_days": "5.00", "reason": "Family travel",
    }


def test_leave_list_pagination_employee_type_status_dates_and_org_filters(client):
    response = client.get(
        f"/api/v1/leave-requests?limit=10&offset=0&employee_id={EMPLOYEE}"
        "&leave_type=Annual%20leave&approval_status=pending&date_from=2026-07-02"
        "&date_to=2026-07-10&sbu_id=55555555-5555-4555-8555-555555555555"
        "&department_id=66666666-6666-4666-8666-666666666666"
    )
    assert response.status_code == 200
    assert response.json()["items"][0]["employee"]["employee_number"] == "TSG-001"
    assert response.json()["limit"] == 10
    query = [call for call in client.fake_db.calls if call[0] == "select" and call[1] == "leave_requests"]
    assert "profiles.employee_assignments.positions.sbu_id" in str(query)
    assert "end_date" in str(query) and "start_date" in str(query)


def test_employee_self_service_submission_derives_profile_and_rejects_spoofed_owner(client):
    app.dependency_overrides[get_active_user_roles] = lambda: roles("employee")
    response = client.post("/api/v1/leave-requests/me", json=self_payload())
    assert response.status_code == 201
    insert = next(call for call in client.fake_db.calls if call[0] == "insert")
    assert insert[2]["profile_id"] == EMPLOYEE
    assert not {"id", "approver_id", "approval_date", "created_at", "updated_at", "approval_status"} & set(insert[2])
    spoof = {**self_payload(), "profile_id": OTHER_EMPLOYEE}
    assert client.post("/api/v1/leave-requests/me", json=spoof).status_code == 422
    assert not any(call[0] == "rpc" for call in client.fake_db.calls)


def test_hr_can_create_for_scoped_employee_and_document_must_belong_to_profile(client):
    body = {**self_payload(), "profile_id": EMPLOYEE, "supporting_document_id": DOC_ID}
    response = client.post("/api/v1/leave-requests", json=body)
    assert response.status_code == 201
    insert = next(call for call in client.fake_db.calls if call[0] == "insert")
    assert insert[2]["profile_id"] == EMPLOYEE
    other_doc_id = client.fake_db.rows["documents"][1]["id"]
    body["supporting_document_id"] = other_doc_id
    denied = client.post("/api/v1/leave-requests", json=body)
    assert denied.status_code == 422


def test_leave_detail_and_my_history_are_scoped(client):
    assert client.get(f"/api/v1/leave-requests/{LEAVE_ID}").status_code == 200
    mine = client.get("/api/v1/leave-requests/me")
    assert mine.status_code == 200
    assert mine.json()["items"][0]["profile_id"] == EMPLOYEE
    client.fake_db.rows["leave_requests"] = []
    missing = client.get(f"/api/v1/leave-requests/{LEAVE_ID}")
    assert missing.status_code == 404


def test_hr_patch_allowlist_and_combined_date_validation(client):
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}", json={"reason": "Updated"}).status_code == 200
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}", json={"profile_id": OTHER_EMPLOYEE}).status_code == 422
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}", json={
        "start_date": "2026-08-01",
    }).status_code == 422
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}", json={"approval_status": "approved"}).status_code == 422


def test_hr_approval_and_rejection_use_database_statuses_and_server_actor(client):
    response = client.patch(f"/api/v1/leave-requests/{LEAVE_ID}/decision", json={"approval_status": "approved"})
    assert response.status_code == 200
    update = [call for call in client.fake_db.calls if call[0] == "update"][-1]
    assert update[2]["approval_status"] == "approved"
    assert update[2]["approver_id"] == EMPLOYEE
    assert update[2]["approval_date"]
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}/decision", json={
        "approval_status": "rejected", "rejection_reason": "Insufficient details",
    }).status_code == 200
    rejected = [call for call in client.fake_db.calls if call[0] == "update"][-1]
    assert rejected[2]["rejection_reason"] == "Insufficient details"
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}/decision", json={
        "approval_status": "cancelled",
    }).status_code == 422
    forged = {"approval_status": "approved", "approver_id": OTHER_EMPLOYEE, "approval_date": NOW}
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}/decision", json=forged).status_code == 422


def test_employee_cannot_manage_or_approve_and_rls_remains_authoritative(client):
    app.dependency_overrides[get_active_user_roles] = lambda: roles("employee")
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}/decision", json={"approval_status": "approved"}).status_code == 403
    assert client.patch(f"/api/v1/leave-requests/{LEAVE_ID}", json={"reason": "Changed"}).status_code == 403
    app.dependency_overrides[get_active_user_roles] = lambda: roles("hr_officer")
    client.fake_db.fail_code = "42501"
    response = client.post("/api/v1/leave-requests", json={**self_payload(), "profile_id": OTHER_EMPLOYEE})
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"


def test_validation_database_constraint_errors_and_date_filters(client):
    invalid = {**self_payload(), "end_date": "2026-06-30"}
    assert client.post("/api/v1/leave-requests/me", json=invalid).status_code == 422
    invalid = {**self_payload(), "leave_days": "0"}
    assert client.post("/api/v1/leave-requests/me", json=invalid).status_code == 422
    assert client.get("/api/v1/leave-requests?date_from=2026-08-01&date_to=2026-07-01").status_code == 422
    assert client.get("/api/v1/leave-requests/not-a-uuid").status_code == 422
    client.fake_db.fail_code = "23514"
    constraint_error = client.post("/api/v1/leave-requests/me", json=self_payload())
    assert constraint_error.status_code == 422
    assert constraint_error.json()["error"]["code"] == "constraint_violation"


def test_leave_types_balances_and_unimplemented_workflows_are_not_exposed(client):
    paths = app.openapi()["paths"]
    assert not any("leave-types" in path or "leave-balances" in path for path in paths)
    assert not any("accrual" in path or "carry-forward" in path for path in paths)
    assert not any(path.endswith("/summary") for path in paths if "leave" in path)


def test_leave_requests_preserve_caller_token_and_never_use_service_role(monkeypatch):
    captured = {}

    async def fake_create_async_client(*, supabase_url, supabase_key, options):
        captured["key"] = supabase_key
        captured["headers"] = options.headers
        return object()

    monkeypatch.setattr(database, "settings", SimpleNamespace(
        SUPABASE_URL="https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY=SecretStr("publishable-test-key"),
    ))
    monkeypatch.setattr(database, "create_async_client", fake_create_async_client)

    async def run():
        async for _client in database.get_authenticated_db("mock-leave-user-token"):
            break

    asyncio.run(run())
    assert captured["key"] == "publishable-test-key"
    assert "service_role" not in captured["key"]
    assert captured["headers"]["Authorization"] == "Bearer mock-leave-user-token"
