import type { FormEvent } from 'react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ErrorState, PageControls } from './ReadOnlyApiState'
import {
  createRecruitmentReadService,
  type Application,
  type ApplicationCreateInput,
} from '../services/recruitmentRead'
import { getApplicationMutationErrorMessage } from '../services/recruitmentErrors'

const api = createRecruitmentReadService()
const pageSize = 20
const inputClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'

export default function ApplicationForm({ onSaved }: { onSaved: (application: Application) => void }) {
  const [candidateSearch, setCandidateSearch] = useState('')
  const [candidateOffset, setCandidateOffset] = useState(0)
  const [vacancySearch, setVacancySearch] = useState('')
  const [vacancyOffset, setVacancyOffset] = useState(0)
  const [candidateId, setCandidateId] = useState('')
  const [vacancyId, setVacancyId] = useState('')
  const [formError, setFormError] = useState('')
  const queryClient = useQueryClient()
  const candidates = useQuery({
    queryKey: ['recruitment', 'application-candidate-options', candidateSearch, candidateOffset],
    queryFn: () => api.listCandidates({
      limit: pageSize,
      offset: candidateOffset,
      search: candidateSearch.trim() || undefined,
    }),
    retry: false,
  })
  const vacancies = useQuery({
    queryKey: ['recruitment', 'application-vacancy-options', vacancySearch, vacancyOffset],
    queryFn: () => api.listVacancies({
      limit: pageSize,
      offset: vacancyOffset,
      search: vacancySearch.trim() || undefined,
    }),
    retry: false,
  })
  const create = useMutation({
    mutationFn: api.createApplication,
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'applications'] })
      onSaved(created)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    create.reset()
    const form = new FormData(event.currentTarget)
    const applicationNumber = String(form.get('application_number') ?? '').trim()
    const selectedCandidateId = String(form.get('candidate_id') ?? '')
    const selectedVacancyId = String(form.get('vacancy_id') ?? '')
    const applicationDate = String(form.get('application_date') ?? '')
    const applicationSource = String(form.get('application_source') ?? '').trim()

    if (!applicationNumber || !selectedCandidateId || !selectedVacancyId) {
      setFormError('Enter an application number and select both a candidate and vacancy.')
      return
    }

    const payload: ApplicationCreateInput = {
      application_number: applicationNumber,
      candidate_id: selectedCandidateId,
      vacancy_id: selectedVacancyId,
    }
    if (applicationDate) payload.application_date = applicationDate
    if (applicationSource) payload.application_source = applicationSource
    create.mutate(payload)
  }

  return (
    <form
      onSubmit={submit}
      onChange={() => { setFormError(''); create.reset() }}
      className="mt-4 grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-[#111b2e]"
      aria-label="Create application"
    >
      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Application number
        <input
          name="application_number"
          required
          maxLength={50}
          className={inputClass}
          aria-describedby="application-number-help"
        />
        <span id="application-number-help" className="mt-1 block text-xs text-slate-500">
          The backend requires this reference and does not generate it. Enter the organisation-assigned application number.
        </span>
      </label>

      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Application date (optional)
        <input name="application_date" type="date" className={inputClass} />
      </label>

      <label className="block text-xs text-slate-600 dark:text-slate-300">
        Application source (optional)
        <input name="application_source" maxLength={100} className={inputClass} />
      </label>

      <div>
        <label className="block text-xs text-slate-600 dark:text-slate-300" htmlFor="application-candidate-search">Find candidate</label>
        <input
          id="application-candidate-search"
          value={candidateSearch}
          maxLength={100}
          onChange={(event) => { setCandidateSearch(event.target.value); setCandidateOffset(0) }}
          placeholder="Search name, candidate number, email or phone"
          className={inputClass}
        />
        {candidates.isPending ? <p role="status" className="mt-2 text-xs text-slate-500">Loading candidates…</p> : candidates.isError ? (
          <div className="mt-2"><ErrorState error={candidates.error} onRetry={() => void candidates.refetch()} /></div>
        ) : candidates.data.items.length === 0 ? <p className="mt-2 text-xs text-slate-500">No candidates match this search.</p> : (
          <>
            <select
              name="candidate_id"
              aria-label="Candidate"
              value={candidateId}
              onChange={(event) => setCandidateId(event.target.value)}
              required
              className={inputClass}
            >
              <option value="">Select candidate</option>
              {candidateId && !candidates.data.items.some((candidate) => candidate.id === candidateId) && (
                <option value={candidateId}>Selected candidate ({candidateId})</option>
              )}
              {candidates.data.items.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.candidate_number} · {[candidate.first_name, candidate.middle_name, candidate.last_name].filter(Boolean).join(' ')} · {candidate.candidate_status}
                </option>
              ))}
            </select>
            {candidates.data.total > pageSize && <PageControls page={candidates.data} onPageChange={setCandidateOffset} />}
          </>
        )}
      </div>

      <div>
        <label className="block text-xs text-slate-600 dark:text-slate-300" htmlFor="application-vacancy-search">Find vacancy</label>
        <input
          id="application-vacancy-search"
          value={vacancySearch}
          maxLength={100}
          onChange={(event) => { setVacancySearch(event.target.value); setVacancyOffset(0) }}
          placeholder="Search vacancy title or code"
          className={inputClass}
        />
        {vacancies.isPending ? <p role="status" className="mt-2 text-xs text-slate-500">Loading vacancies…</p> : vacancies.isError ? (
          <div className="mt-2"><ErrorState error={vacancies.error} onRetry={() => void vacancies.refetch()} /></div>
        ) : vacancies.data.items.length === 0 ? <p className="mt-2 text-xs text-slate-500">No vacancies match this search.</p> : (
          <>
            <select
              name="vacancy_id"
              aria-label="Vacancy"
              value={vacancyId}
              onChange={(event) => setVacancyId(event.target.value)}
              required
              className={inputClass}
            >
              <option value="">Select vacancy</option>
              {vacancyId && !vacancies.data.items.some((vacancy) => vacancy.id === vacancyId) && (
                <option value={vacancyId}>Selected vacancy ({vacancyId})</option>
              )}
              {vacancies.data.items.map((vacancy) => (
                <option key={vacancy.id} value={vacancy.id}>
                  {vacancy.vacancy_code} · {vacancy.title} · {vacancy.vacancy_status.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
            {vacancies.data.total > pageSize && <PageControls page={vacancies.data} onPageChange={setVacancyOffset} />}
          </>
        )}
      </div>

      {formError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2">{formError}</p>}
      {create.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2">{getApplicationMutationErrorMessage(create.error)}</p>}
      {create.isSuccess && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300 sm:col-span-2">Application created successfully.</p>}
      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={create.isPending || candidates.isError || vacancies.isError || candidates.isPending || vacancies.isPending}
          className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          {create.isPending ? 'Creating application…' : 'Create application'}
        </button>
      </div>
      <p className="text-xs text-slate-500 sm:col-span-2">Initial status is not part of the create request. Use status management after creation to update it.</p>
    </form>
  )
}
