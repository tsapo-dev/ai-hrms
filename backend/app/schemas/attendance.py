from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.organisation import Page


AttendanceStatus = Literal[
    "present", "absent", "late", "half_day", "on_leave", "holiday", "weekend", "rest_day"
]
ClockingMethod = Literal["tap_card", "fingerprint", "face_recognition", "mobile", "web", "manual"]
CorrectionStatus = Literal["none", "pending", "approved", "rejected"]


class AttendanceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class AttendanceCreate(AttendanceRequest):
    profile_id: UUID
    attendance_date: date
    clock_in: datetime | None = None
    clock_out: datetime | None = None
    clocking_method: ClockingMethod = "manual"
    attendance_status: AttendanceStatus = "present"
    late_minutes: int = Field(default=0, ge=0)
    early_departure_minutes: int = Field(default=0, ge=0)
    overtime_minutes: int = Field(default=0, ge=0)
    notes: str | None = Field(default=None, max_length=4000)

    @model_validator(mode="after")
    def validate_clock_times(self):
        for field_name in ("clock_in", "clock_out"):
            value = getattr(self, field_name)
            if value is not None and (value.tzinfo is None or value.utcoffset() is None):
                raise ValueError(f"{field_name} must include a timezone")
        if self.clock_in and self.clock_out and self.clock_out < self.clock_in:
            raise ValueError("clock_out must not precede clock_in")
        return self


class AttendanceEmployee(BaseModel):
    id: UUID
    employee_number: str
    first_name: str
    surname: str


class AttendanceOrganisation(BaseModel):
    position_id: UUID
    position_title: str | None = None
    sbu_id: UUID
    sbu_name: str | None = None
    cluster_id: UUID | None = None
    department_id: UUID
    department_name: str | None = None


class AttendanceRead(BaseModel):
    id: UUID
    profile_id: UUID
    attendance_date: date
    clock_in: datetime | None
    clock_out: datetime | None
    clocking_method: ClockingMethod
    attendance_status: AttendanceStatus
    late_minutes: int
    early_departure_minutes: int
    overtime_minutes: int
    correction_status: CorrectionStatus
    corrected_at: datetime | None
    created_at: datetime
    updated_at: datetime
    employee: AttendanceEmployee | None = None
    current_organisation: AttendanceOrganisation | None = None


class AttendanceSummary(BaseModel):
    date_from: date | None
    date_to: date | None
    total_records: int
    by_status: dict[AttendanceStatus, int]


AttendancePage = Page[AttendanceRead]
