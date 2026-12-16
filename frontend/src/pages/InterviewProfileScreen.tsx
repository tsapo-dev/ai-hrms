import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import InterviewForm from '../components/InterviewForm'
import InterviewParticipantsManager from '../components/InterviewParticipantsManager'
import { EmptyState, ErrorState, LoadingState } from '../components/ReadOnlyApiState'
import RecruitmentNavigation from '../components/RecruitmentNavigation'
import { createRecruitmentReadService } from '../services/recruitmentRead'

const api = createRecruitmentReadService()

function canManageInterviews(roles: string[]) {
  return ['super_administrator', 'hr_manager', 'recruitment_officer'].some((role) => roles.includes(role))
}

function Detail({ label, value }: { label: string; value: string | number | null }) {
  return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value ?? '—'}</dd></div>
}

export default function InterviewProfileScreen() {
  const { id } = useParams()
  const { state } = useCurrentUser()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const roles = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const interview = useQuery({
    queryKey: ['recruitment', 'interview', id],
    queryFn: () => api.getInterview(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  })
  const application = useQuery({
    queryKey: ['recruitment', 'application', interview.data?.application_id],
    queryFn: () => api.getApplication(interview.data?.application_id ?? ''),
    enabled: Boolean(interview.data?.application_id),
    retry: false,
    staleTime: 60_000,
  })

  if (!id) return <EmptyState message="An interview ID is required." />
  if (interview.isPending) return <LoadingState label="Loading interview details…" />
  if (interview.isError) return <ErrorState error={interview.error} onRetry={() => void interview.refetch()} />
  if (!interview.data) return <EmptyState message="Interview details are unavailable." />

  const item = interview.data
  const canManage = canManageInterviews(roles)
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{item.interview_title || `Interview ${item.interview_number}`}</h1>
          <p className="mt-1 text-sm text-slate-500">Status: {item.interview_status.replaceAll('_', ' ')}</p>
        </div>
        <Link to="/recruitment/interviews" className="rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">Back to interviews</Link>
      </div>
      <RecruitmentNavigation section="interviews" />
      {saved && <p role="status" className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">Interview changes saved successfully.</p>}

      {canManage && !editing && <button type="button" onClick={() => { setEditing(true); setSaved(false) }} className="mb-4 h-9 rounded-md bg-brand-700 px-3 text-sm text-white">Edit interview</button>}
      {editing && canManage ? (
        <InterviewForm
          key={item.id}
          interview={item}
          onCancel={() => setEditing(false)}
          onSaved={(updated) => {
            setEditing(false)
            setSaved(true)
            queryClient.setQueryData(['recruitment', 'interview', id], updated)
          }}
        />
      ) : (
        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-label="Interview details">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Detail label="Interview number" value={item.interview_number} />
            <Detail label="Type" value={item.interview_type.replaceAll('_', ' ')} />
            <Detail label="Status" value={item.interview_status.replaceAll('_', ' ')} />
            <div>
              <dt className="text-xs text-slate-500">Application</dt>
              <dd className="mt-1 text-sm">
                <Link title={item.application_id} className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/applications/${encodeURIComponent(item.application_id)}`}>
                  {application.data?.application_number ?? (application.isPending ? 'Loading application…' : `Application ${item.application_id}`)}
                </Link>
              </dd>
              {application.isError && <div className="mt-2"><ErrorState error={application.error} onRetry={() => void application.refetch()} /></div>}
            </div>
            <Detail label="Scheduled start" value={item.scheduled_start} />
            <Detail label="Scheduled end" value={item.scheduled_end} />
            <Detail label="Location" value={item.interview_location} />
            <Detail label="Meeting link" value={item.meeting_link} />
            <Detail label="Created" value={item.created_at} />
            <Detail label="Last updated" value={item.updated_at} />
          </dl>
        </section>
      )}

      <InterviewParticipantsManager
        interview={item}
        canManage={canManage}
        canSubmitFeedback={state.status === 'ready'}
      />
    </div>
  )
}
