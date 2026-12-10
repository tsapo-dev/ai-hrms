from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from supabase import AsyncClient

from app.core.dependencies import get_db, require_roles
from app.schemas.organisation import (
    ClusterCreate,
    ClusterPatch,
    ClusterRead,
    DepartmentCreate,
    DepartmentPatch,
    DepartmentRead,
    OrganisationStructure,
    Page,
    PositionCreate,
    PositionPatch,
    PositionRead,
    SbuCreate,
    SbuDepartmentRead,
    SbuDepartmentView,
    SbuPatch,
    SbuRead,
)
from app.services import organisation as service


router = APIRouter(prefix="/organisation", tags=["Organisation"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
SuperAdmin = Annotated[list[dict[str, Any]], Depends(require_roles("super_administrator"))]
HRManagerOrSuperAdmin = Annotated[
    list[dict[str, Any]],
    Depends(require_roles("super_administrator", "hr_manager")),
]


@router.get("/clusters", response_model=Page[ClusterRead])
async def list_clusters(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    is_active: bool | None = None,
):
    return await service.list_clusters(db, limit, offset, is_active)


@router.get("/clusters/{cluster_id}", response_model=ClusterRead)
async def get_cluster(cluster_id: UUID, db: DBClient):
    return await service.get_cluster(db, cluster_id)


@router.post("/clusters", response_model=ClusterRead, status_code=status.HTTP_201_CREATED)
async def create_cluster(payload: ClusterCreate, db: DBClient, _roles: SuperAdmin):
    return await service.create_cluster(
        db, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.patch("/clusters/{cluster_id}", response_model=ClusterRead)
async def update_cluster(
    cluster_id: UUID,
    payload: ClusterPatch,
    db: DBClient,
    _roles: SuperAdmin,
):
    return await service.update_cluster(
        db, cluster_id, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.get("/sbus", response_model=Page[SbuRead])
async def list_sbus(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    cluster_id: UUID | None = None,
    is_active: bool | None = None,
):
    return await service.list_sbus(db, limit, offset, cluster_id, is_active)


@router.get("/sbus/{sbu_id}", response_model=SbuRead)
async def get_sbu(sbu_id: UUID, db: DBClient):
    return await service.get_sbu(db, sbu_id)


@router.post("/sbus", response_model=SbuRead, status_code=status.HTTP_201_CREATED)
async def create_sbu(payload: SbuCreate, db: DBClient, _roles: SuperAdmin):
    # The recovered SBU INSERT policy can safely scope existing SBUs only;
    # new SBUs therefore remain a super-administrator operation.
    return await service.create_sbu(
        db, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.patch("/sbus/{sbu_id}", response_model=SbuRead)
async def update_sbu(
    sbu_id: UUID,
    payload: SbuPatch,
    db: DBClient,
    roles: HRManagerOrSuperAdmin,
):
    if "cluster_id" in payload.model_fields_set and not any(
        role.get("role_code") == "super_administrator" for role in roles
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a super administrator can move an SBU between clusters",
        )
    return await service.update_sbu(
        db, sbu_id, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.get("/departments", response_model=Page[DepartmentRead])
async def list_departments(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    sbu_id: UUID | None = None,
    is_active: bool | None = None,
):
    return await service.list_departments(db, limit, offset, sbu_id, is_active)


@router.get("/departments/{department_id}", response_model=DepartmentRead)
async def get_department(department_id: UUID, db: DBClient):
    return await service.get_department(db, department_id)


@router.post(
    "/departments",
    response_model=DepartmentRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_department(
    payload: DepartmentCreate,
    db: DBClient,
    _roles: SuperAdmin,
):
    return await service.create_department(
        db, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.patch("/departments/{department_id}", response_model=DepartmentRead)
async def update_department(
    department_id: UUID,
    payload: DepartmentPatch,
    db: DBClient,
    _roles: SuperAdmin,
):
    return await service.update_department(
        db, department_id, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.get("/sbus/{sbu_id}/departments", response_model=Page[SbuDepartmentView])
async def list_sbu_departments(
    sbu_id: UUID,
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    active_only: bool = True,
):
    return await service.list_sbu_departments(
        db, sbu_id, limit, offset, active_only
    )


@router.put(
    "/sbus/{sbu_id}/departments/{department_id}",
    response_model=SbuDepartmentRead,
)
async def add_sbu_department(
    sbu_id: UUID,
    department_id: UUID,
    db: DBClient,
    _roles: HRManagerOrSuperAdmin,
):
    return await service.put_sbu_department(db, sbu_id, department_id)


@router.delete(
    "/sbus/{sbu_id}/departments/{department_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def remove_sbu_department(
    sbu_id: UUID,
    department_id: UUID,
    db: DBClient,
    _roles: HRManagerOrSuperAdmin,
):
    await service.deactivate_sbu_department(db, sbu_id, department_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/positions", response_model=Page[PositionRead])
async def list_positions(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    sbu_id: UUID | None = None,
    department_id: UUID | None = None,
    is_active: bool | None = None,
):
    return await service.list_positions(
        db, limit, offset, sbu_id, department_id, is_active
    )


@router.get("/positions/{position_id}", response_model=PositionRead)
async def get_position(position_id: UUID, db: DBClient):
    return await service.get_position(db, position_id)


@router.post(
    "/positions",
    response_model=PositionRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_position(
    payload: PositionCreate,
    db: DBClient,
    _roles: HRManagerOrSuperAdmin,
):
    return await service.create_position(
        db, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.patch("/positions/{position_id}", response_model=PositionRead)
async def update_position(
    position_id: UUID,
    payload: PositionPatch,
    db: DBClient,
    _roles: HRManagerOrSuperAdmin,
):
    return await service.update_position(
        db, position_id, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.get("/structure", response_model=OrganisationStructure)
async def get_organisation_structure(db: DBClient):
    """Return active, RLS-visible organisation structure and positions."""
    return await service.get_organisation_structure(db)
