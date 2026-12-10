import asyncio

from supabase import AsyncClient

from app.schemas.reports import ReportSummary


COUNT_SOURCES = {
    "clusters": "clusters",
    "sbus": "sbus",
    "departments": "departments",
    "positions": "positions",
    "employees": "profiles",
    "candidates": "candidates",
    "vacancies": "vacancies",
    "applications": "applications",
    "interviews": "interviews",
    "attendance": "attendance",
    "leave_requests": "leave_requests",
}


async def _visible_count(db: AsyncClient, table: str) -> int:
    response = await db.table(table).select(
        "id", count="exact", head=True
    ).execute()
    return int(response.count or 0)


async def summary(db: AsyncClient) -> ReportSummary:
    names = tuple(COUNT_SOURCES)
    values = await asyncio.gather(
        *(_visible_count(db, COUNT_SOURCES[name]) for name in names)
    )
    counts = dict(zip(names, values, strict=True))
    return ReportSummary(
        organisation={key: counts[key] for key in ("clusters", "sbus", "departments", "positions")},
        employees={"profiles": counts["employees"]},
        recruitment={key: counts[key] for key in ("candidates", "vacancies", "applications", "interviews")},
        attendance=counts["attendance"],
        leave_requests=counts["leave_requests"],
        scope="Counts include only rows visible to the authenticated caller under database RLS.",
        limitations=[
            "These are record counts, not headcount, completion, balance, working-time, or financial calculations.",
            "Organisation placement is current-state data; no historical placement is inferred.",
            "Performance, training, and payroll reports are unavailable in the recovered schema.",
        ],
    )
