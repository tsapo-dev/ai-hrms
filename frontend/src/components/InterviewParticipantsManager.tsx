import type { FormEvent } from 'react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState, PageControls } from './ReadOnlyApiState'
import {
  createRecruitmentReadService,
  type Interview,
  type InterviewFeedbackInput,
  type InterviewParticipant,
  type InterviewRecommendation,
  type ParticipantCreateInput,
  type ParticipantRole,
  type ParticipationStatus,
} from '../services/recruitmentRead'
import { getInterviewMutationErrorMessage } from '../services/recruitmentErrors'
import { createParticipantUserService } from '../services/participantUsers'

const api = createRecruitmentReadService()
const usersApi = createParticipantUserService()
const pageSize = 20
const participantRoles: ParticipantRole[] = ['interviewer', 'panel_chair', 'observer', 'technical_assessor']
const attendanceStatuses: ParticipationStatus[] = ['invited', 'confirmed', 'attended', 'declined', 'absent']
const recommendations: InterviewRecommendation[] = ['strongly_recommend', 'recommend', 'neutral', 'not_recommend', 'strongly_not_recommend']
const inputClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'
const textAreaClass = 'mt-1 min-h-24 w-full rounded-md border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-700'

function nullableText(form: FormData, name: string): string | undefined {
  return String(form.get(name) ?? '').trim() || undefined
}

function FeedbackForm({
  participant,
  onCancel,
  onSubmitted,
}: {
  participant: InterviewParticipant
  onCancel: () => void
  onSubmitted: () => void
}) {
  const [formError, setFormError] = useState('')
  const submitFeedback = useMutation({
    mutationFn: (payload: InterviewFeedbackInput) => api.submitInterviewFeedback(participant.id, payload),
    onSuccess: (result) => {
      if (result.submitted) onSubmitted()
      else setFormError('The backend did not confirm that feedback was submitted.')
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    submitFeedback.reset()
    const form = new FormData(event.currentTarget)
    const score = String(form.get('evaluation_score') ?? '').trim()
    const feedback = String(form.get('feedback') ?? '').trim()
    const recommendation = recommendations.find((item) => item === form.get('recommendation'))
    if (!score && !feedback && !recommendation) {
      setFormError('Provide a score, written feedback, or a recommendation.')
      return
    }

    const payload: InterviewFeedbackInput = {}
    if (score) payload.evaluation_score = score
    if (feedback) payload.feedback = feedback
    if (recommendation) payload.recommendation = recommendation
    submitFeedback.mutate(payload)
  }

  return (
    <form onSubmit={submit} onChange={() => { setFormError(''); submitFeedback.reset() }} className="mt-3 grid gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-700" aria-label={`Submit feedback for ${participant.id}`}>
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Evaluation score (0–100)
        <input name="evaluation_score" type="number" min={0} max={100} step="0.01" className={inputClass} />
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Recommendation
        <select name="recommendation" defaultValue="" className={inputClass}>
          <option value="">No recommendation</option>
          {recommendations.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
        </select>
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300 sm:col-span-2">
        Feedback
        <textarea name="feedback" maxLength={10_000} className={textAreaClass} />
      </label>
      {formError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2">{formError}</p>}
      {submitFeedback.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2">{getInterviewMutationErrorMessage(submitFeedback.error)}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={submitFeedback.isPending} className="h-9 rounded-md bg-brand-700 px-3 text-sm text-white disabled:opacity-50">
          {submitFeedback.isPending ? 'Submitting…' : 'Submit feedback'}
        </button>
        <button type="button" onClick={onCancel} disabled={submitFeedback.isPending} className="h-9 rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700">Cancel</button>
      </div>
    </form>
  )
}

export default function InterviewParticipantsManager({
  interview,
  canManage,
  canSubmitFeedback,
}: {
  interview: Interview
  canManage: boolean
  canSubmitFeedback: boolean
}) {
  const queryClient = useQueryClient()
  const [offset, setOffset] = useState(0)
  const [showAdd, setShowAdd] = useState(false)
  const [participantKind, setParticipantKind] = useState<'internal' | 'external'>('internal')
  const [userOffset, setUserOffset] = useState(0)
  const [userId, setUserId] = useState('')
  const [attendanceDrafts, setAttendanceDrafts] = useState<Record<string, ParticipationStatus>>({})
  const [addError, setAddError] = useState('')
  const [attendanceMessage, setAttendanceMessage] = useState('')
  const [feedbackParticipant, setFeedbackParticipant] = useState<string | null>(null)
  const [feedbackMessage, setFeedbackMessage] = useState('')

  const participants = useQuery({
    queryKey: ['recruitment', 'participants', interview.id, offset],
    queryFn: () => api.listInterviewParticipants(interview.id, { limit: pageSize, offset }),
    retry: false,
  })
  const activeUsers = useQuery({
    queryKey: ['users', 'active-participant-options', userOffset],
    queryFn: () => usersApi.listActiveUsers({ limit: pageSize, offset: userOffset }),
    enabled: canManage && showAdd && participantKind === 'internal',
    retry: false,
  })
  const addParticipant = useMutation({
    mutationFn: (payload: ParticipantCreateInput) => api.createInterviewParticipant(interview.id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'participants', interview.id] })
      setShowAdd(false)
      setUserId('')
      setAddError('')
    },
  })
  const updateAttendance = useMutation({
    mutationFn: ({ participantId, participationStatus }: { participantId: string; participationStatus: ParticipationStatus }) =>
      api.updateInterviewParticipantAttendance(interview.id, participantId, { participation_status: participationStatus }),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'participants', interview.id] })
      setAttendanceDrafts((drafts) => {
        const next = { ...drafts }
        delete next[updated.id]
        return next
      })
      setAttendanceMessage('Attendance updated successfully.')
    },
  })

  function submitParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAddError('')
    addParticipant.reset()
    const form = new FormData(event.currentTarget)
    const role = participantRoles.find((item) => item === form.get('participant_role'))
    if (!role) {
      setAddError('Choose a participant role.')
      return
    }
    let payload: ParticipantCreateInput
    if (participantKind === 'internal') {
      const selectedUserId = String(form.get('user_id') ?? '')
      if (!selectedUserId) {
        setAddError('Select an active internal user.')
        return
      }
      payload = { user_id: selectedUserId, participant_role: role }
    } else {
      const externalName = nullableText(form, 'external_name')
      const externalEmail = nullableText(form, 'external_email')
      if (!externalName && !externalEmail) {
        setAddError('Enter an external participant name or email.')
        return
      }
      payload = { external_name: externalName, external_email: externalEmail, participant_role: role }
    }
    addParticipant.mutate(payload)
  }

  return (
    <section className="mt-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-labelledby="interview-participants-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="interview-participants-heading" className="font-semibold">Participants and feedback</h2>
          <p className="mt-1 text-xs text-slate-500">Feedback eligibility is checked by the backend RPC.</p>
        </div>
        {canManage && <button type="button" onClick={() => setShowAdd(!showAdd)} className="h-9 rounded-md bg-brand-700 px-3 text-sm text-white">{showAdd ? 'Close form' : 'Add participant'}</button>}
      </div>

      {showAdd && canManage && (
        <form onSubmit={submitParticipant} onChange={() => { setAddError(''); addParticipant.reset() }} className="mt-4 grid gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-700" aria-label="Add interview participant">
          <label className="block text-xs text-slate-600 dark:text-slate-300">
            Participant type
            <select value={participantKind} onChange={(event) => {
              setParticipantKind(event.target.value === 'external' ? 'external' : 'internal')
              setUserId('')
              setUserOffset(0)
              setAddError('')
            }} className={inputClass}>
              <option value="internal">Internal user</option>
              <option value="external">External participant</option>
            </select>
          </label>
          <label className="block text-xs text-slate-600 dark:text-slate-300">
            Participant role
            <select name="participant_role" defaultValue="interviewer" required className={inputClass}>
              {participantRoles.map((role) => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}
            </select>
          </label>
          {participantKind === 'internal' ? (
            <div className="sm:col-span-2">
              {activeUsers.isPending ? <LoadingState label="Loading active application users…" /> : activeUsers.isError ? <ErrorState error={activeUsers.error} onRetry={() => void activeUsers.refetch()} /> : activeUsers.data.items.length === 0 ? (
                <EmptyState message="No active application users are visible to your account." />
              ) : (
                <>
                  <label className="block text-xs text-slate-600 dark:text-slate-300">
                    Active internal user
                    <select name="user_id" aria-label="Active internal user" value={userId} onChange={(event) => setUserId(event.target.value)} required className={inputClass}>
                      <option value="">Select user</option>
                      {activeUsers.data.items.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.id}{user.profile_id ? ` · employee profile ${user.profile_id}` : ' · no linked employee profile'}
                        </option>
                      ))}
                    </select>
                  </label>
                  {activeUsers.data.total > pageSize && <PageControls page={activeUsers.data} onPageChange={setUserOffset} />}
                </>
              )}
            </div>
          ) : (
            <>
              <label className="block text-xs text-slate-600 dark:text-slate-300">
                External name (optional if email is supplied)
                <input name="external_name" maxLength={200} className={inputClass} />
              </label>
              <label className="block text-xs text-slate-600 dark:text-slate-300">
                External email (optional if name is supplied)
                <input name="external_email" type="email" maxLength={255} className={inputClass} />
              </label>
            </>
          )}
          {addError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2">{addError}</p>}
          {addParticipant.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2">{getInterviewMutationErrorMessage(addParticipant.error)}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={addParticipant.isPending || (participantKind === 'internal' && (activeUsers.isPending || activeUsers.isError || !activeUsers.data?.items.length))} className="h-9 rounded-md bg-brand-700 px-3 text-sm text-white disabled:opacity-50">
              {addParticipant.isPending ? 'Adding…' : 'Add participant'}
            </button>
            <button type="button" onClick={() => setShowAdd(false)} disabled={addParticipant.isPending} className="h-9 rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700">Cancel</button>
          </div>
        </form>
      )}

      {attendanceMessage && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{attendanceMessage}</p>}
      {updateAttendance.isError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{getInterviewMutationErrorMessage(updateAttendance.error)}</p>}
      {feedbackMessage && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{feedbackMessage}</p>}

      {participants.isPending ? <LoadingState label="Loading interview participants…" /> : participants.isError ? <ErrorState error={participants.error} onRetry={() => void participants.refetch()} /> : participants.data.items.length === 0 ? (
        <EmptyState message="No participants are available for this interview." />
      ) : (
        <>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {participants.data.items.map((participant) => {
              const identity = participant.external_name ?? participant.external_email ?? (participant.user_id ? `Internal user ${participant.user_id}` : 'Participant')
              const attendance = attendanceDrafts[participant.id] ?? participant.participation_status
              return (
                <article key={participant.id} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium">{identity}</h3>
                      <p className="mt-1 text-xs text-slate-500">{participant.participant_role.replaceAll('_', ' ')} · {participant.participation_status.replaceAll('_', ' ')}</p>
                      {participant.evaluation_score !== null && <p className="mt-2 text-sm">Score: {participant.evaluation_score}</p>}
                      {participant.recommendation && <p className="mt-1 text-sm">Recommendation: {participant.recommendation.replaceAll('_', ' ')}</p>}
                      {participant.feedback && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{participant.feedback}</p>}
                      {participant.evaluation_submitted_at && <p className="mt-1 text-xs text-slate-500">Feedback submitted {participant.evaluation_submitted_at}</p>}
                    </div>
                    {canManage && (
                      <form onSubmit={(event) => {
                        event.preventDefault()
                        setAttendanceMessage('')
                        updateAttendance.reset()
                        updateAttendance.mutate({ participantId: participant.id, participationStatus: attendance })
                      }} className="flex flex-wrap items-end gap-2" aria-label={`Update attendance for ${identity}`}>
                        <label className="block text-xs text-slate-600 dark:text-slate-300">
                          Attendance
                          <select value={attendance} onChange={(event) => {
                            setAttendanceMessage('')
                            const next = attendanceStatuses.find((item) => item === event.target.value)
                            if (next) setAttendanceDrafts((drafts) => ({ ...drafts, [participant.id]: next }))
                          }} className={inputClass}>
                            {attendanceStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                          </select>
                        </label>
                        <button type="submit" disabled={updateAttendance.isPending || attendance === participant.participation_status} className="h-10 rounded-md border border-slate-200 px-3 text-sm disabled:opacity-50 dark:border-slate-700">
                          {updateAttendance.isPending ? 'Saving…' : 'Save attendance'}
                        </button>
                      </form>
                    )}
                  </div>
                  {canSubmitFeedback && (
                    <div className="mt-3">
                      {feedbackParticipant === participant.id ? (
                        <FeedbackForm
                          participant={participant}
                          onCancel={() => setFeedbackParticipant(null)}
                          onSubmitted={() => {
                            setFeedbackParticipant(null)
                            setFeedbackMessage('Feedback submitted successfully.')
                            void queryClient.invalidateQueries({ queryKey: ['recruitment', 'participants', interview.id] })
                          }}
                        />
                      ) : (
                        <button type="button" onClick={() => {
                          setFeedbackMessage('')
                          setFeedbackParticipant(participant.id)
                        }} className="text-sm font-medium text-brand-700 underline dark:text-brand-300">
                          Submit feedback
                        </button>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
          <PageControls page={participants.data} onPageChange={setOffset} />
        </>
      )}
    </section>
  )
}
