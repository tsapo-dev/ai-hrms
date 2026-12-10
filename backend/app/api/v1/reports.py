from typing import Annotated

from fastapi import APIRouter, Depends
from supabase import AsyncClient

from app.core.dependencies import get_db
from app.schemas.reports import ReportSummary
from app.services import reports as service


router = APIRouter(prefix="/reports", tags=["Reports"])
DBClient = Annotated[AsyncClient, Depends(get_db)]


@router.get("/summary", response_model=ReportSummary)
async def summary(db: DBClient):
    return await service.summary(db)
