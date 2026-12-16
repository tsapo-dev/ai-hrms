from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from supabase import AsyncClient

from app.core.dependencies import get_db, require_roles
from app.schemas.documents import DocumentDownloadUrl, EmployeeDocumentPage, EmployeeDocumentRead
from app.services import documents as service


router = APIRouter(prefix="/documents", tags=["Employee documents"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
HRStaff = Annotated[
    list[dict[str, object]],
    Depends(require_roles("super_administrator", "hr_manager", "hr_officer")),
]


@router.get("", response_model=EmployeeDocumentPage)
async def list_employee_documents(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    profile_id: UUID | None = None,
    document_type: str | None = Query(default=None, min_length=1, max_length=60),
    search: str | None = Query(default=None, min_length=1, max_length=100),
):
    """List employee document metadata visible through the caller's RLS policies."""
    return await service.list_employee_documents(
        db,
        limit=limit,
        offset=offset,
        profile_id=profile_id,
        document_type=document_type,
        search=search,
    )


@router.post(
    "",
    response_model=EmployeeDocumentRead,
    status_code=status.HTTP_201_CREATED,
)
async def upload_employee_document(
    db: DBClient,
    _hr_staff: HRStaff,
    profile_id: Annotated[UUID, Form()],
    document_type: Annotated[str, Form(min_length=1, max_length=60)],
    file: Annotated[UploadFile, File()],
    document_title: Annotated[str | None, Form(max_length=200)] = None,
    issue_date: Annotated[date | None, Form()] = None,
    expiry_date: Annotated[date | None, Form()] = None,
):
    """Upload a supported file using the caller's Storage JWT and metadata RLS."""
    return await service.upload_employee_document(
        db,
        profile_id=profile_id,
        document_type=document_type,
        document_title=document_title,
        issue_date=issue_date,
        expiry_date=expiry_date,
        file=file,
    )


@router.get("/{document_id}/signed-url", response_model=DocumentDownloadUrl)
async def get_employee_document_signed_url(
    document_id: UUID,
    db: DBClient,
    download: bool = False,
):
    """Return a short-lived URL for a document visible to the caller."""
    return await service.get_employee_document_download_url(
        db,
        document_id,
        download=download,
    )
