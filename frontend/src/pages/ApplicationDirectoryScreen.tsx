import type { FormEvent } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import ApplicationForm from '../components/ApplicationForm'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import RecruitmentNavigation from '../components/RecruitmentNavigation'
import {
  createRecruitmentReadService,
  type Application,
  type ApplicationStatus,
} from '../services/recruitmentRead'

const api = createRecruitmentReadService()
const pageSize = 20
const statuses: ApplicationStatus[] = ['submitted', 'screening', 'shortlisted', 'interviewing', 'offered', 'hired', 'rejected', 'withdrawn']
const inputClass = 'h-10 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'

function canManageApplications(roles: string[]) {
  return ['super_administrator', 'hr_manager', 'recruitment_officer'].some((role) => roles.includes(role))
}

export default function ApplicationDirectoryScreen() {
  const { state } = useCurrentUser()
  const roles = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const [offset, setOffset] = useState(0)
  const [status, setStatus] = useState<ApplicationStatus | ''>('')
  const [candidateDraft, setCandidateDraft] = useState('')
  const [vacancyDraft, setVacancyDraft] = useState('')
  const [candidateId, setCandidateId] = useState('')
  const [vacancyId, setVacancyId] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [createdApplication, setCreatedApplication] = useState<Application | null>(null)
  const applications = useQuery({
    queryKey: ['recruitment', 'applications', offset, status, candidateId, vacancyId],
    queryFn: () => api.listApplications({
      limit: pageSize,
      offset,
      application_status: status || undefined,
      candidate_id: candidateId || undefined,
      vacancy_id: vacancyId || undefined,
    }),
    retry: false,
  })

  const rows = applications.data?.items ?? []
  const candidateIds = [...new Set(rows.map((application) => application.candidate_id))]
  const vacancyIds = [...new Set(rows.map((application) => application.vacancy_id))]
  const candidateQueries = useQueries({
    queries: candidateIds.map((id) => ({
      queryKey: ['recruitment', 'candidate', id],
      queryFn: () => api.getCandidate(id),
      retry: false,
      staleTime: 60_000,
    })),
  })
  const vacancyQueries = useQueries({
    queries: vacancyIds.map((id) => ({
      queryKey: ['recruitment', 'vacancy', id],
      queryFn: () => api.getVacancy(id),
      retry: false,
      staleTime: 60_000,
    })),
  })
  const candidateById = new Map(candidateIds.map((id, index) => [id, candidateQueries[index]]))
  const vacancyById = new Map(vacancyIds.map((id, index) => [id, vacancyQueries[index]]))
  const hasFilters = Boolean(status || candidateId || vacancyId)

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setOffset(0)
    setCandidateId(candidateDraft.trim())
    setVacancyId(vacancyDraft.trim())
  }

  function clearFilters() {
    setOffset(0)
    setStatus('')
    setCandidateId('')
    setVacancyId('')
    setCandidateDraft('')
    setVacancyDraft('')
  }

  function candidateLabel(application: Application) {
    const query = candidateById.get(application.candidate_id)
    if (query?.isPending) return 'Loading candidate…'
    const candidate = query?.data
    return candidate
      ? `${candidate.candidate_number} · ${[candidate.first_name, candidate.middle_name, candidate.last_name].filter(Boolean).join(' ')}`
      : 'Candidate details unavailable'
  }

  function vacancyLabel(application: Application) {
    const query = vacancyById.get(application.vacancy_id)
    if (query?.isPending) return 'Loading vacancy…'
    const vacancy = query?.data
    return vacancy ? `${vacancy.vacancy_code} · ${vacancy.title}` : 'Vacancy details unavailable'
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Applications</h1>
          <p className="mt-1 text-sm text-slate-500">Application records visible to your account. Access is enforced by the backend and database.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void applications.refetch()} disabled={applications.isFetching} className="h-10 rounded-md border border-slate-200 px-3 text-sm disabled:opacity-50 dark:border-slate-700">
            {applications.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
          {canManageApplications(roles) && (
            <button type="button" onClick={() => setShowCreate(!showCreate)} className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white">
              {showCreate ? 'Close form' : 'Create application'}
            </button>
          )}
        </div>
      </div>
      <RecruitmentNavigation section="applications" />
      {createdApplication && (
        <p role="status" className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          Application {createdApplication.application_number} created successfully.{' '}
          <Link className="font-medium underline" to={`/recruitment/applications/${encodeURIComponent(createdApplication.id)}`}>Open application details</Link>
        </p>
      )}
      {showCreate && canManageApplications(roles) && (
        <section className="mb-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-labelledby="create-application-heading">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="create-application-heading" className="font-semibold">Register application</h2>
              <p className="mt-1 text-xs text-slate-500">Select existing candidate and vacancy records.</p>
            </div>
            <button type="button" onClick={() => setShowCreate(false)} className="text-sm text-slate-500">Cancel</button>
          </div>
          <ApplicationForm onSaved={(created) => { setCreatedApplication(created); setShowCreate(false); setOffset(0) }} />
        </section>
      )}

      <form onSubmit={applyFilters} className="mb-4 flex flex-wrap items-end gap-3">
        <label className="block text-xs text-slate-500">Application status
          <select value={status} onChange={(event) => { setStatus(statuses.find((item) => item === event.target.value) ?? ''); setOffset(0) }} className={`mt-1 ${inputClass}`}>
            <option value="">All statuses</option>
            {statuses.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">Candidate ID
          <input value={candidateDraft} onChange={(event) => setCandidateDraft(event.target.value)} maxLength={36} placeholder="Candidate UUID" className={`mt-1 w-72 ${inputClass}`} />
        </label>
        <label className="block text-xs text-slate-500">Vacancy ID
          <input value={vacancyDraft} onChange={(event) => setVacancyDraft(event.target.value)} maxLength={36} placeholder="Vacancy UUID" className={`mt-1 w-72 ${inputClass}`} />
        </label>
        <button type="submit" className="h-10 rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700">Apply filters</button>
        <button type="button" onClick={clearFilters} disabled={!hasFilters && !candidateDraft && !vacancyDraft} className="h-10 rounded-md border border-slate-200 px-3 text-sm disabled:opacity-50 dark:border-slate-700">Clear filters</button>
      </form>

      {applications.isPending ? <LoadingState label="Loading applications…" /> : applications.isError ? <ErrorState error={applications.error} onRetry={() => void applications.refetch()} /> : applications.data.items.length === 0 ? (
        <EmptyState message="No applications are available to your account for these filters." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <th className="px-4 py-3">Application number</th>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Vacancy</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {applications.data.items.map((application) => (
                <tr key={application.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-4 py-3 text-sm">{application.application_number}</td>
                  <td className="px-4 py-3 text-sm">
                    <Link title={application.candidate_id} className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/candidates/${encodeURIComponent(application.candidate_id)}`}>
                      {candidateLabel(application)}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <Link title={application.vacancy_id} className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/vacancies/${encodeURIComponent(application.vacancy_id)}`}>
                      {vacancyLabel(application)}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-sm">{application.application_date}</td>
                  <td className="px-4 py-3 text-sm">{application.application_source ?? '—'}</td>
                  <td className="px-4 py-3 text-sm">{application.application_status.replaceAll('_', ' ')}</td>
                  <td className="px-4 py-3 text-sm">
                    <Link className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/applications/${encodeURIComponent(application.id)}`}>View details</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PageControls page={applications.data} onPageChange={setOffset} />
        </div>
      )}
    </div>
  )
}
