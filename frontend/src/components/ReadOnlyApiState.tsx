import { getSafeApiErrorMessage } from '../services/apiErrors'

export function LoadingState({ label }: { label: string }) {
  return <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111b2e]" role="status">{label}</div>
}

export function EmptyState({ message }: { message: string }) {
  return <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111b2e]">{message}</div>
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="rounded-lg border border-red-200 bg-white p-6 dark:border-red-900 dark:bg-[#111b2e]" role="alert">
      <p className="text-sm text-red-700 dark:text-red-300">{getSafeApiErrorMessage(error)}</p>
      <button onClick={onRetry} className="mt-3 rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700">Retry</button>
    </div>
  )
}

export function PageControls({
  page,
  onPageChange,
}: {
  page: { total: number; limit: number; offset: number }
  onPageChange: (offset: number) => void
}) {
  const start = page.total === 0 ? 0 : page.offset + 1
  const end = Math.min(page.offset + page.limit, page.total)
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
      <span>{start}–{end} of {page.total}</span>
      <div className="flex gap-2">
        <button disabled={page.offset === 0} onClick={() => onPageChange(Math.max(0, page.offset - page.limit))} className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700">Previous</button>
        <button disabled={end >= page.total} onClick={() => onPageChange(page.offset + page.limit)} className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700">Next</button>
      </div>
    </div>
  )
}
