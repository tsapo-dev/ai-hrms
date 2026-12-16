import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Search, UserPlus } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import { listEmployees, type EmploymentStatus } from '../services/employees'
import EmployeeRegistrationForm from '../components/EmployeeRegistrationForm'
import { useCurrentUser } from '../auth/useCurrentUser'

const PAGE_SIZE = 20

const employmentStatuses: EmploymentStatus[] = [
  'active', 'probation', 'suspended', 'resigned', 'terminated', 'retired', 'deceased',
]

function employeeName(firstName: string, otherNames: string | null, surname: string): string {
  return [firstName, otherNames, surname].filter(Boolean).join(' ')
}

function statusStyle(status: EmploymentStatus): string {
  if (status === 'active') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
  if (status === 'probation') return 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
  if (status === 'suspended') return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
}

export default function EmployeeDirectory() {
  const { state: currentUserState } = useCurrentUser()
  const [registrationOpen, setRegistrationOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus | ''>('')
  const [activeEmployment, setActiveEmployment] = useState<'all' | 'active' | 'inactive'>('all')
  const [offset, setOffset] = useState(0)

  const query = useQuery({
    queryKey: ['employees', offset, search, employmentStatus, activeEmployment],
    queryFn: () => listEmployees({
      limit: PAGE_SIZE,
      offset,
      search: search.trim() || undefined,
      employment_status: employmentStatus || undefined,
      active_employment: activeEmployment === 'all' ? undefined : activeEmployment === 'active',
    }),
    retry: false,
  })
  const canRegister = currentUserState.status === 'ready' &&
    currentUserState.data.roles.some((role) =>
      ['super_administrator', 'hr_manager', 'hr_officer'].includes(role.role_code),
    )

  function resetFilters(update: () => void) {
    update()
    setOffset(0)
  }

  return (
    <div>
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Employee Directory</h1>
          <p className="mt-1 text-sm text-slate-500">Employee records visible to your account.</p>
        </div>
        {canRegister && <button
          type="button"
          onClick={() => setRegistrationOpen((open) => !open)}
          className="inline-flex h-9 items-center rounded-md bg-brand-600 px-3 text-sm font-medium text-white"
        >
          <UserPlus size={15} className="mr-2" />Register employee
        </button>}
      </div>

      {registrationOpen && <EmployeeRegistrationForm onCancel={() => setRegistrationOpen(false)} />}

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]">
        <label className="flex h-9 min-w-[240px] flex-1 items-center rounded-md border border-slate-200 px-3 dark:border-slate-700">
          <Search size={15} className="text-slate-400" />
          <input
            value={search}
            maxLength={100}
            onChange={(event) => resetFilters(() => setSearch(event.target.value))}
            placeholder="Employee number, first name or surname"
            aria-label="Search employees"
            className="h-full w-full bg-transparent px-2 text-sm outline-none"
          />
        </label>
        <select
          value={employmentStatus}
          onChange={(event) => resetFilters(() => setEmploymentStatus(event.target.value as EmploymentStatus | ''))}
          aria-label="Filter by employment status"
          className="h-9 rounded-md border border-slate-200 bg-transparent px-2 text-sm dark:border-slate-700"
        >
          <option value="">All employment statuses</option>
          {employmentStatuses.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
        </select>
        <select
          value={activeEmployment}
          onChange={(event) => resetFilters(() => setActiveEmployment(event.target.value as typeof activeEmployment))}
          aria-label="Filter by active employment"
          className="h-9 rounded-md border border-slate-200 bg-transparent px-2 text-sm dark:border-slate-700"
        >
          <option value="all">All assignments</option>
          <option value="active">Active employment</option>
          <option value="inactive">No active employment</option>
        </select>
      </div>

      {query.isPending ? <LoadingState label="Loading employees…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No employee records are available to your account for these filters." /> : <>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
          <table className="w-full text-left">
            <thead><tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800"><th className="px-5 py-3 font-medium">Employee number</th><th className="px-4 py-3 font-medium">Employee</th><th className="px-4 py-3 font-medium">Assignment returned</th><th className="px-4 py-3 font-medium">Department</th><th className="px-4 py-3 font-medium">SBU</th><th className="px-4 py-3 font-medium">Employment status</th><th className="px-5 py-3" /></tr></thead>
            <tbody>{query.data.items.map((employee) => {
              const name = employeeName(employee.first_name, employee.other_names, employee.surname)
              const assignment = employee.current_employment
              return <tr key={employee.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
                <td className="px-5 py-3 text-sm font-medium">{employee.employee_number}</td>
                <td className="px-4 py-3"><div className="flex items-center"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-100">{`${employee.first_name[0] ?? ''}${employee.surname[0] ?? ''}`.toUpperCase()}</div><div className="ml-3"><div className="text-sm font-medium">{name}</div><div className="text-xs text-slate-500">{employee.email ?? 'Email not provided'}</div></div></div></td>
                <td className="px-4 py-3 text-sm">{assignment?.position_title ?? '—'}{assignment && <div className="text-xs text-slate-500">{assignment.assignment_status}</div>}</td>
                <td className="px-4 py-3 text-sm">{assignment?.department_name ?? '—'}</td>
                <td className="px-4 py-3 text-sm">{assignment?.sbu_name ?? '—'}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs ${statusStyle(employee.employment_status)}`}>{employee.employment_status.replaceAll('_', ' ')}</span></td>
                <td className="px-5 py-3 text-right"><Link to={`/employees/${employee.id}`} className="inline-flex h-8 items-center rounded-md border border-slate-200 px-2 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Eye size={14} className="mr-1" />View</Link></td>
              </tr>
            })}</tbody>
          </table>
        </div>
        <PageControls page={query.data} onPageChange={setOffset} />
      </>}
    </div>
  )
}
