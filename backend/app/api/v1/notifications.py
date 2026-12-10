from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from supabase import AsyncClient

from app.core.dependencies import (
    get_current_app_user,
    get_db,
    require_roles,
)
from app.schemas.notifications import (
    NotificationCreate,
    NotificationPage,
    NotificationRead,
    NotificationReadResult,
)
from app.services import notifications as service


router = APIRouter(prefix="/notifications", tags=["Notifications"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
AppUser = Annotated[dict[str, Any], Depends(get_current_app_user)]
SuperAdministrator = Annotated[
    list[dict[str, Any]], Depends(require_roles("super_administrator"))
]


@router.get("", response_model=NotificationPage)
async def list_notifications(
    db: DBClient,
    app_user: AppUser,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    is_read: bool | None = None,
):
    return await service.list_notifications(
        db,
        user_id=UUID(str(app_user["id"])),
        limit=limit,
        offset=offset,
        is_read=is_read,
    )


@router.get("/unread-count")
async def unread_count(db: DBClient, app_user: AppUser):
    return {"count": await service.unread_count(db, user_id=UUID(str(app_user["id"])))}


@router.post("", response_model=NotificationRead, status_code=status.HTTP_201_CREATED)
async def create_notification(
    payload: NotificationCreate,
    db: DBClient,
    _roles: SuperAdministrator,
):
    return await service.create_notification(db, payload.model_dump(mode="json", exclude_none=True))


@router.post("/{notification_id}/read", response_model=NotificationReadResult)
async def mark_notification_read(notification_id: UUID, db: DBClient):
    return {"success": await service.mark_notification_read(db, notification_id)}


@router.get("/{notification_id}", response_model=NotificationRead)
async def get_notification(
    notification_id: UUID,
    db: DBClient,
    app_user: AppUser,
):
    return await service.get_notification(
        db, notification_id=notification_id, user_id=UUID(str(app_user["id"]))
    )
