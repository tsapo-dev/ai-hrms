import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import { listAssignments, type AssignmentStatus } from '../services/assignments'

const PAGE_SIZE = 20

export default function AssignmentsReadScreen() {
  const [assignmentStatus, setAssignmentStatus] = useState<AssignmentStatus | ''>('')
  const [offset, setOffset] = useState(0)
  const query = useQuery({
    queryKey: ['employee-assignments', offset, assignmentStatus],
    queryFn: () => listAssignments({
      limit: PAGE_SIZE,
      offset,
      assignment_status: assignmentStatus || undefined,
    }),
    retry: false,
  })

  function updateStatus(status: AssignmentStatus | '') {
    setAssignmentStatus(status)
    setOffset(0)
  }

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold">Employee Assignments</h1>
        <p className="mt-1 text-sm text-slate-500">Assignment history visible to your account. Database row-level security scopes these results.</p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]">
        <select
          value={assignmentStatus}
          onChange={(event) => updateStatus(event.target.value as AssignmentStatus | '')}
          aria-label="Filter by assignment status"
          className="h-9 rounded-md border border-slate-200 bg-transparent px-2 text-sm dark:border-slate-700"
        >
          <option value="">All assignments</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {query.isPending ? <LoadingState label="Loading employee assignments…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No visible employee assignment records match these filters." /> : <>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <th className="px-5 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Position</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">SBU</th>
                <th className="px-4 py-3 font-medium">Start</th>
                <th className="px-4 py-3 font-medium">End</th>
                <th className="px-4 py-3 font-medium">Assignment status</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map((employee) => {
                const name = [employee.first_name, employee.other_names, employee.surname].filter(Boolean).join(' ')
                return <tr key={employee.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="px-5 py-3">
                    <Link to={`/employees/${employee.profile_id}`} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-200">{name}</Link>
                    <div className="text-xs text-slate-500">{employee.employee_number}</div>
                  </td>
                  <td className="px-4 py-3 text-sm">{employee.position_title}</td>
                  <td className="px-4 py-3 text-sm">{employee.department_name}</td>
                  <td className="px-4 py-3 text-sm">{employee.sbu_name}</td>
                  <td className="px-4 py-3 text-sm">{employee.start_date}</td>
                  <td className="px-4 py-3 text-sm">{employee.end_date ?? '—'}</td>
                  <td className="px-4 py-3 text-sm">{employee.assignment_status}</td>
                </tr>
              })}
            </tbody>
          </table>
        </div>
        <PageControls page={query.data} onPageChange={setOffset} />
      </>}
    </div>
  )
}
