import type { FormEvent } from 'react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import CandidateScopeManager from '../components/CandidateScopeManager'
import { EmptyState, ErrorState, LoadingState } from '../components/ReadOnlyApiState'
import RecruitmentNavigation from '../components/RecruitmentNavigation'
import { createRecruitmentReadService, type Candidate, type CandidatePatchInput, type CandidateStatus } from '../services/recruitmentRead'
import { getCandidateMutationErrorMessage } from '../services/recruitmentErrors'

const api = createRecruitmentReadService()
const statuses: CandidateStatus[] = ['new', 'screening', 'shortlisted', 'interviewing', 'offered', 'hired', 'rejected', 'withdrawn']
const inputClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700'

function canEditCandidates(roles: string[]) {
  return ['super_administrator', 'hr_manager', 'hr_officer', 'recruitment_officer'].some((role) => roles.includes(role))
}

function canManageScopes(roles: string[]) {
  return ['super_administrator', 'hr_manager'].some((role) => roles.includes(role))
}

function optionalValue(form: FormData, name: string): string | null {
  const value = String(form.get(name) ?? '').trim()
  return value || null
}

function CandidateEditor({
  candidate,
  onSaved,
  onCancel,
}: {
  candidate: Candidate
  onSaved: (updatedCandidate: Candidate) => void
  onCancel: () => void
}) {
  const mutation = useMutation({
    mutationFn: (payload: CandidatePatchInput) => api.updateCandidate(candidate.id, payload),
    onSuccess: onSaved,
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const status = statuses.find((item) => item === form.get('candidate_status'))
    if (!status) return
    const payload: CandidatePatchInput = {
      first_name: String(form.get('first_name') ?? '').trim(),
      middle_name: optionalValue(form, 'middle_name'),
      last_name: String(form.get('last_name') ?? '').trim(),
      email: optionalValue(form, 'email'),
      phone: optionalValue(form, 'phone'),
      alternative_phone: optionalValue(form, 'alternative_phone'),
      city: optionalValue(form, 'city'),
      country_code: optionalValue(form, 'country_code'),
      current_employer: optionalValue(form, 'current_employer'),
      current_job_title: optionalValue(form, 'current_job_title'),
      highest_qualification: optionalValue(form, 'highest_qualification'),
      years_of_experience: optionalValue(form, 'years_of_experience'),
      candidate_status: status,
      source: optionalValue(form, 'source'),
    }
    mutation.mutate(payload)
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800 dark:bg-[#111b2e]" aria-label="Edit candidate">
      <label className="block text-xs text-slate-600 dark:text-slate-300">First name<input name="first_name" required maxLength={100} defaultValue={candidate.first_name} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Middle name<input name="middle_name" maxLength={100} defaultValue={candidate.middle_name ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Last name<input name="last_name" required maxLength={100} defaultValue={candidate.last_name} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Email<input name="email" type="email" maxLength={255} defaultValue={candidate.email ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Phone<input name="phone" maxLength={50} defaultValue={candidate.phone ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Alternative phone<input name="alternative_phone" maxLength={50} defaultValue={candidate.alternative_phone ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">City<input name="city" maxLength={100} defaultValue={candidate.city ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Country code<input name="country_code" maxLength={2} defaultValue={candidate.country_code ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Current employer<input name="current_employer" maxLength={200} defaultValue={candidate.current_employer ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Current job title<input name="current_job_title" maxLength={200} defaultValue={candidate.current_job_title ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Highest qualification<input name="highest_qualification" maxLength={200} defaultValue={candidate.highest_qualification ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Years of experience<input name="years_of_experience" type="number" min={0} step="0.01" defaultValue={candidate.years_of_experience ?? ''} className={inputClass} /></label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Candidate status
        <select name="candidate_status" required defaultValue={candidate.candidate_status} className={inputClass}>
          {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Source<input name="source" maxLength={100} defaultValue={candidate.source ?? ''} className={inputClass} /></label>
      {mutation.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2 lg:col-span-3">{getCandidateMutationErrorMessage(mutation.error)}</p>}
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={mutation.isPending} className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white disabled:opacity-60">{mutation.isPending ? 'Saving…' : 'Save changes'}</button>
        <button type="button" onClick={onCancel} className="text-sm text-slate-500">Cancel</button>
        {mutation.isPending && <span role="status" className="text-sm text-slate-500">Saving candidate changes…</span>}
      </div>
    </form>
  )
}

function Detail({ label, value }: { label: string; value: string | number | null }) {
  return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm">{value ?? '—'}</dd></div>
}

export default function CandidateProfileScreen() {
  const { id } = useParams()
  const { state } = useCurrentUser()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const roles = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const candidate = useQuery({
    queryKey: ['recruitment', 'candidate', id],
    queryFn: () => api.getCandidate(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  })

  if (!id) return <EmptyState message="A candidate ID is required." />
  if (candidate.isPending) return <LoadingState label="Loading candidate details…" />
  if (candidate.isError) return <ErrorState error={candidate.error} onRetry={() => void candidate.refetch()} />
  if (!candidate.data) return <EmptyState message="Candidate details are unavailable." />

  const item = candidate.data
  const fullName = [item.first_name, item.middle_name, item.last_name].filter(Boolean).join(' ')

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{fullName}</h1>
          <p className="mt-1 text-sm text-slate-500">Candidate {item.candidate_number} · {item.candidate_status}</p>
        </div>
        <Link to="/recruitment/candidates" className="rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">Back to candidates</Link>
      </div>
      <RecruitmentNavigation section="candidates" />
      {saved && <p role="status" className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">Candidate changes saved successfully.</p>}
      {canEditCandidates(roles) && !editing && <button type="button" onClick={() => { setEditing(true); setSaved(false) }} className="mb-4 h-9 rounded-md bg-brand-700 px-3 text-sm text-white">Edit candidate</button>}
      {editing && canEditCandidates(roles) && (
        <CandidateEditor
          key={item.id}
          candidate={item}
          onCancel={() => { setEditing(false); setSaved(false) }}
          onSaved={(updatedCandidate) => {
            setEditing(false)
            setSaved(true)
            queryClient.setQueryData(['recruitment', 'candidate', id], updatedCandidate)
            void queryClient.invalidateQueries({ queryKey: ['recruitment', 'candidates'] })
          }}
        />
      )}
      {!editing && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-label="Candidate details">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Detail label="Candidate number" value={item.candidate_number} />
            <Detail label="Status" value={item.candidate_status} />
            <Detail label="Email" value={item.email} />
            <Detail label="Phone" value={item.phone} />
            <Detail label="Alternative phone" value={item.alternative_phone} />
            <Detail label="City" value={item.city} />
            <Detail label="Country code" value={item.country_code} />
            <Detail label="Current employer" value={item.current_employer} />
            <Detail label="Current job title" value={item.current_job_title} />
            <Detail label="Highest qualification" value={item.highest_qualification} />
            <Detail label="Years of experience" value={item.years_of_experience} />
            <Detail label="Source" value={item.source} />
            <Detail label="Created" value={item.created_at} />
            <Detail label="Last updated" value={item.updated_at} />
          </dl>
        </section>
      )}
      <CandidateScopeManager candidateId={item.id} canManageScopes={canManageScopes(roles)} />
    </div>
  )
}
