import asyncio
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from supabase import AsyncClient

from app.schemas.organisation import Page


CLUSTER_COLUMNS = "id, name, code, description, address, city, country_code, is_active, created_at, updated_at"
SBU_COLUMNS = "id, cluster_id, name, code, description, is_active, created_at, updated_at"
DEPARTMENT_COLUMNS = "id, name, code, description, is_active, created_at, updated_at"
POSITION_COLUMNS = "id, sbu_id, department_id, title, position_code, description, employment_category, is_active, created_at, updated_at"
RELATION_COLUMNS = "id, sbu_id, department_id, is_active, created_at, updated_at"


def _rows(data: Any) -> list[dict[str, Any]]:
    if data is None:
        return []
    if isinstance(data, list):
        return data
    return [data]


def _one(data: Any) -> dict[str, Any] | None:
    rows = _rows(data)
    return rows[0] if rows else None


async def _list_page(
    db: AsyncClient,
    *,
    table: str,
    columns: str,
    limit: int,
    offset: int,
    filters: list[tuple[str, Any]] | None = None,
    order_by: str,
) -> Page[dict[str, Any]]:
    query = db.table(table).select(columns, count="exact")
    for field, value in filters or []:
        if value is not None:
            query = query.eq(field, value)
    query = query.order(order_by).order("id").range(offset, offset + limit - 1)
    response = await query.execute()
    items = _rows(response.data)
    return Page(
        items=items,
        total=response.count if response.count is not None else len(items),
        limit=limit,
        offset=offset,
    )


async def _get_by_id(
    db: AsyncClient,
    table: str,
    columns: str,
    record_id: UUID,
    *,
    not_found: str,
) -> dict[str, Any]:
    response = (
        await db.table(table)
        .select(columns)
        .eq("id", str(record_id))
        .limit(1)
        .execute()
    )
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail=not_found)
    return row


async def _insert_one(
    db: AsyncClient,
    table: str,
    columns: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    response = await db.table(table).insert(payload).select(columns).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The database did not return the created record",
        )
    return row


async def _update_one(
    db: AsyncClient,
    table: str,
    columns: str,
    record_id: UUID,
    payload: dict[str, Any],
    *,
    not_found: str,
) -> dict[str, Any]:
    response = (
        await db.table(table)
        .update(payload)
        .eq("id", str(record_id))
        .select(columns)
        .execute()
    )
    row = _one(response.data)
    if row is None:
        # RLS hides rows outside the caller's permission as well as missing IDs.
        raise HTTPException(status_code=404, detail=not_found)
    return row


async def list_clusters(
    db: AsyncClient, limit: int, offset: int, is_active: bool | None
) -> Page[dict[str, Any]]:
    return await _list_page(
        db,
        table="clusters",
        columns=CLUSTER_COLUMNS,
        limit=limit,
        offset=offset,
        filters=[("is_active", is_active)],
        order_by="name",
    )


async def get_cluster(db: AsyncClient, cluster_id: UUID) -> dict[str, Any]:
    return await _get_by_id(
        db, "clusters", CLUSTER_COLUMNS, cluster_id, not_found="Cluster not found"
    )


async def create_cluster(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    return await _insert_one(db, "clusters", CLUSTER_COLUMNS, payload)


async def update_cluster(
    db: AsyncClient, cluster_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    return await _update_one(
        db, "clusters", CLUSTER_COLUMNS, cluster_id, payload,
        not_found="Cluster not found or access denied",
    )


async def _add_cluster_name(
    db: AsyncClient, rows: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    cluster_ids = sorted({str(row["cluster_id"]) for row in rows if row.get("cluster_id")})
    names: dict[str, str] = {}
    if cluster_ids:
        response = (
            await db.table("clusters")
            .select("id, name")
            .in_("id", cluster_ids)
            .execute()
        )
        names = {str(row["id"]): row["name"] for row in _rows(response.data)}
    return [{**row, "cluster_name": names.get(str(row["cluster_id"]))} for row in rows]


async def list_sbus(
    db: AsyncClient,
    limit: int,
    offset: int,
    cluster_id: UUID | None,
    is_active: bool | None,
) -> Page[dict[str, Any]]:
    page = await _list_page(
        db,
        table="sbus",
        columns=SBU_COLUMNS,
        limit=limit,
        offset=offset,
        filters=[
            ("cluster_id", str(cluster_id) if cluster_id else None),
            ("is_active", is_active),
        ],
        order_by="name",
    )
    page.items = await _add_cluster_name(db, page.items)
    return page


async def get_sbu(db: AsyncClient, sbu_id: UUID) -> dict[str, Any]:
    row = await _get_by_id(db, "sbus", SBU_COLUMNS, sbu_id, not_found="SBU not found")
    return (await _add_cluster_name(db, [row]))[0]


async def create_sbu(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    row = await _insert_one(db, "sbus", SBU_COLUMNS, payload)
    return (await _add_cluster_name(db, [row]))[0]


async def update_sbu(
    db: AsyncClient, sbu_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    row = await _update_one(
        db, "sbus", SBU_COLUMNS, sbu_id, payload,
        not_found="SBU not found or access denied",
    )
    return (await _add_cluster_name(db, [row]))[0]


async def _fetch_all_active(
    db: AsyncClient, table: str, columns: str, *, page_size: int = 500
) -> list[dict[str, Any]]:
    """Fetch every RLS-visible active row in bounded PostgREST pages."""
    items: list[dict[str, Any]] = []
    offset = 0
    while True:
        response = (
            await db.table(table)
            .select(columns, count="exact")
            .eq("is_active", True)
            .order("id")
            .range(offset, offset + page_size - 1)
            .execute()
        )
        batch = _rows(response.data)
        items.extend(batch)
        total = response.count
        if not batch or len(batch) < page_size or (total is not None and len(items) >= total):
            return items
        offset += len(batch)


async def list_departments(
    db: AsyncClient,
    limit: int,
    offset: int,
    sbu_id: UUID | None,
    is_active: bool | None,
) -> Page[dict[str, Any]]:
    relation_ids = await _fetch_department_ids(db, sbu_id=sbu_id)
    if not relation_ids:
        return Page(items=[], total=0, limit=limit, offset=offset)
    query = (
        db.table("departments")
        .select(DEPARTMENT_COLUMNS, count="exact")
        .in_("id", relation_ids)
    )
    if is_active is not None:
        query = query.eq("is_active", is_active)
    response = await query.order("name").order("id").range(offset, offset + limit - 1).execute()
    items = _rows(response.data)
    return Page(
        items=items,
        total=response.count if response.count is not None else len(items),
        limit=limit,
        offset=offset,
    )


async def _fetch_department_ids(
    db: AsyncClient, *, sbu_id: UUID | None = None, active_only: bool = True
) -> list[str]:
    ids: set[str] = set()
    offset = 0
    while True:
        query = db.table("sbu_departments").select("department_id", count="exact")
        if active_only:
            query = query.eq("is_active", True)
        if sbu_id is not None:
            query = query.eq("sbu_id", str(sbu_id))
        response = await query.order("id").range(offset, offset + 499).execute()
        batch = _rows(response.data)
        ids.update(str(row["department_id"]) for row in batch if row.get("department_id"))
        total = response.count
        if not batch or len(batch) < 500 or (total is not None and offset + len(batch) >= total):
            return sorted(ids)
        offset += len(batch)


async def get_department(db: AsyncClient, department_id: UUID) -> dict[str, Any]:
    return await _get_by_id(
        db, "departments", DEPARTMENT_COLUMNS, department_id,
        not_found="Department not found or access denied",
    )


async def create_department(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    return await _insert_one(db, "departments", DEPARTMENT_COLUMNS, payload)


async def update_department(
    db: AsyncClient, department_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    return await _update_one(
        db, "departments", DEPARTMENT_COLUMNS, department_id, payload,
        not_found="Department not found or access denied",
    )


async def list_positions(
    db: AsyncClient,
    limit: int,
    offset: int,
    sbu_id: UUID | None,
    department_id: UUID | None,
    is_active: bool | None,
) -> Page[dict[str, Any]]:
    return await _list_page(
        db,
        table="positions",
        columns=POSITION_COLUMNS,
        limit=limit,
        offset=offset,
        filters=[
            ("sbu_id", str(sbu_id) if sbu_id else None),
            ("department_id", str(department_id) if department_id else None),
            ("is_active", is_active),
        ],
        order_by="title",
    )


async def get_position(db: AsyncClient, position_id: UUID) -> dict[str, Any]:
    return await _get_by_id(
        db, "positions", POSITION_COLUMNS, position_id,
        not_found="Position not found or access denied",
    )


async def create_position(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    return await _insert_one(db, "positions", POSITION_COLUMNS, payload)


async def update_position(
    db: AsyncClient, position_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    return await _update_one(
        db, "positions", POSITION_COLUMNS, position_id, payload,
        not_found="Position not found or access denied",
    )


async def list_sbu_departments(
    db: AsyncClient,
    sbu_id: UUID,
    limit: int,
    offset: int,
    active_only: bool,
) -> Page[dict[str, Any]]:
    await get_sbu(db, sbu_id)
    query = (
        db.table("sbu_departments")
        .select(RELATION_COLUMNS, count="exact")
        .eq("sbu_id", str(sbu_id))
    )
    if active_only:
        query = query.eq("is_active", True)
    response = await query.order("department_id").range(offset, offset + limit - 1).execute()
    relations = _rows(response.data)
    department_ids = sorted({str(row["department_id"]) for row in relations})
    departments: dict[str, dict[str, Any]] = {}
    if department_ids:
        department_response = (
            await db.table("departments")
            .select("id, name, code, is_active")
            .in_("id", department_ids)
            .execute()
        )
        departments = {str(row["id"]): row for row in _rows(department_response.data)}
    items = [
        {
            **relation,
            "department": departments.get(str(relation["department_id"])),
        }
        for relation in relations
    ]
    return Page(
        items=items,
        total=response.count if response.count is not None else len(items),
        limit=limit,
        offset=offset,
    )


async def _get_sbu_department(
    db: AsyncClient, sbu_id: UUID, department_id: UUID
) -> dict[str, Any] | None:
    response = (
        await db.table("sbu_departments")
        .select(RELATION_COLUMNS)
        .eq("sbu_id", str(sbu_id))
        .eq("department_id", str(department_id))
        .limit(1)
        .execute()
    )
    return _one(response.data)


async def put_sbu_department(
    db: AsyncClient, sbu_id: UUID, department_id: UUID
) -> dict[str, Any]:
    existing = await _get_sbu_department(db, sbu_id, department_id)
    if existing:
        if existing["is_active"]:
            return existing
        response = (
            await db.table("sbu_departments")
            .update({"is_active": True})
            .eq("id", str(existing["id"]))
            .select(RELATION_COLUMNS)
            .execute()
        )
        row = _one(response.data)
        if row is None:
            raise HTTPException(status_code=404, detail="SBU-department relationship not found")
        return row
    return await _insert_one(
        db,
        "sbu_departments",
        RELATION_COLUMNS,
        {"sbu_id": str(sbu_id), "department_id": str(department_id), "is_active": True},
    )


async def deactivate_sbu_department(
    db: AsyncClient, sbu_id: UUID, department_id: UUID
) -> None:
    existing = await _get_sbu_department(db, sbu_id, department_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="SBU-department relationship not found")
    if not existing["is_active"]:
        return
    response = (
        await db.table("sbu_departments")
        .update({"is_active": False})
        .eq("id", str(existing["id"]))
        .select("id")
        .execute()
    )
    if not _rows(response.data):
        raise HTTPException(status_code=404, detail="SBU-department relationship not found")


async def get_organisation_structure(db: AsyncClient) -> dict[str, Any]:
    clusters, sbus, relations, departments, positions = await asyncio.gather(
        _fetch_all_active(db, "clusters", CLUSTER_COLUMNS),
        _fetch_all_active(db, "sbus", SBU_COLUMNS),
        _fetch_all_active(db, "sbu_departments", RELATION_COLUMNS),
        _fetch_all_active(db, "departments", DEPARTMENT_COLUMNS),
        _fetch_all_active(db, "positions", POSITION_COLUMNS),
    )
    sbus = await _add_cluster_name(db, sbus)

    cluster_nodes = {str(row["id"]): {**row, "sbus": []} for row in clusters}
    sbu_nodes: dict[str, dict[str, Any]] = {}
    for row in sbus:
        cluster = cluster_nodes.get(str(row["cluster_id"]))
        if cluster is None:
            continue
        node = {**row, "departments": []}
        cluster["sbus"].append(node)
        sbu_nodes[str(row["id"])] = node

    department_nodes: dict[tuple[str, str], dict[str, Any]] = {}
    department_by_id = {str(row["id"]): row for row in departments}
    for relation in relations:
        sbu_key = str(relation["sbu_id"])
        department_key = str(relation["department_id"])
        sbu_node = sbu_nodes.get(sbu_key)
        department = department_by_id.get(department_key)
        if sbu_node is None or department is None:
            continue
        node = {**department, "positions": []}
        sbu_node["departments"].append(node)
        department_nodes[(sbu_key, department_key)] = node

    for position in positions:
        node = department_nodes.get((str(position["sbu_id"]), str(position["department_id"])))
        if node is not None:
            node["positions"].append(position)

    for cluster in cluster_nodes.values():
        cluster["sbus"].sort(key=lambda row: (row["name"], row["id"]))
        for sbu in cluster["sbus"]:
            sbu["departments"].sort(key=lambda row: (row["name"], row["id"]))
            for department in sbu["departments"]:
                department["positions"].sort(key=lambda row: (row["title"], row["id"]))
    return {
        "clusters": sorted(cluster_nodes.values(), key=lambda row: (row["name"], row["id"]))
    }
