from typing import Any

from supabase import AsyncClient

from app.schemas.operations import (
    AutomationLogPage,
    AutomationRulePage,
    EmailIntegrationPage,
)


def _page(response: Any, *, limit: int, offset: int, model: Any):
    rows = response.data if isinstance(response.data, list) else []
    return model(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


async def list_email_integrations(
    db: AsyncClient, *, limit: int, offset: int
) -> EmailIntegrationPage:
    # Credential references, sync error text, connected_by and arbitrary JSON
    # metadata are deliberately excluded from this read-only representation.
    response = await db.table("email_integrations").select(
        "id, integration_name, email_address, email_provider, mailbox_purpose, "
        "connection_status, granted_scopes, connected_at, last_sync_at, "
        "last_sync_status, is_active, created_at, updated_at",
        count="exact",
    ).order("created_at", desc=True).order("id").range(
        offset, offset + limit - 1
    ).execute()
    return _page(response, limit=limit, offset=offset, model=EmailIntegrationPage)


async def list_automation_rules(
    db: AsyncClient,
    *,
    limit: int,
    offset: int,
    module: str | None,
    is_active: bool | None,
) -> AutomationRulePage:
    # Executable JSON configurations/actions are not returned by this summary API.
    query = db.table("automation_rules").select(
        "id, rule_code, rule_name, description, module, trigger_type, is_active, "
        "execution_frequency, last_executed_at, next_execution_at, created_at, updated_at",
        count="exact",
    )
    if module:
        query = query.eq("module", module)
    if is_active is not None:
        query = query.eq("is_active", is_active)
    response = await query.order("created_at", desc=True).order("id").range(
        offset, offset + limit - 1
    ).execute()
    return _page(response, limit=limit, offset=offset, model=AutomationRulePage)


async def list_automation_logs(
    db: AsyncClient,
    *,
    limit: int,
    offset: int,
    execution_status: str | None,
) -> AutomationLogPage:
    # Omit error_message, execution_details, and triggered_by to limit exposure.
    query = db.table("automation_logs").select(
        "id, automation_rule_id, rule_code, execution_status, started_at, "
        "completed_at, duration_ms, records_processed, created_at",
        count="exact",
    )
    if execution_status:
        query = query.eq("execution_status", execution_status)
    response = await query.order("started_at", desc=True).order("id").range(
        offset, offset + limit - 1
    ).execute()
    return _page(response, limit=limit, offset=offset, model=AutomationLogPage)
