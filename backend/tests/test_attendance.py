import asyncio
from copy import deepcopy
from datetime import date
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError
from pydantic import SecretStr

from app.core import database
from app.core.dependencies import get_active_user_roles, get_db
from app.main import app


EMPLOYEE = "11111111-1111-4111-8111-111111111111"
ATTENDANCE_ID = "22222222-2222-4222-8222-222222222222"
SBU = "33333333-3333-4333-8333-333333333333"
DEPARTMENT = "44444444-4444-4444-8444-444444444444"
NOW = "2026-06-01T08:00:00+03:00"


def assignment_row():
    return {
        "id": "55555555-5555-4555-8555-555555555555",
        "assignment_status": "active", "end_date": None,
        "positions": {
            "id": "66666666-6666-4666-8666-666666666666", "title": "Analyst",
            "sbu_id": SBU, "department_id": DEPARTMENT,
            "sbus": {"id": SBU, "name": "Tsapo Operations", "cluster_id": "77777777-7777-4777-8777-777777777777"},
            "departments": {"id": DEPARTMENT, "name": "Operations"},
        },
    }


def attendance_row():
    return {
        "id": ATTENDANCE_ID, "profile_id": EMPLOYEE, "attendance_date": "2026-06-01",
        "clock_in": NOW, "clock_out": None, "clocking_method": "manual",
        "attendance_status": "late", "late_minutes": 12,
        "early_departure_minutes": 0, "overtime_minutes": 0,
        "correction_status": "none", "corrected_at": None,
        "created_at": NOW, "updated_at": NOW,
        "profiles": {
            "id": EMPLOYEE, "employee_number": "TSG-001", "first_name": "Ada",
            "surname": "Lovelace", "employee_assignments": [assignment_row()],
        },
    }


class Result:
    def __init__(self, data, count=None):
        self.data, self.count = data, count


class FakeDB:
    def __init__(self):
        self.rows = {"attendance": [attendance_row()], "employee_assignments": [assignment_row()]}
        self.calls = []
        self.fail_code = None
        self.fail_message = "mock database error"

    def table(self, name):
        return Query(self, name)


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters, self.action, self.payload = [], "select", None
        self.start = self.end = self.limit_value = None
        self.columns = None

    def select(self, columns, **kwargs):
        self.columns = columns
        self.db.calls.append(("select", self.table, columns, kwargs))
        return self

    def eq(self, column, value): self.filters.append(("eq", column, value)); return self
    def gte(self, column, value): self.filters.append(("gte", column, value)); return self
    def lte(self, column, value): self.filters.append(("lte", column, value)); return self
    def is_(self, column, value): self.filters.append(("is", column, value)); return self
    def order(self, *_args, **_kwargs): return self
    def range(self, start, end): self.start, self.end = start, end; return self
    def limit(self, value): self.limit_value = value; return self
    def insert(self, payload): self.action, self.payload = "insert", deepcopy(payload); return self

    async def execute(self):
        if self.db.fail_code:
            raise APIError({"code": self.db.fail_code, "message": self.db.fail_message})
        self.db.calls.append((self.action, self.table, deepcopy(self.payload), list(self.filters)))
        rows = self.db.rows.get(self.table, [])
        if self.action == "insert":
            new = {**rows[0], **self.payload, "id": rows[0]["id"]}
            return Result([deepcopy(new)], 1)
        matching = []
        for row in rows:
            okay = True
            for kind, field, value in self.filters:
                if "." in field:
                    continue
                actual = row.get(field)
                if kind == "eq" and actual != value: okay = False
                if kind == "gte" and str(actual) < str(value): okay = False
                if kind == "lte" and str(actual) > str(value): okay = False
            if okay: matching.append(row)
        count = len(matching)
        if self.limit_value is not None:
            matching = matching[:self.limit_value]
        if self.start is not None:
            matching = matching[self.start:self.end + 1]
        return Result(deepcopy(matching), count)


@pytest.fixture
def client():
    db = FakeDB()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "hr_manager"}]
    with TestClient(app) as tc:
        tc.fake_db = db
        yield tc
    app.dependency_overrides.clear()


def create_body():
    return {
        "profile_id": EMPLOYEE, "attendance_date": "2026-06-02",
        "clock_in": "2026-06-02T08:10:00+03:00", "clock_out": "2026-06-02T17:00:00+03:00",
        "clocking_method": "manual", "attendance_status": "late",
        "late_minutes": 10, "early_departure_minutes": 0, "overtime_minutes": 0,
    }


def test_attendance_list_pagination_filters_and_org_scope_filters(client):
    response = client.get(
        f"/api/v1/attendance?limit=10&offset=0&employee_id={EMPLOYEE}"
        f"&date_from=2026-06-01&date_to=2026-06-30&attendance_status=late&sbu_id={SBU}"
        f"&department_id={DEPARTMENT}"
    )
    assert response.status_code == 200
    assert response.json()["items"][0]["employee"]["employee_number"] == "TSG-001"
    assert response.json()["items"][0]["current_organisation"]["department_name"] == "Operations"
    calls = [call for call in client.fake_db.calls if call[0] == "select" and call[1] == "attendance"]
    assert "profiles.employee_assignments.positions.sbu_id" in str(calls)
    assert "attendance_date" in str(calls)


def test_attendance_detail_and_404_when_rls_hides_record(client):
    assert client.get(f"/api/v1/attendance/{ATTENDANCE_ID}").status_code == 200
    client.fake_db.rows["attendance"] = []
    response = client.get(f"/api/v1/attendance/{ATTENDANCE_ID}")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_hr_records_attendance_without_client_generated_or_audit_fields(client):
    body = create_body()
    body["id"] = str(uuid4())
    assert client.post("/api/v1/attendance", json=body).status_code == 422
    body.pop("id")
    response = client.post("/api/v1/attendance", json=body)
    assert response.status_code == 201
    insert = next(call for call in client.fake_db.calls if call[0] == "insert")
    assert insert[1] == "attendance"
    assert not {"id", "original_clock_in", "original_clock_out", "correction_history", "corrected_by", "corrected_at", "created_at", "updated_at"} & set(insert[2])
    assert not any(call[1] == "candidate_number_counters" for call in client.fake_db.calls)
    assert not any(call[0] == "rpc" for call in client.fake_db.calls)
    assert not any(call[0] in {"sql", "execute_sql"} for call in client.fake_db.calls)


def test_attendance_insert_validates_times_minutes_status_and_date_range(client):
    body = create_body()
    body["clock_out"] = "2026-06-02T07:00:00+03:00"
    assert client.post("/api/v1/attendance", json=body).status_code == 422
    body = create_body(); body["clock_in"] = "2026-06-02T08:10:00"
    assert client.post("/api/v1/attendance", json=body).status_code == 422
    body = create_body(); body["late_minutes"] = -1
    assert client.post("/api/v1/attendance", json=body).status_code == 422
    body = create_body(); body["attendance_status"] = "working_from_home"
    assert client.post("/api/v1/attendance", json=body).status_code == 422
    assert client.get("/api/v1/attendance?date_from=2026-06-30&date_to=2026-06-01").status_code == 422
    assert client.get("/api/v1/attendance/not-a-uuid").status_code == 422


def test_attendance_write_requires_hr_role_and_database_scope(client):
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "employee"}]
    assert client.post("/api/v1/attendance", json=create_body()).status_code == 403
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "super_administrator"}]
    assert client.post("/api/v1/attendance", json=create_body()).status_code == 201
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "hr_officer"}]
    client.fake_db.fail_code = "42501"
    response = client.post("/api/v1/attendance", json=create_body())
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"


def test_duplicate_attendance_uses_database_unique_constraint_response(client):
    client.fake_db.fail_code = "23505"
    response = client.post("/api/v1/attendance", json=create_body())
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"


def test_attendance_summary_counts_only_actual_record_statuses(client):
    response = client.get(f"/api/v1/attendance/summary?employee_id={EMPLOYEE}&date_from=2026-06-01&date_to=2026-06-30")
    assert response.status_code == 200
    assert response.json()["total_records"] == 1
    assert response.json()["by_status"]["late"] == 1
    assert response.json()["by_status"]["present"] == 0


def test_no_employee_clock_in_out_or_attendance_correction_route_is_exposed(client):
    paths = app.openapi()["paths"]
    assert "/api/v1/attendance/clock-in" not in paths
    assert "/api/v1/attendance/clock-out" not in paths
    assert not any("shift" in path or "timesheet" in path for path in paths)
    assert "patch" not in paths[f"/api/v1/attendance/{{attendance_id}}"]
    assert client.post("/api/v1/attendance/clock-in", json={}).status_code == 405


def test_attendance_api_uses_user_token_and_publishable_key_without_service_role(monkeypatch):
    captured = {}
    async def fake_create_async_client(*, supabase_url, supabase_key, options):
        captured["url"] = supabase_url
        captured["key"] = supabase_key
        captured["headers"] = options.headers
        return object()

    monkeypatch.setattr(database, "settings", SimpleNamespace(
        SUPABASE_URL="https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY=SecretStr("publishable-test-key"),
    ))
    monkeypatch.setattr(database, "create_async_client", fake_create_async_client)

    async def run():
        async for _client in database.get_authenticated_db("mock-user-access-token"):
            break

    asyncio.run(run())
    assert captured["key"] == "publishable-test-key"
    assert "service_role" not in captured["key"]
    assert captured["headers"]["Authorization"] == "Bearer mock-user-access-token"
