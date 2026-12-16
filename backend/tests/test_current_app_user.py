from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient

from app.core.dependencies import get_current_user, get_db
from app.main import app


AUTH_USER_ID = "11111111-1111-4111-8111-111111111111"
OTHER_AUTH_USER_ID = "22222222-2222-4222-8222-222222222222"
APP_USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
NOW = "2026-01-01T00:00:00+00:00"


@dataclass
class QueryResponse:
    data: list[dict]


class MockQuery:
    def __init__(self, db):
        self.db = db
        self.filters = []

    def select(self, _columns):
        return self

    def eq(self, column, value):
        self.filters.append((column, value))
        return self

    def limit(self, _limit):
        return self

    async def execute(self):
        self.db.queries.append(self.filters)
        return QueryResponse(
            [
                row
                for row in self.db.users
                if all(row.get(column) == value for column, value in self.filters)
            ]
        )


class MockDB:
    def __init__(self, users):
        self.users = users
        self.queries = []

    def table(self, table_name):
        assert table_name == "users"
        return MockQuery(self)


@pytest.fixture(autouse=True)
def clear_dependency_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


def account(auth_user_id, account_status="active"):
    return {
        "id": APP_USER_ID,
        "auth_user_id": auth_user_id,
        "profile_id": None,
        "account_status": account_status,
        "last_login_at": None,
        "created_at": NOW,
        "updated_at": NOW,
    }


@pytest.mark.parametrize(
    ("users", "expected_status"),
    [
        ([account(AUTH_USER_ID)], 200),
        ([], 403),
        ([account(AUTH_USER_ID, "suspended")], 403),
        ([account(AUTH_USER_ID, "disabled")], 403),
        ([account(OTHER_AUTH_USER_ID)], 403),
    ],
    ids=["active-linked", "unlinked", "suspended", "disabled", "wrong-auth-uuid"],
)
def test_current_user_requires_active_account_linked_to_verified_auth_subject(
    users, expected_status
):
    db = MockDB(users)

    async def mock_db():
        yield db

    async def mock_claims():
        return {"sub": AUTH_USER_ID}

    app.dependency_overrides[get_db] = mock_db
    app.dependency_overrides[get_current_user] = mock_claims

    with TestClient(app) as client:
        response = client.get("/api/v1/users/me")

    assert response.status_code == expected_status
    assert db.queries == [
        [("auth_user_id", AUTH_USER_ID), ("account_status", "active")]
    ]
    if expected_status == 200:
        assert response.json()["id"] == APP_USER_ID
        assert response.json()["account_status"] == "active"
    else:
        assert response.json()["error"]["code"] == "forbidden"
