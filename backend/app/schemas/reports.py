from pydantic import BaseModel


class ReportSummary(BaseModel):
    organisation: dict[str, int]
    employees: dict[str, int]
    recruitment: dict[str, int]
    attendance: int
    leave_requests: int
    scope: str
    limitations: list[str]
