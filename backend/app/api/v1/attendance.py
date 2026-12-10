from datetime import date
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from supabase import AsyncClient

from app.core.dependencies import get_db, require_roles
from app.schemas.attendance import (
    AttendanceCreate,
    AttendancePage,
    AttendanceRead,
    AttendanceStatus,
    AttendanceSummary,
)
from app.services import attendance as service


router = APIRouter(prefix="/attendance", tags=["Attendance"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
HRAttendance = Annotated[
    list[dict[str, Any]],
    Depends(require_roles("super_administrator", "hr_manager", "hr_officer")),
]


def _validate_date_range(date_from: date | None, date_to: date | None) -> None:
    if date_from and date_to and date_to < date_from:
        raise HTTPException(status_code=422, detail="date_to must be on or after date_from")


@router.get("/summary", response_model=AttendanceSummary)
async def get_attendance_summary(
    db: DBClient,
    employee_id: UUID | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    sbu_id: UUID | None = None,
    cluster_id: UUID | None = None,
    department_id: UUID | None = None,
):
    _validate_date_range(date_from, date_to)
    return await service.attendance_summary(
        db, profile_id=employee_id, date_from=date_from, date_to=date_to,
        sbu_id=sbu_id, cluster_id=cluster_id, department_id=department_id,
    )


@router.get("", response_model=AttendancePage)
async def list_attendance(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    employee_id: UUID | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    attendance_status: AttendanceStatus | None = None,
    sbu_id: UUID | None = None,
    cluster_id: UUID | None = None,
    department_id: UUID | None = None,
):
    _validate_date_range(date_from, date_to)
    return await service.list_attendance(
        db, limit=limit, offset=offset, profile_id=employee_id,
        date_from=date_from, date_to=date_to, attendance_status=attendance_status,
        sbu_id=sbu_id, cluster_id=cluster_id, department_id=department_id,
    )


@router.get("/{attendance_id}", response_model=AttendanceRead)
async def get_attendance(attendance_id: UUID, db: DBClient):
    return await service.get_attendance(db, attendance_id)


@router.post("", response_model=AttendanceRead, status_code=status.HTTP_201_CREATED)
async def record_attendance(
    payload: AttendanceCreate,
    db: DBClient,
    _roles: HRAttendance,
):
    """Record attendance on behalf of an accessible employee under RLS."""
    return await service.record_attendance(db, payload.model_dump(mode="json"))
