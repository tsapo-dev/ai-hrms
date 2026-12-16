import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Mail, Pencil, Phone } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState } from '../components/ReadOnlyApiState'
import { getEmployee, getEmploymentHistory } from '../services/employees'
import EmployeeProfileEditor from '../components/EmployeeProfileEditor'
import { useCurrentUser } from '../auth/useCurrentUser'

type EmployeeTab = 'Personal Information' | 'Employment Information' | 'Employment History'

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return <div className="border-b border-slate-100 pb-3 dark:border-slate-800"><div className="text-xs text-slate-500">{label}</div><div className="mt-1 break-words text-sm">{value || '—'}</div></div>
}

export default function EmployeeProfile() {
  const { id } = useParams()
  const { state: currentUserState } = useCurrentUser()
  const [tab, setTab] = useState<EmployeeTab>('Personal Information')
  const [editing, setEditing] = useState(false)
  const employeeQuery = useQuery({
    queryKey: ['employee', id],
    queryFn: () => getEmployee(id!),
    enabled: Boolean(id),
    retry: false,
  })
  const historyQuery = useQuery({
    queryKey: ['employee-employment-history', id],
    queryFn: () => getEmploymentHistory(id!),
    enabled: Boolean(id) && tab === 'Employment History' && employeeQuery.isSuccess,
    retry: false,
  })

  if (!id) {
    return <EmptyState message="An employee profile identifier is required to open this record." />
  }

  return (
    <div>
      <Link to="/employees" className="mb-4 inline-flex items-center text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={15} className="mr-1" />Back to directory</Link>
      {employeeQuery.isPending ? <LoadingState label="Loading employee profile…" /> : employeeQuery.isError ? <ErrorState error={employeeQuery.error} onRetry={() => void employeeQuery.refetch()} /> : (() => {
        const employee = employeeQuery.data
        const fullName = [employee.first_name, employee.other_names, employee.surname].filter(Boolean).join(' ')
        const assignment = employee.current_employment
        const currentUser = currentUserState.status === 'ready' ? currentUserState.data : null
        const isOwnProfile = currentUser?.applicationUser.profile_id === employee.id
        const canEditOtherProfile = Boolean(currentUser?.roles.some((role) =>
          ['super_administrator', 'hr_manager', 'hr_officer'].includes(role.role_code),
        ))
        const canEdit = canEditOtherProfile && !isOwnProfile
        return <>
          {editing && canEdit && <EmployeeProfileEditor
            employee={employee}
            onCancel={() => setEditing(false)}
            onSaved={() => setEditing(false)}
          />}
          <div className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111b2e]">
            <div className="flex flex-wrap items-center p-5">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-100 text-xl font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-100">{`${employee.first_name[0] ?? ''}${employee.surname[0] ?? ''}`.toUpperCase()}</div>
              <div className="ml-4 min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold">{fullName}</h1><span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">{employee.employment_status}</span></div>
                <p className="mt-1 text-xs text-slate-500">Employee number: {employee.employee_number} · Profile ID: {employee.id}</p>
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">{employee.email && <span className="flex items-center"><Mail size={13} className="mr-1" />{employee.email}</span>}{employee.phone && <span className="flex items-center"><Phone size={13} className="mr-1" />{employee.phone}</span>}</div>
              </div>
              {canEdit ? <button
                type="button"
                onClick={() => setEditing((value) => !value)}
                className="ml-auto mt-3 inline-flex h-9 items-center rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700"
              >
                <Pencil size={14} className="mr-2" />{editing ? 'Close editor' : 'Edit profile'}
              </button> : <span className="ml-auto mt-3 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{isOwnProfile ? 'Own profile — read only' : 'Read only'}</span>}
            </div>
            <div className="flex overflow-x-auto border-t border-slate-100 px-3 dark:border-slate-800">{(['Personal Information', 'Employment Information', 'Employment History'] as const).map((item) => <button key={item} onClick={() => setTab(item)} className={`whitespace-nowrap border-b-2 px-3 py-3 text-xs ${tab === item ? 'border-brand-600 text-brand-700 dark:text-brand-100' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}>{item}</button>)}</div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e] lg:col-span-2">
              <h2 className="mb-4 font-semibold">{tab}</h2>
              {tab === 'Personal Information' && <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                <Detail label="First name" value={employee.first_name} />
                <Detail label="Other names" value={employee.other_names} />
                <Detail label="Surname" value={employee.surname} />
                <Detail label="Email address" value={employee.email} />
                <Detail label="Phone" value={employee.phone} />
                <Detail label="Date of birth" value={employee.date_of_birth} />
                <Detail label="Gender" value={employee.gender} />
                <Detail label="Residential address" value={employee.residential_address} />
                <Detail label="Emergency contact" value={employee.emergency_contact_name} />
                <Detail label="Emergency contact phone" value={employee.emergency_contact_phone} />
                <Detail label="Emergency contact relationship" value={employee.emergency_contact_relationship} />
              </div>}
              {tab === 'Employment Information' && <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                <Detail label="Employee number" value={employee.employee_number} />
                <Detail label="Employment status" value={employee.employment_status} />
                <Detail label="Profile active" value={employee.is_active ? 'Yes' : 'No'} />
                <Detail label="Hire date" value={employee.hire_date} />
                <Detail label="Assignment returned" value={assignment?.assignment_status} />
                <Detail label="Position" value={assignment?.position_title} />
                <Detail label="Department" value={assignment?.department_name} />
                <Detail label="SBU" value={assignment?.sbu_name} />
                <Detail label="Assignment start" value={assignment?.start_date} />
                <Detail label="Assignment end" value={assignment?.end_date} />
              </div>}
              {tab === 'Employment History' && (historyQuery.isPending ? <LoadingState label="Loading employment history…" /> : historyQuery.isError ? <ErrorState error={historyQuery.error} onRetry={() => void historyQuery.refetch()} /> : historyQuery.data.length === 0 ? <EmptyState message="No employment history records are available to your account." /> : <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-slate-800"><th className="px-3 py-2">Start</th><th className="px-3 py-2">End</th><th className="px-3 py-2">Position</th><th className="px-3 py-2">Department</th><th className="px-3 py-2">SBU</th><th className="px-3 py-2">Assignment status</th></tr></thead><tbody>{historyQuery.data.map((item) => <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="px-3 py-3 text-sm">{item.start_date}</td><td className="px-3 py-3 text-sm">{item.end_date ?? '—'}</td><td className="px-3 py-3 text-sm">{item.position_title ?? '—'}</td><td className="px-3 py-3 text-sm">{item.department_name ?? '—'}</td><td className="px-3 py-3 text-sm">{item.sbu_name ?? '—'}</td><td className="px-3 py-3 text-sm">{item.assignment_status}</td></tr>)}</tbody></table></div>)}
            </section>

            <aside className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]">
              <h2 className="font-semibold">Profile summary</h2>
              <div className="mt-4 space-y-4 text-sm"><Detail label="Profile ID" value={employee.id} /><Detail label="Employee number" value={employee.employee_number} /></div>
              <p className="mt-5 rounded-md bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">{isOwnProfile ? 'Employees can view their permitted profile information but cannot edit their own profile.' : canEdit ? 'Profile edits are submitted to the authorised backend; access scope and self-edit rules are enforced server-side.' : 'This account has read-only access to this profile.'} Employment history is displayed only when returned by the authorised backend endpoint.</p>
            </aside>
          </div>
        </>
      })()}
    </div>
  )
}
