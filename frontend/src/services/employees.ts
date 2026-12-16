import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export type EmploymentStatus = 'active' | 'probation' | 'suspended' | 'resigned' | 'terminated' | 'retired' | 'deceased'
export type AssignmentStatus = 'active' | 'completed' | 'cancelled'
export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say'

export interface EmploymentSummary {
  id: string
  position_id: string
  position_title: string | null
  sbu_id: string | null
  sbu_name: string | null
  cluster_id: string | null
  department_id: string | null
  department_name: string | null
  start_date: string
  end_date: string | null
  assignment_status: AssignmentStatus
}

export interface Employee {
  id: string
  employee_number: string
  first_name: string
  surname: string
  other_names: string | null
  date_of_birth: string | null
  gender: Gender | null
  email: string | null
  phone: string | null
  residential_address: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  emergency_contact_relationship: string | null
  profile_photo_path: string | null
  hire_date: string
  employment_status: EmploymentStatus
  is_active: boolean
  current_employment: EmploymentSummary | null
}

export type EmployeePage = Page<Employee>

export interface EmployeeRegistration {
  employee_number: string
  first_name: string
  surname: string
  hire_date: string
  position_id: string
  other_names?: string | null
  date_of_birth?: string | null
  gender?: Gender | null
  national_id?: string | null
  passport_number?: string | null
  email?: string | null
  phone?: string | null
  residential_address?: string | null
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  emergency_contact_relationship?: string | null
  reporting_manager_id?: string | null
  notes?: string | null
}

export interface EmployeeProfilePatch {
  first_name?: string
  surname?: string
  other_names?: string | null
  date_of_birth?: string | null
  gender?: Gender | null
  national_id?: string | null
  passport_number?: string | null
  email?: string | null
  phone?: string | null
  residential_address?: string | null
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  emergency_contact_relationship?: string | null
}

export interface EmployeeCreated {
  id: string
}

export interface EmployeeListRequest {
  limit?: number
  offset?: number
  search?: string
  sbu_id?: string
  cluster_id?: string
  department_id?: string
  employment_status?: EmploymentStatus
  active_employment?: boolean
  is_active?: boolean
}

export interface EmployeeRegistrationPosition {
  id: string
  sbu_id: string
  department_id: string
  is_active: boolean
}

export interface EmployeeRegistrationDepartmentLink {
  sbu_id: string
  department_id: string
  is_active: boolean
  department?: { id: string; is_active: boolean } | null
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidEmployeeRegistrationPosition(
  sbuId: string,
  departmentId: string,
  positionId: string,
  links: readonly EmployeeRegistrationDepartmentLink[],
  positions: readonly EmployeeRegistrationPosition[],
): boolean {
  const departmentIsLinked = links.some(
    (link) =>
      link.sbu_id === sbuId &&
      link.department_id === departmentId &&
      link.is_active &&
      link.department?.is_active === true,
  )
  return departmentIsLinked && positions.some(
    (position) =>
      position.id === positionId &&
      position.sbu_id === sbuId &&
      position.department_id === departmentId &&
      position.is_active,
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isString(value)
}

function isGender(value: unknown): value is Gender | null {
  return value === null || (typeof value === 'string' && genders.has(value as Gender))
}

function isDate(value: unknown): value is string {
  return isString(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
}

const employmentStatuses = new Set<EmploymentStatus>(['active', 'probation', 'suspended', 'resigned', 'terminated', 'retired', 'deceased'])
const assignmentStatuses = new Set<AssignmentStatus>(['active', 'completed', 'cancelled'])
const genders = new Set<Gender>(['male', 'female', 'other', 'prefer_not_to_say'])

function invalidResponse(): ApiRequestError {
  return new ApiRequestError(502, 'The employee response did not match the supported API format', 'invalid_response')
}

function parseEmployment(value: unknown): EmploymentSummary {
  if (
    !isRecord(value) || !isString(value.id) || !isString(value.position_id) ||
    !(value.position_title === null || isString(value.position_title)) ||
    !isNullableString(value.sbu_id) || !isNullableString(value.sbu_name) ||
    !isNullableString(value.cluster_id) || !isNullableString(value.department_id) ||
    !isNullableString(value.department_name) || !isDate(value.start_date) ||
    !(value.end_date === null || isDate(value.end_date)) ||
    typeof value.assignment_status !== 'string' ||
    !assignmentStatuses.has(value.assignment_status as AssignmentStatus)
  ) throw invalidResponse()

  return value as unknown as EmploymentSummary
}

function parseEmployee(value: unknown): Employee {
  if (
    !isRecord(value) || !isString(value.id) || !isString(value.employee_number) ||
    !isString(value.first_name) || !isString(value.surname) || !isNullableString(value.other_names) ||
    !(value.date_of_birth === null || isDate(value.date_of_birth)) ||
    !isGender(value.gender) ||
    !isNullableString(value.email) || !isNullableString(value.phone) || !isDate(value.hire_date) ||
    !isNullableString(value.residential_address) ||
    !isNullableString(value.emergency_contact_name) ||
    !isNullableString(value.emergency_contact_phone) ||
    !isNullableString(value.emergency_contact_relationship) ||
    !isNullableString(value.profile_photo_path) ||
    typeof value.employment_status !== 'string' ||
    !employmentStatuses.has(value.employment_status as EmploymentStatus) ||
    typeof value.is_active !== 'boolean' ||
    !(value.current_employment === null || isRecord(value.current_employment))
  ) throw invalidResponse()

  return {
    id: value.id,
    employee_number: value.employee_number,
    first_name: value.first_name,
    surname: value.surname,
    other_names: value.other_names,
    date_of_birth: value.date_of_birth,
    gender: value.gender,
    email: value.email,
    phone: value.phone,
    residential_address: value.residential_address,
    emergency_contact_name: value.emergency_contact_name,
    emergency_contact_phone: value.emergency_contact_phone,
    emergency_contact_relationship: value.emergency_contact_relationship,
    profile_photo_path: value.profile_photo_path,
    hire_date: value.hire_date,
    employment_status: value.employment_status as EmploymentStatus,
    is_active: value.is_active,
    current_employment: value.current_employment === null ? null : parseEmployment(value.current_employment),
  }
}

function parsePage(value: unknown): EmployeePage {
  if (
    !isRecord(value) || !Array.isArray(value.items) ||
    !Number.isInteger(value.total) || !Number.isInteger(value.limit) || !Number.isInteger(value.offset)
  ) throw invalidResponse()
  return {
    items: value.items.map(parseEmployee),
    total: value.total as number,
    limit: value.limit as number,
    offset: value.offset as number,
  }
}

function parseHistory(value: unknown): EmploymentSummary[] {
  if (!Array.isArray(value)) throw invalidResponse()
  return value.map(parseEmployment)
}

function buildQuery(parameters: EmployeeListRequest): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query.size ? `?${query.toString()}` : ''
}

export function createEmployeeService(
  request: (path: string, init?: RequestInit) => Promise<unknown> = apiFetch,
) {
  return {
    async listEmployees(parameters: EmployeeListRequest = {}): Promise<EmployeePage> {
      return parsePage(await request(`employees${buildQuery(parameters)}`))
    },
    async getEmployee(profileId: string): Promise<Employee> {
      return parseEmployee(await request(`employees/${encodeURIComponent(profileId)}`))
    },
    async getEmploymentHistory(profileId: string): Promise<EmploymentSummary[]> {
      return parseHistory(await request(`employees/${encodeURIComponent(profileId)}/employment-history`))
    },
    async createEmployee(payload: EmployeeRegistration): Promise<EmployeeCreated> {
      const value = await request('employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!isRecord(value) || typeof value.id !== 'string' || !uuidPattern.test(value.id)) {
        throw invalidResponse()
      }
      return { id: value.id }
    },
    async updateEmployee(profileId: string, payload: EmployeeProfilePatch): Promise<Employee> {
      return parseEmployee(await request(`employees/${encodeURIComponent(profileId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }))
    },
  }
}

const employeeService = createEmployeeService()

export const listEmployees = employeeService.listEmployees
export const getEmployee = employeeService.getEmployee
export const getEmploymentHistory = employeeService.getEmploymentHistory
export const createEmployee = employeeService.createEmployee
export const updateEmployee = employeeService.updateEmployee
