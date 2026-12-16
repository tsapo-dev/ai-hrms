import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import VacancyForm from '../components/VacancyForm'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import RecruitmentNavigation from '../components/RecruitmentNavigation'
import { getOrganisationStructure } from '../services/organisation'
import { createRecruitmentReadService, type Vacancy, type VacancyStatus } from '../services/recruitmentRead'

const api = createRecruitmentReadService()
const pageSize = 20
const statuses: VacancyStatus[] = ['draft', 'pending_approval', 'approved', 'published', 'on_hold', 'closed', 'cancelled']
const selectClass = 'h-10 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'

function canManageVacancies(roles: string[]) {
  return ['super_administrator', 'hr_manager', 'recruitment_officer'].some((role) => roles.includes(role))
}

export default function VacancyDirectoryScreen() {
  const { state } = useCurrentUser()
  const roles = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const [offset, setOffset] = useState(0)
  const [search, setSearch] = useState('')
  const [sbuId, setSbuId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [positionId, setPositionId] = useState('')
  const [status, setStatus] = useState<VacancyStatus | ''>('')
  const [showCreate, setShowCreate] = useState(false)
  const [createdVacancy, setCreatedVacancy] = useState<Vacancy | null>(null)
  const organisation = useQuery({
    queryKey: ['organisation', 'structure'],
    queryFn: getOrganisationStructure,
    retry: false,
  })
  const vacancies = useQuery({
    queryKey: ['recruitment', 'vacancies', offset, search, sbuId, departmentId, positionId, status],
    queryFn: () => api.listVacancies({
      limit: pageSize,
      offset,
      search: search.trim() || undefined,
      sbu_id: sbuId || undefined,
      department_id: departmentId || undefined,
      position_id: positionId || undefined,
      vacancy_status: status || undefined,
    }),
    retry: false,
  })
  const sbus = organisation.data?.clusters.flatMap((cluster) => cluster.sbus) ?? []
  const selectedSbu = sbus.find((sbu) => sbu.id === sbuId)
  const departments = selectedSbu?.departments ?? []
  const selectedDepartment = departments.find((department) => department.id === departmentId)
  const positions = selectedDepartment?.positions ?? []
  const hasFilters = Boolean(search || sbuId || departmentId || positionId || status || offset)

  function clearFilters() {
    setOffset(0)
    setSearch('')
    setSbuId('')
    setDepartmentId('')
    setPositionId('')
    setStatus('')
  }

  function organisationLabel(vacancy: Vacancy, level: 'sbu' | 'department' | 'position') {
    const sbu = sbus.find((item) => item.id === vacancy.sbu_id)
    if (level === 'sbu') return sbu?.name ?? vacancy.sbu_id
    const department = sbu?.departments.find((item) => item.id === vacancy.department_id)
    if (level === 'department') return department?.name ?? vacancy.department_id
    return department?.positions.find((item) => item.id === vacancy.position_id)?.title ?? vacancy.position_id ?? '—'
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Vacancies</h1>
          <p className="mt-1 text-sm text-slate-500">Vacancy records visible to your account. Access is enforced by the backend and database.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void vacancies.refetch()} disabled={vacancies.isFetching} className="h-10 rounded-md border border-slate-200 px-3 text-sm disabled:opacity-50 dark:border-slate-700">{vacancies.isFetching ? 'Refreshing…' : 'Refresh'}</button>
          {canManageVacancies(roles) && <button type="button" onClick={() => { setCreatedVacancy(null); setShowCreate(!showCreate) }} className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white">{showCreate ? 'Close form' : 'Create vacancy'}</button>}
        </div>
      </div>
      <RecruitmentNavigation section="vacancies" />
      {createdVacancy && (
        <p role="status" className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          Vacancy {createdVacancy.vacancy_code} created successfully.{' '}
          <Link className="font-medium underline" to={`/recruitment/vacancies/${encodeURIComponent(createdVacancy.id)}`}>Open vacancy details</Link>
        </p>
      )}
      {showCreate && canManageVacancies(roles) && (
        <section className="mb-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-labelledby="create-vacancy-heading">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="create-vacancy-heading" className="font-semibold">Create vacancy</h2>
              <p className="mt-1 text-xs text-slate-500">Enter the vacancy code required by the backend.</p>
            </div>
            <button type="button" onClick={() => setShowCreate(false)} className="text-sm text-slate-500">Cancel</button>
          </div>
          <VacancyForm
            onCancel={() => setShowCreate(false)}
            onSaved={(created) => { setCreatedVacancy(created); setShowCreate(false); setOffset(0) }}
          />
        </section>
      )}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="block min-w-56 flex-1 text-xs text-slate-500">Search vacancy title or code
          <input value={search} maxLength={100} onChange={(event) => { setSearch(event.target.value); setOffset(0) }} className="mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700" />
        </label>
        {organisation.isPending && <span role="status" className="text-sm text-slate-500">Loading organisation filters…</span>}
        <label className="block text-xs text-slate-500">SBU
          <select aria-label="SBU filter" value={sbuId} disabled={!organisation.data} onChange={(event) => { setSbuId(event.target.value); setDepartmentId(''); setPositionId(''); setOffset(0) }} className={`mt-1 ${selectClass}`}>
            <option value="">All SBUs</option>
            {sbus.map((sbu) => <option key={sbu.id} value={sbu.id}>{sbu.name}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">Department
          <select aria-label="Department filter" value={departmentId} disabled={!selectedSbu} onChange={(event) => { setDepartmentId(event.target.value); setPositionId(''); setOffset(0) }} className={`mt-1 ${selectClass}`}>
            <option value="">All departments</option>
            {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">Position
          <select aria-label="Position filter" value={positionId} disabled={!selectedDepartment} onChange={(event) => { setPositionId(event.target.value); setOffset(0) }} className={`mt-1 ${selectClass}`}>
            <option value="">All positions</option>
            {positions.map((position) => <option key={position.id} value={position.id}>{position.title}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-500">Status
          <select aria-label="Vacancy status filter" value={status} onChange={(event) => { setStatus(statuses.find((item) => item === event.target.value) ?? ''); setOffset(0) }} className={`mt-1 ${selectClass}`}>
            <option value="">All statuses</option>
            {statuses.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}
          </select>
        </label>
        <button type="button" onClick={clearFilters} disabled={!hasFilters} className="h-10 rounded-md border border-slate-200 px-3 text-sm disabled:opacity-50 dark:border-slate-700">Clear filters</button>
      </div>
      {organisation.isError && <div className="mb-4"><ErrorState error={organisation.error} onRetry={() => void organisation.refetch()} /></div>}
      {vacancies.isPending ? <LoadingState label="Loading vacancies…" /> : vacancies.isError ? <ErrorState error={vacancies.error} onRetry={() => void vacancies.refetch()} /> : vacancies.data.items.length === 0 ? <EmptyState message="No vacancies are available to your account for these filters." /> : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">SBU</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Position</th>
                <th className="px-4 py-3">Positions</th>
                <th className="px-4 py-3">Closing date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {vacancies.data.items.map((vacancy) => (
                <tr key={vacancy.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-4 py-3 text-sm">{vacancy.vacancy_code}</td>
                  <td className="px-4 py-3 text-sm">{vacancy.title}</td>
                  <td className="px-4 py-3 text-sm">{organisationLabel(vacancy, 'sbu')}</td>
                  <td className="px-4 py-3 text-sm">{organisationLabel(vacancy, 'department')}</td>
                  <td className="px-4 py-3 text-sm">{organisationLabel(vacancy, 'position')}</td>
                  <td className="px-4 py-3 text-sm">{vacancy.number_of_positions}</td>
                  <td className="px-4 py-3 text-sm">{vacancy.closing_date ?? '—'}</td>
                  <td className="px-4 py-3 text-sm">{vacancy.vacancy_status.replaceAll('_', ' ')}</td>
                  <td className="px-4 py-3 text-sm"><Link className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/vacancies/${encodeURIComponent(vacancy.id)}`}>View details</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          <PageControls page={vacancies.data} onPageChange={setOffset} />
        </div>
      )}
    </div>
  )
}
