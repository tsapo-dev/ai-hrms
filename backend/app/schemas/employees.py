from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.organisation import Page


Gender = Literal["male", "female", "other", "prefer_not_to_say"]
EmploymentStatus = Literal[
    "active", "probation", "suspended", "resigned", "terminated", "retired", "deceased"
]
AssignmentStatus = Literal["active", "completed", "cancelled"]


class EmployeeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class EmployeeRegistration(EmployeeRequest):
    # The registration function explicitly requires this group-wide number.
    employee_number: str = Field(min_length=1, max_length=30)
    first_name: str = Field(min_length=1, max_length=100)
    surname: str = Field(min_length=1, max_length=100)
    hire_date: date
    position_id: UUID
    other_names: str | None = Field(default=None, max_length=150)
    date_of_birth: date | None = None
    gender: Gender | None = None
    national_id: str | None = Field(default=None, max_length=50)
    passport_number: str | None = Field(default=None, max_length=50)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=30)
    residential_address: str | None = None
    emergency_contact_name: str | None = Field(default=None, max_length=150)
    emergency_contact_phone: str | None = Field(default=None, max_length=30)
    emergency_contact_relationship: str | None = Field(default=None, max_length=50)
    profile_photo_path: str | None = None
    reporting_manager_id: UUID | None = None
    notes: str | None = None

    @model_validator(mode="after")
    def require_identification(self):
        if not (self.national_id and self.national_id.strip()) and not (
            self.passport_number and self.passport_number.strip()
        ):
            raise ValueError("A national ID or passport number is required")
        return self


class EmployeeProfilePatch(EmployeeRequest):
    first_name: str | None = Field(default=None, min_length=1, max_length=100)
    surname: str | None = Field(default=None, min_length=1, max_length=100)
    other_names: str | None = Field(default=None, max_length=150)
    date_of_birth: date | None = None
    gender: Gender | None = None
    national_id: str | None = Field(default=None, max_length=50)
    passport_number: str | None = Field(default=None, max_length=50)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=30)
    residential_address: str | None = None
    emergency_contact_name: str | None = Field(default=None, max_length=150)
    emergency_contact_phone: str | None = Field(default=None, max_length=30)
    emergency_contact_relationship: str | None = Field(default=None, max_length=50)
    profile_photo_path: str | None = None

    @model_validator(mode="after")
    def require_patch_fields(self):
        if not self.model_fields_set:
            raise ValueError("At least one editable profile field must be provided")
        return self


class EmployeeTransfer(EmployeeRequest):
    new_position_id: UUID
    transfer_date: date
    transfer_reason: str = Field(min_length=1)
    reporting_manager_id: UUID | None = None
    notes: str | None = None


class EmploymentSummary(BaseModel):
    id: UUID
    position_id: UUID
    position_title: str | None = None
    sbu_id: UUID | None = None
    sbu_name: str | None = None
    cluster_id: UUID | None = None
    department_id: UUID | None = None
    department_name: str | None = None
    start_date: date
    end_date: date | None
    assignment_status: AssignmentStatus


class EmployeeRead(BaseModel):
    id: UUID
    employee_number: str
    first_name: str
    surname: str
    other_names: str | None
    date_of_birth: date | None
    gender: Gender | None
    email: str | None
    phone: str | None
    residential_address: str | None
    emergency_contact_name: str | None
    emergency_contact_phone: str | None
    emergency_contact_relationship: str | None
    hire_date: date
    employment_status: EmploymentStatus
    profile_photo_path: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    current_employment: EmploymentSummary | None = None


class EmployeeCreated(BaseModel):
    id: UUID


class TransferCreated(BaseModel):
    assignment_id: UUID


EmployeePage = Page[EmployeeRead]
