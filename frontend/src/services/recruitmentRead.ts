import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export type CandidateStatus = 'new' | 'screening' | 'shortlisted' | 'interviewing' | 'offered' | 'hired' | 'rejected' | 'withdrawn'
export type VacancyStatus = 'draft' | 'pending_approval' | 'approved' | 'published' | 'on_hold' | 'closed' | 'cancelled'
export type ApplicationStatus = 'submitted' | 'screening' | 'shortlisted' | 'interviewing' | 'offered' | 'hired' | 'rejected' | 'withdrawn'
export type InterviewStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'rescheduled' | 'missed'

export interface Candidate {
  id: string; candidate_number: string; first_name: string; middle_name: string | null; last_name: string
  email: string | null; phone: string | null; alternative_phone: string | null; city: string | null
  country_code: string | null; current_employer: string | null; current_job_title: string | null
  highest_qualification: string | null; years_of_experience: number | string | null; candidate_status: CandidateStatus
  source: string | null; created_at: string; updated_at: string
}
export interface Vacancy {
  id: string; vacancy_code: string; title: string; sbu_id: string; department_id: string; position_id: string | null
  number_of_positions: number; employment_type: string | null; work_location: string | null; description: string | null
  responsibilities: string | null; requirements: string | null; qualifications: string | null; salary_min: number | string | null
  salary_max: number | string | null; currency_code: string | null; opening_date: string | null; closing_date: string | null
  vacancy_status: VacancyStatus; created_at: string; updated_at: string
}
export interface Application {
  id: string; application_number: string; candidate_id: string; vacancy_id: string; application_date: string
  application_source: string | null; application_status: ApplicationStatus; created_at: string; updated_at: string
}
export interface Interview {
  id: string; application_id: string; interview_number: number; interview_type: 'phone' | 'virtual' | 'technical' | 'panel' | 'in_person' | 'other'
  interview_title: string | null; scheduled_start: string; scheduled_end: string | null; interview_location: string | null
  meeting_link: string | null; interview_status: InterviewStatus; created_at: string; updated_at: string
}
export interface InterviewParticipant {
  id: string; interview_id: string; user_id: string | null; external_name: string | null; external_email: string | null
  participant_role: 'interviewer' | 'panel_chair' | 'observer' | 'technical_assessor'
  participation_status: 'invited' | 'confirmed' | 'attended' | 'declined' | 'absent'
  evaluation_score: number | string | null; feedback: string | null
  recommendation: 'strongly_recommend' | 'recommend' | 'neutral' | 'not_recommend' | 'strongly_not_recommend' | null
  evaluation_submitted_at: string | null; created_at: string; updated_at: string
}

export interface RecruitmentFilters { limit?: number; offset?: number; search?: string; candidate_status?: CandidateStatus; sbu_id?: string; department_id?: string; position_id?: string; vacancy_status?: VacancyStatus; candidate_id?: string; vacancy_id?: string; application_status?: ApplicationStatus; application_id?: string; interview_status?: InterviewStatus }
type Getter = (path: string) => Promise<unknown>
const candidateStatuses = new Set<CandidateStatus>(['new','screening','shortlisted','interviewing','offered','hired','rejected','withdrawn'])
const vacancyStatuses = new Set<VacancyStatus>(['draft','pending_approval','approved','published','on_hold','closed','cancelled'])
const interviewStatuses = new Set<InterviewStatus>(['scheduled','confirmed','completed','cancelled','rescheduled','missed'])
const applicationStatuses = new Set<ApplicationStatus>(['submitted','screening','shortlisted','interviewing','offered','hired','rejected','withdrawn'])
const interviewTypes = new Set(['phone','virtual','technical','panel','in_person','other'])
const participantRoles = new Set(['interviewer','panel_chair','observer','technical_assessor'])
const participantStatuses = new Set(['invited','confirmed','attended','declined','absent'])
const recommendations = new Set(['strongly_recommend','recommend','neutral','not_recommend','strongly_not_recommend'])
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string'
const nullableStr = (v: unknown): v is string | null => v === null || str(v)
const invalid = () => new ApiRequestError(502, 'Recruitment response did not match the supported API format', 'invalid_response')
function parseRecord<T>(v: unknown, required: string[], nullable: string[], enums: Record<string, Set<string>> = {}, numbers: string[] = [], nullableNumbers: string[] = []): T {
  if (!record(v) || required.some((k) => !str(v[k])) || nullable.some((k) => !nullableStr(v[k])) ||
    numbers.some((k) => typeof v[k] !== 'number' || !Number.isFinite(v[k])) || nullableNumbers.some((k) => v[k] !== null && !(typeof v[k] === 'number' && Number.isFinite(v[k])) && !(typeof v[k] === 'string' && /^-?\d+(?:\.\d+)?$/.test(v[k]))) ||
    Object.entries(enums).some(([k, values]) => !(str(v[k]) && values.has(v[k] as string)) && !(nullable.includes(k) && v[k] === null))) throw invalid()
  return v as T
}
function parsePage<T>(v: unknown, parser: (row: unknown) => T): Page<T> {
  if (!record(v) || !Array.isArray(v.items) || !Number.isInteger(v.total) || !Number.isInteger(v.limit) || !Number.isInteger(v.offset)) throw invalid()
  return { items: v.items.map(parser), total: v.total as number, limit: v.limit as number, offset: v.offset as number }
}
function query(filters: RecruitmentFilters): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') q.set(key, String(value))
  return q.size ? `?${q}` : ''
}
const parseCandidate = (v: unknown) => parseRecord<Candidate>(v, ['id','candidate_number','first_name','last_name','candidate_status','created_at','updated_at'], ['middle_name','email','phone','alternative_phone','city','country_code','current_employer','current_job_title','highest_qualification','source'], { candidate_status: candidateStatuses }, [], ['years_of_experience'])
const parseVacancy = (v: unknown) => parseRecord<Vacancy>(v, ['id','vacancy_code','title','sbu_id','department_id','number_of_positions','vacancy_status','created_at','updated_at'], ['position_id','employment_type','work_location','description','responsibilities','requirements','qualifications','currency_code','opening_date','closing_date'], { vacancy_status: vacancyStatuses }, ['number_of_positions'], ['salary_min','salary_max'])
const parseApplication = (v: unknown) => parseRecord<Application>(v, ['id','application_number','candidate_id','vacancy_id','application_date','application_status','created_at','updated_at'], ['application_source'], { application_status: applicationStatuses })
const parseInterview = (v: unknown) => parseRecord<Interview>(v, ['id','application_id','interview_type','scheduled_start','interview_status','created_at','updated_at'], ['interview_title','scheduled_end','interview_location','meeting_link'], { interview_type: interviewTypes, interview_status: interviewStatuses }, ['interview_number'])
const parseParticipant = (v: unknown) => parseRecord<InterviewParticipant>(v, ['id','interview_id','participant_role','participation_status','created_at','updated_at'], ['user_id','external_name','external_email','evaluation_submitted_at','feedback','recommendation'], { participant_role: participantRoles, participation_status: participantStatuses, recommendation: recommendations }, [], ['evaluation_score'])

export function createRecruitmentReadService(get: Getter = apiFetch) {
  return {
    listCandidates: async (f: RecruitmentFilters = {}) => parsePage(await get(`recruitment/candidates${query(f)}`), parseCandidate),
    getCandidate: async (id: string) => parseCandidate(await get(`recruitment/candidates/${encodeURIComponent(id)}`)),
    listVacancies: async (f: RecruitmentFilters = {}) => parsePage(await get(`recruitment/vacancies${query(f)}`), parseVacancy),
    getVacancy: async (id: string) => parseVacancy(await get(`recruitment/vacancies/${encodeURIComponent(id)}`)),
    listApplications: async (f: RecruitmentFilters = {}) => parsePage(await get(`recruitment/applications${query(f)}`), parseApplication),
    getApplication: async (id: string) => parseApplication(await get(`recruitment/applications/${encodeURIComponent(id)}`)),
    listInterviews: async (f: RecruitmentFilters = {}) => parsePage(await get(`recruitment/interviews${query(f)}`), parseInterview),
    getInterview: async (id: string) => parseInterview(await get(`recruitment/interviews/${encodeURIComponent(id)}`)),
    listInterviewParticipants: async (id: string, f: Pick<RecruitmentFilters, 'limit' | 'offset'> = {}) => parsePage(await get(`recruitment/interviews/${encodeURIComponent(id)}/participants${query(f)}`), parseParticipant),
  }
}
const service = createRecruitmentReadService()
export const { listCandidates, getCandidate, listVacancies, getVacancy, listApplications, getApplication, listInterviews, getInterview, listInterviewParticipants } = service
