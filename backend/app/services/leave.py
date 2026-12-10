from datetime import date, datetime, timezone
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from supabase import AsyncClient

from app.schemas.leave import LeaveRequestPage


LEAVE_COLUMNS = (
    "id, profile_id, leave_type, start_date, end_date, leave_days, reason, "
    "supporting_document_id, approval_status, approver_id, approval_date, "
    "rejection_reason, created_at, updated_at, "
    "profiles!inner(id, employee_number, first_name, surname)"
)
LEAVE_ORG_COLUMNS = (
    "id, profile_id, leave_type, start_date, end_date, leave_days, reason, "
    "supporting_document_id, approval_status, approver_id, approval_date, "
    "rejection_reason, created_at, updated_at, profiles!inner(" 
    "id, employee_number, first_name, surname, employee_assignments!inner(" 
    "assignment_status, end_date, positions!inner(sbu_id, department_id, "
    "sbus!inner(cluster_id))))"
)


def _rows(data: Any) -> list[dict[str, Any]]:
    if data is None:
        return []
    return data if isinstance(data, list) else [data]


def _one(data: Any) -> dict[str, Any] | None:
    rows = _rows(data)
    return rows[0] if rows else None


def _normalise(row: dict[str, Any]) -> dict[str, Any]:
    result = {key: value for key, value in row.items() if key != "profiles"}
    profile = _one(row.get("profiles"))
    result["employee"] = (
        {
            "id": profile["id"],
            "employee_number": profile["employee_number"],
            "first_name": profile["first_name"],
            "surname": profile["surname"],
        }
        if profile
        else None
    )
    return result


async def _validate_supporting_document(
    db: AsyncClient, document_id: UUID | str | None, profile_id: UUID | str
) -> None:
    if document_id is None:
        return
    response = await db.table("documents").select(
        "id, profile_id, candidate_id"
    ).eq("id", str(document_id)).limit(1).execute()
    document = _one(response.data)
    if (
        document is None
        or str(document.get("profile_id")) != str(profile_id)
        or document.get("candidate_id") is not None
    ):
        raise HTTPException(
            status_code=422,
            detail="The supporting document must be accessible and belong to this employee profile",
        )


def _query(
    db: AsyncClient,
    *,
    employee_id: UUID | None,
    leave_type: str | None,
    approval_status: str | None,
    date_from: date | None,
    date_to: date | None,
    sbu_id: UUID | None,
    cluster_id: UUID | None,
    department_id: UUID | None,
    count: str | None = None,
):
    has_org_filter = any((sbu_id, cluster_id, department_id))
    query = db.table("leave_requests").select(
        LEAVE_ORG_COLUMNS if has_org_filter else LEAVE_COLUMNS,
        count=count,
    )
    if employee_id:
        query = query.eq("profile_id", str(employee_id))
    if leave_type:
        query = query.eq("leave_type", leave_type)
    if approval_status:
        query = query.eq("approval_status", approval_status)
    # Date-range filtering returns requests that overlap the requested interval.
    if date_from:
        query = query.gte("end_date", date_from.isoformat())
    if date_to:
        query = query.lte("start_date", date_to.isoformat())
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


async def list_leave_requests(
    db: AsyncClient,
    *,
    limit: int,
    offset: int,
    employee_id: UUID | None,
    leave_type: str | None,
    approval_status: str | None,
    date_from: date | None,
    date_to: date | None,
    sbu_id: UUID | None,
    cluster_id: UUID | None,
    department_id: UUID | None,
) -> LeaveRequestPage:
    query = _query(
        db, employee_id=employee_id, leave_type=leave_type,
        approval_status=approval_status, date_from=date_from, date_to=date_to,
        sbu_id=sbu_id, cluster_id=cluster_id, department_id=department_id,
        count="exact",
    )
    response = await query.order("created_at", desc=True).order("id").range(
        offset, offset + limit - 1
    ).execute()
    rows = [_normalise(row) for row in _rows(response.data)]
    return LeaveRequestPage(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def get_leave_request(db: AsyncClient, request_id: UUID) -> dict[str, Any]:
    response = await db.table("leave_requests").select(LEAVE_COLUMNS).eq(
        "id", str(request_id)
    ).limit(1).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Leave request not found or access denied")
    return _normalise(row)


async def create_leave_request(
    db: AsyncClient, payload: dict[str, Any]
) -> dict[str, Any]:
    await _validate_supporting_document(
        db, payload.get("supporting_document_id"), payload["profile_id"]
    )
    response = await db.table("leave_requests").insert(payload).select(
        LEAVE_COLUMNS
    ).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=502, detail="The database did not return the leave request")
    return _normalise(row)


async def update_leave_request(
    db: AsyncClient, request_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    current = await get_leave_request(db, request_id)
    next_start = payload.get("start_date", current["start_date"])
    next_end = payload.get("end_date", current["end_date"])
    if isinstance(next_start, str):
        next_start = date.fromisoformat(next_start)
    if isinstance(next_end, str):
        next_end = date.fromisoformat(next_end)
    if next_end < next_start:
        raise HTTPException(status_code=422, detail="end_date must be on or after start_date")
    await _validate_supporting_document(
        db,
        payload.get("supporting_document_id"),
        current["profile_id"],
    )
    response = await db.table("leave_requests").update(payload).eq(
        "id", str(request_id)
    ).select(LEAVE_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Leave request not found or access denied")
    return _normalise(row)


async def decide_leave_request(
    db: AsyncClient,
    request_id: UUID,
    *,
    approval_status: str,
    rejection_reason: str | None,
    approver_profile_id: UUID | str | None,
) -> dict[str, Any]:
    # The schema has no transition constraint or history table; only the actual
    # status check is enforced. The latest approver and decision time are stored.
    await get_leave_request(db, request_id)
    payload = {
        "approval_status": approval_status,
        "approver_id": str(approver_profile_id) if approver_profile_id else None,
        "approval_date": datetime.now(timezone.utc).isoformat(),
        "rejection_reason": rejection_reason if approval_status == "rejected" else None,
    }
    response = await db.table("leave_requests").update(payload).eq(
        "id", str(request_id)
    ).select(LEAVE_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Leave request not found or access denied")
    return _normalise(row)
