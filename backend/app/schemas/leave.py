from datetime import date, datetime
from decimal import Decimal
from typing import ClassVar, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.organisation import Page


LeaveStatus = Literal["pending", "approved", "rejected", "cancelled"]
LeaveDecision = Literal["approved", "rejected"]


class LeaveRequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class LeaveSubmission(LeaveRequestModel):
    leave_type: str = Field(min_length=1, max_length=60)
    start_date: date
    end_date: date
    # The database has no rule for deriving this value from dates/calendars.
    leave_days: Decimal = Field(gt=0, max_digits=6, decimal_places=2)
    reason: str | None = None
    supporting_document_id: UUID | None = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


class LeaveSelfSubmission(LeaveSubmission):
    """Self-service body deliberately contains no profile/owner identifier."""


class LeaveHRCreate(LeaveSubmission):
    profile_id: UUID


class LeavePatch(LeaveRequestModel):
    nullable_fields: ClassVar[frozenset[str]] = frozenset(
        {"reason", "supporting_document_id"}
    )
    leave_type: str | None = Field(default=None, min_length=1, max_length=60)
    start_date: date | None = None
    end_date: date | None = None
    leave_days: Decimal | None = Field(default=None, gt=0, max_digits=6, decimal_places=2)
    reason: str | None = None
    supporting_document_id: UUID | None = None

    @model_validator(mode="after")
    def validate_patch(self):
        if not self.model_fields_set:
            raise ValueError("At least one leave-request field must be provided")
        for name in self.model_fields_set - self.nullable_fields:
            if getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


class LeaveDecisionRequest(LeaveRequestModel):
    approval_status: LeaveDecision
    rejection_reason: str | None = None


class LeaveEmployeeSummary(BaseModel):
    id: UUID
    employee_number: str
    first_name: str
    surname: str


class LeaveRequestRead(BaseModel):
    id: UUID
    profile_id: UUID
    leave_type: str
    start_date: date
    end_date: date
    leave_days: Decimal
    reason: str | None
    supporting_document_id: UUID | None
    approval_status: LeaveStatus
    approver_id: UUID | None
    approval_date: datetime | None
    rejection_reason: str | None
    created_at: datetime
    updated_at: datetime
    employee: LeaveEmployeeSummary | None = None


LeaveRequestPage = Page[LeaveRequestRead]
