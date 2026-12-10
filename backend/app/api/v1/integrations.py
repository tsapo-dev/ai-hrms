from typing import Annotated

from fastapi import APIRouter, Depends, Query
from supabase import AsyncClient

from app.core.dependencies import get_db, require_roles
from app.schemas.operations import EmailIntegrationPage
from app.services import operations as service


router = APIRouter(prefix="/integrations", tags=["Integrations"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
SuperAdministrator = Annotated[
    list[dict[str, str]], Depends(require_roles("super_administrator"))
]


@router.get("/email", response_model=EmailIntegrationPage)
async def list_email_integrations(
    db: DBClient,
    _roles: SuperAdministrator,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    return await service.list_email_integrations(db, limit=limit, offset=offset)
