from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from supabase import AsyncClient

from app.core.dependencies import get_current_app_user, get_db, require_roles
from app.schemas.employees import (
    EmployeeCreated,
    EmployeePage,
    EmployeeProfilePatch,
    EmployeeRead,
    EmployeeRegistration,
    EmployeeTransfer,
    EmploymentSummary,
    TransferCreated,
)
from app.services import employees as service


router = APIRouter(prefix="/employees", tags=["Employees"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
AppUser = Annotated[dict[str, Any], Depends(get_current_app_user)]
HRStaff = Annotated[
    list[dict[str, Any]],
    Depends(require_roles("super_administrator", "hr_manager", "hr_officer")),
]


def _reject_self_edit(profile_id: UUID, app_user: dict[str, Any]) -> None:
    if app_user.get("profile_id") and str(app_user["profile_id"]) == str(profile_id):
        raise HTTPException(status_code=403, detail="Employees cannot edit their own profiles")


@router.get("", response_model=EmployeePage)
async def list_employees(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    search: str | None = Query(default=None, min_length=1, max_length=100),
    sbu_id: UUID | None = None,
    cluster_id: UUID | None = None,
    department_id: UUID | None = None,
    employment_status: str | None = Query(default=None, pattern="^(active|probation|suspended|resigned|terminated|retired|deceased)$"),
    active_employment: bool | None = None,
    is_active: bool | None = None,
):
    """List RLS-visible employee profiles and their visible employment summary."""
    return await service.list_employees(
        db, limit=limit, offset=offset, search=search, sbu_id=sbu_id,
        cluster_id=cluster_id, department_id=department_id,
        employment_status=employment_status, active_employment=active_employment,
        is_active=is_active,
    )


@router.get("/{employee_id}", response_model=EmployeeRead)
async def get_employee(employee_id: UUID, db: DBClient):
    return await service.get_employee(db, employee_id)


@router.post("", response_model=EmployeeCreated, status_code=status.HTTP_201_CREATED)
async def create_employee(
    payload: EmployeeRegistration,
    db: DBClient,
    _hr_staff: HRStaff,
):
    """Register a profile and initial assignment via the recovered RPC only."""
    return await service.register_employee(db, payload.model_dump())


@router.patch("/{employee_id}", response_model=EmployeeRead)
async def patch_employee(
    employee_id: UUID,
    payload: EmployeeProfilePatch,
    db: DBClient,
    _hr_staff: HRStaff,
    app_user: AppUser,
):
    _reject_self_edit(employee_id, app_user)
    return await service.update_profile(
        db, employee_id, payload.model_dump(exclude_unset=True)
    )


@router.get("/{employee_id}/employment-history", response_model=list[EmploymentSummary])
async def get_employment_history(employee_id: UUID, db: DBClient):
    # The profile lookup avoids disclosing whether an inaccessible ID exists.
    await service.get_employee(db, employee_id)
    return await service.employment_history(db, employee_id)


@router.post(
    "/{employee_id}/transfers",
    response_model=TransferCreated,
    status_code=status.HTTP_201_CREATED,
)
async def transfer_employee(
    employee_id: UUID,
    payload: EmployeeTransfer,
    db: DBClient,
    _hr_staff: HRStaff,
):
    return await service.transfer_employee(db, employee_id, payload.model_dump())
