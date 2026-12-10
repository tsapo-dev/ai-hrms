import { ApiRequestError } from './api.ts'

export function getSafeApiErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return 'Your sign-in has expired. Sign in again to continue.'
    if (error.status === 403) return 'You do not have permission to view these records.'
    if (error.status === 404) return 'The requested record was not found or is not accessible.'
    if (error.code === 'invalid_response') return 'The server returned data in an unexpected format.'
    if (error.status >= 500) return 'The backend is temporarily unavailable. Try again shortly.'
    return 'The request could not be completed. Review the selected filters and try again.'
  }
  return 'The backend could not be reached. Check your connection and try again.'
}
