from datetime import date
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from supabase import AsyncClient

from app.schemas.attendance import AttendancePage, AttendanceStatus


BASE_SELECT = (
    "id, profile_id, attendance_date, clock_in, clock_out, clocking_method, "
    "attendance_status, late_minutes, early_departure_minutes, overtime_minutes, "
    "correction_status, corrected_at, created_at, updated_at, "
    "profiles(id, employee_number, first_name, surname)"
)
ORG_SELECT = (
    "id, profile_id, attendance_date, clock_in, clock_out, clocking_method, "
    "attendance_status, late_minutes, early_departure_minutes, overtime_minutes, "
    "correction_status, corrected_at, created_at, updated_at, "
    "profiles!inner(id, employee_number, first_name, surname, "
    "employee_assignments!inner(assignment_status, end_date, positions!inner(" 
    "id, title, sbu_id, department_id, sbus!inner(id, name, cluster_id), "
    "departments!inner(id, name))))"
)
EMPLOYMENT_SELECT = (
    "id, assignment_status, end_date, positions!inner(id, title, sbu_id, department_id, "
    "sbus!inner(id, name, cluster_id), departments!inner(id, name))"
)
STATUSES: tuple[AttendanceStatus, ...] = (
    "present", "absent", "late", "half_day", "on_leave", "holiday", "weekend", "rest_day"
)


def _rows(data: Any) -> list[dict[str, Any]]:
    if data is None:
        return []
    return data if isinstance(data, list) else [data]


def _one(data: Any) -> dict[str, Any] | None:
    rows = _rows(data)
    return rows[0] if rows else None


def _employee(profile: Any) -> dict[str, Any] | None:
    profile_row = _one(profile)
    if profile_row is None:
        return None
    return {
        "id": profile_row["id"],
        "employee_number": profile_row["employee_number"],
        "first_name": profile_row["first_name"],
        "surname": profile_row["surname"],
    }


def _organisation(assignment: dict[str, Any] | None) -> dict[str, Any] | None:
    if assignment is None:
        return None
    position = _one(assignment.get("positions")) or {}
    sbu = _one(position.get("sbus")) or {}
    department = _one(position.get("departments")) or {}
    if not position:
        return None
    return {
        "position_id": position["id"],
        "position_title": position.get("title"),
        "sbu_id": position["sbu_id"],
        "sbu_name": sbu.get("name"),
        "cluster_id": sbu.get("cluster_id"),
        "department_id": position["department_id"],
        "department_name": department.get("name"),
    }


def _normalise(row: dict[str, Any]) -> dict[str, Any]:
    result = {key: value for key, value in row.items() if key not in {"profiles", "employee_assignments"}}
    profile = _one(row.get("profiles"))
    result["employee"] = _employee(profile)
    assignments = _rows(profile.get("employee_assignments")) if profile else []
    active = next(
        (a for a in assignments if a.get("assignment_status") == "active" and a.get("end_date") is None),
        None,
    )
    result["current_organisation"] = _organisation(active)
    return result


def _query(
    db: AsyncClient,
    *,
    profile_id: UUID | None,
    date_from: date | None,
    date_to: date | None,
    attendance_status: str | None,
    sbu_id: UUID | None,
    cluster_id: UUID | None,
    department_id: UUID | None,
    count: str | None = None,
    columns: str | None = None,
):
    has_org_filter = any((sbu_id, cluster_id, department_id))
    selected = columns or (ORG_SELECT if has_org_filter else BASE_SELECT)
    query = db.table("attendance").select(selected, count=count)
    if profile_id:
        query = query.eq("profile_id", str(profile_id))
    if date_from:
        query = query.gte("attendance_date", date_from.isoformat())
    if date_to:
        query = query.lte("attendance_date", date_to.isoformat())
    if attendance_status:
        query = query.eq("attendance_status", attendance_status)
    if sbu_id:
        query = query.eq("profiles.employee_assignments.positions.sbu_id", str(sbu_id))
        query = query.eq("profiles.employee_assignments.assignment_status", "active")
        query = query.is_("profiles.employee_assignments.end_date", "null")
    if cluster_id:
        query = query.eq("profiles.employee_assignments.positions.sbus.cluster_id", str(cluster_id))
        query = query.eq("profiles.employee_assignments.assignment_status", "active")
        query = query.is_("profiles.employee_assignments.end_date", "null")
    if department_id:
        query = query.eq("profiles.employee_assignments.positions.department_id", str(department_id))
        query = query.eq("profiles.employee_assignments.assignment_status", "active")
        query = query.is_("profiles.employee_assignments.end_date", "null")
    return query


async def list_attendance(
    db: AsyncClient,
    *,
    limit: int,
    offset: int,
    profile_id: UUID | None,
    date_from: date | None,
    date_to: date | None,
    attendance_status: str | None,
    sbu_id: UUID | None,
    cluster_id: UUID | None,
    department_id: UUID | None,
) -> AttendancePage:
    query = _query(
        db, profile_id=profile_id, date_from=date_from, date_to=date_to,
        attendance_status=attendance_status, sbu_id=sbu_id, cluster_id=cluster_id,
        department_id=department_id, count="exact",
    )
    response = await query.order("attendance_date", desc=True).order("id").range(
        offset, offset + limit - 1
    ).execute()
    rows = [_normalise(row) for row in _rows(response.data)]
    return AttendancePage(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def get_attendance(db: AsyncClient, attendance_id: UUID) -> dict[str, Any]:
    response = await db.table("attendance").select(BASE_SELECT).eq(
        "id", str(attendance_id)
    ).limit(1).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Attendance record not found or access denied")
    result = _normalise(row)
    profile = _one(row.get("profiles"))
    if profile:
        assignments = await db.table("employee_assignments").select(EMPLOYMENT_SELECT).eq(
            "profile_id", str(profile["id"])
        ).eq("assignment_status", "active").is_("end_date", "null").limit(1).execute()
        result["current_organisation"] = _organisation(_one(assignments.data))
    return result


async def record_attendance(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    response = await db.table("attendance").insert(payload).select(BASE_SELECT).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=502, detail="The database did not return the attendance record")
    return _normalise(row)


async def attendance_summary(
    db: AsyncClient,
    *,
    profile_id: UUID | None,
    date_from: date | None,
    date_to: date | None,
    sbu_id: UUID | None,
    cluster_id: UUID | None,
    department_id: UUID | None,
) -> dict[str, Any]:
    common = {
        "profile_id": profile_id, "date_from": date_from, "date_to": date_to,
        "sbu_id": sbu_id, "cluster_id": cluster_id, "department_id": department_id,
    }
    has_org_filter = any((sbu_id, cluster_id, department_id))
    summary_columns = ORG_SELECT if has_org_filter else "id"
    total_response = await _query(
        db, attendance_status=None, count="exact", columns=summary_columns, **common
    ).limit(1).execute()
    by_status: dict[str, int] = {}
    for value in STATUSES:
        response = await _query(
            db, attendance_status=value, count="exact", columns=summary_columns, **common
        ).limit(1).execute()
        by_status[value] = response.count or 0
    return {
        "date_from": date_from,
        "date_to": date_to,
        "total_records": total_response.count or 0,
        "by_status": by_status,
    }
