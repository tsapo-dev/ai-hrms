import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import { EmptyState, ErrorState, LoadingState } from '../components/ReadOnlyApiState'
import RecruitmentNavigation from '../components/RecruitmentNavigation'
import {
  createRecruitmentReadService,
  type ApplicationStatus,
} from '../services/recruitmentRead'
import { getApplicationMutationErrorMessage } from '../services/recruitmentErrors'

const api = createRecruitmentReadService()
const statuses: ApplicationStatus[] = ['submitted', 'screening', 'shortlisted', 'interviewing', 'offered', 'hired', 'rejected', 'withdrawn']
const inputClass = 'mt-1 h-10 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'

function canManageApplications(roles: string[]) {
  return ['super_administrator', 'hr_manager', 'recruitment_officer'].some((role) => roles.includes(role))
}

function Detail({ label, value }: { label: string; value: string | number | null }) {
  return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value ?? '—'}</dd></div>
}

export default function ApplicationProfileScreen() {
  const { id } = useParams()
  const { state } = useCurrentUser()
  const queryClient = useQueryClient()
  const [selectedStatus, setSelectedStatus] = useState<ApplicationStatus | null>(null)
  const [saved, setSaved] = useState(false)
  const roles = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const application = useQuery({
    queryKey: ['recruitment', 'application', id],
    queryFn: () => api.getApplication(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  })
  const candidate = useQuery({
    queryKey: ['recruitment', 'candidate', application.data?.candidate_id],
    queryFn: () => api.getCandidate(application.data?.candidate_id ?? ''),
    enabled: Boolean(application.data?.candidate_id),
    retry: false,
    staleTime: 60_000,
  })
  const vacancy = useQuery({
    queryKey: ['recruitment', 'vacancy', application.data?.vacancy_id],
    queryFn: () => api.getVacancy(application.data?.vacancy_id ?? ''),
    enabled: Boolean(application.data?.vacancy_id),
    retry: false,
    staleTime: 60_000,
  })
  const updateStatus = useMutation({
    mutationFn: ({ applicationId, applicationStatus }: { applicationId: string; applicationStatus: ApplicationStatus }) =>
      api.updateApplicationStatus(applicationId, { application_status: applicationStatus }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['recruitment', 'application', updated.id], updated)
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'applications'] })
      setSelectedStatus(null)
      setSaved(true)
    },
  })

  if (!id) return <EmptyState message="An application ID is required." />
  if (application.isPending) return <LoadingState label="Loading application details…" />
  if (application.isError) return <ErrorState error={application.error} onRetry={() => void application.refetch()} />
  if (!application.data) return <EmptyState message="Application details are unavailable." />

  const item = application.data
  const pendingStatus = selectedStatus
  const candidateName = candidate.data
    ? `${candidate.data.candidate_number} · ${[candidate.data.first_name, candidate.data.middle_name, candidate.data.last_name].filter(Boolean).join(' ')}`
    : 'Candidate details unavailable'
  const vacancyName = vacancy.data
    ? `${vacancy.data.vacancy_code} · ${vacancy.data.title}`
    : 'Vacancy details unavailable'

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Application {item.application_number}</h1>
          <p className="mt-1 text-sm text-slate-500">Status: {item.application_status.replaceAll('_', ' ')}</p>
        </div>
        <Link to="/recruitment/applications" className="rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">Back to applications</Link>
      </div>
      <RecruitmentNavigation section="applications" />
      {saved && <p role="status" className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">Application status updated successfully.</p>}

      {canManageApplications(roles) ? (
        <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-label="Manage application status">
          <label className="block text-xs text-slate-600 dark:text-slate-300">
            Application status
            <select
              aria-label="Application status"
              value={selectedStatus ?? item.application_status}
              onChange={(event) => {
                setSaved(false)
                setSelectedStatus(statuses.find((status) => status === event.target.value) ?? null)
                updateStatus.reset()
              }}
              className={inputClass}
            >
              {statuses.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
            </select>
          </label>
          {pendingStatus && pendingStatus !== item.application_status && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-sm">Change status from <strong>{item.application_status.replaceAll('_', ' ')}</strong> to <strong>{pendingStatus.replaceAll('_', ' ')}</strong>?</p>
              <button
                type="button"
                onClick={() => updateStatus.mutate({ applicationId: item.id, applicationStatus: pendingStatus })}
                disabled={updateStatus.isPending}
                className="h-9 rounded-md bg-brand-700 px-3 text-sm text-white disabled:opacity-50"
              >
                {updateStatus.isPending ? 'Updating…' : 'Confirm status change'}
              </button>
              <button type="button" onClick={() => { setSelectedStatus(null); updateStatus.reset() }} className="h-9 rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700">Cancel</button>
            </div>
          )}
          {updateStatus.isError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{getApplicationMutationErrorMessage(updateStatus.error)}</p>}
        </section>
      ) : (
        <p className="mb-4 text-sm text-slate-500">You can view this application, but your assigned role does not provide status-management controls.</p>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-label="Application details">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Application number" value={item.application_number} />
          <div>
            <dt className="text-xs text-slate-500">Candidate</dt>
            <dd className="mt-1 text-sm">
              {candidate.data && <Link className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/candidates/${encodeURIComponent(item.candidate_id)}`}>{candidateName}</Link>}
              {!candidate.data && (candidate.isPending ? 'Loading candidate…' : candidateName)}
            </dd>
            {candidate.isError && <div className="mt-2"><ErrorState error={candidate.error} onRetry={() => void candidate.refetch()} /></div>}
            {!candidate.data && <Link className="mt-1 inline-block text-xs text-brand-700 underline dark:text-brand-300" to={`/recruitment/candidates/${encodeURIComponent(item.candidate_id)}`}>Open candidate profile</Link>}
          </div>
          <div>
            <dt className="text-xs text-slate-500">Vacancy</dt>
            <dd className="mt-1 text-sm">
              {vacancy.data && <Link className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/vacancies/${encodeURIComponent(item.vacancy_id)}`}>{vacancyName}</Link>}
              {!vacancy.data && (vacancy.isPending ? 'Loading vacancy…' : vacancyName)}
            </dd>
            {vacancy.isError && <div className="mt-2"><ErrorState error={vacancy.error} onRetry={() => void vacancy.refetch()} /></div>}
            {!vacancy.data && <Link className="mt-1 inline-block text-xs text-brand-700 underline dark:text-brand-300" to={`/recruitment/vacancies/${encodeURIComponent(item.vacancy_id)}`}>Open vacancy details</Link>}
          </div>
          <Detail label="Application date" value={item.application_date} />
          <Detail label="Application source" value={item.application_source} />
          <Detail label="Application status" value={item.application_status} />
          <Detail label="Created" value={item.created_at} />
          <Detail label="Last updated" value={item.updated_at} />
        </dl>
      </section>
    </div>
  )
}
