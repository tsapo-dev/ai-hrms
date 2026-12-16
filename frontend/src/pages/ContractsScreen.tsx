import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import { useCurrentUser } from '../auth/useCurrentUser'
import { ApiRequestError } from '../services/api'
import { createContract, listContracts } from '../services/contracts'
import type { ContractStatus, ContractType } from '../services/contracts'
import { listEmployees, type Employee } from '../services/employees'
import type { Page } from '../services/organisation'

const PAGE_SIZE = 20
const EMPLOYEE_PAGE_SIZE = 100
const CONTRACT_TYPES: { value: ContractType; label: string }[] = [
  { value: 'permanent', label: 'Permanent' },
  { value: 'fixed_term', label: 'Fixed term' },
  { value: 'temporary', label: 'Temporary' },
  { value: 'casual', label: 'Casual' },
  { value: 'internship', label: 'Internship' },
  { value: 'consultancy', label: 'Consultancy' },
  { value: 'other', label: 'Other' },
]

async function loadVisibleEmployees(): Promise<Employee[]> {
  const employees: Employee[] = []
  let offset = 0
  while (true) {
    const page: Page<Employee> = await listEmployees({ limit: EMPLOYEE_PAGE_SIZE, offset })
    employees.push(...page.items)
    offset += page.limit
    if (offset >= page.total || page.items.length === 0) break
  }
  return employees
}

function contractError(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return 'Your sign-in session has expired. Sign in again to continue.'
    if (error.status === 403) return 'Your account or organisational scope does not permit this contract operation.'
    if (error.status === 404) return 'The employee was not found or is not accessible.'
    if (error.status === 409) return 'That contract number is already in use.'
    if (error.status === 422) return 'Review the employee, contract number, contract type, and dates.'
    if (error.status >= 500) return 'The contract service is temporarily unavailable. Try again shortly.'
  }
  return 'The contract service could not be reached. Check your connection and try again.'
}

function employeeName(employee: Pick<Employee, 'first_name' | 'other_names' | 'surname'> | null): string {
  if (!employee) return 'Employee profile'
  return [employee.first_name, employee.other_names, employee.surname].filter(Boolean).join(' ')
}

export default function ContractsScreen() {
  const { state: currentUserState } = useCurrentUser()
  const canCreate = currentUserState.status === 'ready' &&
    currentUserState.data.roles.some((role) =>
      ['super_administrator', 'hr_manager', 'hr_officer'].includes(role.role_code),
    )
  const [search, setSearch] = useState('')
  const [contractStatus, setContractStatus] = useState<ContractStatus | ''>('')
  const [offset, setOffset] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const queryClient = useQueryClient()

  const contractsQuery = useQuery({
    queryKey: ['contracts', offset, search, contractStatus],
    queryFn: () => listContracts({
      limit: PAGE_SIZE,
      offset,
      search: search.trim() || undefined,
      contract_status: contractStatus || undefined,
    }),
    retry: false,
  })
  const employeesQuery = useQuery({
    queryKey: ['contract-create-employees'],
    queryFn: loadVisibleEmployees,
    enabled: canCreate && formOpen,
    retry: false,
  })
  const createMutation = useMutation({
    mutationFn: createContract,
    onSuccess: async (contract) => {
      await queryClient.invalidateQueries({ queryKey: ['contracts'] })
      setFormOpen(false)
      setFormError('')
      setSuccessMessage(`Contract ${contract.contract_number} created.`)
    },
  })

  function submitContract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    setSuccessMessage('')
    const formData = new FormData(event.currentTarget)
    const startDate = String(formData.get('start_date') ?? '')
    const expiryDate = String(formData.get('expiry_date') ?? '')
    const probationStartDate = String(formData.get('probation_start_date') ?? '')
    const probationEndDate = String(formData.get('probation_end_date') ?? '')

    if (expiryDate && expiryDate < startDate) {
      setFormError('Expiry date cannot be before the contract start date.')
      return
    }
    if (probationEndDate && (!probationStartDate || probationEndDate < probationStartDate)) {
      setFormError('Probation end date requires a start date and cannot be earlier.')
      return
    }

    createMutation.mutate({
      profile_id: String(formData.get('profile_id') ?? ''),
      contract_number: String(formData.get('contract_number') ?? '').trim(),
      contract_type: String(formData.get('contract_type') ?? '') as ContractType,
      start_date: startDate,
      expiry_date: expiryDate || undefined,
      probation_start_date: probationStartDate || undefined,
      probation_end_date: probationEndDate || undefined,
      notice_period_days: Number(formData.get('notice_period_days')),
    })
  }

  const fieldClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700'
  const labelClass = 'block text-sm font-medium'

  return (
    <div>
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Contracts</h1>
          <p className="mt-1 text-sm text-slate-500">Contract directory and expiry dates visible within your database-authorised scope.</p>
        </div>
        {canCreate && <button
          type="button"
          onClick={() => {
            setFormOpen((open) => !open)
            setFormError('')
            setSuccessMessage('')
          }}
          className="rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white"
        >
          {formOpen ? 'Close form' : 'Create contract'}
        </button>}
      </div>

      {successMessage && <p className="mb-4 text-sm text-emerald-700 dark:text-emerald-300" role="status">{successMessage}</p>}

      {formOpen && canCreate && <section className="mb-5 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]">
        <h2 className="mb-3 font-semibold">Create contract</h2>
        {employeesQuery.isPending ? <LoadingState label="Loading employees available to your account…" /> : employeesQuery.isError ? <ErrorState error={employeesQuery.error} onRetry={() => void employeesQuery.refetch()} /> : employeesQuery.data.length === 0 ? <EmptyState message="No employee profiles are available for contract creation." /> : <form onSubmit={submitContract} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>Employee *
              <select className={fieldClass} name="profile_id" required defaultValue="">
                <option value="">Select an employee</option>
                {employeesQuery.data.map((employee) => <option key={employee.id} value={employee.id}>
                  {employee.employee_number} — {employeeName(employee)}
                </option>)}
              </select>
            </label>
            <label className={labelClass}>Contract number *
              <input className={fieldClass} name="contract_number" maxLength={50} required />
            </label>
            <label className={labelClass}>Contract type *
              <select className={fieldClass} name="contract_type" required defaultValue="">
                <option value="">Select a type</option>
                {CONTRACT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
              </select>
            </label>
            <label className={labelClass}>Start date *
              <input className={fieldClass} name="start_date" type="date" required />
            </label>
            <label className={labelClass}>Expiry date
              <input className={fieldClass} name="expiry_date" type="date" />
            </label>
            <label className={labelClass}>Notice period (days)
              <input className={fieldClass} name="notice_period_days" type="number" min="0" defaultValue="30" />
            </label>
            <label className={labelClass}>Probation start date
              <input className={fieldClass} name="probation_start_date" type="date" />
            </label>
            <label className={labelClass}>Probation end date
              <input className={fieldClass} name="probation_end_date" type="date" />
            </label>
          </div>
          {formError && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{formError}</p>}
          {createMutation.isError && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{contractError(createMutation.error)}</p>}
          <div className="flex justify-end">
            <button type="submit" disabled={createMutation.isPending} className="rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {createMutation.isPending ? 'Creating…' : 'Save contract'}
            </button>
          </div>
        </form>}
      </section>}

      <div className="mb-4 flex flex-wrap gap-2">
        <input
          value={search}
          maxLength={100}
          onChange={(event) => {
            setSearch(event.target.value)
            setOffset(0)
          }}
          placeholder="Search contract number or type"
          aria-label="Search contracts"
          className="h-10 min-w-56 flex-1 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#111b2e]"
        />
        <select
          value={contractStatus}
          onChange={(event) => {
            const value = event.target.value
            setContractStatus(value === '' ? '' : value as ContractStatus)
            setOffset(0)
          }}
          aria-label="Filter by contract status"
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#111b2e]"
        >
          <option value="">All statuses</option>
          {['draft', 'active', 'expired', 'terminated', 'renewed', 'cancelled'].map((status) =>
            <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>,
          )}
        </select>
      </div>

      {contractsQuery.isPending ? <LoadingState label="Loading contracts…" /> : contractsQuery.isError ? <ErrorState error={contractsQuery.error} onRetry={() => void contractsQuery.refetch()} /> : contractsQuery.data.items.length === 0 ? <EmptyState message="No contracts are available in your authorised scope." /> : <>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <th className="px-5 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Contract number</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Start date</th>
                <th className="px-4 py-3 font-medium">Expiry date</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>{contractsQuery.data.items.map((contract) => <tr key={contract.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
              <td className="px-5 py-3">
                <Link to={`/employees/${contract.profile_id}`} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-200">{employeeName(contract.employee)}</Link>
                <div className="text-xs text-slate-500">{contract.employee?.employee_number ?? '—'}</div>
              </td>
              <td className="px-4 py-3 text-sm">{contract.contract_number}</td>
              <td className="px-4 py-3 text-sm">{contract.contract_type.replaceAll('_', ' ')}</td>
              <td className="px-4 py-3 text-sm">{contract.start_date}</td>
              <td className="px-4 py-3 text-sm">{contract.expiry_date ?? '—'}</td>
              <td className="px-5 py-3 text-sm">{contract.contract_status.replaceAll('_', ' ')}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <PageControls page={contractsQuery.data} onPageChange={setOffset} />
      </>}
    </div>
  )
}
