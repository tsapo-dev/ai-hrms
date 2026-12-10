from copy import deepcopy
from datetime import datetime, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.core.dependencies import get_active_user_roles, get_db
from app.main import app


CLUSTER = "11111111-1111-4111-8111-111111111111"
SBU = "22222222-2222-4222-8222-222222222222"
DEPARTMENT = "33333333-3333-4333-8333-333333333333"
RELATION = "44444444-4444-4444-8444-444444444444"
POSITION = "55555555-5555-4555-8555-555555555555"
NOW = "2026-01-01T00:00:00+00:00"


def fixture_rows():
    return {
        "clusters": [{
            "id": CLUSTER, "name": "South", "code": "SOUTH", "description": None,
            "address": None, "city": None, "country_code": None, "is_active": True,
            "created_at": NOW, "updated_at": NOW,
        }],
        "sbus": [{
            "id": SBU, "cluster_id": CLUSTER, "name": "Tsapo Operations", "code": "TSO",
            "description": None, "is_active": True, "created_at": NOW, "updated_at": NOW,
        }],
        "departments": [{
            "id": DEPARTMENT, "name": "Human Resources", "code": "HR",
            "description": None, "is_active": True, "created_at": NOW, "updated_at": NOW,
        }],
        "sbu_departments": [{
            "id": RELATION, "sbu_id": SBU, "department_id": DEPARTMENT,
            "is_active": True, "created_at": NOW, "updated_at": NOW,
        }],
        "positions": [{
            "id": POSITION, "sbu_id": SBU, "department_id": DEPARTMENT,
            "title": "HR Officer", "position_code": "HR-01", "description": None,
            "employment_category": None, "is_active": True, "created_at": NOW,
            "updated_at": NOW,
        }],
    }


class QueryResponse:
    def __init__(self, data, count=None):
        self.data = data
        self.count = count


class MockDB:
    def __init__(self):
        self.rows = fixture_rows()
        self.role = "super_administrator"
        self.allowed_sbu_ids = {SBU}
        self.fail_code = None

    def table(self, name):
        return MockQuery(self, name)


class MockQuery:
    def __init__(self, db, table):
        self.db = db
        self.table_name = table
        self.filters = []
        self.action = "select"
        self.payload = None
        self.start = None
        self.end = None
        self.max_rows = None
        self.order_fields = []

    def select(self, _columns, **_kwargs):
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def in_(self, column, values):
        self.filters.append(("in", column, set(map(str, values))))
        return self

    def order(self, column, **_kwargs):
        self.order_fields.append(column)
        return self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def limit(self, limit):
        self.max_rows = limit
        return self

    def insert(self, payload):
        self.action, self.payload = "insert", deepcopy(payload)
        return self

    def update(self, payload):
        self.action, self.payload = "update", deepcopy(payload)
        return self

    def _matches(self, row):
        for kind, column, value in self.filters:
            if kind == "eq" and row.get(column) != value:
                return False
            if kind == "in" and str(row.get(column)) not in value:
                return False
        return True

    def _check_write_scope(self, row):
        if self.db.fail_code:
            code = self.db.fail_code
            raise APIError({"code": code, "message": "mock database error"})
        if self.db.role == "hr_manager" and self.table_name in {
            "sbus", "sbu_departments", "positions"
        }:
            sbu_id = row.get("id") if self.table_name == "sbus" else row.get("sbu_id")
            if sbu_id not in self.db.allowed_sbu_ids:
                raise APIError({"code": "42501", "message": "row-level security denied"})
        if self.db.role != "super_administrator" and self.table_name in {"clusters", "departments"}:
            raise APIError({"code": "42501", "message": "row-level security denied"})

    def _duplicate(self, row):
        unique_fields = {
            "clusters": [("code",)],
            "sbus": [("code",)],
            "departments": [("code",)],
            "positions": [("sbu_id", "position_code")],
            "sbu_departments": [("sbu_id", "department_id")],
        }.get(self.table_name, [])
        for fields in unique_fields:
            if any(all(existing.get(field) == row.get(field) for field in fields)
                   for existing in self.db.rows[self.table_name]):
                raise APIError({"code": "23505", "message": "duplicate key"})

    async def execute(self):
        if self.action == "insert":
            self._check_write_scope(self.payload)
            self._duplicate(self.payload)
            now = datetime.now(timezone.utc).isoformat()
            defaults = {
                "clusters": {"description": None, "address": None, "city": None, "country_code": None},
                "sbus": {"description": None},
                "departments": {"description": None},
                "positions": {"description": None, "employment_category": None},
                "sbu_departments": {},
            }[self.table_name]
            row = {
                **defaults,
                **self.payload,
                "is_active": self.payload.get("is_active", True),
                "id": str(uuid4()),
                "created_at": now,
                "updated_at": now,
            }
            self.db.rows[self.table_name].append(row)
            return QueryResponse([deepcopy(row)], 1)

        matching = [row for row in self.db.rows[self.table_name] if self._matches(row)]
        if self.action == "update":
            updated = []
            for row in matching:
                self._check_write_scope({**row, **self.payload})
                row.update(self.payload)
                row["updated_at"] = datetime.now(timezone.utc).isoformat()
                updated.append(deepcopy(row))
            matching = updated

        for field in reversed(self.order_fields):
            matching.sort(key=lambda row: str(row.get(field) or ""))
        count = len(matching)
        if self.max_rows is not None:
            matching = matching[:self.max_rows]
        elif self.start is not None:
            matching = matching[self.start:self.end + 1]
        return QueryResponse(deepcopy(matching), count)


@pytest.fixture
def api():
    db = MockDB()
    app.dependency_overrides.clear()

    async def get_db_override():
        yield db

    async def roles_override():
        return [{"role_code": db.role}]

    app.dependency_overrides[get_db] = get_db_override
    app.dependency_overrides[get_active_user_roles] = roles_override
    with TestClient(app) as client:
        yield client, db
    app.dependency_overrides.clear()


def test_cluster_list_detail_create_update(api):
    client, _ = api
    listed = client.get("/api/v1/organisation/clusters?limit=1")
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["code"] == "SOUTH"

    detail = client.get(f"/api/v1/organisation/clusters/{CLUSTER}")
    assert detail.status_code == 200
    assert detail.json()["id"] == CLUSTER

    created = client.post("/api/v1/organisation/clusters", json={"name": "North", "code": "NORTH"})
    assert created.status_code == 201
    assert created.json()["name"] == "North"

    updated = client.patch(f"/api/v1/organisation/clusters/{CLUSTER}", json={"city": "Harare"})
    assert updated.status_code == 200
    assert updated.json()["city"] == "Harare"


def test_sbu_list_detail_create_update(api):
    client, _ = api
    listed = client.get("/api/v1/organisation/sbus?cluster_id=" + CLUSTER)
    assert listed.status_code == 200
    assert listed.json()["items"][0]["cluster_name"] == "South"

    detail = client.get(f"/api/v1/organisation/sbus/{SBU}")
    assert detail.status_code == 200
    assert detail.json()["code"] == "TSO"

    created = client.post("/api/v1/organisation/sbus", json={
        "cluster_id": CLUSTER, "name": "Another Co", "code": "AC",
    })
    assert created.status_code == 201
    assert created.json()["cluster_id"] == CLUSTER

    updated = client.patch(f"/api/v1/organisation/sbus/{SBU}", json={"name": "Tsapo Group Services"})
    assert updated.status_code == 200
    assert updated.json()["name"] == "Tsapo Group Services"


def test_department_list_detail_create_update(api):
    client, _ = api
    listed = client.get(f"/api/v1/organisation/departments?sbu_id={SBU}")
    assert listed.status_code == 200
    assert listed.json()["items"][0]["code"] == "HR"

    detail = client.get(f"/api/v1/organisation/departments/{DEPARTMENT}")
    assert detail.status_code == 200

    created = client.post("/api/v1/organisation/departments", json={"name": "Finance", "code": "FIN"})
    assert created.status_code == 201

    updated = client.patch(f"/api/v1/organisation/departments/{DEPARTMENT}", json={"is_active": False})
    assert updated.status_code == 200
    assert updated.json()["is_active"] is False


def test_sbu_department_list_add_and_soft_remove(api):
    client, db = api
    listed = client.get(f"/api/v1/organisation/sbus/{SBU}/departments")
    assert listed.status_code == 200
    assert listed.json()["items"][0]["department"]["name"] == "Human Resources"

    put = client.put(f"/api/v1/organisation/sbus/{SBU}/departments/{DEPARTMENT}")
    assert put.status_code == 200
    assert put.json()["id"] == RELATION

    delete = client.delete(f"/api/v1/organisation/sbus/{SBU}/departments/{DEPARTMENT}")
    assert delete.status_code == 204
    assert db.rows["sbu_departments"][0]["is_active"] is False


def test_sbu_department_put_reactivates_existing_unique_row(api):
    client, db = api
    db.rows["sbu_departments"][0]["is_active"] = False

    response = client.put(f"/api/v1/organisation/sbus/{SBU}/departments/{DEPARTMENT}")

    assert response.status_code == 200
    assert response.json()["id"] == RELATION
    assert db.rows["sbu_departments"][0]["is_active"] is True
    assert len(db.rows["sbu_departments"]) == 1


def test_position_list_detail_create_update(api):
    client, _ = api
    listed = client.get(f"/api/v1/organisation/positions?sbu_id={SBU}&department_id={DEPARTMENT}")
    assert listed.status_code == 200
    assert listed.json()["items"][0]["position_code"] == "HR-01"

    detail = client.get(f"/api/v1/organisation/positions/{POSITION}")
    assert detail.status_code == 200

    created = client.post("/api/v1/organisation/positions", json={
        "sbu_id": SBU, "department_id": DEPARTMENT,
        "title": "HR Assistant", "position_code": "HR-02",
    })
    assert created.status_code == 201

    updated = client.patch(f"/api/v1/organisation/positions/{POSITION}", json={"title": "Senior HR Officer"})
    assert updated.status_code == 200
    assert updated.json()["title"] == "Senior HR Officer"


def test_structure_nests_visible_active_hierarchy(api):
    client, _ = api
    response = client.get("/api/v1/organisation/structure")

    assert response.status_code == 200
    cluster = response.json()["clusters"][0]
    assert cluster["id"] == CLUSTER
    sbu = cluster["sbus"][0]
    assert sbu["id"] == SBU
    department = sbu["departments"][0]
    assert department["id"] == DEPARTMENT
    assert department["positions"][0]["id"] == POSITION


def test_invalid_input_and_server_fields_are_rejected(api):
    client, _ = api
    extra_id = client.post("/api/v1/organisation/clusters", json={
        "id": CLUSTER, "name": "New", "code": "NEW",
    })
    assert extra_id.status_code == 422
    assert extra_id.json()["error"]["code"] == "validation_error"

    invalid_code = client.post("/api/v1/organisation/clusters", json={
        "name": "Too long", "code": "X" * 31,
    })
    assert invalid_code.status_code == 422

    empty_patch = client.patch(f"/api/v1/organisation/clusters/{CLUSTER}", json={})
    assert empty_patch.status_code == 422

    invalid_uuid = client.get("/api/v1/organisation/clusters/not-a-uuid")
    assert invalid_uuid.status_code == 422


def test_missing_record_and_duplicate_constraints_map_to_http_errors(api):
    client, _ = api
    missing = client.get("/api/v1/organisation/clusters/66666666-6666-4666-8666-666666666666")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "not_found"

    duplicate = client.post("/api/v1/organisation/clusters", json={
        "name": "Duplicate", "code": "SOUTH",
    })
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "conflict"


def test_role_and_database_scope_restrictions_are_enforced(api):
    client, db = api
    db.role = "hr_officer"
    forbidden_cluster_write = client.post("/api/v1/organisation/clusters", json={
        "name": "New", "code": "NEW",
    })
    assert forbidden_cluster_write.status_code == 403

    db.role = "hr_manager"
    db.allowed_sbu_ids = set()
    denied_position = client.post("/api/v1/organisation/positions", json={
        "sbu_id": SBU, "department_id": DEPARTMENT,
        "title": "Out of scope", "position_code": "OUT-1",
    })
    assert denied_position.status_code == 403
    assert denied_position.json()["error"]["code"] == "forbidden"


def test_scoped_hr_manager_can_write_only_when_database_scope_allows(api):
    client, db = api
    db.role = "hr_manager"
    db.allowed_sbu_ids = {SBU}

    response = client.post("/api/v1/organisation/positions", json={
        "sbu_id": SBU, "department_id": DEPARTMENT,
        "title": "Scoped HR Assistant", "position_code": "HR-03",
    })

    assert response.status_code == 201


def test_scoped_hr_manager_cannot_move_sbu_between_clusters(api):
    client, db = api
    db.role = "hr_manager"
    db.allowed_sbu_ids = {SBU}

    response = client.patch(
        f"/api/v1/organisation/sbus/{SBU}",
        json={"cluster_id": "66666666-6666-4666-8666-666666666666"},
    )

    assert response.status_code == 403


def test_unauthenticated_organisation_request_is_rejected():
    app.dependency_overrides.clear()
    with TestClient(app) as client:
        response = client.get("/api/v1/organisation/clusters")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"
