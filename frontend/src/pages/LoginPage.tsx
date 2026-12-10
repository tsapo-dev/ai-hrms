import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getPostLoginPath } from '../auth/routeAccess'
import { useAuth } from '../auth/useAuth'

export default function LoginPage() {
  const { configured, loading, user, signIn } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (loading) {
    return <div className="grid min-h-screen place-items-center" role="status">Restoring your session…</div>
  }
  if (user) return <Navigate to={getPostLoginPath(location.state)} replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const message = await signIn(email.trim(), password)
      if (message) setError(message)
    } catch {
      setError('Sign-in is temporarily unavailable. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f9fc] px-4 dark:bg-[#0d1526]">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#111b2e]">
        <div className="mb-7">
          <div className="text-sm font-semibold uppercase tracking-wide text-brand-700">Tsapo Group</div>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">Sign in to AI-HRMS</h1>
          <p className="mt-2 text-sm text-slate-500">Use your authorised AI-HRMS account.</p>
        </div>

        {!configured && (
          <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300" role="alert">
            Authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
          </p>
        )}
        {error && <p className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300" role="alert">{error}</p>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
            Email
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </label>
          <button
            type="submit"
            disabled={!configured || submitting}
            className="h-11 w-full rounded-md bg-brand-700 px-4 font-medium text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  )
}
