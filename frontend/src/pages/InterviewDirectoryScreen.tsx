import type { FormEvent } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import InterviewForm from '../components/InterviewForm'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import RecruitmentNavigation from '../components/RecruitmentNavigation'
import {
  createRecruitmentReadService,
  type Interview,
  type InterviewStatus,
} from '../services/recruitmentRead'

const api = createRecruitmentReadService()
const pageSize = 20
const statuses: InterviewStatus[] = ['scheduled', 'confirmed', 'completed', 'cancelled', 'rescheduled', 'missed']
const inputClass = 'h-10 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'

function canManageInterviews(roles: string[]) {
  return ['super_administrator', 'hr_manager', 'recruitment_officer'].some((role) => roles.includes(role))
}

export default function InterviewDirectoryScreen() {
  const { state } = useCurrentUser()
  const roles = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const [offset, setOffset] = useState(0)
  const [status, setStatus] = useState<InterviewStatus | ''>('')
  const [applicationDraft, setApplicationDraft] = useState('')
  const [applicationId, setApplicationId] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [createdInterview, setCreatedInterview] = useState<Interview | null>(null)
  const interviews = useQuery({
    queryKey: ['recruitment', 'interviews', offset, status, applicationId],
    queryFn: () => api.listInterviews({
      limit: pageSize,
      offset,
      interview_status: status || undefined,
      application_id: applicationId || undefined,
    }),
    retry: false,
  })

  const rows = interviews.data?.items ?? []
  const applicationIds = [...new Set(rows.map((interview) => interview.application_id))]
  const applicationQueries = useQueries({
    queries: applicationIds.map((id) => ({
      queryKey: ['recruitment', 'application', id],
      queryFn: () => api.getApplication(id),
      retry: false,
      staleTime: 60_000,
    })),
  })
  const applicationById = new Map(applicationIds.map((id, index) => [id, applicationQueries[index]]))
  const hasFilters = Boolean(status || applicationId)

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setOffset(0)
    setApplicationId(applicationDraft.trim())
  }

  function clearFilters() {
    setOffset(0)
    setStatus('')
    setApplicationId('')
    setApplicationDraft('')
  }

  function applicationLabel(interview: Interview) {
    const query = applicationById.get(interview.application_id)
    if (query?.isPending) return 'Loading application…'
    const application = query?.data
    return application
      ? `${application.application_number} · ${application.candidate_id}`
      : 'Application details unavailable'
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Interviews</h1>
          <p className="mt-1 text-sm text-slate-500">Interview records visible to your account. Access is enforced by the backend and database.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void interviews.refetch()} disabled={interviews.isFetching} className="h-10 rounded-md border border-slate-200 px-3 text-sm disabled:opacity-50 dark:border-slate-700">
            {interviews.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
          {canManageInterviews(roles) && (
            <button type="button" onClick={() => setShowCreate(!showCreate)} className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white">
              {showCreate ? 'Close form' : 'Schedule interview'}
            </button>
          )}
        </div>
      </div>
      <RecruitmentNavigation section="interviews" />
      {createdInterview && (
        <p role="status" className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          Interview {createdInterview.interview_number} created successfully.{' '}
          <Link className="font-medium underline" to={`/recruitment/interviews/${encodeURIComponent(createdInterview.id)}`}>Open interview details</Link>
        </p>
      )}
      {showCreate && canManageInterviews(roles) && (
        <section className="mb-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-labelledby="create-interview-heading">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="create-interview-heading" className="font-semibold">Schedule interview</h2>
              <p className="mt-1 text-xs text-slate-500">Select an existing application and enter a timezone-aware schedule.</p>
            </div>
            <button type="button" onClick={() => setShowCreate(false)} className="text-sm text-slate-500">Cancel</button>
          </div>
          <InterviewForm onCancel={() => setShowCreate(false)} onSaved={(created) => { setCreatedInterview(created); setShowCreate(false); setOffset(0) }} />
        </section>
      )}

      <form onSubmit={applyFilters} className="mb-4 flex flex-wrap items-end gap-3">
        <label className="block text-xs text-slate-500">Interview status
          <select value={status} onChange={(event) => { setStatus(statuses.find((item) => item === event.target.value) ?? ''); setOffset(0) }} className={`mt-1 ${inputClass}`}>
            <option value="">All statuses</option>
            {statuses.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">Application ID
          <input value={applicationDraft} onChange={(event) => setApplicationDraft(event.target.value)} maxLength={36} placeholder="Application UUID" className={`mt-1 w-72 ${inputClass}`} />
        </label>
        <button type="submit" className="h-10 rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700">Apply filters</button>
        <button type="button" onClick={clearFilters} disabled={!hasFilters && !applicationDraft} className="h-10 rounded-md border border-slate-200 px-3 text-sm disabled:opacity-50 dark:border-slate-700">Clear filters</button>
      </form>

      {interviews.isPending ? <LoadingState label="Loading interviews…" /> : interviews.isError ? <ErrorState error={interviews.error} onRetry={() => void interviews.refetch()} /> : interviews.data.items.length === 0 ? (
        <EmptyState message="No interviews are available to your account for these filters." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <th className="px-4 py-3">Interview</th>
                <th className="px-4 py-3">Application</th>
                <th className="px-4 py-3">Scheduled start</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {interviews.data.items.map((interview) => (
                <tr key={interview.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-4 py-3 text-sm">{interview.interview_title || `Interview ${interview.interview_number}`}</td>
                  <td className="px-4 py-3 text-sm">
                    <Link title={interview.application_id} className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/applications/${encodeURIComponent(interview.application_id)}`}>
                      {applicationLabel(interview)}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-sm">{interview.scheduled_start}</td>
                  <td className="px-4 py-3 text-sm">{interview.interview_type.replaceAll('_', ' ')}</td>
                  <td className="px-4 py-3 text-sm">{interview.interview_status.replaceAll('_', ' ')}</td>
                  <td className="px-4 py-3 text-sm">
                    <Link className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/interviews/${encodeURIComponent(interview.id)}`}>View details</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PageControls page={interviews.data} onPageChange={setOffset} />
        </div>
      )}
    </div>
  )
}
