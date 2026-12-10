from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel

from app.schemas.organisation import Page


EmailProvider = Literal["gmail", "microsoft365"]
EmailConnectionStatus = Literal["pending", "connected", "expired", "disconnected", "error"]
EmailSyncStatus = Literal["successful", "failed", "in_progress"]
AutomationStatus = Literal["running", "succeeded", "failed", "skipped"]


class EmailIntegrationRead(BaseModel):
    id: UUID
    integration_name: str
    email_address: str
    email_provider: EmailProvider
    mailbox_purpose: str | None
    connection_status: EmailConnectionStatus
    granted_scopes: list[Any]
    connected_at: datetime | None
    last_sync_at: datetime | None
    last_sync_status: EmailSyncStatus | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class AutomationRuleRead(BaseModel):
    id: UUID
    rule_code: str
    rule_name: str
    description: str | None
    module: str
    trigger_type: str
    is_active: bool
    execution_frequency: str | None
    last_executed_at: datetime | None
    next_execution_at: datetime | None
    created_at: datetime
    updated_at: datetime


class AutomationLogRead(BaseModel):
    id: UUID
    automation_rule_id: UUID | None
    rule_code: str | None
    execution_status: AutomationStatus
    started_at: datetime
    completed_at: datetime | None
    duration_ms: int | None
    records_processed: int
    created_at: datetime


EmailIntegrationPage = Page[EmailIntegrationRead]
AutomationRulePage = Page[AutomationRuleRead]
AutomationLogPage = Page[AutomationLogRead]
