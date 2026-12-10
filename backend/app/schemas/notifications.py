from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.organisation import Page


class NotificationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: UUID
    notification_type: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1)
    reference_table: str | None = Field(default=None, max_length=100)
    reference_id: UUID | None = None


class NotificationRead(BaseModel):
    id: UUID
    notification_type: str
    title: str
    message: str
    reference_table: str | None = None
    reference_id: UUID | None = None
    delivery_channel: str
    delivery_status: str
    is_read: bool
    read_at: datetime | None
    scheduled_at: datetime | None
    sent_at: datetime | None
    created_at: datetime
    updated_at: datetime


class NotificationReadResult(BaseModel):
    success: bool


NotificationPage = Page[NotificationRead]
