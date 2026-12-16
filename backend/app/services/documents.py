import logging
from datetime import date
from pathlib import PurePosixPath
from typing import Any
from uuid import UUID, uuid4

import httpx
from fastapi import HTTPException, UploadFile, status
from postgrest.exceptions import APIError
from storage3.utils import StorageException
from supabase import AsyncClient

from app.schemas.documents import EmployeeDocumentPage


logger = logging.getLogger(__name__)

EMPLOYEE_DOCUMENTS_BUCKET = "employee-documents"
MAX_DOCUMENT_BYTES = 10 * 1024 * 1024
SIGNED_URL_TTL_SECONDS = 60

DOCUMENT_BASE_COLUMNS = (
    "id, profile_id, document_type, document_title, file_name, mime_type, "
    "file_size, issue_date, expiry_date, verification_status, uploaded_at"
)
DOCUMENT_COLUMNS = (
    DOCUMENT_BASE_COLUMNS
    + ", profiles!documents_profile_id_fkey!inner("
    "id, employee_number, first_name, other_names, surname)"
)
MIME_EXTENSIONS = {
    "application/pdf": {".pdf"},
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
}
SIGNATURES = {
    "application/pdf": (b"%PDF-",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
}


def _rows(value: Any) -> list[dict[str, Any]]:
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def _normalise_document(row: dict[str, Any]) -> dict[str, Any]:
    employee = row.get("profiles")
    return {
        "id": row["id"],
        "profile_id": row["profile_id"],
        "document_type": row["document_type"],
        "document_title": row.get("document_title"),
        "file_name": row["file_name"],
        "mime_type": row.get("mime_type"),
        "file_size": row.get("file_size"),
        "issue_date": row.get("issue_date"),
        "expiry_date": row.get("expiry_date"),
        "verification_status": row["verification_status"],
        "uploaded_at": row["uploaded_at"],
        "employee": employee,
    }


def _safe_file_name(filename: str | None) -> str:
    if not filename:
        raise HTTPException(status_code=422, detail="A document filename is required")
    name = PurePosixPath(filename.replace("\\", "/")).name.strip()
    if not name or name in {".", ".."} or len(name) > 255:
        raise HTTPException(status_code=422, detail="The document filename is invalid")
    return name


def _validate_file(content_type: str | None, filename: str, content: bytes) -> str:
    allowed_extensions = MIME_EXTENSIONS.get(content_type or "")
    if allowed_extensions is None:
        raise HTTPException(
            status_code=415,
            detail="Only PDF, JPEG, and PNG documents are accepted",
        )
    suffix = PurePosixPath(filename).suffix.lower()
    if suffix not in allowed_extensions:
        raise HTTPException(
            status_code=415,
            detail="The document extension does not match its supported file type",
        )
    if not content or not any(content.startswith(signature) for signature in SIGNATURES[content_type]):
        raise HTTPException(
            status_code=415,
            detail="The uploaded file content does not match its declared type",
        )
    return content_type


def _storage_http_error(exc: StorageException) -> HTTPException:
    try:
        storage_status = int(getattr(exc, "status", 0))
    except (TypeError, ValueError):
        storage_status = 0
    if storage_status == 401:
        return HTTPException(status_code=401, detail="Authentication is required for document storage")
    if storage_status == 403:
        return HTTPException(status_code=403, detail="Document storage access is not permitted")
    if storage_status == 404:
        return HTTPException(status_code=404, detail="The document file was not found")
    if storage_status == 413:
        return HTTPException(status_code=413, detail="The document exceeds the storage size limit")
    return HTTPException(
        status_code=502,
        detail="The document storage service could not complete the request",
    )


async def list_employee_documents(
    db: AsyncClient,
    *,
    limit: int,
    offset: int,
    profile_id: UUID | None,
    document_type: str | None,
    search: str | None,
) -> EmployeeDocumentPage:
    query = (
        db.table("documents")
        .select(DOCUMENT_COLUMNS, count="exact")
        .eq("storage_bucket", EMPLOYEE_DOCUMENTS_BUCKET)
        .not_.is_("profile_id", "null")
        .is_("candidate_id", "null")
    )
    if profile_id is not None:
        query = query.eq("profile_id", str(profile_id))
    if document_type:
        query = query.eq("document_type", document_type)
    if search:
        term = search.strip().replace("%", "\\%").replace(",", " ").replace("(", " ").replace(")", " ")
        query = query.or_(
            f"document_type.ilike.%{term}%,document_title.ilike.%{term}%,file_name.ilike.%{term}%"
        )

    response = await (
        query.order("uploaded_at", desc=True)
        .order("id", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    )
    rows = [_normalise_document(row) for row in _rows(response.data)]
    return EmployeeDocumentPage(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def upload_employee_document(
    db: AsyncClient,
    *,
    profile_id: UUID,
    document_type: str,
    document_title: str | None,
    issue_date: date | None,
    expiry_date: date | None,
    file: UploadFile,
) -> dict[str, Any]:
    document_type = document_type.strip()
    if not document_type or len(document_type) > 60:
        raise HTTPException(status_code=422, detail="Document type must be 1 to 60 characters")
    if issue_date is not None and expiry_date is not None and expiry_date < issue_date:
        raise HTTPException(status_code=422, detail="Expiry date cannot be before issue date")

    profile_response = await (
        db.table("profiles").select("id").eq("id", str(profile_id)).limit(1).execute()
    )
    if not _rows(profile_response.data):
        raise HTTPException(status_code=404, detail="Employee profile not found or not accessible")

    file_name = _safe_file_name(file.filename)
    if file.size is not None and file.size > MAX_DOCUMENT_BYTES:
        raise HTTPException(status_code=413, detail="Documents must be 10 MB or smaller")
    content = await file.read(MAX_DOCUMENT_BYTES + 1)
    if len(content) > MAX_DOCUMENT_BYTES:
        raise HTTPException(status_code=413, detail="Documents must be 10 MB or smaller")
    content_type = _validate_file(file.content_type, file_name, content)

    document_id = uuid4()
    extension = PurePosixPath(file_name).suffix.lower()
    storage_path = f"{profile_id}/{document_id}{extension}"
    storage = db.storage.from_(EMPLOYEE_DOCUMENTS_BUCKET)
    try:
        await storage.upload(
            storage_path,
            content,
            {"content-type": content_type, "upsert": "false"},
        )
    except StorageException as exc:
        raise _storage_http_error(exc) from exc

    metadata = {
        "id": str(document_id),
        "profile_id": str(profile_id),
        "document_type": document_type,
        "document_title": document_title.strip() if document_title and document_title.strip() else None,
        "file_name": file_name,
        "storage_bucket": EMPLOYEE_DOCUMENTS_BUCKET,
        "storage_path": storage_path,
        "mime_type": content_type,
        "file_size": len(content),
        "issue_date": issue_date.isoformat() if issue_date is not None else None,
        "expiry_date": expiry_date.isoformat() if expiry_date is not None else None,
        "verification_status": "pending",
    }
    try:
        response = await (
            db.table("documents")
            .insert(metadata)
            .select(DOCUMENT_BASE_COLUMNS)
            .execute()
        )
    except APIError:
        await _remove_uploaded_file(storage, storage_path)
        raise

    rows = _rows(response.data)
    if not rows:
        await _remove_uploaded_file(storage, storage_path)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Document metadata could not be saved",
        )
    return _normalise_document(rows[0])


async def _remove_uploaded_file(storage: Any, storage_path: str) -> None:
    try:
        await storage.remove([storage_path])
    except (StorageException, httpx.HTTPError) as exc:
        storage_code = getattr(exc, "code", type(exc).__name__)
        try:
            storage_status = int(getattr(exc, "status", 0))
        except (TypeError, ValueError):
            storage_status = 0
        logger.error(
            "Could not remove uploaded document after metadata failure (storage code %s)",
            storage_code or storage_status or "unknown",
        )


async def get_employee_document_download_url(
    db: AsyncClient,
    document_id: UUID,
    *,
    download: bool,
) -> dict[str, Any]:
    response = await (
        db.table("documents")
        .select("id, file_name, storage_bucket, storage_path, mime_type")
        .eq("id", str(document_id))
        .eq("storage_bucket", EMPLOYEE_DOCUMENTS_BUCKET)
        .not_.is_("profile_id", "null")
        .is_("candidate_id", "null")
        .limit(1)
        .execute()
    )
    rows = _rows(response.data)
    if not rows:
        raise HTTPException(status_code=404, detail="Employee document not found or not accessible")
    row = rows[0]
    options = {"download": row["file_name"]} if download else None
    try:
        result = await db.storage.from_(EMPLOYEE_DOCUMENTS_BUCKET).create_signed_url(
            row["storage_path"], 60, options
        )
    except StorageException as exc:
        raise _storage_http_error(exc) from exc

    signed_url = result.get("signedURL") or result.get("signedUrl")
    if not signed_url:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Document storage did not return a download URL",
        )
    return {
        "url": signed_url,
        "expires_in": SIGNED_URL_TTL_SECONDS,
        "file_name": row["file_name"],
        "mime_type": row.get("mime_type"),
    }
