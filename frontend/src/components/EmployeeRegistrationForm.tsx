import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState } from './ReadOnlyApiState'
import { ApiRequestError } from '../services/api'
import {
  createEmployee,
  isValidEmployeeRegistrationPosition,
  listEmployees,
  type Employee,
  type EmployeeRegistration,
  type Gender,
} from '../services/employees'
import { listPositions, listSbuDepartments, listSbus } from '../services/organisation'
import type { Page } from '../services/organisation'

const PAGE_SIZE = 100

async function loadAllPages<T>(
  load: (limit: number, offset: number) => Promise<Page<T>>,
): Promise<T[]> {
  const items: T[] = []
  let offset = 0
  let page: Page<T>
  do {
    page = await load(PAGE_SIZE, offset)
    items.push(...page.items)
    offset += page.limit
  } while (offset < page.total)
  return items
}

function nullable(value: FormDataEntryValue | null): string | null {
  const trimmed = String(value ?? '').trim()
  return trimmed || null
}

function parseGender(value: string | null): Gender | null {
  if (value === 'male' || value === 'female' || value === 'other' || value === 'prefer_not_to_say') {
    return value
  }
  return null
}

function registrationError(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 409) {
    return 'An employee number, national ID, or passport number is already in use.'
  }
  if (error instanceof ApiRequestError && error.status === 422) {
    return 'Some employee details are invalid. Review the required fields and identification details.'
  }
  if (error instanceof ApiRequestError && error.status === 403) {
    return 'You do not have permission to register an employee in this organisational scope.'
  }
  if (error instanceof ApiRequestError && error.status === 401) {
    return 'Your sign-in has expired. Sign in again to continue.'
  }
  return 'The employee could not be registered. Check your connection and try again.'
}

export default function EmployeeRegistrationForm({ onCancel }: { onCancel: () => void }) {
  const [sbuId, setSbuId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [positionId, setPositionId] = useState('')
  const [formError, setFormError] = useState('')
  const queryClient = useQueryClient()

  const sbusQuery = useQuery({
    queryKey: ['employee-registration-sbus'],
    queryFn: () => loadAllPages((limit, offset) => listSbus({ limit, offset, is_active: true })),
    retry: false,
  })
  const departmentsQuery = useQuery({
    queryKey: ['employee-registration-departments', sbuId],
    queryFn: () => loadAllPages((limit, offset) => listSbuDepartments(sbuId, {
      limit, offset, active_only: true,
    })),
    enabled: Boolean(sbuId),
    retry: false,
  })
  const positionsQuery = useQuery({
    queryKey: ['employee-registration-positions', sbuId, departmentId],
    queryFn: () => loadAllPages((limit, offset) => listPositions({
      limit, offset, sbu_id: sbuId, department_id: departmentId, is_active: true,
    })),
    enabled: Boolean(sbuId && departmentId),
    retry: false,
  })
  const managersQuery = useQuery({
    queryKey: ['employee-registration-reporting-managers'],
    queryFn: () => loadAllPages((limit, offset) => listEmployees({
      limit, offset, is_active: true, active_employment: true,
    })),
    retry: false,
  })
  const mutation = useMutation({
    mutationFn: createEmployee,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['employees'] })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    const formData = new FormData(event.currentTarget)
    const nationalId = nullable(formData.get('national_id'))
    const passportNumber = nullable(formData.get('passport_number'))
    if (!nationalId && !passportNumber) {
      setFormError('Enter a national ID or passport number.')
      return
    }
    const genderValue = nullable(formData.get('gender'))
    const gender = parseGender(genderValue)
    if (genderValue && !gender) {
      setFormError('Choose a valid gender value.')
      return
    }

    const links = departmentsQuery.data ?? []
    const positions = positionsQuery.data ?? []
    if (!isValidEmployeeRegistrationPosition(sbuId, departmentId, positionId, links, positions)) {
      setFormError('Choose a department and position that are currently valid for the selected SBU.')
      return
    }

    const managerId = nullable(formData.get('reporting_manager_id'))
    if (managerId && !(managersQuery.data ?? []).some((employee) => employee.id === managerId)) {
      setFormError('Choose a reporting manager from the available employee list.')
      return
    }

    const payload: EmployeeRegistration = {
      employee_number: String(formData.get('employee_number') ?? '').trim(),
      first_name: String(formData.get('first_name') ?? '').trim(),
      surname: String(formData.get('surname') ?? '').trim(),
      hire_date: String(formData.get('hire_date') ?? ''),
      position_id: positionId,
      other_names: nullable(formData.get('other_names')),
      date_of_birth: nullable(formData.get('date_of_birth')),
      gender,
      national_id: nationalId,
      passport_number: passportNumber,
      email: nullable(formData.get('email')),
      phone: nullable(formData.get('phone')),
      residential_address: nullable(formData.get('residential_address')),
      emergency_contact_name: nullable(formData.get('emergency_contact_name')),
      emergency_contact_phone: nullable(formData.get('emergency_contact_phone')),
      emergency_contact_relationship: nullable(formData.get('emergency_contact_relationship')),
      reporting_manager_id: managerId,
      notes: nullable(formData.get('notes')),
    }
    mutation.mutate(payload)
  }

  if (sbusQuery.isPending) return <LoadingState label="Loading active SBUs…" />
  if (sbusQuery.isError) {
    return <ErrorState error={sbusQuery.error} onRetry={() => void sbusQuery.refetch()} />
  }
  if (sbusQuery.data.length === 0) {
    return <EmptyState message="No active SBUs are available for employee registration." />
  }

  const fieldClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700'
  const labelClass = 'block text-sm font-medium'
  const departments = (departmentsQuery.data ?? []).filter(
    (link) => link.is_active && link.department?.is_active,
  )
  const positions = positionsQuery.data ?? []
  const managers = managersQuery.data ?? []
  const departmentUnavailable = Boolean(sbuId) && departmentsQuery.isSuccess && departments.length === 0
  const positionUnavailable = Boolean(departmentId) && positionsQuery.isSuccess && positions.length === 0

  return (
    <section className="mb-5 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Register employee</h2>
          <p className="mt-1 text-xs text-slate-500">The backend creates the employee profile and initial assignment together.</p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-md border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700">Close</button>
      </div>
      {mutation.isSuccess ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200" role="status">
          Employee registered successfully. <Link className="font-medium underline" to={`/employees/${mutation.data.id}`}>Open employee profile</Link>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={submit}>
          <fieldset disabled={mutation.isPending}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className={labelClass}>Employee number *
                <input className={fieldClass} name="employee_number" maxLength={30} required />
              </label>
              <label className={labelClass}>First name *
                <input className={fieldClass} name="first_name" maxLength={100} required />
              </label>
              <label className={labelClass}>Surname *
                <input className={fieldClass} name="surname" maxLength={100} required />
              </label>
              <label className={labelClass}>Other names
                <input className={fieldClass} name="other_names" maxLength={150} />
              </label>
              <label className={labelClass}>Date of birth
                <input className={fieldClass} name="date_of_birth" type="date" />
              </label>
              <label className={labelClass}>Gender
                <select className={fieldClass} name="gender" defaultValue="">
                  <option value="">Not specified</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </label>
              <label className={labelClass}>National ID
                <input className={fieldClass} name="national_id" maxLength={50} />
              </label>
              <label className={labelClass}>Passport number
                <input className={fieldClass} name="passport_number" maxLength={50} />
              </label>
              <label className={labelClass}>Email
                <input className={fieldClass} name="email" type="email" maxLength={255} />
              </label>
              <label className={labelClass}>Phone
                <input className={fieldClass} name="phone" type="tel" maxLength={30} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>Residential address
                <input className={fieldClass} name="residential_address" />
              </label>
              <label className={labelClass}>Employment start date *
                <input className={fieldClass} name="hire_date" type="date" required />
              </label>
              <label className={labelClass}>SBU *
                <select
                  className={fieldClass}
                  value={sbuId}
                  required
                  onChange={(event) => {
                    setSbuId(event.target.value)
                    setDepartmentId('')
                    setPositionId('')
                  }}
                >
                  <option value="">Select an SBU</option>
                  {sbusQuery.data.map((sbu) => <option key={sbu.id} value={sbu.id}>{sbu.name} ({sbu.code})</option>)}
                </select>
              </label>
              <label className={labelClass}>Department *
                <select
                  className={fieldClass}
                  value={departmentId}
                  required
                  disabled={!sbuId || departmentsQuery.isPending || departments.length === 0}
                  onChange={(event) => {
                    setDepartmentId(event.target.value)
                    setPositionId('')
                  }}
                >
                  <option value="">Select a department</option>
                  {departments.map((link) => <option key={link.department_id} value={link.department_id}>{link.department?.name} ({link.department?.code})</option>)}
                </select>
                {departmentsQuery.isError && <span className="mt-1 block text-xs text-red-600">Departments could not be loaded. <button type="button" className="underline" onClick={() => void departmentsQuery.refetch()}>Retry</button></span>}
                {departmentsQuery.isPending && sbuId && <span className="mt-1 block text-xs text-slate-500">Loading active SBU departments…</span>}
                {departmentUnavailable && <span className="mt-1 block text-xs text-slate-500">No active departments are linked to this SBU.</span>}
              </label>
              <label className={labelClass}>Position *
                <select
                  className={fieldClass}
                  value={positionId}
                  required
                  disabled={!departmentId || positionsQuery.isPending || positions.length === 0}
                  onChange={(event) => setPositionId(event.target.value)}
                >
                  <option value="">Select a position</option>
                  {positions.map((position) => <option key={position.id} value={position.id}>{position.title} ({position.position_code})</option>)}
                </select>
                {positionsQuery.isError && <span className="mt-1 block text-xs text-red-600">Positions could not be loaded. <button type="button" className="underline" onClick={() => void positionsQuery.refetch()}>Retry</button></span>}
                {positionsQuery.isPending && departmentId && <span className="mt-1 block text-xs text-slate-500">Loading valid positions…</span>}
                {positionUnavailable && <span className="mt-1 block text-xs text-slate-500">No active positions are available for this combination.</span>}
              </label>
              <label className={labelClass}>Reporting manager
                <select className={fieldClass} name="reporting_manager_id" defaultValue="" disabled={managersQuery.isPending || managersQuery.isError}>
                  <option value="">No reporting manager</option>
                  {managers.map((employee: Employee) => <option key={employee.id} value={employee.id}>{employee.employee_number} — {employee.first_name} {employee.surname}</option>)}
                </select>
                {managersQuery.isPending && <span className="mt-1 block text-xs text-slate-500">Loading available managers…</span>}
                {managersQuery.isError && <span className="mt-1 block text-xs text-amber-700">Reporting manager options could not be loaded; registration can continue without one.</span>}
                {managersQuery.isSuccess && managers.length === 0 && <span className="mt-1 block text-xs text-slate-500">No active employee is available as a reporting manager.</span>}
              </label>
              <label className={labelClass}>Emergency contact name
                <input className={fieldClass} name="emergency_contact_name" maxLength={150} />
              </label>
              <label className={labelClass}>Emergency contact phone
                <input className={fieldClass} name="emergency_contact_phone" type="tel" maxLength={30} />
              </label>
              <label className={labelClass}>Emergency contact relationship
                <input className={fieldClass} name="emergency_contact_relationship" maxLength={50} />
              </label>
              <label className={`${labelClass} sm:col-span-2 lg:col-span-3`}>Assignment notes
                <textarea className={`${fieldClass} h-20 py-2`} name="notes" />
              </label>
            </div>
          </fieldset>
          <p className="text-xs text-slate-500">Enter a national ID or passport number. Employee numbers are supplied by authorised staff; the application does not generate them.</p>
          {formError && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{formError}</p>}
          {mutation.isError && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{registrationError(mutation.error)}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onCancel} className="rounded-md border border-slate-200 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
            <button type="submit" disabled={mutation.isPending || departmentsQuery.isError || positionsQuery.isError} className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {mutation.isPending ? 'Registering…' : 'Register employee'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
