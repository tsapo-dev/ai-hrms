import { Link } from 'react-router-dom'

const tabs = [
  ['vacancies', 'Vacancies'],
  ['candidates', 'Candidates'],
  ['applications', 'Applications'],
  ['interviews', 'Interviews'],
] as const

export default function RecruitmentNavigation({
  section,
  onNavigate,
}: {
  section: string
  onNavigate?: () => void
}) {
  return (
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="Recruitment records">
      {tabs.map(([key, label]) => (
        <Link
          key={key}
          to={`/recruitment/${key}`}
          onClick={onNavigate}
          aria-current={section === key ? 'page' : undefined}
          className={`rounded-md border px-3 py-2 text-sm ${section === key ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950/40 dark:text-brand-200' : 'border-slate-200 dark:border-slate-700'}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
