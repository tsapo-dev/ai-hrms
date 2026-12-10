from datetime import date, datetime
from decimal import Decimal
import re
from typing import ClassVar, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.organisation import Page


CandidateStatus = Literal[
    "new", "screening", "shortlisted", "interviewing", "offered", "hired", "rejected", "withdrawn"
]
VacancyStatus = Literal[
    "draft", "pending_approval", "approved", "published", "on_hold", "closed", "cancelled"
]
ApplicationStatus = Literal[
    "submitted", "screening", "shortlisted", "interviewing", "offered", "hired", "rejected", "withdrawn"
]
InterviewType = Literal["phone", "virtual", "technical", "panel", "in_person", "other"]
InterviewStatus = Literal["scheduled", "confirmed", "completed", "cancelled", "rescheduled", "missed"]
Recommendation = Literal[
    "strongly_recommend", "recommend", "neutral", "not_recommend", "strongly_not_recommend"
]
ParticipantRole = Literal["interviewer", "panel_chair", "observer", "technical_assessor"]
ParticipationStatus = Literal["invited", "confirmed", "attended", "declined", "absent"]


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class PatchModel(RequestModel):
    required_non_null: ClassVar[frozenset[str]] = frozenset()

    @model_validator(mode="after")
    def nonempty_patch(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided")
        for name in self.model_fields_set & self.required_non_null:
            if getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self


class CandidateCreate(RequestModel):
    sbu_id: UUID
    department_id: UUID
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    middle_name: str | None = Field(default=None, max_length=100)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    alternative_phone: str | None = Field(default=None, max_length=50)
    date_of_birth: date | None = None
    gender: Literal["male", "female", "other", "prefer_not_to_say"] | None = None
    national_id: str | None = Field(default=None, max_length=100)
    passport_number: str | None = Field(default=None, max_length=100)
    residential_address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    country_code: str | None = Field(default=None, max_length=2)
    current_employer: str | None = Field(default=None, max_length=200)
    current_job_title: str | None = Field(default=None, max_length=200)
    highest_qualification: str | None = Field(default=None, max_length=200)
    years_of_experience: Decimal | None = Field(default=None, ge=0, max_digits=5, decimal_places=2)
    source: str | None = Field(default=None, max_length=100)
    notes: str | None = None
    additional_information: dict[str, object] = Field(default_factory=dict)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        if value is not None and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("A valid email address is required")
        return value


class CandidatePatch(PatchModel):
    required_non_null: ClassVar[frozenset[str]] = frozenset({"first_name", "last_name", "candidate_status", "additional_information"})
    first_name: str | None = Field(default=None, min_length=1, max_length=100)
    middle_name: str | None = Field(default=None, max_length=100)
    last_name: str | None = Field(default=None, min_length=1, max_length=100)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    alternative_phone: str | None = Field(default=None, max_length=50)
    date_of_birth: date | None = None
    gender: Literal["male", "female", "other", "prefer_not_to_say"] | None = None
    national_id: str | None = Field(default=None, max_length=100)
    passport_number: str | None = Field(default=None, max_length=100)
    residential_address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    country_code: str | None = Field(default=None, max_length=2)
    current_employer: str | None = Field(default=None, max_length=200)
    current_job_title: str | None = Field(default=None, max_length=200)
    highest_qualification: str | None = Field(default=None, max_length=200)
    years_of_experience: Decimal | None = Field(default=None, ge=0, max_digits=5, decimal_places=2)
    candidate_status: CandidateStatus | None = None
    source: str | None = Field(default=None, max_length=100)
    notes: str | None = None
    additional_information: dict[str, object] | None = None

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        if value is not None and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("A valid email address is required")
        return value


class CandidateRead(BaseModel):
    id: UUID
    candidate_number: str
    first_name: str
    middle_name: str | None
    last_name: str
    email: str | None
    phone: str | None
    alternative_phone: str | None
    city: str | None
    country_code: str | None
    current_employer: str | None
    current_job_title: str | None
    highest_qualification: str | None
    years_of_experience: Decimal | None
    candidate_status: CandidateStatus
    source: str | None
    created_at: datetime
    updated_at: datetime


class CandidateCreated(BaseModel):
    id: UUID
    candidate_number: str


class CandidateScopeCreate(RequestModel):
    sbu_id: UUID
    department_id: UUID


class CandidateScopeRead(BaseModel):
    id: UUID
    candidate_id: UUID
    sbu_id: UUID
    department_id: UUID
    assigned_at: datetime
    revoked_at: datetime | None


class VacancyCreate(RequestModel):
    vacancy_code: str = Field(min_length=1, max_length=50)
    title: str = Field(min_length=1, max_length=200)
    sbu_id: UUID
    department_id: UUID
    position_id: UUID | None = None
    number_of_positions: int = Field(default=1, gt=0)
    employment_type: str | None = Field(default=None, max_length=50)
    work_location: str | None = None
    description: str | None = None
    responsibilities: str | None = None
    requirements: str | None = None
    qualifications: str | None = None
    salary_min: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    salary_max: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    currency_code: str | None = Field(default=None, max_length=3)
    opening_date: date | None = None
    closing_date: date | None = None
    vacancy_status: VacancyStatus = "draft"
    additional_information: dict[str, object] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_ranges(self):
        if self.salary_min is not None and self.salary_max is not None and self.salary_max < self.salary_min:
            raise ValueError("salary_max must be greater than or equal to salary_min")
        if self.opening_date and self.closing_date and self.closing_date < self.opening_date:
            raise ValueError("closing_date must not precede opening_date")
        return self


class VacancyPatch(PatchModel):
    required_non_null: ClassVar[frozenset[str]] = frozenset({
        "title", "sbu_id", "department_id", "number_of_positions",
        "vacancy_status", "additional_information",
    })
    title: str | None = Field(default=None, min_length=1, max_length=200)
    sbu_id: UUID | None = None
    department_id: UUID | None = None
    position_id: UUID | None = None
    number_of_positions: int | None = Field(default=None, gt=0)
    employment_type: str | None = Field(default=None, max_length=50)
    work_location: str | None = None
    description: str | None = None
    responsibilities: str | None = None
    requirements: str | None = None
    qualifications: str | None = None
    salary_min: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    salary_max: Decimal | None = Field(default=None, ge=0, max_digits=14, decimal_places=2)
    currency_code: str | None = Field(default=None, max_length=3)
    opening_date: date | None = None
    closing_date: date | None = None
    vacancy_status: VacancyStatus | None = None
    additional_information: dict[str, object] | None = None


class VacancyRead(BaseModel):
    id: UUID
    vacancy_code: str
    title: str
    sbu_id: UUID
    department_id: UUID
    position_id: UUID | None
    number_of_positions: int
    employment_type: str | None
    work_location: str | None
    description: str | None
    responsibilities: str | None
    requirements: str | None
    qualifications: str | None
    salary_min: Decimal | None
    salary_max: Decimal | None
    currency_code: str | None
    opening_date: date | None
    closing_date: date | None
    vacancy_status: VacancyStatus
    created_at: datetime
    updated_at: datetime


class ApplicationCreate(RequestModel):
    # No recovered generator/default exists for application_number.
    application_number: str = Field(min_length=1, max_length=50)
    candidate_id: UUID
    vacancy_id: UUID
    application_date: date | None = None
    application_source: str | None = Field(default=None, max_length=100)


class ApplicationStatusPatch(PatchModel):
    application_status: ApplicationStatus


class ApplicationRead(BaseModel):
    id: UUID
    application_number: str
    candidate_id: UUID
    vacancy_id: UUID
    application_date: date
    application_source: str | None
    application_status: ApplicationStatus
    created_at: datetime
    updated_at: datetime


class InterviewCreate(RequestModel):
    application_id: UUID
    interview_number: int = Field(default=1, gt=0)
    interview_type: InterviewType
    interview_title: str | None = Field(default=None, max_length=200)
    scheduled_start: datetime
    scheduled_end: datetime | None = None
    interview_location: str | None = None
    meeting_link: str | None = None
    interview_status: InterviewStatus = "scheduled"
    additional_information: dict[str, object] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_schedule(self):
        if self.scheduled_start.tzinfo is None or self.scheduled_start.utcoffset() is None:
            raise ValueError("scheduled_start must include a timezone")
        if self.scheduled_end and (self.scheduled_end.tzinfo is None or self.scheduled_end.utcoffset() is None):
            raise ValueError("scheduled_end must include a timezone")
        if self.scheduled_end and self.scheduled_end <= self.scheduled_start:
            raise ValueError("scheduled_end must be after scheduled_start")
        return self


class InterviewPatch(PatchModel):
    required_non_null: ClassVar[frozenset[str]] = frozenset({
        "interview_type", "scheduled_start", "interview_status", "additional_information",
    })
    interview_type: InterviewType | None = None
    interview_title: str | None = Field(default=None, max_length=200)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    interview_location: str | None = None
    meeting_link: str | None = None
    interview_status: InterviewStatus | None = None
    additional_information: dict[str, object] | None = None

    @model_validator(mode="after")
    def validate_schedule(self):
        start = self.scheduled_start
        end = self.scheduled_end
        if start and (start.tzinfo is None or start.utcoffset() is None):
            raise ValueError("scheduled_start must include a timezone")
        if end and (end.tzinfo is None or end.utcoffset() is None):
            raise ValueError("scheduled_end must include a timezone")
        if start and end and end <= start:
            raise ValueError("scheduled_end must be after scheduled_start")
        return self


class InterviewRead(BaseModel):
    id: UUID
    application_id: UUID
    interview_number: int
    interview_type: InterviewType
    interview_title: str | None
    scheduled_start: datetime
    scheduled_end: datetime | None
    interview_location: str | None
    meeting_link: str | None
    interview_status: InterviewStatus
    created_at: datetime
    updated_at: datetime


class ParticipantCreate(RequestModel):
    user_id: UUID | None = None
    external_name: str | None = Field(default=None, max_length=200)
    external_email: str | None = Field(default=None, max_length=255)
    participant_role: ParticipantRole = "interviewer"

    @model_validator(mode="after")
    def validate_identity(self):
        if self.user_id is not None:
            if self.external_name is not None or self.external_email is not None:
                raise ValueError("Internal participants cannot include external identity fields")
        elif self.external_name is None and self.external_email is None:
            raise ValueError("An internal user or external participant identity is required")
        return self

    @field_validator("external_email")
    @classmethod
    def validate_email(cls, value):
        if value is not None and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("A valid email address is required")
        return value


class ParticipantStatusPatch(PatchModel):
    participation_status: ParticipationStatus


class FeedbackSubmit(RequestModel):
    evaluation_score: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    feedback: str | None = Field(default=None, max_length=10000)
    recommendation: Recommendation | None = None

    @model_validator(mode="after")
    def require_feedback_value(self):
        if self.evaluation_score is None and not (self.feedback and self.feedback.strip()) and self.recommendation is None:
            raise ValueError("At least one evaluation field must be provided")
        return self


class ParticipantRead(BaseModel):
    id: UUID
    interview_id: UUID
    user_id: UUID | None
    external_name: str | None
    external_email: str | None
    participant_role: ParticipantRole
    participation_status: ParticipationStatus
    evaluation_score: Decimal | None
    feedback: str | None
    recommendation: Recommendation | None
    evaluation_submitted_at: datetime | None
    created_at: datetime
    updated_at: datetime


class FeedbackSubmitted(BaseModel):
    submitted: bool


CandidatePage = Page[CandidateRead]
VacancyPage = Page[VacancyRead]
ApplicationPage = Page[ApplicationRead]
InterviewPage = Page[InterviewRead]
ParticipantPage = Page[ParticipantRead]
