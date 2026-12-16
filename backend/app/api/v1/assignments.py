from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from supabase import AsyncClient

from app.core.dependencies import get_db
from app.schemas.assignments import AssignmentPage
from app.services import assignments as service


router = APIRouter(prefix="/assignments", tags=["Employee assignments"])
DBClient = Annotated[AsyncClient, Depends(get_db)]


@router.get("", response_model=AssignmentPage)
async def list_assignments(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    profile_id: UUID | None = None,
    assignment_status: str | None = Query(
        default=None, pattern="^(active|completed|cancelled)$"
    ),
    sbu_id: UUID | None = None,
    department_id: UUID | None = None,
):
    """List assignment history visible through the caller's RLS policies."""
    return await service.list_assignments(
        db,
        limit=limit,
        offset=offset,
        profile_id=profile_id,
        assignment_status=assignment_status,
        sbu_id=sbu_id,
        department_id=department_id,
    )
