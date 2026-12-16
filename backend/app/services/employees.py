from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.schemas.employees import EmployeePage, EmploymentSummary


PROFILE_COLUMNS = (
    "id, employee_number, first_name, surname, other_names, date_of_birth, gender, "
    "email, phone, residential_address, emergency_contact_name, "
    "emergency_contact_phone, emergency_contact_relationship, hire_date, "
    "employment_status, profile_photo_path, is_active, created_at, updated_at"
)
ASSIGNMENT_SELECT = (
    "id, position_id, start_date, end_date, assignment_status, "
    "positions!inner(id, title, sbu_id, department_id, "
    "sbus!inner(id, name, cluster_id), departments!inner(id, name))"
)
PROFILE_WITH_EMPLOYMENT = (
    PROFILE_COLUMNS
    + ", employee_assignments!employee_assignments_profile_id_fkey!inner("
    + ASSIGNMENT_SELECT
    + ")"
)
_RPC_PERMISSION_MESSAGES = {
    "you are not authorised to register employees.",
    "you do not have access to register employees in this sbu and department.",
    "insufficient permissions to transfer employees",
    "no access to the employee current department",
    "no access to the destination department",
    "active application account required",
    "no active application user account was found.",
}


def _rows(value: Any) -> list[dict[str, Any]]:
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def _raise_rpc_permission_error(exc: APIError) -> None:
    message = str(getattr(exc, "message", "") or "").strip().lower()
    if str(getattr(exc, "code", "")) == "P0001" and message in _RPC_PERMISSION_MESSAGES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The employee operation is not permitted for this account or organisation scope",
        ) from exc


def _summary(row: dict[str, Any]) -> dict[str, Any]:
    position = row.get("positions") or {}
    sbu = position.get("sbus") or {}
    department = position.get("departments") or {}
    return {
        "id": row["id"],
        "position_id": row["position_id"],
        "position_title": position.get("title"),
        "sbu_id": position.get("sbu_id"),
        "sbu_name": sbu.get("name"),
        "cluster_id": sbu.get("cluster_id"),
        "department_id": position.get("department_id"),
        "department_name": department.get("name"),
        "start_date": row["start_date"],
        "end_date": row.get("end_date"),
        "assignment_status": row["assignment_status"],
    }


def _normalise_profile(row: dict[str, Any]) -> dict[str, Any]:
    result = {key: value for key, value in row.items() if key != "employee_assignments"}
    assignments = _rows(row.get("employee_assignments"))
    current = next(
        (item for item in assignments if item.get("assignment_status") == "active"),
        assignments[0] if assignments else None,
    )
    result["current_employment"] = _summary(current) if current else None
    return result


async def list_employees(
    db: AsyncClient,
    *, limit: int, offset: int, search: str | None,
    sbu_id: UUID | None, cluster_id: UUID | None, department_id: UUID | None,
    employment_status: str | None, active_employment: bool | None,
    is_active: bool | None,
) -> EmployeePage:
    query = db.table("profiles").select(PROFILE_WITH_EMPLOYMENT, count="exact")
    if search:
        # Prevent PostgREST filter grammar characters from being treated as syntax.
        term = search.strip().replace("%", "\\%").replace(",", " ").replace("(", " ").replace(")", " ")
        query = query.or_(
            f"employee_number.ilike.%{term}%,first_name.ilike.%{term}%,surname.ilike.%{term}%"
        )
    if employment_status is not None:
        query = query.eq("employment_status", employment_status)
    if is_active is not None:
        query = query.eq("is_active", is_active)
    if sbu_id:
        query = query.eq("employee_assignments.positions.sbu_id", str(sbu_id))
    if cluster_id:
        query = query.eq("employee_assignments.positions.sbus.cluster_id", str(cluster_id))
    if department_id:
        query = query.eq("employee_assignments.positions.department_id", str(department_id))
    if active_employment is True:
        query = query.eq("employee_assignments.assignment_status", "active")
    elif active_employment is False:
        query = query.neq("employee_assignments.assignment_status", "active")
    response = await (
        query.order("surname").order("first_name").order("id")
        .range(offset, offset + limit - 1).execute()
    )
    rows = [_normalise_profile(row) for row in _rows(response.data)]
    return EmployeePage(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def get_employee(db: AsyncClient, profile_id: UUID) -> dict[str, Any]:
    response = await (
        db.table("profiles").select(PROFILE_COLUMNS).eq("id", str(profile_id))
        .limit(1).execute()
    )
    rows = _rows(response.data)
    if not rows:
        raise HTTPException(status_code=404, detail="Employee not found or access denied")
    result = rows[0]
    result["current_employment"] = None
    history = await employment_history(db, profile_id)
    result["current_employment"] = next(
        (item for item in history if item["assignment_status"] == "active"), None
    )
    return result


async def employment_history(db: AsyncClient, profile_id: UUID) -> list[dict[str, Any]]:
    response = await (
        db.table("employee_assignments").select(ASSIGNMENT_SELECT)
        .eq("profile_id", str(profile_id)).order("start_date").order("id").execute()
    )
    return [_summary(row) for row in _rows(response.data)]


async def register_employee(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    # Parameter names and values mirror public.register_employee exactly.
    arguments = {
        "p_employee_number": payload["employee_number"],
        "p_first_name": payload["first_name"],
        "p_surname": payload["surname"],
        "p_hire_date": payload["hire_date"].isoformat(),
        "p_position_id": str(payload["position_id"]),
        "p_other_names": payload.get("other_names"),
        "p_date_of_birth": payload.get("date_of_birth").isoformat() if payload.get("date_of_birth") else None,
        "p_gender": payload.get("gender"),
        "p_national_id": payload.get("national_id"),
        "p_passport_number": payload.get("passport_number"),
        "p_email": payload.get("email"),
        "p_phone": payload.get("phone"),
        "p_residential_address": payload.get("residential_address"),
        "p_emergency_contact_name": payload.get("emergency_contact_name"),
        "p_emergency_contact_phone": payload.get("emergency_contact_phone"),
        "p_emergency_contact_relationship": payload.get("emergency_contact_relationship"),
        "p_profile_photo_path": payload.get("profile_photo_path"),
        "p_reporting_manager_id": str(payload["reporting_manager_id"]) if payload.get("reporting_manager_id") else None,
        "p_notes": payload.get("notes"),
    }
    try:
        response = await db.rpc("register_employee", arguments).execute()
    except APIError as exc:
        _raise_rpc_permission_error(exc)
        raise
    profile_id = response.data
    if isinstance(profile_id, list):
        profile_id = profile_id[0] if profile_id else None
    if not profile_id:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Employee registration did not return a profile ID")
    return {"id": profile_id}


async def update_profile(
    db: AsyncClient, profile_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    response = await (
        db.table("profiles").update(payload).eq("id", str(profile_id))
        .select(PROFILE_COLUMNS).execute()
    )
    rows = _rows(response.data)
    if not rows:
        raise HTTPException(status_code=404, detail="Employee not found or access denied")
    rows[0]["current_employment"] = None
    history = await employment_history(db, profile_id)
    rows[0]["current_employment"] = next(
        (item for item in history if item["assignment_status"] == "active"), None
    )
    return rows[0]


async def transfer_employee(
    db: AsyncClient, profile_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    arguments = {
        "p_profile_id": str(profile_id),
        "p_new_position_id": str(payload["new_position_id"]),
        "p_transfer_date": payload["transfer_date"].isoformat(),
        "p_transfer_reason": payload["transfer_reason"],
        "p_reporting_manager_id": str(payload["reporting_manager_id"]) if payload.get("reporting_manager_id") else None,
        "p_notes": payload.get("notes"),
    }
    try:
        response = await db.rpc("transfer_employee", arguments).execute()
    except APIError as exc:
        _raise_rpc_permission_error(exc)
        raise
    assignment_id = response.data
    if isinstance(assignment_id, list):
        assignment_id = assignment_id[0] if assignment_id else None
    if not assignment_id:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Transfer function did not return an assignment ID")
    return {"assignment_id": assignment_id}
