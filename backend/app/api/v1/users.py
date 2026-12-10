from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from supabase import AsyncClient

from app.core.dependencies import (
    get_active_user_roles,
    get_current_access_scopes,
    get_current_app_user,
    get_current_user,
    get_db,
    require_roles,
)
from app.schemas.users import (
    AccountStatus,
    AccountStatusUpdate,
    LinkProfileRequest,
    MyRoleRead,
    RoleAssignmentCreate,
    RoleAssignmentPage,
    RoleAssignmentRead,
    UserPage,
    UserRead,
    UserScopeCreate,
    UserScopePage,
    UserScopeRead,
)
from app.services import users as service


router = APIRouter(prefix="/users", tags=["Users"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
AppUser = Annotated[dict[str, Any], Depends(get_current_app_user)]
UserClaims = Annotated[dict[str, Any], Depends(get_current_user)]
ActiveRoles = Annotated[list[dict[str, Any]], Depends(get_active_user_roles)]
AccessScopes = Annotated[list[dict[str, Any]], Depends(get_current_access_scopes)]
SuperAdmin = Annotated[
    list[dict[str, Any]], Depends(require_roles("super_administrator"))
]


def _require_self_or_super_admin(
    target_user_id: UUID,
    app_user: dict[str, Any],
    roles: list[dict[str, Any]],
) -> None:
    if str(target_user_id) == str(app_user["id"]):
        return
    if any(role.get("role_code") == "super_administrator" for role in roles):
        return
    # Match the users/roles/scopes RLS boundary without confirming other IDs.
    raise HTTPException(status_code=404, detail="User not found or access denied")


@router.get("", response_model=UserPage)
async def list_users(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    account_status: AccountStatus | None = None,
):
    """List users visible under the caller's users-table RLS policy."""
    return await service.list_users(
        db, limit=limit, offset=offset, account_status=account_status
    )


@router.get("/me", response_model=UserRead)
async def get_my_account(app_user: AppUser) -> dict[str, Any]:
    """Return the caller's own public application-user record."""
    return app_user


@router.get("/me/roles", response_model=list[MyRoleRead])
async def get_my_roles(roles: ActiveRoles) -> list[dict[str, Any]]:
    """Return only the caller's active role assignments."""
    return roles


@router.get("/me/scopes", response_model=list[UserScopeRead])
@router.get("/me/access-scopes", response_model=list[UserScopeRead], include_in_schema=False)
async def get_my_scopes(scopes: AccessScopes) -> list[dict[str, Any]]:
    """Return only the caller's active organisation scopes."""
    return scopes


@router.get("/{user_id}", response_model=UserRead)
async def get_user(user_id: UUID, db: DBClient):
    return await service.get_user(db, user_id)


@router.get("/{user_id}/roles", response_model=RoleAssignmentPage)
async def list_user_roles(
    user_id: UUID,
    db: DBClient,
    app_user: AppUser,
    roles: ActiveRoles,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    _require_self_or_super_admin(user_id, app_user, roles)
    return await service.list_user_roles(db, user_id, limit=limit, offset=offset)


@router.post(
    "/{user_id}/roles",
    response_model=RoleAssignmentRead,
    status_code=status.HTTP_201_CREATED,
)
async def assign_user_role(
    user_id: UUID,
    payload: RoleAssignmentCreate,
    db: DBClient,
    _roles: SuperAdmin,
    app_user: AppUser,
):
    if str(user_id) == str(app_user["id"]):
        raise HTTPException(status_code=403, detail="You cannot assign roles to yourself")
    return await service.assign_role(db, user_id, payload.role_id)


@router.delete(
    "/{user_id}/roles/{assignment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def revoke_user_role(
    user_id: UUID,
    assignment_id: UUID,
    db: DBClient,
    _roles: SuperAdmin,
):
    await service.revoke_role(db, user_id, assignment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{user_id}/scopes", response_model=UserScopePage)
async def list_user_scopes(
    user_id: UUID,
    db: DBClient,
    app_user: AppUser,
    roles: ActiveRoles,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    _require_self_or_super_admin(user_id, app_user, roles)
    return await service.list_user_scopes(db, user_id, limit=limit, offset=offset)


@router.post(
    "/{user_id}/scopes",
    response_model=UserScopeRead,
    status_code=status.HTTP_201_CREATED,
)
async def assign_user_scope(
    user_id: UUID,
    payload: UserScopeCreate,
    db: DBClient,
    _roles: SuperAdmin,
):
    return await service.assign_scope(
        db,
        user_id,
        payload.scope_type,
        payload.cluster_id,
        payload.sbu_id,
        payload.department_id,
    )


@router.delete(
    "/{user_id}/scopes/{scope_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def revoke_user_scope(
    user_id: UUID,
    scope_id: UUID,
    db: DBClient,
    _roles: SuperAdmin,
):
    await service.revoke_scope(db, user_id, scope_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{user_id}/link-profile",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
)
async def link_employee_profile(
    user_id: UUID,
    payload: LinkProfileRequest,
    db: DBClient,
    _roles: SuperAdmin,
    claims: UserClaims,
):
    # The database function's first argument is auth.users.id; do not allow an
    # administrator to relink their own login to an arbitrary employee profile.
    if str(user_id) == str(claims["sub"]):
        raise HTTPException(status_code=403, detail="You cannot link your own login to a profile")
    return await service.link_profile(db, user_id, payload.profile_id)


@router.patch("/{user_id}/status", response_model=UserRead)
async def change_user_account_status(
    user_id: UUID,
    payload: AccountStatusUpdate,
    db: DBClient,
    _roles: SuperAdmin,
    app_user: AppUser,
):
    if str(user_id) == str(app_user["id"]):
        raise HTTPException(status_code=403, detail="You cannot change your own application account status")
    return await service.set_account_status(db, user_id, payload.account_status)
