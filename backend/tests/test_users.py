from copy import deepcopy
from datetime import datetime, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.core.dependencies import get_db, get_current_user
from app.main import app


ADMIN_APP_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
TARGET_APP_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
OTHER_APP_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
ADMIN_AUTH_ID = "11111111-1111-4111-8111-111111111111"
TARGET_AUTH_ID = "22222222-2222-4222-8222-222222222222"
NEW_AUTH_ID = "33333333-3333-4333-8333-333333333333"
OTHER_AUTH_ID = "13131313-1313-4313-8313-131313131313"
PROFILE_ID = "44444444-4444-4444-8444-444444444444"
LINKED_PROFILE_ID = "55555555-5555-4555-8555-555555555555"
CLUSTER_ID = "66666666-6666-4666-8666-666666666666"
INACTIVE_CLUSTER_ID = "77777777-7777-4777-8777-777777777777"
SBU_ID = "88888888-8888-4888-8888-888888888888"
DEPARTMENT_ID = "99999999-9999-4999-8999-999999999999"
ROLE_ADMIN_ID = "10101010-1010-4010-8010-101010101010"
ROLE_EMPLOYEE_ID = "20202020-2020-4020-8020-202020202020"
ROLE_HR_ID = "30303030-3030-4030-8030-303030303030"
ASSIGNMENT_ADMIN_ID = "40404040-4040-4040-8040-404040404040"
ASSIGNMENT_EMPLOYEE_ID = "50505050-5050-4050-8050-505050505050"
SCOPE_ADMIN_ID = "60606060-6060-4060-8060-606060606060"
NOW = "2026-01-01T00:00:00+00:00"


def fixtures():
    return {
        "users": [
            {"id": ADMIN_APP_ID, "auth_user_id": ADMIN_AUTH_ID, "profile_id": None,
             "account_status": "active", "last_login_at": None, "created_at": NOW, "updated_at": NOW},
            {"id": TARGET_APP_ID, "auth_user_id": TARGET_AUTH_ID, "profile_id": None,
             "account_status": "active", "last_login_at": None, "created_at": NOW, "updated_at": NOW},
            {"id": OTHER_APP_ID, "auth_user_id": "12121212-1212-4212-8212-121212121212",
             "profile_id": LINKED_PROFILE_ID, "account_status": "disabled", "last_login_at": None,
             "created_at": NOW, "updated_at": NOW},
        ],
        "roles": [
            {"id": ROLE_ADMIN_ID, "role_code": "super_administrator", "role_name": "Super Administrator", "is_active": True},
            {"id": ROLE_EMPLOYEE_ID, "role_code": "employee", "role_name": "Employee", "is_active": True},
            {"id": ROLE_HR_ID, "role_code": "hr_manager", "role_name": "HR Manager", "is_active": True},
        ],
        "user_roles": [
            {"id": ASSIGNMENT_ADMIN_ID, "user_id": ADMIN_APP_ID, "role_id": ROLE_ADMIN_ID,
             "assigned_at": NOW, "assigned_by": None, "revoked_at": None},
            {"id": ASSIGNMENT_EMPLOYEE_ID, "user_id": TARGET_APP_ID, "role_id": ROLE_EMPLOYEE_ID,
             "assigned_at": NOW, "assigned_by": ADMIN_APP_ID, "revoked_at": None},
        ],
        "user_access_scopes": [
            {"id": SCOPE_ADMIN_ID, "user_id": ADMIN_APP_ID, "scope_type": "company",
             "cluster_id": None, "sbu_id": None, "department_id": None,
             "assigned_at": NOW, "assigned_by": None, "revoked_at": None},
        ],
        "profiles": [
            {"id": PROFILE_ID, "employee_number": "EMP-001", "is_active": True},
            {"id": LINKED_PROFILE_ID, "employee_number": "EMP-002", "is_active": True},
        ],
        "clusters": [
            {"id": CLUSTER_ID, "is_active": True},
            {"id": INACTIVE_CLUSTER_ID, "is_active": False},
        ],
        "sbus": [{"id": SBU_ID, "is_active": True}],
        "departments": [{"id": DEPARTMENT_ID, "is_active": True}],
        "sbu_departments": [{"id": str(uuid4()), "sbu_id": SBU_ID,
                              "department_id": DEPARTMENT_ID, "is_active": True}],
        "auth_users": [ADMIN_AUTH_ID, TARGET_AUTH_ID, NEW_AUTH_ID, OTHER_AUTH_ID],
    }


class QueryResponse:
    def __init__(self, data, count=None):
        self.data = data
        self.count = count


class MockDB:
    def __init__(self):
        self.rows = fixtures()
        self.current_auth_id = ADMIN_AUTH_ID
        self.rpc_calls = []
        self.fail_rpc_code = None

    def table(self, name):
        return MockQuery(self, name)

    def rpc(self, name, params):
        return MockRPC(self, name, params)

    def current_app_user_id(self):
        user = next((row for row in self.rows["users"] if row["auth_user_id"] == self.current_auth_id), None)
        return user["id"] if user else None

    def is_super_admin(self):
        user_id = self.current_app_user_id()
        for assignment in self.rows["user_roles"]:
            if assignment["user_id"] == user_id and assignment["revoked_at"] is None:
                role = next((r for r in self.rows["roles"] if r["id"] == assignment["role_id"]), None)
                if role and role["role_code"] == "super_administrator" and role["is_active"]:
                    return True
        return False

    def rls_visible(self, table, row):
        if table == "users":
            return self.is_super_admin() or row["auth_user_id"] == self.current_auth_id
        if table == "user_roles":
            return self.is_super_admin() or row["user_id"] == self.current_app_user_id()
        if table == "user_access_scopes":
            return self.is_super_admin() or row["user_id"] == self.current_app_user_id()
        if table == "roles":
            return row["is_active"] or self.is_super_admin()
        if table == "profiles":
            return self.is_super_admin()
        return True


class MockQuery:
    def __init__(self, db, table):
        self.db, self.table_name = db, table
        self.filters = []
        self.order_fields = []
        self.start = self.end = self.max_rows = None

    def select(self, _columns, **_kwargs):
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def is_(self, column, value):
        self.filters.append(("is", column, value))
        return self

    def in_(self, column, values):
        self.filters.append(("in", column, set(map(str, values))))
        return self

    def order(self, column, desc=False, **_kwargs):
        self.order_fields.append((column, desc))
        return self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def limit(self, limit):
        self.max_rows = limit
        return self

    def _value(self, row, column):
        if column == "roles.is_active" and self.table_name == "user_roles":
            role = next((item for item in self.db.rows["roles"] if item["id"] == row["role_id"]), None)
            return role["is_active"] if role else None
        return row.get(column)

    def _matches(self, row):
        for kind, column, value in self.filters:
            actual = self._value(row, column)
            if kind == "eq" and actual != value:
                return False
            if kind == "is":
                if value == "null" and actual is not None:
                    return False
                if value != "null" and actual != value:
                    return False
            if kind == "in" and str(actual) not in value:
                return False
        return True

    def _decorate(self, row):
        result = deepcopy(row)
        if self.table_name == "user_roles":
            role = next((item for item in self.db.rows["roles"] if item["id"] == row["role_id"]), None)
            if role:
                result["roles"] = deepcopy(role)
        return result

    async def execute(self):
        rows = [row for row in self.db.rows[self.table_name] if self.db.rls_visible(self.table_name, row) and self._matches(row)]
        for column, desc in reversed(self.order_fields):
            rows.sort(key=lambda row: str(row.get(column) or ""), reverse=desc)
        count = len(rows)
        if self.max_rows is not None:
            rows = rows[:self.max_rows]
        elif self.start is not None:
            rows = rows[self.start:self.end + 1]
        return QueryResponse([self._decorate(row) for row in rows], count)


class MockRPC:
    def __init__(self, db, name, params):
        self.db, self.name, self.params = db, name, params

    async def execute(self):
        self.db.rpc_calls.append((self.name, deepcopy(self.params)))
        if self.db.fail_rpc_code:
            raise APIError({"code": self.db.fail_rpc_code, "message": "mock RPC failure"})
        if not self.db.is_super_admin():
            raise APIError({"code": "42501", "message": "Only a super administrator may do this"})
        now = datetime.now(timezone.utc).isoformat()
        if self.name == "assign_user_role":
            user_id, role_id = self.params["p_user_id"], self.params["p_role_id"]
            target = next((u for u in self.db.rows["users"] if u["id"] == user_id and u["account_status"] == "active"), None)
            role = next((r for r in self.db.rows["roles"] if r["id"] == role_id and r["is_active"]), None)
            if not target or not role or user_id == self.db.current_app_user_id():
                raise APIError({"code": "P0001", "message": "role assignment denied"})
            assignment_id = str(uuid4())
            self.db.rows["user_roles"].append({"id": assignment_id, "user_id": user_id, "role_id": role_id,
                                                "assigned_by": self.db.current_app_user_id(), "assigned_at": now, "revoked_at": None})
            return QueryResponse(assignment_id)
        if self.name == "revoke_user_role":
            row = next((r for r in self.db.rows["user_roles"] if r["id"] == self.params["p_assignment_id"] and r["revoked_at"] is None), None)
            if not row:
                return QueryResponse(False)
            row["revoked_at"] = now
            return QueryResponse(True)
        if self.name == "assign_user_access_scope":
            p = self.params
            user = next((u for u in self.db.rows["users"] if u["id"] == p["p_user_id"] and u["account_status"] == "active"), None)
            if not user:
                raise APIError({"code": "P0001", "message": "target user missing"})
            scope_type, cluster_id, sbu_id, department_id = p["p_scope_type"], p["p_cluster_id"], p["p_sbu_id"], p["p_department_id"]
            valid = (
                (scope_type == "company" and not any((cluster_id, sbu_id, department_id)))
                or (scope_type == "cluster" and cluster_id is not None and sbu_id is None and department_id is None
                    and any(c["id"] == cluster_id and c["is_active"] for c in self.db.rows["clusters"]))
                or (scope_type == "sbu" and sbu_id is not None and cluster_id is None and department_id is None
                    and any(s["id"] == sbu_id and s["is_active"] for s in self.db.rows["sbus"]))
                or (scope_type == "department" and sbu_id is not None and department_id is not None and cluster_id is None
                    and any(rel["sbu_id"] == sbu_id and rel["department_id"] == department_id and rel["is_active"] for rel in self.db.rows["sbu_departments"])
                    and any(s["id"] == sbu_id and s["is_active"] for s in self.db.rows["sbus"])
                    and any(d["id"] == department_id and d["is_active"] for d in self.db.rows["departments"]))
            )
            if not valid:
                raise APIError({"code": "P0001", "message": "invalid scope"})
            scope_id = str(uuid4())
            self.db.rows["user_access_scopes"].append({"id": scope_id, "user_id": p["p_user_id"],
                "scope_type": scope_type, "cluster_id": cluster_id, "sbu_id": sbu_id,
                "department_id": department_id, "assigned_by": self.db.current_app_user_id(),
                "assigned_at": now, "revoked_at": None})
            return QueryResponse(scope_id)
        if self.name == "revoke_user_access_scope":
            row = next((r for r in self.db.rows["user_access_scopes"] if r["id"] == self.params["p_scope_id"] and r["revoked_at"] is None), None)
            if not row:
                return QueryResponse(False)
            row["revoked_at"] = now
            return QueryResponse(True)
        if self.name == "link_employee_login":
            auth_id, profile_id = self.params["p_auth_user_id"], self.params["p_profile_id"]
            if auth_id not in self.db.rows["auth_users"] or not any(p["id"] == profile_id for p in self.db.rows["profiles"]):
                raise APIError({"code": "P0001", "message": "auth account or profile missing"})
            if any(u["auth_user_id"] == auth_id or u["profile_id"] == profile_id for u in self.db.rows["users"]):
                raise APIError({"code": "23505", "message": "unique link"})
            user_id = str(uuid4())
            self.db.rows["users"].append({"id": user_id, "auth_user_id": auth_id, "profile_id": profile_id,
                "account_status": "active", "last_login_at": None, "created_at": now, "updated_at": now})
            return QueryResponse(user_id)
        if self.name == "set_user_account_status":
            user_id = self.params["p_user_id"]
            row = next((u for u in self.db.rows["users"] if u["id"] == user_id), None)
            if row is None or user_id == self.db.current_app_user_id():
                return QueryResponse(False)
            if self.params["p_account_status"] not in {"active", "suspended", "disabled"}:
                raise APIError({"code": "P0001", "message": "invalid status"})
            row["account_status"] = self.params["p_account_status"]
            row["updated_at"] = now
            return QueryResponse(True)
        raise AssertionError(f"Unexpected RPC name: {self.name}")


@pytest.fixture
def api():
    db = MockDB()
    app.dependency_overrides.clear()

    async def db_override():
        yield db

    async def claims_override():
        return {"sub": db.current_auth_id, "role": "authenticated"}

    app.dependency_overrides[get_db] = db_override
    app.dependency_overrides[get_current_user] = claims_override
    with TestClient(app) as client:
        yield client, db
    app.dependency_overrides.clear()


def test_user_list_detail_and_me_hide_auth_identifier(api):
    client, db = api
    page = client.get("/api/v1/users?limit=1&offset=0")
    assert page.status_code == 200
    assert page.json()["total"] == 3
    assert len(page.json()["items"]) == 1
    assert "auth_user_id" not in page.json()["items"][0]

    detail = client.get(f"/api/v1/users/{TARGET_APP_ID}")
    assert detail.status_code == 200
    assert detail.json()["id"] == TARGET_APP_ID
    assert "auth_user_id" not in detail.json()

    me = client.get("/api/v1/users/me")
    assert me.status_code == 200
    assert me.json()["id"] == ADMIN_APP_ID
    assert "auth_user_id" not in me.json()


def test_current_user_roles_and_scopes_are_own_even_for_super_admin(api):
    client, _ = api
    roles = client.get("/api/v1/users/me/roles")
    assert roles.status_code == 200
    assert [r["role_code"] for r in roles.json()] == ["super_administrator"]

    scopes = client.get("/api/v1/users/me/scopes")
    assert scopes.status_code == 200
    assert len(scopes.json()) == 1
    assert scopes.json()[0]["scope_type"] == "company"
    assert "user_id" not in scopes.json()[0]


def test_user_roles_support_multiple_assignment_and_rpc_revocation(api):
    client, db = api
    assign = client.post(f"/api/v1/users/{TARGET_APP_ID}/roles", json={"role_id": ROLE_HR_ID})
    assert assign.status_code == 201
    assert assign.json()["role"]["role_code"] == "hr_manager"
    assert db.rpc_calls[-1] == ("assign_user_role", {"p_user_id": TARGET_APP_ID, "p_role_id": ROLE_HR_ID})

    roles = client.get(f"/api/v1/users/{TARGET_APP_ID}/roles")
    assert roles.status_code == 200
    assert {r["role"]["role_code"] for r in roles.json()["items"]} == {"employee", "hr_manager"}

    duplicate = client.post(f"/api/v1/users/{TARGET_APP_ID}/roles", json={"role_id": ROLE_HR_ID})
    assert duplicate.status_code == 409

    revoke = client.delete(f"/api/v1/users/{TARGET_APP_ID}/roles/{assign.json()['id']}")
    assert revoke.status_code == 204
    remaining = client.get(f"/api/v1/users/{TARGET_APP_ID}/roles")
    assert [r["role"]["role_code"] for r in remaining.json()["items"]] == ["employee"]
    assert db.rpc_calls[-1] == ("revoke_user_role", {"p_assignment_id": assign.json()["id"]})


def test_role_assignment_blocks_self_assignment_and_non_admin(api):
    client, db = api
    self_assign = client.post(f"/api/v1/users/{ADMIN_APP_ID}/roles", json={"role_id": ROLE_HR_ID})
    assert self_assign.status_code == 403
    assert not db.rpc_calls

    db.current_auth_id = TARGET_AUTH_ID
    forbidden = client.post(f"/api/v1/users/{ADMIN_APP_ID}/roles", json={"role_id": ROLE_HR_ID})
    assert forbidden.status_code == 403


def test_scopes_validate_combinations_support_multiple_and_revoke(api):
    client, db = api
    invalid = client.post(f"/api/v1/users/{TARGET_APP_ID}/scopes", json={
        "scope_type": "cluster", "cluster_id": CLUSTER_ID, "sbu_id": SBU_ID,
    })
    assert invalid.status_code == 422
    assert not db.rpc_calls

    add_cluster = client.post(f"/api/v1/users/{TARGET_APP_ID}/scopes", json={
        "scope_type": "cluster", "cluster_id": CLUSTER_ID,
    })
    assert add_cluster.status_code == 201
    assert db.rpc_calls[-1] == ("assign_user_access_scope", {
        "p_user_id": TARGET_APP_ID, "p_scope_type": "cluster", "p_cluster_id": CLUSTER_ID,
        "p_sbu_id": None, "p_department_id": None,
    })

    add_department = client.post(f"/api/v1/users/{TARGET_APP_ID}/scopes", json={
        "scope_type": "department", "sbu_id": SBU_ID, "department_id": DEPARTMENT_ID,
    })
    assert add_department.status_code == 201

    scopes = client.get(f"/api/v1/users/{TARGET_APP_ID}/scopes")
    assert scopes.status_code == 200
    assert {s["scope_type"] for s in scopes.json()["items"]} == {"cluster", "department"}

    duplicate = client.post(f"/api/v1/users/{TARGET_APP_ID}/scopes", json={
        "scope_type": "cluster", "cluster_id": CLUSTER_ID,
    })
    assert duplicate.status_code == 409

    revoke = client.delete(f"/api/v1/users/{TARGET_APP_ID}/scopes/{add_cluster.json()['id']}")
    assert revoke.status_code == 204
    assert db.rpc_calls[-1] == ("revoke_user_access_scope", {"p_scope_id": add_cluster.json()["id"]})


def test_scope_rpc_validates_active_organisation_ids(api):
    client, _ = api
    response = client.post(f"/api/v1/users/{TARGET_APP_ID}/scopes", json={
        "scope_type": "cluster", "cluster_id": INACTIVE_CLUSTER_ID,
    })
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "database_rule_violation"


def test_link_profile_uses_existing_function_and_prevents_self_or_duplicates(api):
    client, db = api
    response = client.post(f"/api/v1/users/{NEW_AUTH_ID}/link-profile", json={"profile_id": PROFILE_ID})
    assert response.status_code == 201
    assert response.json()["profile_id"] == PROFILE_ID
    assert db.rpc_calls[-1] == ("link_employee_login", {
        "p_auth_user_id": NEW_AUTH_ID, "p_profile_id": PROFILE_ID,
    })

    duplicate = client.post(f"/api/v1/users/{NEW_AUTH_ID}/link-profile", json={"profile_id": PROFILE_ID})
    assert duplicate.status_code == 409
    missing = client.post(f"/api/v1/users/{OTHER_AUTH_ID}/link-profile", json={
        "profile_id": "abababab-abab-4bab-8bab-abababababab",
    })
    assert missing.status_code == 404

    self_link = client.post(f"/api/v1/users/{ADMIN_AUTH_ID}/link-profile", json={"profile_id": PROFILE_ID})
    assert self_link.status_code == 403


def test_account_status_uses_database_function_and_exact_values(api):
    client, db = api
    update = client.patch(f"/api/v1/users/{TARGET_APP_ID}/status", json={"account_status": "suspended"})
    assert update.status_code == 200
    assert update.json()["account_status"] == "suspended"
    assert db.rpc_calls[-1] == ("set_user_account_status", {
        "p_user_id": TARGET_APP_ID, "p_account_status": "suspended",
    })

    invalid = client.patch(f"/api/v1/users/{TARGET_APP_ID}/status", json={"account_status": "locked"})
    assert invalid.status_code == 422
    self_update = client.patch(f"/api/v1/users/{ADMIN_APP_ID}/status", json={"account_status": "disabled"})
    assert self_update.status_code == 403
    missing = client.patch("/api/v1/users/abababab-abab-4bab-8bab-abababababab/status", json={"account_status": "active"})
    assert missing.status_code == 404


def test_read_authorization_and_user_missing(api):
    client, db = api
    missing = client.get("/api/v1/users/abababab-abab-4bab-8bab-abababababab")
    assert missing.status_code == 404

    db.current_auth_id = TARGET_AUTH_ID
    assert client.get(f"/api/v1/users/{ADMIN_APP_ID}/roles").status_code == 404
    assert client.get(f"/api/v1/users/{ADMIN_APP_ID}/scopes").status_code == 404
    assert client.get(f"/api/v1/users/{ADMIN_APP_ID}").status_code == 404


def test_rpc_rls_denial_uses_standard_error_envelope(api):
    client, db = api
    db.fail_rpc_code = "42501"
    response = client.post(f"/api/v1/users/{TARGET_APP_ID}/roles", json={"role_id": ROLE_HR_ID})
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "forbidden"


def test_unauthenticated_user_management_is_rejected():
    app.dependency_overrides.clear()
    with TestClient(app) as client:
        response = client.get("/api/v1/users")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"
