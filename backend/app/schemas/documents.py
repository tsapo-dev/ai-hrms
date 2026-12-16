from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from app.schemas.organisation import Page


DocumentVerificationStatus = Literal["pending", "verified", "rejected", "expired"]


class DocumentEmployee(BaseModel):
    id: UUID
    employee_number: str
    first_name: str
    other_names: str | None
    surname: str


class EmployeeDocumentRead(BaseModel):
    id: UUID
    profile_id: UUID
    document_type: str
    document_title: str | None
    file_name: str
    mime_type: str | None
    file_size: int | None
    issue_date: date | None
    expiry_date: date | None
    verification_status: DocumentVerificationStatus
    uploaded_at: datetime
    employee: DocumentEmployee | None = None


class DocumentDownloadUrl(BaseModel):
    url: str
    expires_in: int
    file_name: str
    mime_type: str | None


EmployeeDocumentPage = Page[EmployeeDocumentRead]
