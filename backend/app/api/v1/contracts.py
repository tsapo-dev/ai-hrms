from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from supabase import AsyncClient

from app.core.dependencies import get_db, require_roles
from app.schemas.contracts import ContractCreate, ContractPage, ContractRead, ContractStatus
from app.services import contracts as service


router = APIRouter(prefix="/contracts", tags=["Contracts"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
HRStaff = Annotated[
    list[dict[str, object]],
    Depends(require_roles("super_administrator", "hr_manager", "hr_officer")),
]


@router.get("", response_model=ContractPage)
async def list_contracts(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    search: str | None = Query(default=None, min_length=1, max_length=100),
    profile_id: UUID | None = None,
    contract_status: ContractStatus | None = None,
):
    """List contracts visible through the caller's RLS policies."""
    return await service.list_contracts(
        db,
        limit=limit,
        offset=offset,
        search=search,
        profile_id=profile_id,
        contract_status=contract_status,
    )


@router.post(
    "",
    response_model=ContractRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_contract(
    payload: ContractCreate,
    db: DBClient,
    _hr_staff: HRStaff,
):
    """Create a contract for an employee within the caller's database scope."""
    return await service.create_contract(db, payload.model_dump(mode="json", exclude_none=True))
