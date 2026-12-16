from copy import deepcopy

from fastapi.testclient import TestClient
from storage3.exceptions import StorageApiError

from app.core.dependencies import get_active_user_roles, get_db
from app.main import app


PROFILE_ID = "11111111-1111-4111-8111-111111111111"
DOCUMENT_ID = "22222222-2222-4222-8222-222222222222"
UPLOADED_AT = "2026-01-01T00:00:00+00:00"


def document():
    return {
        "id": DOCUMENT_ID,
        "profile_id": PROFILE_ID,
        "candidate_id": None,
        "document_type": "Identification",
        "document_title": "Passport copy",
        "file_name": "passport.pdf",
        "storage_bucket": "employee-documents",
        "storage_path": f"{PROFILE_ID}/{DOCUMENT_ID}.pdf",
        "mime_type": "application/pdf",
        "file_size": 1024,
        "issue_date": None,
        "expiry_date": "2028-01-01",
        "verification_status": "pending",
        "uploaded_at": UPLOADED_AT,
    }


class Result:
    def __init__(self, data, count=None):
        self.data = data
        self.count = count


class FakeStorage:
    def __init__(self):
        self.uploads = []
        self.removals = []
        self.signed_requests = []
        self.fail_upload = False

    async def upload(self, path, content, options):
        if self.fail_upload:
            raise StorageApiError("denied", "AccessDenied", 403)
        self.uploads.append((path, content, options))

    async def remove(self, paths):
        self.removals.extend(paths)

    async def create_signed_url(self, path, expires_in, options):
        self.signed_requests.append((path, expires_in, options))
        return {
            "signedURL": f"https://storage.example.test/signed/{path}",
            "signedUrl": f"https://storage.example.test/signed/{path}",
        }


class FakeStorageClient:
    def __init__(self):
        self.bucket_names = []
        self.bucket = FakeStorage()

    def from_(self, bucket):
        self.bucket_names.append(bucket)
        return self.bucket


class FakeDB:
    def __init__(self):
        self.calls = []
        self.profile = {"id": PROFILE_ID}
        self.documents = [document()]
        self.storage = FakeStorageClient()
        self.fail_document_insert = False

    def table(self, name):
        return Query(self, name)


class Query:
    def __init__(self, db, table):
        self.db = db
        self.table_name = table
        self.filters = []
        self.action = "select"
        self.payload = None
        self.columns = None
        self.start = self.end = None

    @property
    def not_(self):
        self.negated = True
        return self

    def select(self, columns, **kwargs):
        self.columns = columns
        self.db.calls.append(("select_query", self.table_name, columns, kwargs))
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def is_(self, column, value):
        operator = "not_is" if getattr(self, "negated", False) else "is"
        self.negated = False
        self.filters.append((operator, column, value))
        return self

    def or_(self, expression):
        self.filters.append(("or", expression))
        return self

    def order(self, *_args, **_kwargs):
        return self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def limit(self, _limit):
        return self

    def insert(self, payload):
        self.action = "insert"
        self.payload = deepcopy(payload)
        return self

    async def execute(self):
        if self.action == "insert":
            self.db.calls.append(("insert", self.table_name, deepcopy(self.payload)))
        else:
            self.db.calls.append(("execute", self.table_name, self.columns, list(self.filters)))
        if self.table_name == "profiles":
            return Result([self.db.profile] if self.db.profile else [])
        if self.table_name == "documents":
            if self.action == "insert":
                if self.db.fail_document_insert:
                    from postgrest.exceptions import APIError
                    raise APIError({"code": "42501", "message": "denied"})
                row = {**self.payload, "uploaded_at": UPLOADED_AT}
                self.db.documents.append(row)
                return Result([row], count=1)
            rows = [deepcopy(row) for row in self.db.documents]
            for row in rows:
                row["profiles"] = {
                    "id": row["profile_id"],
                    "employee_number": "GROUP-001",
                    "first_name": "Ada",
                    "other_names": None,
                    "surname": "Example",
                }
            return Result(rows, count=len(rows))
        return Result([])


def make_client():
    db = FakeDB()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_active_user_roles] = lambda: [
        {"role_code": "hr_manager"}
    ]
    test_client = TestClient(app)
    test_client.fake_db = db
    return test_client


def close_client(test_client):
    test_client.close()
    app.dependency_overrides.clear()


def test_employee_document_list_filters_to_employee_bucket_and_returns_safe_metadata():
    test_client = make_client()
    try:
        response = test_client.get(
            f"/api/v1/documents?limit=10&offset=0&profile_id={PROFILE_ID}&search=passport"
        )
        calls = test_client.fake_db.calls
    finally:
        close_client(test_client)

    assert response.status_code == 200
    assert response.json()["items"][0]["employee"]["employee_number"] == "GROUP-001"
    assert response.json()["items"][0]["file_name"] == "passport.pdf"
    assert "storage_path" not in response.json()["items"][0]
    query = next(call for call in calls if call[0] == "select_query")
    assert "profiles!documents_profile_id_fkey!inner" in query[2]
    filters = next(call[3] for call in calls if call[0] == "execute" and call[1] == "documents")
    assert ("eq", "storage_bucket", "employee-documents") in filters
    assert ("not_is", "profile_id", "null") in filters
    assert ("is", "candidate_id", "null") in filters


def test_employee_document_upload_stores_file_and_metadata_with_caller_scope():
    test_client = make_client()
    try:
        response = test_client.post(
            "/api/v1/documents",
            data={
                "profile_id": PROFILE_ID,
                "document_type": "Identification",
                "document_title": "Passport copy",
                "issue_date": "2026-01-01",
                "expiry_date": "2028-01-01",
            },
            files={"file": ("passport.pdf", b"%PDF-1.7\ncontent", "application/pdf")},
        )
        db = test_client.fake_db
    finally:
        close_client(test_client)

    assert response.status_code == 201
    assert response.json()["verification_status"] == "pending"
    assert response.json()["profile_id"] == PROFILE_ID
    assert len(db.storage.bucket.uploads) == 1
    path, content, options = db.storage.bucket.uploads[0]
    assert path.startswith(f"{PROFILE_ID}/")
    assert content.startswith(b"%PDF-")
    assert options["content-type"] == "application/pdf"
    inserted = next(call for call in db.calls if call[0] == "insert")
    assert inserted[2]["storage_bucket"] == "employee-documents"
    assert inserted[2]["file_size"] == len(content)


def test_employee_document_upload_rejects_bad_file_signature_before_storage():
    test_client = make_client()
    try:
        response = test_client.post(
            "/api/v1/documents",
            data={"profile_id": PROFILE_ID, "document_type": "Identity"},
            files={"file": ("fake.pdf", b"not a pdf", "application/pdf")},
        )
        storage = test_client.fake_db.storage.bucket
    finally:
        close_client(test_client)

    assert response.status_code == 415
    assert storage.uploads == []


def test_employee_document_upload_respects_storage_rls_denial():
    test_client = make_client()
    test_client.fake_db.storage.bucket.fail_upload = True
    try:
        response = test_client.post(
            "/api/v1/documents",
            data={"profile_id": PROFILE_ID, "document_type": "Identity"},
            files={"file": ("id.pdf", b"%PDF-valid", "application/pdf")},
        )
        inserted = [call for call in test_client.fake_db.calls if call[0] == "insert"]
    finally:
        close_client(test_client)

    assert response.status_code == 403
    assert inserted == []


def test_employee_document_upload_requires_hr_role():
    test_client = make_client()
    app.dependency_overrides[get_active_user_roles] = lambda: [{"role_code": "employee"}]
    try:
        response = test_client.post(
            "/api/v1/documents",
            data={"profile_id": PROFILE_ID, "document_type": "Identity"},
            files={"file": ("id.pdf", b"%PDF-valid", "application/pdf")},
        )
    finally:
        close_client(test_client)
    assert response.status_code == 403


def test_employee_document_download_uses_scoped_metadata_and_short_lived_url():
    test_client = make_client()
    try:
        response = test_client.get(f"/api/v1/documents/{DOCUMENT_ID}/signed-url?download=true")
        storage = test_client.fake_db.storage.bucket
        buckets = test_client.fake_db.storage.bucket_names
    finally:
        close_client(test_client)

    assert response.status_code == 200
    assert response.json()["expires_in"] == 60
    assert response.json()["file_name"] == "passport.pdf"
    assert storage.signed_requests == [
        (f"{PROFILE_ID}/{DOCUMENT_ID}.pdf", 60, {"download": "passport.pdf"})
    ]
    assert buckets == ["employee-documents"]


def test_employee_document_expiry_must_not_precede_issue_date():
    test_client = make_client()
    try:
        response = test_client.post(
            "/api/v1/documents",
            data={
                "profile_id": PROFILE_ID,
                "document_type": "Identity",
                "issue_date": "2026-03-01",
                "expiry_date": "2026-02-01",
            },
            files={"file": ("id.pdf", b"%PDF-valid", "application/pdf")},
        )
        storage = test_client.fake_db.storage.bucket
    finally:
        close_client(test_client)
    assert response.status_code == 422
    assert storage.uploads == []
