from datetime import date
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from supabase import AsyncClient

from app.core.dependencies import (
    get_active_user_roles,
    get_current_app_user,
    get_db,
    require_roles,
)
from app.schemas.leave import (
    LeaveDecisionRequest,
    LeaveHRCreate,
    LeavePatch,
    LeaveRequestPage,
    LeaveRequestRead,
    LeaveSelfSubmission,
    LeaveStatus,
)
from app.services import leave as service


router = APIRouter(prefix="/leave-requests", tags=["Leave management"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
AppUser = Annotated[dict[str, Any], Depends(get_current_app_user)]
ActiveRoles = Annotated[list[dict[str, Any]], Depends(get_active_user_roles)]
HRLeave = Annotated[
    list[dict[str, Any]],
    Depends(require_roles("super_administrator", "hr_manager", "hr_officer")),
]
SelfSubmitRole = Annotated[
    list[dict[str, Any]],
    Depends(require_roles("employee", "super_administrator", "hr_manager", "hr_officer")),
]


def _validate_date_range(date_from: date | None, date_to: date | None) -> None:
    if date_from and date_to and date_to < date_from:
        raise HTTPException(status_code=422, detail="date_to must be on or after date_from")


@router.get("/me", response_model=LeaveRequestPage)
async def list_my_leave_requests(
    db: DBClient,
    app_user: AppUser,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    leave_type: str | None = Query(default=None, min_length=1, max_length=60),
    approval_status: LeaveStatus | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
):
    if not app_user.get("profile_id"):
        raise HTTPException(status_code=403, detail="This application user is not linked to an employee profile")
    _validate_date_range(date_from, date_to)
    return await service.list_leave_requests(
        db, limit=limit, offset=offset, employee_id=UUID(str(app_user["profile_id"])),
        leave_type=leave_type, approval_status=approval_status,
        date_from=date_from, date_to=date_to,
        sbu_id=None, cluster_id=None, department_id=None,
    )


@router.get("", response_model=LeaveRequestPage)
async def list_leave_requests(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    employee_id: UUID | None = None,
    leave_type: str | None = Query(default=None, min_length=1, max_length=60),
    approval_status: LeaveStatus | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    sbu_id: UUID | None = None,
    cluster_id: UUID | None = None,
    department_id: UUID | None = None,
):
    _validate_date_range(date_from, date_to)
    return await service.list_leave_requests(
        db, limit=limit, offset=offset, employee_id=employee_id,
        leave_type=leave_type, approval_status=approval_status,
        date_from=date_from, date_to=date_to,
        sbu_id=sbu_id, cluster_id=cluster_id, department_id=department_id,
    )


@router.get("/{leave_request_id}", response_model=LeaveRequestRead)
async def get_leave_request(leave_request_id: UUID, db: DBClient):
    return await service.get_leave_request(db, leave_request_id)


@router.post("/me", response_model=LeaveRequestRead, status_code=status.HTTP_201_CREATED)
async def submit_my_leave_request(
    payload: LeaveSelfSubmission,
    db: DBClient,
    app_user: AppUser,
    _roles: SelfSubmitRole,
):
    profile_id = app_user.get("profile_id")
    if not profile_id:
        raise HTTPException(status_code=403, detail="This application user is not linked to an employee profile")
    body = payload.model_dump(mode="json")
    body["profile_id"] = str(profile_id)
    return await service.create_leave_request(db, body)


@router.post("", response_model=LeaveRequestRead, status_code=status.HTTP_201_CREATED)
async def create_leave_request(
    payload: LeaveHRCreate,
    db: DBClient,
    _roles: HRLeave,
):
    return await service.create_leave_request(db, payload.model_dump(mode="json"))


@router.patch("/{leave_request_id}", response_model=LeaveRequestRead)
async def patch_leave_request(
    leave_request_id: UUID,
    payload: LeavePatch,
    db: DBClient,
    _roles: HRLeave,
):
    return await service.update_leave_request(
        db, leave_request_id, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.patch("/{leave_request_id}/decision", response_model=LeaveRequestRead)
async def decide_leave_request(
    leave_request_id: UUID,
    payload: LeaveDecisionRequest,
    db: DBClient,
    app_user: AppUser,
    _roles: HRLeave,
):
    return await service.decide_leave_request(
        db,
        leave_request_id,
        approval_status=payload.approval_status,
        rejection_reason=payload.rejection_reason,
        approver_profile_id=app_user.get("profile_id"),
    )
