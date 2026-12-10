from datetime import datetime
from typing import ClassVar, Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class PatchModel(RequestModel):
    nullable_fields: ClassVar[frozenset[str]] = frozenset()

    @model_validator(mode="after")
    def validate_patch_fields(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided")
        for field_name in self.model_fields_set:
            if getattr(self, field_name) is None and field_name not in self.nullable_fields:
                raise ValueError(f"{field_name} cannot be null")
        return self


class ClusterCreate(RequestModel):
    name: str = Field(min_length=1, max_length=150)
    code: str = Field(min_length=1, max_length=30)
    description: str | None = None
    address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    country_code: str | None = Field(default=None, min_length=2, max_length=2)
    is_active: bool = True


class ClusterPatch(PatchModel):
    nullable_fields = frozenset({"description", "address", "city", "country_code"})
    name: str | None = Field(default=None, min_length=1, max_length=150)
    code: str | None = Field(default=None, min_length=1, max_length=30)
    description: str | None = None
    address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    country_code: str | None = Field(default=None, min_length=2, max_length=2)
    is_active: bool | None = None


class SbuCreate(RequestModel):
    cluster_id: UUID
    name: str = Field(min_length=1, max_length=150)
    code: str = Field(min_length=1, max_length=30)
    description: str | None = None
    is_active: bool = True


class SbuPatch(PatchModel):
    nullable_fields = frozenset({"description"})
    cluster_id: UUID | None = None
    name: str | None = Field(default=None, min_length=1, max_length=150)
    code: str | None = Field(default=None, min_length=1, max_length=30)
    description: str | None = None
    is_active: bool | None = None


class DepartmentCreate(RequestModel):
    name: str = Field(min_length=1, max_length=150)
    code: str = Field(min_length=1, max_length=30)
    description: str | None = None
    is_active: bool = True


class DepartmentPatch(PatchModel):
    nullable_fields = frozenset({"description"})
    name: str | None = Field(default=None, min_length=1, max_length=150)
    code: str | None = Field(default=None, min_length=1, max_length=30)
    description: str | None = None
    is_active: bool | None = None


class PositionCreate(RequestModel):
    sbu_id: UUID
    department_id: UUID
    title: str = Field(min_length=1, max_length=150)
    position_code: str = Field(min_length=1, max_length=50)
    description: str | None = None
    employment_category: str | None = Field(default=None, max_length=50)
    is_active: bool = True


class PositionPatch(PatchModel):
    nullable_fields = frozenset({"description", "employment_category"})
    sbu_id: UUID | None = None
    department_id: UUID | None = None
    title: str | None = Field(default=None, min_length=1, max_length=150)
    position_code: str | None = Field(default=None, min_length=1, max_length=50)
    description: str | None = None
    employment_category: str | None = Field(default=None, max_length=50)
    is_active: bool | None = None


class ClusterRead(BaseModel):
    id: UUID
    name: str
    code: str
    description: str | None
    address: str | None
    city: str | None
    country_code: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class SbuRead(BaseModel):
    id: UUID
    cluster_id: UUID
    name: str
    code: str
    description: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    cluster_name: str | None = None


class DepartmentRead(BaseModel):
    id: UUID
    name: str
    code: str
    description: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PositionRead(BaseModel):
    id: UUID
    sbu_id: UUID
    department_id: UUID
    title: str
    position_code: str
    description: str | None
    employment_category: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class SbuDepartmentRead(BaseModel):
    id: UUID
    sbu_id: UUID
    department_id: UUID
    is_active: bool
    created_at: datetime
    updated_at: datetime


class DepartmentSummary(BaseModel):
    id: UUID
    name: str
    code: str
    is_active: bool


class SbuDepartmentView(SbuDepartmentRead):
    department: DepartmentSummary | None


T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


class PositionNode(PositionRead):
    pass


class DepartmentNode(DepartmentRead):
    positions: list[PositionNode]


class SbuNode(SbuRead):
    departments: list[DepartmentNode]


class ClusterNode(ClusterRead):
    sbus: list[SbuNode]


class OrganisationStructure(BaseModel):
    clusters: list[ClusterNode]
