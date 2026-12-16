import { ApiRequestError } from './api.ts'
import { getSafeApiErrorMessage } from './apiErrors.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validationErrorMessage(error: ApiRequestError, fallback: string): string {
  const issues = Array.isArray(error.details)
    ? error.details.flatMap((issue) => {
        if (!isRecord(issue) || typeof issue.message !== 'string') return []
        const location = Array.isArray(issue.location)
          ? issue.location.filter((part): part is string | number => typeof part === 'string' || typeof part === 'number')
              .filter((part) => part !== 'body')
              .join('.')
          : ''
        return [location ? `${location}: ${issue.message}` : issue.message]
      })
    : []
  return issues.length > 0 ? issues.join(' ') : fallback
}

export function getCandidateMutationErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return getSafeApiErrorMessage(error)
  if (error.status === 403) return 'You do not have permission to change this candidate or its access scopes.'
  if (error.status === 422) return validationErrorMessage(error, 'Review the candidate details and try again.')
  if (error.status === 409) return 'This candidate change conflicts with existing data. Refresh and try again.'
  return getSafeApiErrorMessage(error)
}

export function getVacancyMutationErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return getSafeApiErrorMessage(error)
  if (error.status === 403) return 'You do not have permission to change vacancies within this scope.'
  if (error.status === 422) return validationErrorMessage(error, 'Review the vacancy details and try again.')
  if (error.status === 409) return 'This vacancy conflicts with existing data. Refresh and try again.'
  return getSafeApiErrorMessage(error)
}

export function getApplicationMutationErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return getSafeApiErrorMessage(error)
  if (error.status === 403) return 'You do not have permission to manage applications within this scope.'
  if (error.status === 422) return validationErrorMessage(error, 'Review the application details and try again.')
  if (error.status === 409) return 'This application conflicts with existing data. Refresh and try again.'
  return getSafeApiErrorMessage(error)
}

export function getInterviewMutationErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return getSafeApiErrorMessage(error)
  if (error.status === 403) return 'This interview operation is not permitted for this account or participant.'
  if (error.status === 422) return validationErrorMessage(error, 'Review the interview details and try again.')
  if (error.status === 409) return 'This interview change conflicts with existing data. Refresh and try again.'
  return getSafeApiErrorMessage(error)
}
