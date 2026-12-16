import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState } from './ReadOnlyApiState'
import {
  createRecruitmentReadService,
  type CandidateScope,
} from '../services/recruitmentRead'
import { getOrganisationStructure } from '../services/organisation'
import { getCandidateMutationErrorMessage } from '../services/recruitmentErrors'

const api = createRecruitmentReadService()
const inputClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950'

export default function CandidateScopeManager({
  candidateId,
  canManageScopes,
}: {
  candidateId: string
  canManageScopes: boolean
}) {
  const [adding, setAdding] = useState(false)
  const [sbuId, setSbuId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const queryClient = useQueryClient()
  const scopes = useQuery({
    queryKey: ['recruitment', 'candidate-scopes', candidateId],
    queryFn: () => api.listCandidateScopes(candidateId),
    retry: false,
  })
  const organisation = useQuery({
    queryKey: ['recruitment', 'candidate-scope-organisation'],
    queryFn: getOrganisationStructure,
    enabled: adding,
    retry: false,
  })
  const refreshScopes = () => queryClient.invalidateQueries({ queryKey: ['recruitment', 'candidate-scopes', candidateId] })
  const assign = useMutation({
    mutationFn: () => api.assignCandidateScope(candidateId, { sbu_id: sbuId, department_id: departmentId }),
    onSuccess: async () => {
      await refreshScopes()
      setAdding(false)
      setSbuId('')
      setDepartmentId('')
    },
  })
  const revoke = useMutation({
    mutationFn: (scopeId: string) => api.revokeCandidateScope(scopeId),
    onSuccess: refreshScopes,
  })
  const sbus = organisation.data?.clusters.flatMap((cluster) => cluster.sbus) ?? []
  const selectedSbu = sbus.find((sbu) => sbu.id === sbuId)
  const activeScopes = scopes.data?.filter((scope) => scope.revoked_at === null) ?? []
  const departments = (selectedSbu?.departments ?? []).filter((department) =>
    !activeScopes.some((scope) => scope.sbu_id === sbuId && scope.department_id === department.id),
  )

  function scopeLabel(scope: CandidateScope) {
    const sbu = sbus.find((item) => item.id === scope.sbu_id)
    const department = sbu?.departments.find((item) => item.id === scope.department_id)
    return `SBU: ${sbu?.name ?? scope.sbu_id} · Department: ${department?.name ?? scope.department_id}`
  }

  return (
    <section className="mt-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]" aria-labelledby="candidate-scopes-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="candidate-scopes-heading" className="font-semibold">Access scopes</h2>
          <p className="mt-1 text-xs text-slate-500">The backend and database remain authoritative for scope permissions.</p>
        </div>
        {canManageScopes && !adding && <button type="button" onClick={() => setAdding(true)} className="rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">Assign scope</button>}
      </div>
      {adding && canManageScopes && (
        <div className="mt-4 rounded-md border border-slate-200 p-3 dark:border-slate-700">
          {organisation.isPending ? <LoadingState label="Loading available organisation scopes…" /> : organisation.isError ? <ErrorState error={organisation.error} onRetry={() => void organisation.refetch()} /> : sbus.length === 0 ? <EmptyState message="No active organisation scopes are available to this account." /> : (
            <form
              onSubmit={(event) => { event.preventDefault(); assign.mutate() }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <label className="block text-xs text-slate-600 dark:text-slate-300">SBU
                <select required value={sbuId} onChange={(event) => { setSbuId(event.target.value); setDepartmentId('') }} className={inputClass}>
                  <option value="">Select SBU</option>
                  {sbus.map((sbu) => <option key={sbu.id} value={sbu.id}>{sbu.name} ({sbu.code})</option>)}
                </select>
              </label>
              <label className="block text-xs text-slate-600 dark:text-slate-300">Department
                <select required value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} disabled={!sbuId} className={inputClass}>
                  <option value="">Select department</option>
                  {departments.map((department) => <option key={department.id} value={department.id}>{department.name} ({department.code})</option>)}
                </select>
              </label>
              {sbuId && departments.length === 0 && <p role="status" className="text-sm text-slate-500 sm:col-span-2">No unassigned active departments are available for this SBU.</p>}
              {assign.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2">{getCandidateMutationErrorMessage(assign.error)}</p>}
              <div className="flex items-center gap-3 sm:col-span-2">
                <button type="submit" disabled={assign.isPending || departments.length === 0} className="h-9 rounded-md bg-brand-700 px-3 text-sm text-white disabled:opacity-60">{assign.isPending ? 'Assigning…' : 'Assign scope'}</button>
                <button type="button" onClick={() => { setAdding(false); setSbuId(''); setDepartmentId(''); assign.reset() }} className="text-sm text-slate-500">Cancel</button>
                {assign.isPending && <span role="status" className="text-sm text-slate-500">Assigning access scope…</span>}
              </div>
            </form>
          )}
        </div>
      )}
      {assign.isSuccess && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">Access scope assigned successfully.</p>}
      {revoke.isSuccess && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">Access scope revoked successfully.</p>}
      {revoke.isError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{getCandidateMutationErrorMessage(revoke.error)}</p>}
      <div className="mt-4">
        {scopes.isPending ? <LoadingState label="Loading candidate access scopes…" /> : scopes.isError ? <ErrorState error={scopes.error} onRetry={() => void scopes.refetch()} /> : scopes.data.length === 0 ? <EmptyState message="No access scopes are assigned to this candidate." /> : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {scopes.data.map((scope) => (
              <li key={scope.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p>{scopeLabel(scope)}</p>
                  <p className="mt-1 text-xs text-slate-500">{scope.revoked_at ? `Revoked ${scope.revoked_at}` : `Assigned ${scope.assigned_at}`}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`rounded-full px-2 py-1 text-xs ${scope.revoked_at ? 'bg-slate-100 text-slate-600 dark:bg-slate-800' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'}`}>{scope.revoked_at ? 'Revoked' : 'Active'}</span>
                  {canManageScopes && !scope.revoked_at && <button type="button" onClick={() => revoke.mutate(scope.id)} disabled={revoke.isPending} className="text-xs text-red-700 disabled:opacity-50 dark:text-red-300">{revoke.isPending ? 'Revoking…' : 'Revoke'}</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
