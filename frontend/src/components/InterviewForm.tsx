import type { FormEvent } from 'react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState, PageControls } from './ReadOnlyApiState'
import {
  createRecruitmentReadService,
  type Interview,
  type InterviewCreateInput,
  type InterviewPatchInput,
  type InterviewStatus,
  type InterviewType,
} from '../services/recruitmentRead'
import { getInterviewMutationErrorMessage } from '../services/recruitmentErrors'

const api = createRecruitmentReadService()
const pageSize = 20
const statuses: InterviewStatus[] = ['scheduled', 'confirmed', 'completed', 'cancelled', 'rescheduled', 'missed']
const interviewTypes: InterviewType[] = ['phone', 'virtual', 'technical', 'panel', 'in_person', 'other']
const inputClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'

function nullableText(form: FormData, name: string): string | null {
  return String(form.get(name) ?? '').trim() || null
}

function toLocalDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function toApiDateTime(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function sameDateTime(left: string | null, right: string | null): boolean {
  if (left === null || right === null) return left === right
  return Date.parse(left) === Date.parse(right)
}

export default function InterviewForm({
  interview,
  onSaved,
  onCancel,
}: {
  interview?: Interview
  onSaved: (savedInterview: Interview) => void
  onCancel: () => void
}) {
  const [applicationOffset, setApplicationOffset] = useState(0)
  const [applicationId, setApplicationId] = useState(interview?.application_id ?? '')
  const [formError, setFormError] = useState('')
  const queryClient = useQueryClient()
  const applications = useQuery({
    queryKey: ['recruitment', 'interview-application-options', applicationOffset],
    queryFn: () => api.listApplications({ limit: pageSize, offset: applicationOffset }),
    enabled: !interview,
    retry: false,
  })
  const create = useMutation({
    mutationFn: api.createInterview,
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'interviews'] })
      onSaved(created)
    },
  })
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: InterviewPatchInput }) => api.updateInterview(id, payload),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'interviews'] })
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'interview', updated.id] })
      onSaved(updated)
    },
  })

  if (!interview && applications.isPending) return <LoadingState label="Loading applications…" />
  if (!interview && applications.isError) return <ErrorState error={applications.error} onRetry={() => void applications.refetch()} />
  if (!interview && applications.data?.items.length === 0) return <EmptyState message="No applications are available to schedule an interview for." />

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    create.reset()
    update.reset()
    const form = new FormData(event.currentTarget)
    const selectedType = interviewTypes.find((type) => type === form.get('interview_type'))
    const selectedStatus = statuses.find((status) => status === form.get('interview_status'))
    const startLocal = String(form.get('scheduled_start') ?? '')
    const endLocal = String(form.get('scheduled_end') ?? '')
    const start = toApiDateTime(startLocal)
    const end = toApiDateTime(endLocal)
    const interviewNumber = interview?.interview_number ?? Number(form.get('interview_number'))

    if (!selectedType || !selectedStatus || !start || (!interview && (!Number.isInteger(interviewNumber) || interviewNumber < 1))) {
      setFormError(interview
        ? 'Choose a valid interview type and status, and provide a scheduled start time.'
        : 'Choose an interview type and status, enter a valid interview number, and provide a scheduled start time.')
      return
    }
    if (endLocal && !end) {
      setFormError('Enter a valid scheduled end time.')
      return
    }
    if (end && Date.parse(end) <= Date.parse(start)) {
      setFormError('scheduled_end must be after scheduled_start.')
      return
    }

    const title = nullableText(form, 'interview_title')
    const location = nullableText(form, 'interview_location')
    const meetingLink = nullableText(form, 'meeting_link')

    if (!interview) {
      const selectedApplicationId = String(form.get('application_id') ?? '')
      if (!selectedApplicationId) {
        setFormError('Select an application for this interview.')
        return
      }
      const payload: InterviewCreateInput = {
        application_id: selectedApplicationId,
        interview_number: interviewNumber,
        interview_type: selectedType,
        scheduled_start: start,
        interview_status: selectedStatus,
        interview_title: title,
        scheduled_end: end,
        interview_location: location,
        meeting_link: meetingLink,
      }
      create.mutate(payload)
      return
    }

    const payload: InterviewPatchInput = {}
    if (selectedType !== interview.interview_type) payload.interview_type = selectedType
    if (title !== interview.interview_title) payload.interview_title = title
    if (!sameDateTime(start, interview.scheduled_start)) payload.scheduled_start = start
    if (!sameDateTime(end, interview.scheduled_end)) payload.scheduled_end = end
    if (location !== interview.interview_location) payload.interview_location = location
    if (meetingLink !== interview.meeting_link) payload.meeting_link = meetingLink
    if (selectedStatus !== interview.interview_status) payload.interview_status = selectedStatus

    if (Object.keys(payload).length === 0) {
      setFormError('There are no changes to save.')
      return
    }
    update.mutate({ id: interview.id, payload })
  }

  const pending = create.isPending || update.isPending
  const mutationError = interview ? update.error : create.error

  return (
    <form
      onSubmit={submit}
      onChange={() => { setFormError(''); create.reset(); update.reset() }}
      aria-label={interview ? 'Edit interview' : 'Create interview'}
      className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800 dark:bg-[#111b2e]"
    >
      {!interview && (
        <label className="block text-xs text-slate-600 dark:text-slate-300">
          Application
          <select
            name="application_id"
            value={applicationId}
            onChange={(event) => setApplicationId(event.target.value)}
            required
            className={inputClass}
          >
            <option value="">Select application</option>
            {applications.data?.items.map((application) => (
              <option key={application.id} value={application.id}>
                {application.application_number} · candidate {application.candidate_id} · vacancy {application.vacancy_id}
              </option>
            ))}
          </select>
          {applications.data && applications.data.total > pageSize && (
            <PageControls page={applications.data} onPageChange={setApplicationOffset} />
          )}
        </label>
      )}
      {!interview ? (
        <label className="block text-xs text-slate-600 dark:text-slate-300">
          Interview number
          <input name="interview_number" type="number" min={1} step={1} defaultValue={1} required className={inputClass} />
        </label>
      ) : (
        <div className="block text-xs text-slate-600 dark:text-slate-300">
          Interview number
          <div className="mt-1 flex h-10 items-center rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700">{interview.interview_number}</div>
        </div>
      )}
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Interview type
        <select name="interview_type" defaultValue={interview?.interview_type ?? 'phone'} required className={inputClass}>
          {interviewTypes.map((type) => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}
        </select>
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Interview title
        <input name="interview_title" maxLength={200} defaultValue={interview?.interview_title ?? ''} className={inputClass} />
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Scheduled start (your local time)
        <input name="scheduled_start" type="datetime-local" required defaultValue={interview ? toLocalDateTime(interview.scheduled_start) : ''} className={inputClass} />
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Scheduled end (your local time, optional)
        <input name="scheduled_end" type="datetime-local" defaultValue={interview?.scheduled_end ? toLocalDateTime(interview.scheduled_end) : ''} className={inputClass} />
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Interview location
        <input name="interview_location" defaultValue={interview?.interview_location ?? ''} className={inputClass} />
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Meeting link
        <input name="meeting_link" defaultValue={interview?.meeting_link ?? ''} className={inputClass} />
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Interview status
        <select name="interview_status" defaultValue={interview?.interview_status ?? 'scheduled'} required className={inputClass}>
          {statuses.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
        </select>
      </label>
      {formError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2 lg:col-span-3">{formError}</p>}
      {mutationError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2 lg:col-span-3">{getInterviewMutationErrorMessage(mutationError)}</p>}
      {create.isSuccess && !interview && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300 sm:col-span-2">Interview created successfully.</p>}
      {update.isSuccess && interview && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300 sm:col-span-2">Interview changes saved successfully.</p>}
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={pending} className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white disabled:opacity-50">
          {pending ? 'Saving…' : interview ? 'Save changes' : 'Create interview'}
        </button>
        <button type="button" onClick={onCancel} disabled={pending} className="h-10 rounded-md border border-slate-200 px-4 text-sm dark:border-slate-700">Cancel</button>
      </div>
    </form>
  )
}
