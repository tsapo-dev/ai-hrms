from collections.abc import AsyncIterator, Callable
from typing import Annotated, Any
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import AsyncClient

from app.core.database import get_authenticated_db
from app.core.security import verify_supabase_token


bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
) -> dict[str, Any]:
    """Return verified JWT claims, with no authorization from client roles."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Bearer access token required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return await verify_supabase_token(credentials.credentials)


async def get_db(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
    claims: Annotated[dict[str, Any], Depends(get_current_user)],
) -> AsyncIterator[AsyncClient]:
    """Create a user-token Supabase client so PostgreSQL RLS remains active."""
    # The shared dependency cache means this credential is the one verified by
    # get_current_user; keep a defensive check for direct overrides/callers.
    if credentials is None or not claims.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Bearer access token required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    async for client in get_authenticated_db(credentials.credentials):
        yield client


async def get_current_app_user(
    db: Annotated[AsyncClient, Depends(get_db)],
    claims: Annotated[dict[str, Any], Depends(get_current_user)],
) -> dict[str, Any]:
    """Resolve the active public.users row through the caller's RLS client."""
    response = (
        await db.table("users")
        .select(
            "id, auth_user_id, profile_id, account_status, "
            "last_login_at, created_at, updated_at"
        )
        .eq("auth_user_id", claims["sub"])
        .eq("account_status", "active")
        .limit(1)
        .execute()
    )
    if not response.data:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="An active application user account is required",
        )
    return response.data[0]


async def get_active_user_roles(
    db: Annotated[AsyncClient, Depends(get_db)],
    app_user: Annotated[dict[str, Any], Depends(get_current_app_user)],
) -> list[dict[str, Any]]:
    """Resolve active role assignments only for the current application user."""
    response = (
        await db.table("user_roles")
        .select(
            "id, assigned_at, roles!inner(id, role_code, role_name, is_active)"
        )
        .eq("user_id", app_user["id"])
        .is_("revoked_at", "null")
        .eq("roles.is_active", True)
        .execute()
    )
    active_roles: list[dict[str, Any]] = []
    for assignment in response.data or []:
        role = assignment.get("roles")
        if role and role.get("is_active"):
            active_roles.append(
                {
                    "id": role["id"],
                    "role_code": role["role_code"],
                    "role_name": role["role_name"],
                    "assigned_at": assignment["assigned_at"],
                }
            )
    return active_roles


async def get_current_access_scopes(
    db: Annotated[AsyncClient, Depends(get_db)],
    app_user: Annotated[dict[str, Any], Depends(get_current_app_user)],
) -> list[dict[str, Any]]:
    """Resolve active scope rows for the current user, including multiple rows."""
    response = (
        await db.table("user_access_scopes")
        .select(
            "id, scope_type, cluster_id, sbu_id, department_id, assigned_at"
        )
        .eq("user_id", app_user["id"])
        .is_("revoked_at", "null")
        .execute()
    )
    return response.data or []


def require_roles(*allowed_role_codes: str) -> Callable[..., Any]:
    """Build a dependency that accepts any listed active database role."""
    if not allowed_role_codes or any(not code.strip() for code in allowed_role_codes):
        raise ValueError("At least one non-empty role code is required")
    expected = frozenset(allowed_role_codes)

    async def check_roles(
        roles: Annotated[list[dict[str, Any]], Depends(get_active_user_roles)],
    ) -> list[dict[str, Any]]:
        actual = {role["role_code"] for role in roles}
        if actual.isdisjoint(expected):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="The required role is not assigned to this user",
            )
        return roles

    return check_roles


def require_department_scope(
    sbu_id: UUID,
    department_id: UUID,
) -> Callable[..., Any]:
    """Check scope with the recovered `can_access_department` DB function.

    The database helper remains authoritative for company, cluster, SBU and
    department scope hierarchy. It runs through the caller's JWT/RLS client.
    """

    async def check_department_scope(
        db: Annotated[AsyncClient, Depends(get_db)],
        _app_user: Annotated[dict[str, Any], Depends(get_current_app_user)],
    ) -> None:
        response = await db.rpc(
            "can_access_department",
            {
                "requested_sbu_id": str(sbu_id),
                "requested_department_id": str(department_id),
            },
        ).execute()
        if response.data is not True:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="The user does not have access to this organisation scope",
            )

    return check_department_scope
