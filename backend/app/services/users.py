from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from supabase import AsyncClient

from app.schemas.organisation import Page
from app.schemas.users import AccountStatus


USER_COLUMNS = "id, profile_id, account_status, last_login_at, created_at, updated_at"
ROLE_ASSIGNMENT_COLUMNS = "id, assigned_at, roles!inner(id, role_code, role_name, is_active)"
SCOPE_COLUMNS = "id, scope_type, cluster_id, sbu_id, department_id, assigned_at"


def _rows(data: Any) -> list[dict[str, Any]]:
    if data is None:
        return []
    if isinstance(data, list):
        return data
    return [data]


def _one(data: Any) -> dict[str, Any] | None:
    values = _rows(data)
    return values[0] if values else None


def _uuid_result(data: Any) -> str | None:
    if isinstance(data, list):
        data = data[0] if data else None
    if isinstance(data, dict):
        data = next(iter(data.values()), None)
    if data is None:
        return None
    return str(data)


async def list_users(
    db: AsyncClient,
    *,
    limit: int,
    offset: int,
    account_status: AccountStatus | None,
) -> Page[dict[str, Any]]:
    query = db.table("users").select(USER_COLUMNS, count="exact")
    if account_status is not None:
        query = query.eq("account_status", account_status)
    response = await (
        query.order("created_at", desc=True)
        .order("id")
        .range(offset, offset + limit - 1)
        .execute()
    )
    rows = _rows(response.data)
    return Page(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def get_user(db: AsyncClient, user_id: UUID | str) -> dict[str, Any]:
    response = (
        await db.table("users")
        .select(USER_COLUMNS)
        .eq("id", str(user_id))
        .limit(1)
        .execute()
    )
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="User not found or access denied")
    return row


async def _require_active_user(db: AsyncClient, user_id: UUID) -> dict[str, Any]:
    response = (
        await db.table("users")
        .select("id, account_status")
        .eq("id", str(user_id))
        .eq("account_status", "active")
        .limit(1)
        .execute()
    )
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Active user not found")
    return row


async def _require_existing_user(db: AsyncClient, user_id: UUID) -> dict[str, Any]:
    response = (
        await db.table("users")
        .select("id, account_status")
        .eq("id", str(user_id))
        .limit(1)
        .execute()
    )
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="User not found or access denied")
    return row


async def _role_assignment(
    db: AsyncClient,
    user_id: UUID | str,
    assignment_id: UUID | str,
) -> dict[str, Any]:
    response = (
        await db.table("user_roles")
        .select(ROLE_ASSIGNMENT_COLUMNS)
        .eq("user_id", str(user_id))
        .eq("id", str(assignment_id))
        .is_("revoked_at", "null")
        .eq("roles.is_active", True)
        .limit(1)
        .execute()
    )
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Active role assignment not found")
    role = row.get("roles")
    if isinstance(role, list):
        role = role[0] if role else None
    if role is None:
        raise HTTPException(status_code=404, detail="Active role assignment not found")
    return {"id": row["id"], "assigned_at": row["assigned_at"], "role": role}


async def list_user_roles(
    db: AsyncClient,
    user_id: UUID,
    *,
    limit: int,
    offset: int,
) -> Page[dict[str, Any]]:
    await _require_existing_user(db, user_id)
    response = (
        await db.table("user_roles")
        .select(ROLE_ASSIGNMENT_COLUMNS, count="exact")
        .eq("user_id", str(user_id))
        .is_("revoked_at", "null")
        .eq("roles.is_active", True)
        .order("assigned_at", desc=True)
        .order("id")
        .range(offset, offset + limit - 1)
        .execute()
    )
    items = []
    for row in _rows(response.data):
        role = row.get("roles")
        if isinstance(role, list):
            role = role[0] if role else None
        if role is not None:
            items.append({"id": row["id"], "assigned_at": row["assigned_at"], "role": role})
    return Page(
        items=items,
        total=response.count if response.count is not None else len(items),
        limit=limit,
        offset=offset,
    )


async def assign_role(
    db: AsyncClient,
    target_user_id: UUID,
    role_id: UUID,
) -> dict[str, Any]:
    await _require_active_user(db, target_user_id)
    role_response = (
        await db.table("roles")
        .select("id")
        .eq("id", str(role_id))
        .eq("is_active", True)
        .limit(1)
        .execute()
    )
    if not _rows(role_response.data):
        raise HTTPException(status_code=422, detail="Role does not exist or is inactive")

    duplicate = (
        await db.table("user_roles")
        .select("id")
        .eq("user_id", str(target_user_id))
        .eq("role_id", str(role_id))
        .is_("revoked_at", "null")
        .limit(1)
        .execute()
    )
    if _rows(duplicate.data):
        raise HTTPException(status_code=409, detail="This active role is already assigned")

    response = await db.rpc(
        "assign_user_role",
        {"p_user_id": str(target_user_id), "p_role_id": str(role_id)},
    ).execute()
    assignment_id = _uuid_result(response.data)
    if assignment_id is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The role assignment function did not return an assignment ID",
        )
    return await _role_assignment(db, target_user_id, assignment_id)


async def revoke_role(
    db: AsyncClient,
    target_user_id: UUID,
    assignment_id: UUID,
) -> None:
    response = (
        await db.table("user_roles")
        .select("id, revoked_at")
        .eq("user_id", str(target_user_id))
        .eq("id", str(assignment_id))
        .limit(1)
        .execute()
    )
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Role assignment not found")
    if row.get("revoked_at") is not None:
        raise HTTPException(status_code=409, detail="Role assignment is already revoked")

    result = await db.rpc(
        "revoke_user_role", {"p_assignment_id": str(assignment_id)}
    ).execute()
    if result.data is not True:
        raise HTTPException(status_code=404, detail="Active role assignment not found")


async def list_user_scopes(
    db: AsyncClient,
    user_id: UUID,
    *,
    limit: int,
    offset: int,
) -> Page[dict[str, Any]]:
    await _require_existing_user(db, user_id)
    response = (
        await db.table("user_access_scopes")
        .select(SCOPE_COLUMNS, count="exact")
        .eq("user_id", str(user_id))
        .is_("revoked_at", "null")
        .order("assigned_at", desc=True)
        .order("id")
        .range(offset, offset + limit - 1)
        .execute()
    )
    rows = _rows(response.data)
    return Page(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def _scope_duplicate(
    db: AsyncClient,
    user_id: UUID,
    scope_type: str,
    cluster_id: UUID | None,
    sbu_id: UUID | None,
    department_id: UUID | None,
) -> bool:
    query = (
        db.table("user_access_scopes")
        .select("id")
        .eq("user_id", str(user_id))
        .eq("scope_type", scope_type)
        .is_("revoked_at", "null")
    )
    for column, value in (
        ("cluster_id", cluster_id),
        ("sbu_id", sbu_id),
        ("department_id", department_id),
    ):
        query = query.eq(column, str(value)) if value is not None else query.is_(column, "null")
    response = await query.limit(1).execute()
    return bool(_rows(response.data))


async def _get_scope(
    db: AsyncClient,
    user_id: UUID | str,
    scope_id: UUID | str,
    *,
    active_only: bool = True,
) -> dict[str, Any] | None:
    query = (
        db.table("user_access_scopes")
        .select(SCOPE_COLUMNS)
        .eq("user_id", str(user_id))
        .eq("id", str(scope_id))
    )
    if active_only:
        query = query.is_("revoked_at", "null")
    response = await query.limit(1).execute()
    return _one(response.data)


async def assign_scope(
    db: AsyncClient,
    user_id: UUID,
    scope_type: str,
    cluster_id: UUID | None,
    sbu_id: UUID | None,
    department_id: UUID | None,
) -> dict[str, Any]:
    await _require_active_user(db, user_id)
    if await _scope_duplicate(
        db, user_id, scope_type, cluster_id, sbu_id, department_id
    ):
        raise HTTPException(status_code=409, detail="This active access scope is already assigned")

    response = await db.rpc(
        "assign_user_access_scope",
        {
            "p_user_id": str(user_id),
            "p_scope_type": scope_type,
            "p_cluster_id": str(cluster_id) if cluster_id else None,
            "p_sbu_id": str(sbu_id) if sbu_id else None,
            "p_department_id": str(department_id) if department_id else None,
        },
    ).execute()
    scope_id = _uuid_result(response.data)
    if scope_id is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The access-scope function did not return a scope ID",
        )
    row = await _get_scope(db, user_id, scope_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The access-scope function did not return the created scope",
        )
    return row


async def revoke_scope(
    db: AsyncClient,
    user_id: UUID,
    scope_id: UUID,
) -> None:
    row = await _get_scope(db, user_id, scope_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Active access scope not found")
    response = await db.rpc(
        "revoke_user_access_scope", {"p_scope_id": str(scope_id)}
    ).execute()
    if response.data is not True:
        raise HTTPException(status_code=404, detail="Active access scope not found")


async def link_profile(
    db: AsyncClient,
    auth_user_id: UUID,
    profile_id: UUID,
) -> dict[str, Any]:
    existing_auth_link = (
        await db.table("users")
        .select("id")
        .eq("auth_user_id", str(auth_user_id))
        .limit(1)
        .execute()
    )
    if _rows(existing_auth_link.data):
        raise HTTPException(status_code=409, detail="This authentication account is already linked")

    profile = (
        await db.table("profiles")
        .select("id")
        .eq("id", str(profile_id))
        .limit(1)
        .execute()
    )
    if not _rows(profile.data):
        raise HTTPException(status_code=404, detail="Employee profile not found")

    existing_profile_link = (
        await db.table("users")
        .select("id")
        .eq("profile_id", str(profile_id))
        .limit(1)
        .execute()
    )
    if _rows(existing_profile_link.data):
        raise HTTPException(status_code=409, detail="This employee profile is already linked")

    response = await db.rpc(
        "link_employee_login",
        {"p_auth_user_id": str(auth_user_id), "p_profile_id": str(profile_id)},
    ).execute()
    new_user_id = _uuid_result(response.data)
    if new_user_id is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The employee-login function did not return a user ID",
        )
    return await get_user(db, new_user_id)


async def set_account_status(
    db: AsyncClient,
    user_id: UUID,
    account_status: AccountStatus,
) -> dict[str, Any]:
    await _require_existing_user(db, user_id)
    response = await db.rpc(
        "set_user_account_status",
        {
            "p_user_id": str(user_id),
            "p_account_status": account_status,
        },
    ).execute()
    if response.data is not True:
        raise HTTPException(status_code=404, detail="User account status was not changed")
    return await get_user(db, user_id)
