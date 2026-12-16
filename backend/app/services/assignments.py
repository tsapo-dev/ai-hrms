from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.schemas.assignments import AssignmentPage


ASSIGNMENT_COLUMNS = (
    "id, profile_id, position_id, start_date, end_date, assignment_status, "
    "profiles!employee_assignments_profile_id_fkey!inner("
    "id, employee_number, first_name, other_names, surname), "
    "positions!inner("
    "id, title, sbu_id, department_id, "
    "sbus!inner(id, name), departments!inner(id, name))"
)


def _rows(value: Any) -> list[dict[str, Any]]:
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def _normalise(row: dict[str, Any]) -> dict[str, Any]:
    employee = row.get("profiles") or {}
    position = row.get("positions") or {}
    sbu = position.get("sbus") or {}
    department = position.get("departments") or {}
    return {
        "id": row["id"],
        "profile_id": row["profile_id"],
        "position_id": row["position_id"],
        "employee_number": employee.get("employee_number"),
        "first_name": employee.get("first_name"),
        "other_names": employee.get("other_names"),
        "surname": employee.get("surname"),
        "position_title": position.get("title"),
        "sbu_id": position.get("sbu_id"),
        "sbu_name": sbu.get("name"),
        "department_id": position.get("department_id"),
        "department_name": department.get("name"),
        "start_date": row["start_date"],
        "end_date": row.get("end_date"),
        "assignment_status": row["assignment_status"],
    }


async def list_assignments(
    db: AsyncClient,
    *,
    limit: int,
    offset: int,
    profile_id: UUID | None,
    assignment_status: str | None,
    sbu_id: UUID | None,
    department_id: UUID | None,
) -> AssignmentPage:
    query = db.table("employee_assignments").select(ASSIGNMENT_COLUMNS, count="exact")
    if profile_id is not None:
        query = query.eq("profile_id", str(profile_id))
    if assignment_status is not None:
        query = query.eq("assignment_status", assignment_status)
    if sbu_id is not None:
        query = query.eq("positions.sbu_id", str(sbu_id))
    if department_id is not None:
        query = query.eq("positions.department_id", str(department_id))

    response = await (
        query.order("start_date", desc=True)
        .order("id", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    )
    rows = [_normalise(row) for row in _rows(response.data)]
    return AssignmentPage(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )
