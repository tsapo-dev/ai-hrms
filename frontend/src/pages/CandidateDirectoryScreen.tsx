import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import CandidateRegistrationForm from '../components/CandidateRegistrationForm'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import RecruitmentNavigation from '../components/RecruitmentNavigation'
import { createRecruitmentReadService, type CandidateStatus } from '../services/recruitmentRead'

const api = createRecruitmentReadService()
const pageSize = 20
const statuses: CandidateStatus[] = ['new', 'screening', 'shortlisted', 'interviewing', 'offered', 'hired', 'rejected', 'withdrawn']

function canManageCandidates(roles: string[]) {
  return ['super_administrator', 'hr_manager', 'hr_officer', 'recruitment_officer'].some((role) => roles.includes(role))
}

export default function CandidateDirectoryScreen() {
  const { state } = useCurrentUser()
  const roles = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const [offset, setOffset] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<CandidateStatus | ''>('')
  const [showRegistration, setShowRegistration] = useState(false)
  const [createdCandidate, setCreatedCandidate] = useState<{ id: string; candidate_number: string } | null>(null)
  const candidates = useQuery({
    queryKey: ['recruitment', 'candidates', offset, search, status],
    queryFn: () => api.listCandidates({
      limit: pageSize,
      offset,
      search: search.trim() || undefined,
      candidate_status: status || undefined,
    }),
    retry: false,
  })

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Candidates</h1>
          <p className="mt-1 text-sm text-slate-500">Candidate records visible to your account. Access is enforced by the backend and database.</p>
        </div>
        {canManageCandidates(roles) && (
          <button
            type="button"
            onClick={() => { setCreatedCandidate(null); setShowRegistration(!showRegistration) }}
            className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white"
          >
            {showRegistration ? 'Close registration' : 'Register candidate'}
          </button>
        )}
      </div>
      <RecruitmentNavigation section="candidates" />
      {createdCandidate && (
        <div role="status" className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          Candidate {createdCandidate.candidate_number} registered successfully.{' '}
          <Link className="font-medium underline" to={`/recruitment/candidates/${encodeURIComponent(createdCandidate.id)}`}>Open candidate details</Link>
        </div>
      )}
      {showRegistration && canManageCandidates(roles) && (
        <CandidateRegistrationForm
          onCancel={() => setShowRegistration(false)}
          onCreated={(candidate) => {
            setCreatedCandidate(candidate)
            setShowRegistration(false)
            setOffset(0)
          }}
        />
      )}
      <label className="mb-3 block max-w-md text-xs text-slate-500">
        Search name, candidate number, email or phone
        <input
          value={search}
          maxLength={100}
          onChange={(event) => { setSearch(event.target.value); setOffset(0) }}
          className="mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700"
        />
      </label>
      <div className="mb-4">
        <label className="text-xs text-slate-500">Candidate status
          <select
            aria-label="Candidate status"
            value={status}
            onChange={(event) => { setStatus(statuses.find((candidateStatus) => candidateStatus === event.target.value) ?? ''); setOffset(0) }}
            className="ml-2 h-10 rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700"
          >
            <option value="">All candidate statuses</option>
            {statuses.map((candidateStatus) => <option key={candidateStatus} value={candidateStatus}>{candidateStatus}</option>)}
          </select>
        </label>
      </div>
      {candidates.isPending ? <LoadingState label="Loading candidates…" /> : candidates.isError ? <ErrorState error={candidates.error} onRetry={() => void candidates.refetch()} /> : candidates.data.items.length === 0 ? <EmptyState message="No candidates are available to your account for these filters." /> : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <th className="px-4 py-3">Candidate number</th>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {candidates.data.items.map((candidate) => (
                <tr key={candidate.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-4 py-3 text-sm">{candidate.candidate_number}</td>
                  <td className="px-4 py-3 text-sm">{[candidate.first_name, candidate.middle_name, candidate.last_name].filter(Boolean).join(' ')}</td>
                  <td className="px-4 py-3 text-sm">{candidate.email ?? '—'}</td>
                  <td className="px-4 py-3 text-sm">{candidate.source ?? '—'}</td>
                  <td className="px-4 py-3 text-sm">{candidate.candidate_status}</td>
                  <td className="px-4 py-3 text-sm"><Link className="font-medium text-brand-700 hover:underline dark:text-brand-300" to={`/recruitment/candidates/${encodeURIComponent(candidate.id)}`}>View details</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          <PageControls page={candidates.data} onPageChange={setOffset} />
        </div>
      )}
    </div>
  )
}
