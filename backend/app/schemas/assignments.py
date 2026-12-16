from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from app.schemas.organisation import Page


AssignmentStatus = Literal["active", "completed", "cancelled"]


class AssignmentRead(BaseModel):
    id: UUID
    profile_id: UUID
    position_id: UUID
    employee_number: str
    first_name: str
    other_names: str | None
    surname: str
    position_title: str
    sbu_id: UUID
    sbu_name: str
    department_id: UUID
    department_name: str
    start_date: date
    end_date: date | None
    assignment_status: AssignmentStatus


AssignmentPage = Page[AssignmentRead]
