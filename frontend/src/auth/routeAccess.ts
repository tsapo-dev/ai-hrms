export type ProtectedRouteDecision =
  | { kind: 'loading' }
  | { kind: 'allow' }
  | { kind: 'redirect'; destination: string }

export function getProtectedRouteDecision(
  loading: boolean,
  authenticated: boolean,
  intendedPath: string,
): ProtectedRouteDecision {
  if (loading) return { kind: 'loading' }
  if (authenticated) return { kind: 'allow' }
  return { kind: 'redirect', destination: intendedPath }
}

export function getPostLoginPath(state: unknown): string {
  if (typeof state !== 'object' || state === null || !('from' in state)) return '/dashboard'
  const from = state.from
  if (typeof from !== 'object' || from === null || !('pathname' in from)) return '/dashboard'

  const pathname = from.pathname
  if (typeof pathname !== 'string' || !pathname.startsWith('/') || pathname.startsWith('//')) {
    return '/dashboard'
  }

  const search = 'search' in from && typeof from.search === 'string' ? from.search : ''
  const hash = 'hash' in from && typeof from.hash === 'string' ? from.hash : ''
  return `${pathname}${search}${hash}`
}
