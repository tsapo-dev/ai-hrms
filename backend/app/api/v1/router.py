
from fastapi import APIRouter

from app.api.v1 import (
    attendance,
    assignments,
    automation,
    contracts,
    documents,
    employees,
    integrations,
    leave,
    notifications,
    organisation,
    recruitment,
    reports,
    users,
)


api_router = APIRouter()

api_router.include_router(organisation.router)
api_router.include_router(assignments.router)
api_router.include_router(contracts.router)
api_router.include_router(employees.router)
api_router.include_router(documents.router)
api_router.include_router(users.router)
api_router.include_router(recruitment.router)
api_router.include_router(attendance.router)
api_router.include_router(leave.router)
api_router.include_router(notifications.router)
api_router.include_router(reports.router)
api_router.include_router(integrations.router)
api_router.include_router(automation.router)
