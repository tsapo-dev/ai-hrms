from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import Field, model_validator

from app.schemas.organisation import Page, RequestModel


ContractType = Literal[
    "permanent", "fixed_term", "temporary", "casual", "internship", "consultancy", "other"
]
ContractStatus = Literal[
    "draft", "active", "expired", "terminated", "renewed", "cancelled"
]
RenewalStatus = Literal[
    "not_due", "upcoming", "due", "renewed", "not_renewed"
]


class ContractCreate(RequestModel):
    profile_id: UUID
    contract_number: str = Field(min_length=1, max_length=50)
    contract_type: ContractType
    start_date: date
    expiry_date: date | None = None
    probation_start_date: date | None = None
    probation_end_date: date | None = None
    notice_period_days: int = Field(default=30, ge=0)

    @model_validator(mode="after")
    def validate_contract_dates(self):
        if self.expiry_date is not None and self.expiry_date < self.start_date:
            raise ValueError("Expiry date cannot be before the contract start date")
        if self.probation_end_date is not None and (
            self.probation_start_date is None
            or self.probation_end_date < self.probation_start_date
        ):
            raise ValueError("Probation end date requires a start date and cannot be earlier")
        return self


class ContractEmployeeRead(RequestModel):
    id: UUID
    employee_number: str
    first_name: str
    other_names: str | None
    surname: str


class ContractRead(RequestModel):
    id: UUID
    profile_id: UUID
    contract_number: str
    contract_type: ContractType
    start_date: date
    expiry_date: date | None = None
    probation_start_date: date | None = None
    probation_end_date: date | None = None
    renewal_status: RenewalStatus
    notice_period_days: int
    contract_status: ContractStatus
    created_at: datetime
    updated_at: datetime
    employee: ContractEmployeeRead | None = None


class ContractPage(Page[ContractRead]):
    pass
