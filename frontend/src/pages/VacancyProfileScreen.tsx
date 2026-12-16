import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import VacancyForm from '../components/VacancyForm'
import { EmptyState, ErrorState, LoadingState } from '../components/ReadOnlyApiState'
import RecruitmentNavigation from '../components/RecruitmentNavigation'
import { getOrganisationStructure } from '../services/organisation'
import { createRecruitmentReadService, type Vacancy } from '../services/recruitmentRead'

const api = createRecruitmentReadService()

function canManageVacancies(roles: string[]) {
  return ['super_administrator', 'hr_manager', 'recruitment_officer'].some((role) => roles.includes(role))
}

function Detail({ label, value }: { label: string; value: string | number | null }) {
  return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value ?? '—'}</dd></div>
}

function organisationName(vacancy: Vacancy, level: 'sbu' | 'department' | 'position', structure: Awaited<ReturnType<typeof getOrganisationStructure>> | undefined): string {
  const sbus = structure?.clusters.flatMap((cluster) => cluster.sbus) ?? []
  const sbu = sbus.find((item) => item.id === vacancy.sbu_id)
  if (level === 'sbu') return sbu?.name ?? vacancy.sbu_id
  const department = sbu?.departments.find((item) => item.id === vacancy.department_id)
  if (level === 'department') return department?.name ?? vacancy.department_id
  return department?.positions.find((item) => item.id === vacancy.position_id)?.title ?? vacancy.position_id ?? '—'
}

export default function VacancyProfileScreen() {
  const { id } = useParams()
  const { state } = useCurrentUser()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const roles = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const vacancy = useQuery({
    queryKey: ['recruitment', 'vacancy', id],
    queryFn: () => api.getVacancy(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  })
  const organisation = useQuery({
    queryKey: ['organisation', 'structure'],
    queryFn: getOrganisationStructure,
    retry: false,
  })

  if (!id) return <EmptyState message="A vacancy ID is required." />
  if (vacancy.isPending) return <LoadingState label="Loading vacancy details…" />
  if (vacancy.isError) return <ErrorState error={vacancy.error} onRetry={() => void vacancy.refetch()} />
  if (!vacancy.data) return <EmptyState message="Vacancy details are unavailable." />

  const item = vacancy.data
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{item.title}</h1>
          <p className="mt-1 text-sm text-slate-500">Vacancy {item.vacancy_code} · {item.vacancy_status.replaceAll('_', ' ')}</p>
        </div>
        <Link to="/recruitment/vacancies" className="rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">Back to vacancies</Link>
      </div>
      <RecruitmentNavigation section="vacancies" />
      {saved && <p role="status" className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">Vacancy changes saved successfully.</p>}
      {canManageVacancies(roles) && !editing && <button type="button" onClick={() => { setEditing(true); setSaved(false) }} className="mb-4 h-9 rounded-md bg-brand-700 px-3 text-sm text-white">Edit vacancy</button>}
      {editing && canManageVacancies(roles) ? (
        <VacancyForm
          key={item.id}
          vacancy={item}
          onCancel={() => { setEditing(false); setSaved(false) }}
          onSaved={(updated) => {
            setEditing(false)
            setSaved(true)
            queryClient.setQueryData(['recruitment', 'vacancy', id], updated)
          }}
        />
      ) : (
        <>
          {organisation.isError && <ErrorState error={organisation.error} onRetry={() => void organisation.refetch()} />}
          <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-label="Vacancy details">
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Detail label="Vacancy code" value={item.vacancy_code} />
              <Detail label="Title" value={item.title} />
              <Detail label="Status" value={item.vacancy_status} />
              <Detail label="SBU" value={organisationName(item, 'sbu', organisation.data)} />
              <Detail label="Department" value={organisationName(item, 'department', organisation.data)} />
              <Detail label="Position" value={organisationName(item, 'position', organisation.data)} />
              <Detail label="Number of positions" value={item.number_of_positions} />
              <Detail label="Employment type" value={item.employment_type} />
              <Detail label="Work location" value={item.work_location} />
              <Detail label="Minimum salary" value={item.salary_min} />
              <Detail label="Maximum salary" value={item.salary_max} />
              <Detail label="Currency code" value={item.currency_code} />
              <Detail label="Opening date" value={item.opening_date} />
              <Detail label="Closing date" value={item.closing_date} />
              <Detail label="Description" value={item.description} />
              <Detail label="Responsibilities" value={item.responsibilities} />
              <Detail label="Requirements" value={item.requirements} />
              <Detail label="Qualifications" value={item.qualifications} />
              <Detail label="Created" value={item.created_at} />
              <Detail label="Last updated" value={item.updated_at} />
            </dl>
          </section>
        </>
      )}
    </div>
  )
}
