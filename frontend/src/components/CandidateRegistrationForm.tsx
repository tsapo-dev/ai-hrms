import type { FormEvent } from 'react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState } from './ReadOnlyApiState'
import { createCandidate, type CandidateCreateInput, type CandidateCreated } from '../services/recruitmentRead'
import { getOrganisationStructure } from '../services/organisation'
import { getCandidateMutationErrorMessage } from '../services/recruitmentErrors'

const fieldClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700'

function OptionalTextField({
  label,
  name,
  maxLength,
  type = 'text',
  required = false,
}: {
  label: string
  name: string
  maxLength?: number
  type?: string
  required?: boolean
}) {
  return (
    <label className="block text-xs text-slate-600 dark:text-slate-300">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        maxLength={maxLength}
        min={name === 'years_of_experience' ? 0 : undefined}
        step={name === 'years_of_experience' ? '0.01' : undefined}
        className={fieldClass}
      />
    </label>
  )
}

function textValue(form: FormData, name: string): string {
  return String(form.get(name) ?? '').trim()
}

function optionalValue(form: FormData, name: string): string | undefined {
  return textValue(form, name) || undefined
}

export default function CandidateRegistrationForm({
  onCreated,
  onCancel,
}: {
  onCreated: (candidate: CandidateCreated) => void
  onCancel: () => void
}) {
  const [sbuId, setSbuId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const queryClient = useQueryClient()
  const organisation = useQuery({
    queryKey: ['recruitment', 'candidate-organisation'],
    queryFn: getOrganisationStructure,
    retry: false,
  })
  const mutation = useMutation({
    mutationFn: createCandidate,
    onSuccess: async (candidate) => {
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'candidates'] })
      onCreated(candidate)
    },
  })
  const sbus = organisation.data?.clusters.flatMap((cluster) => cluster.sbus) ?? []
  const departments = sbus.find((sbu) => sbu.id === sbuId)?.departments ?? []

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload: CandidateCreateInput = {
      sbu_id: textValue(form, 'sbu_id'),
      department_id: textValue(form, 'department_id'),
      first_name: textValue(form, 'first_name'),
      last_name: textValue(form, 'last_name'),
      middle_name: optionalValue(form, 'middle_name'),
      email: optionalValue(form, 'email'),
      phone: optionalValue(form, 'phone'),
      alternative_phone: optionalValue(form, 'alternative_phone'),
      city: optionalValue(form, 'city'),
      country_code: optionalValue(form, 'country_code'),
      current_employer: optionalValue(form, 'current_employer'),
      current_job_title: optionalValue(form, 'current_job_title'),
      highest_qualification: optionalValue(form, 'highest_qualification'),
      years_of_experience: optionalValue(form, 'years_of_experience'),
      source: optionalValue(form, 'source'),
    }
    mutation.mutate(payload)
  }

  return (
    <section className="mb-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-labelledby="candidate-registration-heading">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="candidate-registration-heading" className="font-semibold">Register candidate</h2>
          <p className="mt-1 text-xs text-slate-500">The candidate number is assigned by the backend.</p>
        </div>
        <button type="button" onClick={onCancel} className="text-sm text-slate-500">Cancel</button>
      </div>
      {organisation.isPending ? <LoadingState label="Loading available organisation scopes…" /> : organisation.isError ? <ErrorState error={organisation.error} onRetry={() => void organisation.refetch()} /> : sbus.length === 0 ? <EmptyState message="No active organisation scopes are available to this account." /> : (
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs text-slate-600 dark:text-slate-300">SBU
            <select name="sbu_id" required value={sbuId} onChange={(event) => { setSbuId(event.target.value); setDepartmentId('') }} className={fieldClass}>
              <option value="">Select SBU</option>
              {sbus.map((sbu) => <option key={sbu.id} value={sbu.id}>{sbu.name} ({sbu.code})</option>)}
            </select>
          </label>
          <label className="block text-xs text-slate-600 dark:text-slate-300">Department
            <select name="department_id" required value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} disabled={!sbuId} className={fieldClass}>
              <option value="">Select department</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name} ({department.code})</option>)}
            </select>
          </label>
          {sbuId && departments.length === 0 && <p role="status" className="text-sm text-slate-500 sm:col-span-2 lg:col-span-3">No active departments are linked to this SBU.</p>}
          <OptionalTextField label="First name" name="first_name" required maxLength={100} />
          <OptionalTextField label="Middle name" name="middle_name" maxLength={100} />
          <OptionalTextField label="Last name" name="last_name" required maxLength={100} />
          <OptionalTextField label="Email" name="email" type="email" maxLength={255} />
          <OptionalTextField label="Phone" name="phone" maxLength={50} />
          <OptionalTextField label="Alternative phone" name="alternative_phone" maxLength={50} />
          <OptionalTextField label="City" name="city" maxLength={100} />
          <OptionalTextField label="Country code" name="country_code" maxLength={2} />
          <OptionalTextField label="Current employer" name="current_employer" maxLength={200} />
          <OptionalTextField label="Current job title" name="current_job_title" maxLength={200} />
          <OptionalTextField label="Highest qualification" name="highest_qualification" maxLength={200} />
          <OptionalTextField label="Years of experience" name="years_of_experience" type="number" />
          <OptionalTextField label="Source" name="source" maxLength={100} />
          {mutation.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2 lg:col-span-3">{getCandidateMutationErrorMessage(mutation.error)}</p>}
          <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-3">
            <button type="submit" disabled={mutation.isPending} className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white disabled:opacity-60">{mutation.isPending ? 'Registering…' : 'Register candidate'}</button>
            {mutation.isPending && <span role="status" className="text-sm text-slate-500">Registering candidate…</span>}
          </div>
        </form>
      )}
    </section>
  )
}
