from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.dependencies import get_db
from app.main import app


PROFILE_ID = "11111111-1111-4111-8111-111111111111"
POSITION_ID = "22222222-2222-4222-8222-222222222222"
SBU_ID = "33333333-3333-4333-8333-333333333333"
DEPARTMENT_ID = "44444444-4444-4444-8444-444444444444"


class Result:
    def __init__(self, data, count=None):
        self.data = data
        self.count = count


class FakeDB:
    def __init__(self):
        self.calls = []

    def table(self, name):
        return Query(self, name)


class Query:
    def __init__(self, db, table):
        self.db = db
        self.table_name = table
        self.filters = []
        self.columns = None

    def select(self, columns, **kwargs):
        self.columns = columns
        self.db.calls.append(("select", self.table_name, columns, kwargs))
        return self

    def eq(self, column, value):
        self.filters.append((column, value))
        return self

    def order(self, *_args, **_kwargs):
        return self

    def range(self, start, end):
        self.db.calls.append(("range", start, end))
        return self

    async def execute(self):
        self.db.calls.append(("execute", self.table_name, list(self.filters)))
        return Result(
            [{
                "id": str(uuid4()),
                "profile_id": PROFILE_ID,
                "position_id": POSITION_ID,
                "start_date": "2024-01-01",
                "end_date": None,
                "assignment_status": "active",
                "profiles": {
                    "id": PROFILE_ID,
                    "employee_number": "GROUP-001",
                    "first_name": "Ada",
                    "other_names": None,
                    "surname": "Example",
                },
                "positions": {
                    "id": POSITION_ID,
                    "title": "Analyst",
                    "sbu_id": SBU_ID,
                    "department_id": DEPARTMENT_ID,
                    "sbus": {"id": SBU_ID, "name": "Operations"},
                    "departments": {"id": DEPARTMENT_ID, "name": "Finance"},
                },
            }],
            count=1,
        )


def client():
    db = FakeDB()
    app.dependency_overrides[get_db] = lambda: db
    test_client = TestClient(app)
    test_client.fake_db = db
    return test_client


def test_assignment_list_uses_profile_fk_hint_and_returns_assignment_history():
    test_client = client()
    try:
        response = test_client.get(
            f"/api/v1/assignments?limit=10&offset=0&profile_id={PROFILE_ID}"
            f"&assignment_status=active&sbu_id={SBU_ID}&department_id={DEPARTMENT_ID}"
        )
    finally:
        test_client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()["items"][0]["employee_number"] == "GROUP-001"
    assert response.json()["items"][0]["position_title"] == "Analyst"
    assert response.json()["items"][0]["department_name"] == "Finance"
    select = next(call for call in test_client.fake_db.calls if call[0] == "select")
    assert "profiles!employee_assignments_profile_id_fkey!inner" in select[2]
    filters = next(call[2] for call in test_client.fake_db.calls if call[0] == "execute")
    assert ("assignment_status", "active") in filters
    assert ("positions.sbu_id", SBU_ID) in filters
    assert ("positions.department_id", DEPARTMENT_ID) in filters


def test_assignment_list_rejects_unknown_status():
    test_client = client()
    try:
        response = test_client.get("/api/v1/assignments?assignment_status=inactive")
    finally:
        test_client.close()
        app.dependency_overrides.clear()
    assert response.status_code == 422
