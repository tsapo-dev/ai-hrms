from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from supabase import AsyncClient

from app.core.dependencies import get_current_app_user, get_db, require_roles
from app.schemas.recruitment import (
    ApplicationCreate,
    ApplicationPage,
    ApplicationRead,
    ApplicationStatusPatch,
    CandidateCreate,
    CandidateCreated,
    CandidatePage,
    CandidatePatch,
    CandidateRead,
    CandidateScopeCreate,
    CandidateScopeRead,
    FeedbackSubmitted,
    FeedbackSubmit,
    InterviewCreate,
    InterviewPage,
    InterviewPatch,
    InterviewRead,
    ParticipantCreate,
    ParticipantPage,
    ParticipantRead,
    ParticipantStatusPatch,
    VacancyCreate,
    VacancyPage,
    VacancyPatch,
    VacancyRead,
)
from app.services import recruitment as service


router = APIRouter(prefix="/recruitment", tags=["Recruitment"])
DBClient = Annotated[AsyncClient, Depends(get_db)]
AppUser = Annotated[dict[str, Any], Depends(get_current_app_user)]
RecruitmentHR = Annotated[
    list[dict[str, Any]],
    Depends(require_roles("super_administrator", "hr_manager", "hr_officer", "recruitment_officer")),
]
RecruitmentAdmin = Annotated[
    list[dict[str, Any]],
    Depends(require_roles("super_administrator", "hr_manager", "recruitment_officer")),
]
CandidateScopeAdmin = Annotated[
    list[dict[str, Any]],
    Depends(require_roles("super_administrator", "hr_manager")),
]


@router.get("/candidates", response_model=CandidatePage)
async def list_candidates(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    search: str | None = Query(default=None, min_length=1, max_length=100),
    candidate_status: str | None = Query(default=None, pattern="^(new|screening|shortlisted|interviewing|offered|hired|rejected|withdrawn)$"),
):
    return await service.list_candidates(
        db, limit=limit, offset=offset, search=search, candidate_status=candidate_status
    )


@router.get("/candidates/{candidate_id}", response_model=CandidateRead)
async def get_candidate(candidate_id: UUID, db: DBClient):
    return await service.get_candidate(db, candidate_id)


@router.post("/candidates", response_model=CandidateCreated, status_code=status.HTTP_201_CREATED)
async def create_candidate(payload: CandidateCreate, db: DBClient, _roles: RecruitmentHR):
    return await service.create_candidate(db, payload.model_dump())


@router.patch("/candidates/{candidate_id}", response_model=CandidateRead)
async def patch_candidate(
    candidate_id: UUID, payload: CandidatePatch, db: DBClient, _roles: RecruitmentHR
):
    return await service.update_candidate(
        db, candidate_id, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.get("/candidates/{candidate_id}/scopes", response_model=list[CandidateScopeRead])
async def list_candidate_scopes(candidate_id: UUID, db: DBClient):
    return await service.list_candidate_scopes(db, candidate_id)


@router.post(
    "/candidates/{candidate_id}/scopes",
    response_model=CandidateScopeRead,
    status_code=status.HTTP_201_CREATED,
)
async def assign_candidate_scope(
    candidate_id: UUID,
    payload: CandidateScopeCreate,
    db: DBClient,
    _roles: CandidateScopeAdmin,
):
    return await service.assign_candidate_scope(
        db, candidate_id, payload.sbu_id, payload.department_id
    )


@router.delete("/candidate-scopes/{scope_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_candidate_scope(
    scope_id: UUID, db: DBClient, _roles: CandidateScopeAdmin
):
    await service.revoke_candidate_scope(db, scope_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/vacancies", response_model=VacancyPage)
async def list_vacancies(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    search: str | None = Query(default=None, min_length=1, max_length=100),
    sbu_id: UUID | None = None,
    department_id: UUID | None = None,
    position_id: UUID | None = None,
    vacancy_status: str | None = Query(default=None, pattern="^(draft|pending_approval|approved|published|on_hold|closed|cancelled)$"),
):
    return await service.list_vacancies(
        db, limit=limit, offset=offset, search=search, sbu_id=sbu_id,
        department_id=department_id, position_id=position_id,
        vacancy_status=vacancy_status,
    )


@router.get("/vacancies/{vacancy_id}", response_model=VacancyRead)
async def get_vacancy(vacancy_id: UUID, db: DBClient):
    return await service.get_vacancy(db, vacancy_id)


@router.post("/vacancies", response_model=VacancyRead, status_code=status.HTTP_201_CREATED)
async def create_vacancy(payload: VacancyCreate, db: DBClient, _roles: RecruitmentAdmin):
    return await service.create_vacancy(db, payload.model_dump(mode="json"))


@router.patch("/vacancies/{vacancy_id}", response_model=VacancyRead)
async def patch_vacancy(
    vacancy_id: UUID, payload: VacancyPatch, db: DBClient, _roles: RecruitmentAdmin
):
    return await service.update_vacancy(
        db, vacancy_id, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.get("/applications", response_model=ApplicationPage)
async def list_applications(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    candidate_id: UUID | None = None,
    vacancy_id: UUID | None = None,
    application_status: str | None = Query(default=None, pattern="^(submitted|screening|shortlisted|interviewing|offered|hired|rejected|withdrawn)$"),
):
    return await service.list_applications(
        db, limit=limit, offset=offset, candidate_id=candidate_id,
        vacancy_id=vacancy_id, application_status=application_status,
    )


@router.get("/applications/{application_id}", response_model=ApplicationRead)
async def get_application(application_id: UUID, db: DBClient):
    return await service.get_application(db, application_id)


@router.post("/applications", response_model=ApplicationRead, status_code=status.HTTP_201_CREATED)
async def create_application(
    payload: ApplicationCreate, db: DBClient, _roles: RecruitmentAdmin
):
    return await service.create_application(
        db, payload.model_dump(mode="json", exclude_none=True)
    )


@router.patch("/applications/{application_id}/status", response_model=ApplicationRead)
async def patch_application_status(
    application_id: UUID,
    payload: ApplicationStatusPatch,
    db: DBClient,
    _roles: RecruitmentAdmin,
):
    return await service.update_application_status(
        db, application_id, payload.application_status
    )


@router.get("/interviews", response_model=InterviewPage)
async def list_interviews(
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    application_id: UUID | None = None,
    interview_status: str | None = Query(default=None, pattern="^(scheduled|confirmed|completed|cancelled|rescheduled|missed)$"),
):
    return await service.list_interviews(
        db, limit=limit, offset=offset, application_id=application_id,
        interview_status=interview_status,
    )


@router.get("/interviews/{interview_id}", response_model=InterviewRead)
async def get_interview(interview_id: UUID, db: DBClient):
    return await service.get_interview(db, interview_id)


@router.post("/interviews", response_model=InterviewRead, status_code=status.HTTP_201_CREATED)
async def create_interview(payload: InterviewCreate, db: DBClient, _roles: RecruitmentAdmin):
    return await service.create_interview(db, payload.model_dump(mode="json"))


@router.patch("/interviews/{interview_id}", response_model=InterviewRead)
async def patch_interview(
    interview_id: UUID, payload: InterviewPatch, db: DBClient, _roles: RecruitmentAdmin
):
    return await service.update_interview(
        db, interview_id, payload.model_dump(mode="json", exclude_unset=True)
    )


@router.get("/interviews/{interview_id}/participants", response_model=ParticipantPage)
async def list_participants(
    interview_id: UUID,
    db: DBClient,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    return await service.list_participants(db, interview_id, limit=limit, offset=offset)


@router.post(
    "/interviews/{interview_id}/participants",
    response_model=ParticipantRead,
    status_code=status.HTTP_201_CREATED,
)
async def add_participant(
    interview_id: UUID,
    payload: ParticipantCreate,
    db: DBClient,
    _roles: RecruitmentAdmin,
):
    return await service.add_participant(
        db, interview_id, payload.model_dump(mode="json", exclude_none=True)
    )


@router.patch(
    "/interviews/{interview_id}/participants/{participant_id}/attendance",
    response_model=ParticipantRead,
)
async def update_participant_attendance(
    interview_id: UUID,
    participant_id: UUID,
    payload: ParticipantStatusPatch,
    db: DBClient,
    _roles: RecruitmentAdmin,
):
    return await service.update_participant_status(
        db, interview_id, participant_id, payload.participation_status
    )


@router.post(
    "/interview-participants/{participant_id}/feedback",
    response_model=FeedbackSubmitted,
)
async def submit_interview_feedback(
    participant_id: UUID,
    payload: FeedbackSubmit,
    db: DBClient,
    _app_user: AppUser,
):
    """Submit feedback using the participant/attendance-checking database RPC."""
    return await service.submit_feedback(
        db, participant_id, payload.model_dump()
    )
