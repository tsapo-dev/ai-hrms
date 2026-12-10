from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient

from app.core.dependencies import get_current_app_user, get_current_user, get_db
from app.main import app


@dataclass
class QueryResponse:
    data: list[dict]


class MockQuery:
    def __init__(self, table, assignments):
        self.table = table
        self.assignments = assignments
        self.filters = []

    def select(self, _columns):
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def is_(self, column, value):
        self.filters.append(("is", column, value))
        return self

    async def execute(self):
        if self.table != "user_roles":
            return QueryResponse([])
        requested_user_id = next(
            (value for kind, column, value in self.filters if kind == "eq" and column == "user_id"),
            None,
        )
        self.assignments.append((requested_user_id, list(self.filters)))
        rows = [
            {
                "id": "assignment-own",
                "assigned_at": "2026-01-01T00:00:00+00:00",
                "user_id": "app-super-user",
                "roles": {
                    "id": "aaaaaaaa-0000-4000-8000-000000000001",
                    "role_code": "super_administrator",
                    "role_name": "Super Administrator",
                    "is_active": True,
                },
            },
            {
                "id": "assignment-ordinary",
                "assigned_at": "2026-01-01T00:00:00+00:00",
                "user_id": "app-ordinary-user",
                "roles": {
                    "id": "aaaaaaaa-0000-4000-8000-000000000002",
                    "role_code": "employee",
                    "role_name": "Employee",
                    "is_active": True,
                },
            },
            {
                "id": "assignment-other",
                "assigned_at": "2026-01-02T00:00:00+00:00",
                "user_id": "some-other-user",
                "roles": {
                    "id": "role-private",
                    "role_code": "private_role",
                    "role_name": "Private Role",
                    "is_active": True,
                },
            },
        ]
        return QueryResponse([row for row in rows if row["user_id"] == requested_user_id])


class MockDB:
    def __init__(self):
        self.role_queries = []

    def table(self, table_name):
        return MockQuery(table_name, self.role_queries)


@pytest.fixture(autouse=True)
def clear_dependency_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


def test_protected_endpoint_requires_authentication():
    with TestClient(app) as client:
        response = client.get("/api/v1/users/me/roles")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize("super_admin", [False, True])
def test_me_roles_are_scoped_even_for_super_administrator(super_admin):
    db = MockDB()
    app_user_id = "app-super-user" if super_admin else "app-ordinary-user"
    expected_role = "super_administrator" if super_admin else "employee"
    app_user = {
        "id": app_user_id,
        "auth_user_id": f"auth-{app_user_id}",
        "account_status": "active",
    }

    async def mock_db():
        yield db

    async def mock_app_user():
        return app_user

    app.dependency_overrides[get_db] = mock_db
    app.dependency_overrides[get_current_app_user] = mock_app_user

    with TestClient(app) as client:
        response = client.get("/api/v1/users/me/roles")

    assert response.status_code == 200
    assert [role["role_code"] for role in response.json()] == [expected_role]
    assert all(role["role_code"] != "private_role" for role in response.json())
    assert db.role_queries
    user_id, filters = db.role_queries[0]
    assert user_id == app_user_id
    assert ("eq", "user_id", app_user_id) in filters


def test_validation_errors_use_consistent_envelope_and_hide_input():
    async def mock_db():
        yield None

    async def mock_claims():
        return {"sub": "auth-user"}

    app.dependency_overrides[get_db] = mock_db
    app.dependency_overrides[get_current_user] = mock_claims

    with TestClient(app) as client:
        response = client.get("/api/v1/employees/not-a-uuid")

    assert response.status_code == 422
    body = response.json()
    assert set(body) == {"error"}
    assert body["error"]["code"] == "validation_error"
    assert body["error"]["message"] == "Request validation failed"
    assert body["error"]["details"]
    assert all("input" not in issue for issue in body["error"]["details"])
