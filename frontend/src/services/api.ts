import { clearLocalAuthSession, getCurrentAccessToken } from './supabase.ts'

const publicEnv = import.meta.env ?? {}
const configuredApiBase = (publicEnv.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '')
const API_BASE_URL = configuredApiBase.endsWith('/v1')
  ? configuredApiBase
  : `${configuredApiBase}/v1`

export interface HealthResponse {
  status: 'healthy'
  application: string
}

export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(
    status: number,
    message: string,
    code = 'api_error',
    details?: unknown,
  ) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
    this.name = 'ApiRequestError'
  }
}

interface ApiClientDependencies {
  baseUrl: string
  fetcher: typeof fetch
  getAccessToken: () => Promise<string | null>
  clearSession: () => Promise<void>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isHealthResponse(value: unknown): value is HealthResponse {
  return (
    isRecord(value) &&
    value.status === 'healthy' &&
    typeof value.application === 'string'
  )
}

async function apiErrorFromResponse(response: Response): Promise<ApiRequestError> {
  let body: unknown
  try {
    body = await response.json()
  } catch {
    body = undefined
  }

  const envelope = isRecord(body) && isRecord(body.error) ? body.error : undefined
  const message = envelope && typeof envelope.message === 'string'
    ? envelope.message
    : `API request failed (${response.status})`
  const code = envelope && typeof envelope.code === 'string' ? envelope.code : 'api_error'
  const details = envelope?.details
  return new ApiRequestError(response.status, message, code, details)
}

export function createApiClient(dependencies: ApiClientDependencies) {
  return async function request(
    path: string,
    init: RequestInit = {},
    authenticated = true,
  ): Promise<unknown> {
    const headers = new Headers(init.headers)
    if (!headers.has('Accept')) headers.set('Accept', 'application/json')

    if (authenticated) {
      const token = await dependencies.getAccessToken()
      if (!token) {
        throw new ApiRequestError(401, 'Authentication is required', 'unauthorized')
      }
      headers.set('Authorization', `Bearer ${token}`)
    } else {
      headers.delete('Authorization')
    }

    const url = `${dependencies.baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
    const response = await dependencies.fetcher(url, { ...init, headers })

    if (!response.ok) {
      if (authenticated && response.status === 401) {
        try {
          await dependencies.clearSession()
        } catch {
          // The API response remains authoritative; auth state will also update
          // through Supabase's own refresh and sign-out events when possible.
        }
      }
      throw await apiErrorFromResponse(response)
    }

    if (response.status === 204) return undefined
    return await response.json()
  }
}

const apiRequest = createApiClient({
  baseUrl: API_BASE_URL,
  fetcher: (...args) => fetch(...args),
  getAccessToken: getCurrentAccessToken,
  clearSession: clearLocalAuthSession,
})

export async function getHealth(): Promise<HealthResponse> {
  const body = await apiRequest('health', {}, false)
  if (!isHealthResponse(body)) {
    throw new ApiRequestError(502, 'Backend health response did not match the expected contract', 'invalid_response')
  }
  return body
}

export function apiFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  return apiRequest(path, init, true)
}
