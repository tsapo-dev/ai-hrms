from typing import Any
from uuid import UUID

from fastapi import HTTPException
from supabase import AsyncClient

from app.schemas.notifications import NotificationPage


NOTIFICATION_COLUMNS = (
    "id, notification_type, title, message, reference_table, reference_id, "
    "delivery_channel, delivery_status, is_read, read_at, scheduled_at, "
    "sent_at, created_at, updated_at"
)


def _one(data: Any) -> dict[str, Any] | None:
    if isinstance(data, list):
        return data[0] if data else None
    return data if isinstance(data, dict) else None


async def list_notifications(
    db: AsyncClient,
    *,
    user_id: UUID,
    limit: int,
    offset: int,
    is_read: bool | None,
) -> NotificationPage:
    query = db.table("notifications").select(
        NOTIFICATION_COLUMNS, count="exact"
    ).eq("user_id", str(user_id))
    if is_read is not None:
        query = query.eq("is_read", is_read)
    response = await query.order("created_at", desc=True).order("id").range(
        offset, offset + limit - 1
    ).execute()
    rows = response.data if isinstance(response.data, list) else []
    return NotificationPage(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def get_notification(
    db: AsyncClient, *, notification_id: UUID, user_id: UUID
) -> dict[str, Any]:
    response = await db.table("notifications").select(NOTIFICATION_COLUMNS).eq(
        "id", str(notification_id)
    ).eq("user_id", str(user_id)).limit(1).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Notification not found or access denied")
    return row


async def unread_count(db: AsyncClient, *, user_id: UUID) -> int:
    response = await db.table("notifications").select(
        "id", count="exact", head=True
    ).eq("user_id", str(user_id)).eq("is_read", False).execute()
    return int(response.count or 0)


async def mark_notification_read(db: AsyncClient, notification_id: UUID) -> bool:
    response = await db.rpc(
        "mark_notification_read",
        {"p_notification_id": str(notification_id)},
    ).execute()
    if response.data is not True:
        raise HTTPException(status_code=404, detail="Notification not found or access denied")
    return True


async def create_notification(
    db: AsyncClient, payload: dict[str, Any]
) -> dict[str, Any]:
    # The only application-supported creation is an in-app record. The database
    # supplies delivery_channel='in_app', pending status, unread state and times.
    response = await db.table("notifications").insert(payload).select(
        NOTIFICATION_COLUMNS
    ).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=502, detail="The database did not return the notification")
    return row
