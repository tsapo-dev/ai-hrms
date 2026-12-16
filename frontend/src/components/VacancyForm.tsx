import type { FormEvent } from 'react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState } from './ReadOnlyApiState'
import { getOrganisationStructure } from '../services/organisation'
import {
  createRecruitmentReadService,
  type Vacancy,
  type VacancyCreateInput,
  type VacancyPatchInput,
  type VacancyStatus,
} from '../services/recruitmentRead'
import { getVacancyMutationErrorMessage } from '../services/recruitmentErrors'

const api = createRecruitmentReadService()
const statuses: VacancyStatus[] = ['draft', 'pending_approval', 'approved', 'published', 'on_hold', 'closed', 'cancelled']
const inputClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'
const textAreaClass = 'mt-1 min-h-24 w-full rounded-md border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-700'

function nullableText(form: FormData, name: string): string | null {
  return String(form.get(name) ?? '').trim() || null
}

function normalizedDecimal(value: number | string | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null
  const [whole = '0', fraction = ''] = String(value).split('.')
  const normalizedWhole = whole.replace(/^0+(?=\d)/, '')
  const normalizedFraction = fraction.replace(/0+$/, '')
  return normalizedFraction ? `${normalizedWhole}.${normalizedFraction}` : normalizedWhole
}

function decimalIsGreater(left: string, right: string): boolean {
  return Number(left) > Number(right)
}

function Field({
  label,
  name,
  defaultValue,
  required = false,
  maxLength,
  type = 'text',
  min,
  max,
  step,
}: {
  label: string
  name: string
  defaultValue?: string | number | null
  required?: boolean
  maxLength?: number
  type?: string
  min?: number
  max?: string
  step?: string
}) {
  return (
    <label className="block text-xs text-slate-600 dark:text-slate-300">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        maxLength={maxLength}
        min={min}
        max={max}
        step={step}
        defaultValue={defaultValue ?? ''}
        className={inputClass}
      />
    </label>
  )
}

function TextAreaField({ label, name, defaultValue }: { label: string; name: string; defaultValue?: string | null }) {
  return (
    <label className="block text-xs text-slate-600 dark:text-slate-300">
      {label}
      <textarea name={name} defaultValue={defaultValue ?? ''} className={textAreaClass} />
    </label>
  )
}

export default function VacancyForm({
  vacancy,
  onSaved,
  onCancel,
}: {
  vacancy?: Vacancy
  onSaved: (savedVacancy: Vacancy) => void
  onCancel: () => void
}) {
  const [sbuId, setSbuId] = useState(vacancy?.sbu_id ?? '')
  const [departmentId, setDepartmentId] = useState(vacancy?.department_id ?? '')
  const [positionId, setPositionId] = useState(vacancy?.position_id ?? '')
  const [formError, setFormError] = useState('')
  const queryClient = useQueryClient()
  const organisation = useQuery({
    queryKey: ['organisation', 'structure'],
    queryFn: getOrganisationStructure,
    retry: false,
  })
  const create = useMutation({
    mutationFn: api.createVacancy,
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'vacancies'] })
      onSaved(created)
    },
  })
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: VacancyPatchInput }) => api.updateVacancy(id, payload),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'vacancies'] })
      await queryClient.invalidateQueries({ queryKey: ['recruitment', 'vacancy', updated.id] })
      onSaved(updated)
    },
  })

  if (organisation.isPending) return <LoadingState label="Loading active organisation options…" />
  if (organisation.isError) return <ErrorState error={organisation.error} onRetry={() => void organisation.refetch()} />

  const sbus = organisation.data.clusters.flatMap((cluster) => cluster.sbus)
  if (!vacancy && sbus.length === 0) return <EmptyState message="No active SBUs are available to create a vacancy." />
  const selectedSbu = sbus.find((sbu) => sbu.id === sbuId)
  const departments = selectedSbu?.departments ?? []
  const selectedDepartment = departments.find((department) => department.id === departmentId)
  const positions = selectedDepartment?.positions ?? []
  const isPending = create.isPending || update.isPending
  const error = vacancy ? update.error : create.error

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    create.reset()
    update.reset()
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const selectedSbuId = String(form.get('sbu_id') ?? '')
    const selectedDepartmentId = String(form.get('department_id') ?? '')
    const selectedPositionId = String(form.get('position_id') ?? '') || null
    const count = Number(form.get('number_of_positions'))
    const salaryMin = nullableText(form, 'salary_min')
    const salaryMax = nullableText(form, 'salary_max')
    const openingDate = nullableText(form, 'opening_date')
    const closingDate = nullableText(form, 'closing_date')
    const status = statuses.find((item) => item === form.get('vacancy_status'))

    if (!selectedSbuId || !selectedDepartmentId || !Number.isInteger(count) || count < 1 || !status) {
      setFormError('Select an SBU and linked department, enter a valid position count, and choose a vacancy status.')
      return
    }
    if (openingDate && closingDate && closingDate < openingDate) {
      setFormError('closing_date must not precede opening_date.')
      return
    }
    if (salaryMin && salaryMax && decimalIsGreater(salaryMin, salaryMax)) {
      setFormError('salary_max must be greater than or equal to salary_min.')
      return
    }

    const optionalFields = {
      position_id: selectedPositionId,
      number_of_positions: count,
      employment_type: nullableText(form, 'employment_type'),
      work_location: nullableText(form, 'work_location'),
      description: nullableText(form, 'description'),
      responsibilities: nullableText(form, 'responsibilities'),
      requirements: nullableText(form, 'requirements'),
      qualifications: nullableText(form, 'qualifications'),
      salary_min: salaryMin,
      salary_max: salaryMax,
      currency_code: nullableText(form, 'currency_code'),
      opening_date: openingDate,
      closing_date: closingDate,
      vacancy_status: status,
    }

    if (!vacancy) {
      const payload: VacancyCreateInput = {
        vacancy_code: String(form.get('vacancy_code') ?? '').trim(),
        title,
        sbu_id: selectedSbuId,
        department_id: selectedDepartmentId,
        ...optionalFields,
      }
      create.mutate(payload)
      return
    }

    const payload: VacancyPatchInput = {}
    if (title !== vacancy.title) payload.title = title
    if (selectedSbuId !== vacancy.sbu_id) payload.sbu_id = selectedSbuId
    if (selectedDepartmentId !== vacancy.department_id) payload.department_id = selectedDepartmentId
    if (selectedPositionId !== vacancy.position_id) payload.position_id = selectedPositionId
    if (count !== vacancy.number_of_positions) payload.number_of_positions = count
    if (optionalFields.employment_type !== vacancy.employment_type) payload.employment_type = optionalFields.employment_type
    if (optionalFields.work_location !== vacancy.work_location) payload.work_location = optionalFields.work_location
    if (optionalFields.description !== vacancy.description) payload.description = optionalFields.description
    if (optionalFields.responsibilities !== vacancy.responsibilities) payload.responsibilities = optionalFields.responsibilities
    if (optionalFields.requirements !== vacancy.requirements) payload.requirements = optionalFields.requirements
    if (optionalFields.qualifications !== vacancy.qualifications) payload.qualifications = optionalFields.qualifications
    if (normalizedDecimal(salaryMin) !== normalizedDecimal(vacancy.salary_min)) payload.salary_min = salaryMin
    if (normalizedDecimal(salaryMax) !== normalizedDecimal(vacancy.salary_max)) payload.salary_max = salaryMax
    if (optionalFields.currency_code !== vacancy.currency_code) payload.currency_code = optionalFields.currency_code
    if (openingDate !== vacancy.opening_date) payload.opening_date = openingDate
    if (closingDate !== vacancy.closing_date) payload.closing_date = closingDate
    if (status !== vacancy.vacancy_status) payload.vacancy_status = status

    if (Object.keys(payload).length === 0) {
      setFormError('No changes to save.')
      return
    }
    update.mutate({ id: vacancy.id, payload })
  }

  return (
    <form
      onSubmit={submit}
      onChange={() => { setFormError(''); create.reset(); update.reset() }}
      className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800 dark:bg-[#111b2e]"
      aria-label={vacancy ? 'Edit vacancy' : 'Create vacancy'}
    >
      {!vacancy && <Field label="Vacancy code" name="vacancy_code" required maxLength={50} />}
      {vacancy && <div className="block text-xs text-slate-600 dark:text-slate-300">Vacancy code<div className="mt-1 flex h-10 items-center rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700">{vacancy.vacancy_code}</div></div>}
      <Field label="Title" name="title" defaultValue={vacancy?.title} required maxLength={200} />
      <label className="block text-xs text-slate-600 dark:text-slate-300">SBU
        <select
          name="sbu_id"
          required
          value={sbuId}
          onChange={(event) => { setSbuId(event.target.value); setDepartmentId(''); setPositionId('') }}
          className={inputClass}
        >
          <option value="">Select SBU</option>
          {vacancy && !sbus.some((sbu) => sbu.id === vacancy.sbu_id) && <option value={vacancy.sbu_id}>{vacancy.sbu_id} (existing)</option>}
          {sbus.map((sbu) => <option key={sbu.id} value={sbu.id}>{sbu.name} ({sbu.code})</option>)}
        </select>
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Department
        <select
          name="department_id"
          required
          value={departmentId}
          onChange={(event) => { setDepartmentId(event.target.value); setPositionId('') }}
          disabled={!sbuId}
          className={inputClass}
        >
          <option value="">Select department</option>
          {vacancy && sbuId === vacancy.sbu_id && !departments.some((department) => department.id === vacancy.department_id) && <option value={vacancy.department_id}>{vacancy.department_id} (existing)</option>}
          {departments.map((department) => <option key={department.id} value={department.id}>{department.name} ({department.code})</option>)}
        </select>
      </label>
      <label className="block text-xs text-slate-600 dark:text-slate-300">Position
        <select
          name="position_id"
          value={positionId}
          onChange={(event) => setPositionId(event.target.value)}
          disabled={!departmentId}
          className={inputClass}
        >
          <option value="">No position</option>
          {vacancy && sbuId === vacancy.sbu_id && departmentId === vacancy.department_id && vacancy.position_id && !positions.some((position) => position.id === vacancy.position_id) && <option value={vacancy.position_id}>{vacancy.position_id} (existing)</option>}
          {positions.map((position) => <option key={position.id} value={position.id}>{position.title} ({position.position_code})</option>)}
        </select>
      </label>
      <Field label="Number of positions" name="number_of_positions" type="number" min={1} step="1" defaultValue={vacancy?.number_of_positions ?? 1} required />
      <Field label="Employment type" name="employment_type" maxLength={50} defaultValue={vacancy?.employment_type} />
      <Field label="Work location" name="work_location" defaultValue={vacancy?.work_location} />
      <Field label="Currency code" name="currency_code" maxLength={3} defaultValue={vacancy?.currency_code} />
      <Field label="Minimum salary" name="salary_min" type="number" min={0} max="999999999999.99" step="0.01" defaultValue={vacancy?.salary_min} />
      <Field label="Maximum salary" name="salary_max" type="number" min={0} max="999999999999.99" step="0.01" defaultValue={vacancy?.salary_max} />
      <Field label="Opening date" name="opening_date" type="date" defaultValue={vacancy?.opening_date} />
      <Field label="Closing date" name="closing_date" type="date" defaultValue={vacancy?.closing_date} />
      <label className="block text-xs text-slate-600 dark:text-slate-300">Vacancy status
        <select name="vacancy_status" defaultValue={vacancy?.vacancy_status ?? 'draft'} required className={inputClass}>
          {statuses.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
        </select>
      </label>
      <TextAreaField label="Description" name="description" defaultValue={vacancy?.description} />
      <TextAreaField label="Responsibilities" name="responsibilities" defaultValue={vacancy?.responsibilities} />
      <TextAreaField label="Requirements" name="requirements" defaultValue={vacancy?.requirements} />
      <TextAreaField label="Qualifications" name="qualifications" defaultValue={vacancy?.qualifications} />
      {formError && <p role={formError === 'No changes to save.' ? 'status' : 'alert'} className="text-sm text-red-700 dark:text-red-300 sm:col-span-2 lg:col-span-3">{formError}</p>}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2 lg:col-span-3">{getVacancyMutationErrorMessage(error)}</p>}
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={isPending} className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white disabled:opacity-60">{isPending ? 'Saving…' : vacancy ? 'Save changes' : 'Create vacancy'}</button>
        <button type="button" onClick={onCancel} disabled={isPending} className="text-sm text-slate-500 disabled:opacity-50">Cancel</button>
        {isPending && <span role="status" className="text-sm text-slate-500">{vacancy ? 'Saving vacancy changes…' : 'Creating vacancy…'}</span>}
      </div>
    </form>
  )
}
