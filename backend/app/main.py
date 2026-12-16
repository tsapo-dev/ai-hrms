import logging
from typing import Any

import httpx
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from postgrest.exceptions import APIError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.router import api_router
from app.core.config import settings


logger = logging.getLogger(__name__)


def error_payload(code: str, message: str, details: Any = None) -> dict[str, Any]:
    error: dict[str, Any] = {"code": code, "message": message}
    if details is not None:
        error["details"] = details
    return {"error": error}


app = FastAPI(
    title=settings.APP_NAME,
    description="Tsapo Group AI-HRMS API",
    version="1.0.0",
    openapi_url="/openapi.json",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.frontend_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(
    request: Request,
    exc: StarletteHTTPException,
) -> JSONResponse:
    del request
    detail = exc.detail
    if isinstance(detail, dict):
        code = str(detail.get("code", "http_error"))
        message = str(detail.get("message", "Request failed"))
        details = detail.get("details")
    else:
        code = {
            401: "unauthorized",
            403: "forbidden",
            404: "not_found",
            422: "validation_error",
            503: "service_unavailable",
        }.get(exc.status_code, "http_error")
        message = str(detail)
        details = None
    headers = exc.headers or {}
    return JSONResponse(
        status_code=exc.status_code,
        content=error_payload(code, message, details),
        headers=headers,
    )


@app.exception_handler(RequestValidationError)
async def request_validation_handler(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    del request
    # Exclude Pydantic's `input` and `ctx` values to avoid echoing submitted
    # personal data or credentials in error responses.
    issues = [
        {
            "location": list(issue.get("loc", ())),
            "message": issue.get("msg", "Invalid value"),
            "type": issue.get("type", "value_error"),
        }
        for issue in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content=error_payload(
            "validation_error",
            "Request validation failed",
            issues,
        ),
    )


@app.exception_handler(APIError)
async def supabase_api_error_handler(
    request: Request,
    exc: APIError,
) -> JSONResponse:
    sqlstate = str(getattr(exc, "code", "") or "")
    logger.error(
        "Supabase/PostgREST request failed with database error code %s on %s",
        sqlstate or "unknown",
        request.url.path,
    )
    status_map = {
        "P0001": (422, "database_rule_violation", "The request violates a database rule"),
        "PGRST301": (401, "unauthorized", "The database rejected the access token"),
        "23505": (409, "conflict", "The requested record conflicts with existing data"),
        "23503": (422, "invalid_reference", "A referenced record is invalid"),
        "23514": (422, "constraint_violation", "The submitted data violates a constraint"),
        "22P02": (422, "invalid_value", "A submitted value has an invalid format"),
        "42501": (403, "forbidden", "The operation is not permitted"),
        "PGRST116": (404, "not_found", "The requested record was not found"),
    }
    mapped = status_map.get(sqlstate)
    if mapped:
        response_status, code, message = mapped
    else:
        response_status, code, message = (
            502,
            "database_error",
            "The database request could not be completed",
        )
    return JSONResponse(
        status_code=response_status,
        content=error_payload(code, message),
    )


@app.exception_handler(httpx.HTTPError)
async def upstream_network_error_handler(
    request: Request,
    exc: httpx.HTTPError,
) -> JSONResponse:
    del request, exc
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content=error_payload(
            "upstream_unavailable",
            "A required upstream service is temporarily unavailable",
        ),
        headers={"Retry-After": "5"},
    )


@app.exception_handler(Exception)
async def unexpected_error_handler(
    request: Request,
    exc: Exception,
) -> JSONResponse:
    del request, exc
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=error_payload("internal_error", "An unexpected server error occurred"),
    )


app.include_router(api_router, prefix=f"/api/{settings.API_VERSION}")


@app.get("/", tags=["Health"])
async def root() -> dict[str, str]:
    return {"message": "AI-HRMS API is running", "version": "1.0.0"}


@app.get(f"/api/{settings.API_VERSION}/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    return {"status": "healthy", "application": settings.APP_NAME}
