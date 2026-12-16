from fastapi.testclient import TestClient

from app.core.dependencies import get_active_user_roles, get_db
from app.main import app


PROFILE_ID = "11111111-1111-4111-8111-111111111111"
CONTRACT_ID = "22222222-2222-4222-8222-222222222222"


def contract_row():
    return {
        "id": CONTRACT_ID,
        "profile_id": PROFILE_ID,
        "contract_number": "CTR-001",
        "contract_type": "fixed_term",
        "start_date": "2026-01-01",
        "expiry_date": "2027-01-01",
        "probation_start_date": None,
        "probation_end_date": None,
        "renewal_status": "not_due",
        "notice_period_days": 30,
        "contract_status": "active",
        "created_at": "2026-01-01T00:00:00Z",
        "updated_at": "2026-01-01T00:00:00Z",
        "profiles": {
            "id": PROFILE_ID,
            "employee_number": "GROUP-001",
            "first_name": "Ada",
            "other_names": None,
            "surname": "Example",
        },
    }


class Result:
    def __init__(self, data, count=None):
        self.data = data
        self.count = count


class FakeDB:
    def __init__(self):
        self.calls = []
        self.rows = [contract_row()]

    def table(self, name):
        return Query(self, name)


class Query:
    def __init__(self, db, table):
        self.db = db
        self.table_name = table
        self.filters = []
        self.payload = None

    def select(self, columns, **kwargs):
        self.db.calls.append(("select", self.table_name, columns, kwargs))
        return self

    def eq(self, column, value):
        self.filters.append((column, value))
        return self

    def or_(self, expression):
        self.filters.append(("or", expression))
        return self

    def order(self, *_args, **_kwargs):
        return self

    def range(self, start, end):
        self.db.calls.append(("range", start, end))
        return self

    def insert(self, payload):
        self.payload = payload
        self.db.calls.append(("insert", self.table_name, payload))
        return self

    async def execute(self):
        if self.payload is not None:
            row = {
                **self.payload,
                "id": CONTRACT_ID,
                "renewal_status": "not_due",
                "contract_status": "active",
                "created_at": "2026-01-01T00:00:00Z",
                "updated_at": "2026-01-01T00:00:00Z",
                "profiles": contract_row()["profiles"],
            }
            return Result([row], count=1)
        self.db.calls.append(("execute", self.table_name, list(self.filters)))
        return Result(self.db.rows, count=len(self.db.rows))


def make_client(roles=None):
    db = FakeDB()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_active_user_roles] = lambda: roles or []
    test_client = TestClient(app)
    test_client.fake_db = db
    return test_client


def test_contract_list_returns_rls_scoped_contract_shape_and_applies_filters():
    test_client = make_client()
    try:
        response = test_client.get(
            "/api/v1/contracts?limit=10&offset=0&search=CTR-001"
            f"&profile_id={PROFILE_ID}&contract_status=active"
        )
    finally:
        test_client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 200
    body = response.json()
    assert body["items"][0]["employee"]["employee_number"] == "GROUP-001"
    assert body["items"][0]["contract_number"] == "CTR-001"
    filters = next(call[2] for call in test_client.fake_db.calls if call[0] == "execute")
    assert ("profile_id", PROFILE_ID) in filters
    assert ("contract_status", "active") in filters
    assert any(item[0] == "or" and "CTR-001" in item[1] for item in filters)


def test_contract_creation_uses_supported_fields_and_database_defaults():
    test_client = make_client([{"role_code": "hr_manager"}])
    payload = {
        "profile_id": PROFILE_ID,
        "contract_number": "CTR-002",
        "contract_type": "fixed_term",
        "start_date": "2026-02-01",
        "expiry_date": "2027-02-01",
        "notice_period_days": 45,
    }
    try:
        response = test_client.post("/api/v1/contracts", json=payload)
    finally:
        test_client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 201
    assert response.json()["contract_status"] == "active"
    insert = next(call for call in test_client.fake_db.calls if call[0] == "insert")
    assert insert[1] == "contracts"
    assert insert[2] == payload


def test_contract_creation_requires_an_authorised_role():
    test_client = make_client([])
    payload = {
        "profile_id": PROFILE_ID,
        "contract_number": "CTR-003",
        "contract_type": "permanent",
        "start_date": "2026-02-01",
    }
    try:
        response = test_client.post("/api/v1/contracts", json=payload)
    finally:
        test_client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 403
    assert not any(call[0] == "insert" for call in test_client.fake_db.calls)


def test_contract_creation_rejects_invalid_date_ordering():
    test_client = make_client([{"role_code": "super_administrator"}])
    payload = {
        "profile_id": PROFILE_ID,
        "contract_number": "CTR-004",
        "contract_type": "permanent",
        "start_date": "2026-02-01",
        "expiry_date": "2026-01-31",
    }
    try:
        response = test_client.post("/api/v1/contracts", json=payload)
    finally:
        test_client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 422
