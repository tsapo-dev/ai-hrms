from copy import deepcopy
from datetime import datetime, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.core.dependencies import get_active_user_roles, get_current_app_user, get_db
from app.main import app


APP_USER_ID = "11111111-1111-4111-8111-111111111111"
OTHER_USER_ID = "22222222-2222-4222-8222-222222222222"
NOTIFICATION_ID = "33333333-3333-4333-8333-333333333333"
NOW = "2026-12-10T08:00:00+00:00"


def notification_row(user_id=APP_USER_ID):
    return {
        "id": NOTIFICATION_ID,
        "user_id": user_id,
        "notification_type": "account_notice",
        "title": "Welcome",
        "message": "Your profile is active",
        "reference_table": None,
        "reference_id": None,
        "delivery_channel": "in_app",
        "delivery_status": "pending",
        "is_read": False,
        "read_at": None,
        "scheduled_at": None,
        "sent_at": None,
        "error_message": "private delivery detail",
        "additional_information": {"internal": "private"},
        "created_at": NOW,
        "updated_at": NOW,
    }


class Result:
    def __init__(self, data=None, count=None):
        self.data, self.count = data, count


class FakeDB:
    def __init__(self):
        self.rows = {
            "notifications": [notification_row(), notification_row(OTHER_USER_ID)],
            "email_integrations": [{
                "id": str(uuid4()), "integration_name": "HR inbox",
                "email_address": "hr@example.test", "email_provider": "gmail",
                "mailbox_purpose": "recruitment", "connection_status": "connected",
                "granted_scopes": ["mail.read"], "oauth_credential_reference": "secret-ref",
                "connected_at": NOW, "last_sync_at": NOW,
                "last_sync_status": "successful", "last_sync_error": "secret error",
                "is_active": True, "created_at": NOW, "updated_at": NOW,
                "additional_information": {"token": "secret"},
            }],
            "automation_rules": [{
                "id": str(uuid4()), "rule_code": "R-1", "rule_name": "Reminder",
                "description": "A configured reminder", "module": "leave",
                "trigger_type": "scheduled", "trigger_configuration": {"secret": "x"},
                "conditions": {}, "actions": [{"kind": "internal"}],
                "is_active": True, "execution_frequency": "daily",
                "last_executed_at": None, "next_execution_at": NOW,
                "created_at": NOW, "updated_at": NOW,
            }],
            "automation_logs": [{
                "id": str(uuid4()), "automation_rule_id": None, "rule_code": "R-1",
                "execution_status": "failed", "started_at": NOW, "completed_at": NOW,
                "duration_ms": 5, "records_processed": 0, "error_message": "private",
                "execution_details": {"private": True}, "triggered_by": OTHER_USER_ID,
                "created_at": NOW,
            }],
        }
        self.calls = []
        self.rpc_calls = []
        self.fail_code = None
        self.rpc_result = True

    def table(self, name):
        return Query(self, name)

    def rpc(self, name, params):
        self.rpc_calls.append((name, deepcopy(params)))
        return RpcQuery(self)


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.columns = None
        self.filters = []
        self.start = self.end = self.limit_value = None
        self.count_mode = None
        self.head = False
        self.action = "select"
        self.payload = None

    def select(self, columns, **kwargs):
        self.columns = columns
        self.count_mode = kwargs.get("count")
        self.head = kwargs.get("head", False)
        self.db.calls.append(("select", self.table, columns, kwargs))
        return self

    def eq(self, key, value):
        self.filters.append((key, value))
        return self

    def order(self, *_args, **_kwargs):
        return self

    def range(self, start, end):
        self.start, self.end = start, end
        return self

    def limit(self, value):
        self.limit_value = value
        return self

    def insert(self, payload):
        self.action, self.payload = "insert", deepcopy(payload)
        return self

    async def execute(self):
        if self.db.fail_code:
            raise APIError({"code": self.db.fail_code, "message": "mock failure"})
        self.db.calls.append((self.action, self.table, deepcopy(self.payload), list(self.filters)))
        rows = self.db.rows.get(self.table, [])
        if self.action == "insert":
            now = datetime.now(timezone.utc).isoformat()
            row = {
                **self.payload, "id": str(uuid4()), "delivery_channel": "in_app",
                "delivery_status": "pending", "is_read": False, "read_at": None,
                "scheduled_at": None, "sent_at": None, "created_at": now, "updated_at": now,
            }
            row.setdefault("reference_table", None)
            row.setdefault("reference_id", None)
            self.db.rows.setdefault(self.table, []).append(row)
            return Result([row], 1)
        matched = [
            row for row in rows
            if all(row.get(key) == value for key, value in self.filters)
        ]
        count = len(matched)
        if self.start is not None:
            matched = matched[self.start:self.end + 1]
        if self.limit_value is not None:
            matched = matched[:self.limit_value]
        return Result(None if self.head else deepcopy(matched), count)


class RpcQuery:
    def __init__(self, db):
        self.db = db

    async def execute(self):
        return Result(self.db.rpc_result)


@pytest.fixture
def client():
    db = FakeDB()
    roles = [{"role_code": "super_administrator"}]
    app_user = {"id": APP_USER_ID, "profile_id": None}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_active_user_roles] = lambda: roles
    app.dependency_overrides[get_current_app_user] = lambda: app_user
    with TestClient(app) as test_client:
        test_client.fake_db = db
        test_client.roles = roles
        yield test_client
    app.dependency_overrides.clear()


def test_notification_list_is_paged_and_always_scoped_to_current_user(client):
    response = client.get("/api/v1/notifications?limit=1&offset=0&is_read=false")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert len(body["items"]) == 1
    assert "error_message" not in body["items"][0]
    call = next(
        call for call in reversed(client.fake_db.calls)
        if call[1] == "notifications" and isinstance(call[3], list)
    )
    assert ("user_id", APP_USER_ID) in call[3]
    assert ("is_read", False) in call[3]


def test_notification_detail_hides_other_users_even_from_superadmin(client):
    response = client.get(f"/api/v1/notifications/{NOTIFICATION_ID}")
    assert response.status_code == 200
    client.fake_db.rows["notifications"] = [notification_row(OTHER_USER_ID)]
    hidden = client.get(f"/api/v1/notifications/{NOTIFICATION_ID}")
    assert hidden.status_code == 404


def test_unread_count_is_exact_and_own_user_scoped(client):
    registered_paths = list(app.openapi()["paths"])
    unread_route = registered_paths.index("/api/v1/notifications/unread-count")
    detail_route = registered_paths.index("/api/v1/notifications/{notification_id}")
    assert unread_route < detail_route

    response = client.get("/api/v1/notifications/unread-count")
    assert response.status_code == 200
    assert response.json() == {"count": 1}
    query = next(
        call for call in reversed(client.fake_db.calls)
        if call[1] == "notifications" and isinstance(call[3], list)
    )
    assert ("user_id", APP_USER_ID) in query[3]
    assert ("is_read", False) in query[3]


def test_mark_read_uses_exact_secdef_rpc_and_parameters(client):
    response = client.post(f"/api/v1/notifications/{NOTIFICATION_ID}/read")
    assert response.status_code == 200
    assert response.json() == {"success": True}
    assert client.fake_db.rpc_calls == [
        ("mark_notification_read", {"p_notification_id": NOTIFICATION_ID})
    ]


def test_superadmin_can_create_only_in_app_notification_fields(client):
    body = {
        "user_id": APP_USER_ID,
        "notification_type": "account_notice",
        "title": "Welcome",
        "message": "Your account is active",
    }
    response = client.post("/api/v1/notifications", json=body)
    assert response.status_code == 201
    row = client.fake_db.calls[-1]
    assert row[0:2] == ("insert", "notifications")
    assert row[2] == body
    assert response.json()["delivery_channel"] == "in_app"
    assert response.json()["delivery_status"] == "pending"


def test_notification_creation_requires_superadmin_and_rejects_generated_fields(client):
    client.roles[:] = [{"role_code": "hr_manager"}]
    body = {
        "user_id": APP_USER_ID, "notification_type": "notice",
        "title": "Hello", "message": "World",
    }
    assert client.post("/api/v1/notifications", json=body).status_code == 403
    client.roles[:] = [{"role_code": "super_administrator"}]
    assert client.post("/api/v1/notifications", json={**body, "is_read": True}).status_code == 422


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("delivery_channel", "email"),
        ("delivery_channel", "sms"),
        ("delivery_channel", "push"),
        ("is_read", True),
        ("read_at", NOW),
        ("delivery_status", "sent"),
        ("created_at", NOW),
        ("updated_at", NOW),
        ("scheduled_at", NOW),
        ("sent_at", NOW),
    ],
)
def test_notification_create_rejects_client_delivery_and_server_fields(client, field, value):
    body = {
        "user_id": APP_USER_ID,
        "notification_type": "notice",
        "title": "Hello",
        "message": "World",
        field: value,
    }
    response = client.post("/api/v1/notifications", json=body)
    assert response.status_code == 422
    assert not any(call[0] == "insert" for call in client.fake_db.calls)


def test_notification_recipient_foreign_key_error_is_left_to_database(client):
    client.fake_db.fail_code = "23503"
    response = client.post("/api/v1/notifications", json={
        "user_id": OTHER_USER_ID,
        "notification_type": "notice",
        "title": "Hello",
        "message": "World",
    })
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_reference"


def test_reports_return_visible_row_counts_without_derived_hr_calculations(client):
    response = client.get("/api/v1/reports/summary")
    assert response.status_code == 200
    body = response.json()
    assert body["scope"].startswith("Counts include only rows visible")
    assert body["attendance"] == 0
    assert body["leave_requests"] == 0
    queried = {call[1] for call in client.fake_db.calls if call[0] == "select"}
    assert {"profiles", "applications", "attendance", "leave_requests"} <= queried
    select_definitions = [
        call for call in client.fake_db.calls
        if call[0] == "select" and isinstance(call[3], dict)
    ]
    assert select_definitions
    assert all(call[3].get("head") is True for call in select_definitions)


def test_email_integration_response_excludes_credential_and_error_fields(client):
    response = client.get("/api/v1/integrations/email")
    assert response.status_code == 200
    item = response.json()["items"][0]
    assert "oauth_credential_reference" not in item
    assert "last_sync_error" not in item
    assert "additional_information" not in item
    assert "oauth_credential_reference" not in client.fake_db.calls[0][2]


def test_email_integrations_are_superadmin_only(client):
    client.roles[:] = [{"role_code": "hr_manager"}]
    assert client.get("/api/v1/integrations/email").status_code == 403


def test_automation_reads_are_role_limited_and_omit_execution_secrets(client):
    rules = client.get("/api/v1/automation/rules?module=leave&is_active=true")
    logs = client.get("/api/v1/automation/logs?execution_status=failed")
    assert rules.status_code == logs.status_code == 200
    rule = rules.json()["items"][0]
    log = logs.json()["items"][0]
    assert "trigger_configuration" not in rule
    assert "actions" not in rule
    assert "error_message" not in log
    assert "execution_details" not in log
    assert "triggered_by" not in log
    client.roles[:] = [{"role_code": "employee"}]
    assert client.get("/api/v1/automation/rules").status_code == 403


def test_automation_status_filter_accepts_only_recovered_values(client):
    response = client.get("/api/v1/automation/logs?execution_status=queued")
    assert response.status_code == 422


def test_phase10_database_errors_use_the_common_error_shape(client, caplog):
    client.fake_db.fail_code = "XX000"
    response = client.get("/api/v1/notifications")
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "database_error"
    assert "message" in response.json()["error"]
    assert "XX000" in caplog.text
    assert "mock denial" not in caplog.text


def test_no_audit_api_claims_automation_logs_as_audit_history():
    paths = app.openapi()["paths"]
    assert not any(path.startswith("/api/v1/audit") for path in paths)


def test_phase10_endpoints_reject_unauthenticated_requests():
    app.dependency_overrides.clear()
    with TestClient(app) as unauthenticated:
        for path in (
            "/api/v1/notifications",
            "/api/v1/reports/summary",
            "/api/v1/integrations/email",
            "/api/v1/automation/rules",
        ):
            response = unauthenticated.get(path)
            assert response.status_code == 401
