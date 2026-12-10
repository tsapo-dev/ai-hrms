from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.organisation import Page


AccountStatus = Literal["active", "suspended", "disabled"]
ScopeType = Literal["company", "cluster", "sbu", "department"]


class UserRead(BaseModel):
    id: UUID
    profile_id: UUID | None
    account_status: AccountStatus
    last_login_at: datetime | None
    created_at: datetime
    updated_at: datetime | None = None


class MyRoleRead(BaseModel):
    id: UUID
    role_code: str
    role_name: str
    assigned_at: datetime

class RoleSummary(BaseModel):
    id: UUID
    role_code: str
    role_name: str
    is_active: bool


class RoleAssignmentRead(BaseModel):
    id: UUID
    assigned_at: datetime
    role: RoleSummary


class RoleAssignmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role_id: UUID


class UserScopeRead(BaseModel):
    id: UUID
    scope_type: ScopeType
    cluster_id: UUID | None
    sbu_id: UUID | None
    department_id: UUID | None
    assigned_at: datetime


class UserScopeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scope_type: ScopeType
    cluster_id: UUID | None = None
    sbu_id: UUID | None = None
    department_id: UUID | None = None

    @model_validator(mode="after")
    def validate_scope_identifiers(self):
        valid = {
            "company": (False, False, False),
            "cluster": (True, False, False),
            "sbu": (False, True, False),
            "department": (False, True, True),
        }[self.scope_type]
        provided = (
            self.cluster_id is not None,
            self.sbu_id is not None,
            self.department_id is not None,
        )
        if provided != valid:
            raise ValueError(
                f"Scope type '{self.scope_type}' requires exactly its matching organisation IDs"
            )
        return self


class LinkProfileRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile_id: UUID


class AccountStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    account_status: AccountStatus


UserPage = Page[UserRead]
RoleAssignmentPage = Page[RoleAssignmentRead]
UserScopePage = Page[UserScopeRead]
