from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.schemas.recruitment import (
    ApplicationPage,
    CandidatePage,
    InterviewPage,
    CandidateScopeRead,
    ParticipantPage,
    VacancyPage,
)


CANDIDATE_COLUMNS = (
    "id, candidate_number, first_name, middle_name, last_name, email, phone, "
    "alternative_phone, city, country_code, current_employer, current_job_title, "
    "highest_qualification, years_of_experience, candidate_status, source, created_at, updated_at"
)
VACANCY_COLUMNS = (
    "id, vacancy_code, title, sbu_id, department_id, position_id, number_of_positions, "
    "employment_type, work_location, description, responsibilities, requirements, "
    "qualifications, salary_min, salary_max, currency_code, opening_date, closing_date, "
    "vacancy_status, created_at, updated_at"
)
APPLICATION_COLUMNS = (
    "id, application_number, candidate_id, vacancy_id, application_date, "
    "application_source, application_status, created_at, updated_at"
)
INTERVIEW_COLUMNS = (
    "id, application_id, interview_number, interview_type, interview_title, "
    "scheduled_start, scheduled_end, interview_location, meeting_link, "
    "interview_status, created_at, updated_at"
)
PARTICIPANT_COLUMNS = (
    "id, interview_id, user_id, external_name, external_email, participant_role, "
    "participation_status, evaluation_score, feedback, recommendation, "
    "evaluation_submitted_at, created_at, updated_at"
)
_PERMISSION_FAILURES = {
    "you are not authorised to register candidates",
    "you do not have access to this sbu and department",
    "no eligible attended interview assignment found for this user",
    "you are not authorised to assign candidate ownership",
    "you do not have access to the destination department",
    "you are not authorised to revoke candidate ownership",
    "active candidate assignment not found or access denied",
    "no active application user account found",
}
_AUTH_FAILURES = {"authentication required"}


def _rows(data: Any) -> list[dict[str, Any]]:
    if data is None:
        return []
    return data if isinstance(data, list) else [data]


def _one(data: Any) -> dict[str, Any] | None:
    rows = _rows(data)
    return rows[0] if rows else None


def _handle_rpc_error(exc: APIError) -> None:
    message = str(getattr(exc, "message", "") or "").strip().lower()
    if str(getattr(exc, "code", "")) == "P0001" and message in _AUTH_FAILURES:
        raise HTTPException(status_code=401, detail="Authentication is required") from exc
    if str(getattr(exc, "code", "")) == "P0001" and message in _PERMISSION_FAILURES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The recruitment operation is not permitted for this account or organisation scope",
        ) from exc


def _page(response: Any, *, limit: int, offset: int, model: type):
    rows = _rows(response.data)
    return model(
        items=rows,
        total=response.count if response.count is not None else len(rows),
        limit=limit,
        offset=offset,
    )


def _search_term(search: str) -> str:
    return search.strip().replace("%", "\\%").replace(",", " ").replace("(", " ").replace(")", " ")


async def list_candidates(
    db: AsyncClient, *, limit: int, offset: int, search: str | None,
    candidate_status: str | None,
) -> CandidatePage:
    query = db.table("candidates").select(CANDIDATE_COLUMNS, count="exact")
    if search:
        term = _search_term(search)
        query = query.or_(
            f"candidate_number.ilike.%{term}%,first_name.ilike.%{term}%,"
            f"middle_name.ilike.%{term}%,last_name.ilike.%{term}%,email.ilike.%{term}%,phone.ilike.%{term}%"
        )
    if candidate_status:
        query = query.eq("candidate_status", candidate_status)
    response = await query.order("last_name").order("first_name").order("id").range(
        offset, offset + limit - 1
    ).execute()
    return _page(response, limit=limit, offset=offset, model=CandidatePage)


async def get_candidate(db: AsyncClient, candidate_id: UUID) -> dict[str, Any]:
    response = await db.table("candidates").select(CANDIDATE_COLUMNS).eq(
        "id", str(candidate_id)
    ).limit(1).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Candidate not found or access denied")
    return row


async def create_candidate(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    arguments = {
        "p_sbu_id": str(payload["sbu_id"]),
        "p_department_id": str(payload["department_id"]),
        "p_first_name": payload["first_name"],
        "p_last_name": payload["last_name"],
        "p_middle_name": payload.get("middle_name"),
        "p_email": payload.get("email"),
        "p_phone": payload.get("phone"),
        "p_alternative_phone": payload.get("alternative_phone"),
        "p_date_of_birth": payload["date_of_birth"].isoformat() if payload.get("date_of_birth") else None,
        "p_gender": payload.get("gender"),
        "p_national_id": payload.get("national_id"),
        "p_passport_number": payload.get("passport_number"),
        "p_residential_address": payload.get("residential_address"),
        "p_city": payload.get("city"),
        "p_country_code": payload.get("country_code"),
        "p_current_employer": payload.get("current_employer"),
        "p_current_job_title": payload.get("current_job_title"),
        "p_highest_qualification": payload.get("highest_qualification"),
        "p_years_of_experience": str(payload["years_of_experience"]) if payload.get("years_of_experience") is not None else None,
        "p_source": payload.get("source"),
        "p_notes": payload.get("notes"),
        "p_additional_information": payload.get("additional_information", {}),
    }
    try:
        response = await db.rpc("create_candidate", arguments).execute()
    except APIError as exc:
        _handle_rpc_error(exc)
        raise
    candidate_id = response.data
    if isinstance(candidate_id, list):
        candidate_id = candidate_id[0] if candidate_id else None
    if not candidate_id:
        raise HTTPException(status_code=502, detail="Candidate function did not return a candidate ID")
    candidate = await get_candidate(db, UUID(str(candidate_id)))
    return {"id": candidate["id"], "candidate_number": candidate["candidate_number"]}


async def update_candidate(
    db: AsyncClient, candidate_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    response = await db.table("candidates").update(payload).eq(
        "id", str(candidate_id)
    ).select(CANDIDATE_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Candidate not found or access denied")
    return row


async def list_candidate_scopes(
    db: AsyncClient, candidate_id: UUID
) -> list[dict[str, Any]]:
    response = await db.table("candidate_access_scopes").select(
        "id, candidate_id, sbu_id, department_id, assigned_at, revoked_at"
    ).eq("candidate_id", str(candidate_id)).order("assigned_at", desc=True).execute()
    return response.data or []


async def assign_candidate_scope(
    db: AsyncClient, candidate_id: UUID, sbu_id: UUID, department_id: UUID
) -> dict[str, Any]:
    try:
        response = await db.rpc(
            "assign_candidate_scope",
            {
                "p_candidate_id": str(candidate_id),
                "p_sbu_id": str(sbu_id),
                "p_department_id": str(department_id),
            },
        ).execute()
    except APIError as exc:
        _handle_rpc_error(exc)
        raise
    scope_id = response.data
    if isinstance(scope_id, list):
        scope_id = scope_id[0] if scope_id else None
    if not scope_id:
        raise HTTPException(status_code=502, detail="Candidate-scope function did not return a scope ID")
    rows = await db.table("candidate_access_scopes").select(
        "id, candidate_id, sbu_id, department_id, assigned_at, revoked_at"
    ).eq("id", str(scope_id)).limit(1).execute()
    row = _one(rows.data)
    if row is None:
        raise HTTPException(status_code=502, detail="Candidate-scope function did not return the scope record")
    return row


async def revoke_candidate_scope(db: AsyncClient, scope_id: UUID) -> None:
    try:
        response = await db.rpc("revoke_candidate_scope", {"p_scope_id": str(scope_id)}).execute()
    except APIError as exc:
        _handle_rpc_error(exc)
        raise
    if response.data is not True:
        raise HTTPException(status_code=404, detail="Active candidate scope not found or access denied")


async def list_vacancies(
    db: AsyncClient, *, limit: int, offset: int, search: str | None,
    sbu_id: UUID | None, department_id: UUID | None, position_id: UUID | None,
    vacancy_status: str | None,
) -> VacancyPage:
    query = db.table("vacancies").select(VACANCY_COLUMNS, count="exact")
    if search:
        term = _search_term(search)
        query = query.or_(f"vacancy_code.ilike.%{term}%,title.ilike.%{term}%")
    for column, value in (("sbu_id", sbu_id), ("department_id", department_id), ("position_id", position_id), ("vacancy_status", vacancy_status)):
        if value is not None:
            query = query.eq(column, str(value) if isinstance(value, UUID) else value)
    response = await query.order("created_at", desc=True).order("id").range(
        offset, offset + limit - 1
    ).execute()
    return _page(response, limit=limit, offset=offset, model=VacancyPage)


async def get_vacancy(db: AsyncClient, vacancy_id: UUID) -> dict[str, Any]:
    response = await db.table("vacancies").select(VACANCY_COLUMNS).eq(
        "id", str(vacancy_id)
    ).limit(1).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Vacancy not found or access denied")
    return row


async def create_vacancy(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    response = await db.table("vacancies").insert(payload).select(VACANCY_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=502, detail="The database did not return the created vacancy")
    return row


async def update_vacancy(db: AsyncClient, vacancy_id: UUID, payload: dict[str, Any]) -> dict[str, Any]:
    response = await db.table("vacancies").update(payload).eq(
        "id", str(vacancy_id)
    ).select(VACANCY_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Vacancy not found or access denied")
    return row


async def list_applications(
    db: AsyncClient, *, limit: int, offset: int, candidate_id: UUID | None,
    vacancy_id: UUID | None, application_status: str | None,
) -> ApplicationPage:
    query = db.table("applications").select(APPLICATION_COLUMNS, count="exact")
    for column, value in (("candidate_id", candidate_id), ("vacancy_id", vacancy_id), ("application_status", application_status)):
        if value is not None:
            query = query.eq(column, str(value) if isinstance(value, UUID) else value)
    response = await query.order("application_date", desc=True).order("id").range(
        offset, offset + limit - 1
    ).execute()
    return _page(response, limit=limit, offset=offset, model=ApplicationPage)


async def get_application(db: AsyncClient, application_id: UUID) -> dict[str, Any]:
    response = await db.table("applications").select(APPLICATION_COLUMNS).eq(
        "id", str(application_id)
    ).limit(1).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Application not found or access denied")
    return row


async def create_application(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    response = await db.table("applications").insert(payload).select(APPLICATION_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=502, detail="The database did not return the created application")
    return row


async def update_application_status(
    db: AsyncClient, application_id: UUID, application_status: str
) -> dict[str, Any]:
    response = await db.table("applications").update(
        {"application_status": application_status}
    ).eq("id", str(application_id)).select(APPLICATION_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Application not found or access denied")
    return row


async def list_interviews(
    db: AsyncClient, *, limit: int, offset: int, application_id: UUID | None,
    interview_status: str | None,
) -> InterviewPage:
    query = db.table("interviews").select(INTERVIEW_COLUMNS, count="exact")
    for column, value in (("application_id", application_id), ("interview_status", interview_status)):
        if value is not None:
            query = query.eq(column, str(value) if isinstance(value, UUID) else value)
    response = await query.order("scheduled_start").order("id").range(
        offset, offset + limit - 1
    ).execute()
    return _page(response, limit=limit, offset=offset, model=InterviewPage)


async def get_interview(db: AsyncClient, interview_id: UUID) -> dict[str, Any]:
    response = await db.table("interviews").select(INTERVIEW_COLUMNS).eq(
        "id", str(interview_id)
    ).limit(1).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Interview not found or access denied")
    return row


async def create_interview(db: AsyncClient, payload: dict[str, Any]) -> dict[str, Any]:
    response = await db.table("interviews").insert(payload).select(INTERVIEW_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=502, detail="The database did not return the created interview")
    return row


async def update_interview(db: AsyncClient, interview_id: UUID, payload: dict[str, Any]) -> dict[str, Any]:
    response = await db.table("interviews").update(payload).eq(
        "id", str(interview_id)
    ).select(INTERVIEW_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Interview not found or access denied")
    return row


async def list_participants(
    db: AsyncClient, interview_id: UUID, *, limit: int, offset: int
) -> ParticipantPage:
    response = await db.table("interview_participants").select(
        PARTICIPANT_COLUMNS, count="exact"
    ).eq("interview_id", str(interview_id)).order("created_at").order("id").range(
        offset, offset + limit - 1
    ).execute()
    return _page(response, limit=limit, offset=offset, model=ParticipantPage)


async def add_participant(
    db: AsyncClient, interview_id: UUID, payload: dict[str, Any]
) -> dict[str, Any]:
    response = await db.table("interview_participants").insert(
        {**payload, "interview_id": str(interview_id)}
    ).select(PARTICIPANT_COLUMNS).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=502, detail="The database did not return the interview participant")
    return row


async def update_participant_status(
    db: AsyncClient, interview_id: UUID, participant_id: UUID, participation_status: str
) -> dict[str, Any]:
    response = await db.table("interview_participants").update(
        {"participation_status": participation_status}
    ).eq("interview_id", str(interview_id)).eq("id", str(participant_id)).select(
        PARTICIPANT_COLUMNS
    ).execute()
    row = _one(response.data)
    if row is None:
        raise HTTPException(status_code=404, detail="Interview participant not found or access denied")
    return row


async def submit_feedback(
    db: AsyncClient, participant_id: UUID, payload: dict[str, Any]
) -> dict[str, bool]:
    arguments = {
        "p_participant_id": str(participant_id),
        "p_evaluation_score": str(payload["evaluation_score"]) if payload.get("evaluation_score") is not None else None,
        "p_feedback": payload.get("feedback"),
        "p_recommendation": payload.get("recommendation"),
    }
    try:
        response = await db.rpc("submit_interview_feedback", arguments).execute()
    except APIError as exc:
        _handle_rpc_error(exc)
        raise
    return {"submitted": response.data is True}
