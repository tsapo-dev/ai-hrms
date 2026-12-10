import { useQuery } from '@tanstack/react-query'
import { BriefcaseBusiness, Building2, CalendarDays, FileText, Users } from 'lucide-react'
import { ErrorState, LoadingState } from '../components/ReadOnlyApiState'
import { getReportSummary } from '../services/operationsRead'

const card = 'rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111b2e]'
const countCards = [
  { label: 'Clusters', group: 'organisation', key: 'clusters', icon: Building2 },
  { label: 'SBUs', group: 'organisation', key: 'sbus', icon: Building2 },
  { label: 'Departments', group: 'organisation', key: 'departments', icon: Building2 },
  { label: 'Positions', group: 'organisation', key: 'positions', icon: Building2 },
  { label: 'Profiles', group: 'employees', key: 'profiles', icon: Users },
  { label: 'Candidates', group: 'recruitment', key: 'candidates', icon: Users },
  { label: 'Vacancies', group: 'recruitment', key: 'vacancies', icon: BriefcaseBusiness },
  { label: 'Applications', group: 'recruitment', key: 'applications', icon: FileText },
  { label: 'Interviews', group: 'recruitment', key: 'interviews', icon: CalendarDays },
] as const

export default function Dashboard() {
  const query = useQuery({ queryKey: ['reports', 'summary'], queryFn: getReportSummary, retry: false })
  const counts: Record<string, Record<string, number>> = query.data ? {
    organisation: query.data.organisation,
    employees: query.data.employees,
    recruitment: query.data.recruitment,
  } : {}
  return <div>
    <div className="mb-5"><h1 className="text-2xl font-semibold tracking-tight">Record summary</h1><p className="mt-1 text-sm text-slate-500">Visible row counts from the reports API. These counts are not headcount or business performance measures.</p></div>
    {query.isPending ? <LoadingState label="Loading report summary…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : <>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">{countCards.map(({ label, group, key, icon: Icon }) => <div key={key} className={card}><div className="flex items-center justify-between"><span className="text-xs text-slate-500">{label}</span><Icon size={17} className="text-brand-600" /></div><div className="mt-3 text-2xl font-semibold">{counts[group][key]}</div><div className="mt-1 text-[11px] text-slate-500">Visible records</div></div>)}</div>
      <div className="grid gap-4 sm:grid-cols-2"><div className={card}><div className="text-xs text-slate-500">Attendance records</div><div className="mt-2 text-2xl font-semibold">{query.data.attendance}</div><div className="mt-1 text-[11px] text-slate-500">Visible rows; no present-today or time calculation</div></div><div className={card}><div className="text-xs text-slate-500">Leave request records</div><div className="mt-2 text-2xl font-semibold">{query.data.leave_requests}</div><div className="mt-1 text-[11px] text-slate-500">Visible rows; no balance or entitlement calculation</div></div></div>
      <section className={`${card} mt-4`}><h2 className="font-semibold">Report scope and limitations</h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{query.data.scope}</p><ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-500">{query.data.limitations.map((item) => <li key={item}>{item}</li>)}</ul><p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">Trends, organisation distributions, payroll, contracts, performance, training, and operational outcome metrics are unavailable in this summary.</p></section>
    </>}
  </div>
}
