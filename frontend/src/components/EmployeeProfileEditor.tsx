import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiRequestError } from '../services/api'
import {
  updateEmployee,
  type Employee,
  type EmployeeProfilePatch,
  type Gender,
} from '../services/employees'

function nullable(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? '').trim()
  return value || null
}

function parseGender(value: string | null): Gender | null {
  if (value === 'male' || value === 'female' || value === 'other' || value === 'prefer_not_to_say') {
    return value
  }
  return null
}

function profileUpdateError(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 401) {
    return 'Your sign-in has expired. Sign in again to continue.'
  }
  if (error instanceof ApiRequestError && error.status === 403) {
    return 'You do not have permission to edit this profile, or the profile is outside your access scope.'
  }
  if (error instanceof ApiRequestError && error.status === 404) {
    return 'The profile was not found or is not accessible.'
  }
  if (error instanceof ApiRequestError && error.status === 422) {
    return 'Some profile details are invalid. Review the required fields.'
  }
  return 'The profile could not be updated. Check your connection and try again.'
}

export default function EmployeeProfileEditor({
  employee,
  onCancel,
  onSaved,
}: {
  employee: Employee
  onCancel: () => void
  onSaved: () => void
}) {
  const [formError, setFormError] = useState('')
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: EmployeeProfilePatch) => updateEmployee(employee.id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['employee', employee.id] })
      onSaved()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    const formData = new FormData(event.currentTarget)
    const firstName = String(formData.get('first_name') ?? '').trim()
    const surname = String(formData.get('surname') ?? '').trim()
    if (!firstName || !surname) {
      setFormError('First name and surname are required.')
      return
    }

    const genderValue = nullable(formData, 'gender')
    const gender = parseGender(genderValue)
    if (genderValue && !gender) {
      setFormError('Choose a valid gender value.')
      return
    }
    const payload: EmployeeProfilePatch = {
      first_name: firstName,
      surname,
      other_names: nullable(formData, 'other_names'),
      date_of_birth: nullable(formData, 'date_of_birth'),
      gender,
      email: nullable(formData, 'email'),
      phone: nullable(formData, 'phone'),
      residential_address: nullable(formData, 'residential_address'),
      emergency_contact_name: nullable(formData, 'emergency_contact_name'),
      emergency_contact_phone: nullable(formData, 'emergency_contact_phone'),
      emergency_contact_relationship: nullable(formData, 'emergency_contact_relationship'),
    }
    mutation.mutate(payload)
  }

  const fieldClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700'
  const labelClass = 'block text-sm font-medium'

  return (
    <form onSubmit={submit} className="mb-4 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]">
      <h2 className="mb-4 font-semibold">Edit employee profile</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className={labelClass}>First name *
          <input className={fieldClass} name="first_name" defaultValue={employee.first_name} maxLength={100} required />
        </label>
        <label className={labelClass}>Other names
          <input className={fieldClass} name="other_names" defaultValue={employee.other_names ?? ''} maxLength={150} />
        </label>
        <label className={labelClass}>Surname *
          <input className={fieldClass} name="surname" defaultValue={employee.surname} maxLength={100} required />
        </label>
        <label className={labelClass}>Date of birth
          <input className={fieldClass} name="date_of_birth" type="date" defaultValue={employee.date_of_birth ?? ''} />
        </label>
        <label className={labelClass}>Gender
          <select className={fieldClass} name="gender" defaultValue={employee.gender ?? ''}>
            <option value="">Not specified</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
            <option value="prefer_not_to_say">Prefer not to say</option>
          </select>
        </label>
        <label className={labelClass}>Email
          <input className={fieldClass} name="email" type="email" defaultValue={employee.email ?? ''} maxLength={255} />
        </label>
        <label className={labelClass}>Phone
          <input className={fieldClass} name="phone" type="tel" defaultValue={employee.phone ?? ''} maxLength={30} />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>Residential address
          <input className={fieldClass} name="residential_address" defaultValue={employee.residential_address ?? ''} />
        </label>
        <label className={labelClass}>Emergency contact name
          <input className={fieldClass} name="emergency_contact_name" defaultValue={employee.emergency_contact_name ?? ''} maxLength={150} />
        </label>
        <label className={labelClass}>Emergency contact phone
          <input className={fieldClass} name="emergency_contact_phone" type="tel" defaultValue={employee.emergency_contact_phone ?? ''} maxLength={30} />
        </label>
        <label className={labelClass}>Emergency contact relationship
          <input className={fieldClass} name="emergency_contact_relationship" defaultValue={employee.emergency_contact_relationship ?? ''} maxLength={50} />
        </label>
      </div>
      <p className="mt-3 text-xs text-slate-500">Employee number, hire date, employment status, and assignment details are not editable here.</p>
      {formError && <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">{formError}</p>}
      {mutation.isError && <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">{profileUpdateError(mutation.error)}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-md border border-slate-200 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
        <button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {mutation.isPending ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}
