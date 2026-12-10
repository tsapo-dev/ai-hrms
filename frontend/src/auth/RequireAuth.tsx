import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'
import { useCurrentUser } from './useCurrentUser'
import { getProtectedRouteDecision } from './routeAccess'

export function RequireAuth() {
  const { loading, user, signOut } = useAuth()
  const { state: currentUserState, reload } = useCurrentUser()
  const location = useLocation()
  const decision = getProtectedRouteDecision(
    loading,
    Boolean(user),
    `${location.pathname}${location.search}${location.hash}`,
  )

  if (decision.kind === 'loading') {
    return <div className="grid min-h-screen place-items-center" role="status">Restoring your session…</div>
  }
  if (decision.kind === 'redirect') {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (
    currentUserState.status === 'ready' &&
    currentUserState.authUserId === user?.id
  ) return <Outlet />

  if (
    currentUserState.status === 'forbidden' ||
    currentUserState.status === 'unauthorized' ||
    currentUserState.status === 'unavailable' ||
    currentUserState.status === 'error'
  ) {
    if (currentUserState.authUserId !== user?.id) {
      return <div className="grid min-h-screen place-items-center" role="status">Loading your AI-HRMS account…</div>
    }
    return (
      <main className="grid min-h-screen place-items-center bg-[#f7f9fc] px-4 dark:bg-[#0d1526]">
        <section className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-[#111b2e]">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">AI-HRMS account access</h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300" role="status">{currentUserState.message}</p>
          <div className="mt-5 flex gap-3">
            {(currentUserState.status === 'unavailable' || currentUserState.status === 'error') && (
              <button onClick={reload} className="rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white">Retry</button>
            )}
            <button onClick={() => void signOut()} className="rounded-md border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Sign out</button>
          </div>
        </section>
      </main>
    )
  }

  if (currentUserState.status === 'loading' && currentUserState.authUserId === user?.id) {
    return <div className="grid min-h-screen place-items-center" role="status">Loading your AI-HRMS account…</div>
  }
  return <div className="grid min-h-screen place-items-center" role="status">Loading your AI-HRMS account…</div>
}
