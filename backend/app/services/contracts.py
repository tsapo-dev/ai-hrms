from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from supabase import AsyncClient

from app.schemas.contracts import ContractPage


CONTRACT_COLUMNS = (
    "id, profile_id, contract_number, contract_type, start_date, expiry_date, "
    "probation_start_date, probation_end_date, renewal_status, notice_period_days, "
    "contract_status, created_at, updated_at, "
    "profiles!contracts_profile_id_fkey(id, employee_number, first_name, other_names, surname)"
)
def _rows(value: Any) -> list[dict[str, Any]]:
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def _normalise_contract(row: dict[str, Any]) -> dict[str, Any]:
    return {
        key: value
        for key, value in row.items()
        if key != "profiles"
    } | {"employee": row.get("profiles")}


async def list_contracts(
    db: AsyncClient,
    *,
    limit: int,
    offset: int,
    search: str | None,
    profile_id: UUID | None,
    contract_status: str | None,
) -> ContractPage:
    query = db.table("contracts").select(CONTRACT_COLUMNS, count="exact")
    if profile_id is not None:
        query = query.eq("profile_id", str(profile_id))
    if contract_status is not None:
        query = query.eq("contract_status", contract_status)
    if search:
        term = search.strip().replace("%", "\\%").replace(",", " ").replace("(", " ").replace(")", " ")
        query = query.or_(
            f"contract_number.ilike.%{term}%,contract_type.ilike.%{term}%"
        )

    response = await (
        query.order("expiry_date")
        .order("start_date", desc=True)
        .order("id")
        .range(offset, offset + limit - 1)
        .execute()
    )
    rows = [_normalise_contract(row) for row in _rows(response.data)]
    return ContractPage(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def create_contract(
    db: AsyncClient,
    payload: dict[str, Any],
) -> dict[str, Any]:
    response = await (
        db.table("contracts")
        .insert(payload)
        .select(CONTRACT_COLUMNS)
        .execute()
    )
    rows = _rows(response.data)
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The contract was not returned after creation",
        )
    return _normalise_contract(rows[0])
