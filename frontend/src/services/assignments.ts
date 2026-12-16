import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export type AssignmentStatus = 'active' | 'completed' | 'cancelled'

export interface EmployeeAssignment {
  id: string
  profile_id: string
  position_id: string
  employee_number: string
  first_name: string
  other_names: string | null
  surname: string
  position_title: string
  sbu_id: string
  sbu_name: string
  department_id: string
  department_name: string
  start_date: string
  end_date: string | null
  assignment_status: AssignmentStatus
}

export type EmployeeAssignmentPage = Page<EmployeeAssignment>

export interface AssignmentListRequest {
  limit?: number
  offset?: number
  profile_id?: string
  assignment_status?: AssignmentStatus
  sbu_id?: string
  department_id?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
}

function invalidResponse(): ApiRequestError {
  return new ApiRequestError(502, 'The assignment response did not match the supported API format', 'invalid_response')
}

function parseAssignment(value: unknown): EmployeeAssignment {
  if (
    !isRecord(value) || !isUuid(value.id) || !isUuid(value.profile_id) || !isUuid(value.position_id) ||
    typeof value.employee_number !== 'string' || typeof value.first_name !== 'string' ||
    !(value.other_names === null || typeof value.other_names === 'string') ||
    typeof value.surname !== 'string' || typeof value.position_title !== 'string' ||
    !isUuid(value.sbu_id) || typeof value.sbu_name !== 'string' ||
    !isUuid(value.department_id) || typeof value.department_name !== 'string' ||
    !isDate(value.start_date) || !(value.end_date === null || isDate(value.end_date)) ||
    !['active', 'completed', 'cancelled'].includes(String(value.assignment_status))
  ) throw invalidResponse()
  return value as unknown as EmployeeAssignment
}

function queryString(parameters: AssignmentListRequest): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query.size ? `?${query.toString()}` : ''
}

function parsePage(value: unknown): EmployeeAssignmentPage {
  if (
    !isRecord(value) || !Array.isArray(value.items) ||
    !Number.isInteger(value.total) || !Number.isInteger(value.limit) || !Number.isInteger(value.offset)
  ) throw invalidResponse()
  return {
    items: value.items.map(parseAssignment),
    total: value.total as number,
    limit: value.limit as number,
    offset: value.offset as number,
  }
}

export function createAssignmentService(
  request: (path: string, init?: RequestInit) => Promise<unknown> = apiFetch,
) {
  return {
    async listAssignments(parameters: AssignmentListRequest = {}): Promise<EmployeeAssignmentPage> {
      return parsePage(await request(`assignments${queryString(parameters)}`))
    },
  }
}

const assignmentService = createAssignmentService()
export const listAssignments = assignmentService.listAssignments
