from typing import Annotated

from fastapi import APIRouter, Depends, Query
from supabase import AsyncClient

from app.core.dependencies import get_db, require_roles
from app.schemas.operations import (
    AutomationLogPage,
    AutomationRulePage,
    AutomationStatus,
)
from app.services import operations as service


router = APIRouter(prefix="/automation", tags=["Automation"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
AutomationReader = Annotated[
    list[dict[str, str]],
    Depends(require_roles("super_administrator", "hr_manager")),
]


@router.get("/rules", response_model=AutomationRulePage)
async def list_automation_rules(
    db: DBClient,
    _roles: AutomationReader,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    module: str | None = Query(default=None, min_length=1, max_length=100),
    is_active: bool | None = None,
):
    return await service.list_automation_rules(
        db, limit=limit, offset=offset, module=module, is_active=is_active
    )


@router.get("/logs", response_model=AutomationLogPage)
async def list_automation_logs(
    db: DBClient,
    _roles: AutomationReader,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    execution_status: AutomationStatus | None = None,
):
    return await service.list_automation_logs(
        db,
        limit=limit,
        offset=offset,
        execution_status=execution_status,
    )
