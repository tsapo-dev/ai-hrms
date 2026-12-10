import { apiFetch } from './api.ts'

export type ApplicationAccountStatus = 'active' | 'suspended' | 'disabled'
export type OrganisationScopeType = 'company' | 'cluster' | 'sbu' | 'department'

export interface ApplicationUser {
  id: string
  profile_id: string | null
  account_status: ApplicationAccountStatus
  last_login_at: string | null
  created_at: string
  updated_at: string | null
}

export interface ApplicationRole {
  id: string
  role_code: string
  role_name: string
  assigned_at: string
}

export interface OrganisationAccessScope {
  id: string
  scope_type: OrganisationScopeType
  cluster_id: string | null
  sbu_id: string | null
  department_id: string | null
  assigned_at: string
}

export interface CurrentUserData {
  applicationUser: ApplicationUser
  roles: ApplicationRole[]
  scopes: OrganisationAccessScope[]
}

type ApiGetter = (path: string) => Promise<unknown>

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const scopeTypes = new Set<OrganisationScopeType>(['company', 'cluster', 'sbu', 'department'])
const accountStatuses = new Set<ApplicationAccountStatus>(['active', 'suspended', 'disabled'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value)
}

function isNullableUuid(value: unknown): value is string | null {
  return value === null || isUuid(value)
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function parseApplicationUser(value: unknown): ApplicationUser {
  if (
    !isRecord(value) ||
    !isUuid(value.id) ||
    !isNullableUuid(value.profile_id) ||
    typeof value.account_status !== 'string' ||
    !accountStatuses.has(value.account_status as ApplicationAccountStatus) ||
    !(value.last_login_at === null || isTimestamp(value.last_login_at)) ||
    !isTimestamp(value.created_at) ||
    !(value.updated_at === null || isTimestamp(value.updated_at))
  ) {
    throw new Error('The current-user response did not match the expected API contract')
  }
  return {
    id: value.id,
    profile_id: value.profile_id,
    account_status: value.account_status as ApplicationAccountStatus,
    last_login_at: value.last_login_at,
    created_at: value.created_at,
    updated_at: value.updated_at,
  }
}

function parseRoles(value: unknown): ApplicationRole[] {
  if (!Array.isArray(value)) throw new Error('The role response did not match the expected API contract')
  return value.map((role): ApplicationRole => {
    if (
      !isRecord(role) ||
      !isUuid(role.id) ||
      typeof role.role_code !== 'string' ||
      typeof role.role_name !== 'string' ||
      !isTimestamp(role.assigned_at)
    ) {
      throw new Error('A role response item did not match the expected API contract')
    }
    return {
      id: role.id,
      role_code: role.role_code,
      role_name: role.role_name,
      assigned_at: role.assigned_at,
    }
  })
}

function parseScopes(value: unknown): OrganisationAccessScope[] {
  if (!Array.isArray(value)) throw new Error('The access-scope response did not match the expected API contract')
  return value.map((scope): OrganisationAccessScope => {
    if (
      !isRecord(scope) ||
      !isUuid(scope.id) ||
      typeof scope.scope_type !== 'string' ||
      !scopeTypes.has(scope.scope_type as OrganisationScopeType) ||
      !isNullableUuid(scope.cluster_id) ||
      !isNullableUuid(scope.sbu_id) ||
      !isNullableUuid(scope.department_id) ||
      !isTimestamp(scope.assigned_at)
    ) {
      throw new Error('An access-scope response item did not match the expected API contract')
    }
    return {
      id: scope.id,
      scope_type: scope.scope_type as OrganisationScopeType,
      cluster_id: scope.cluster_id,
      sbu_id: scope.sbu_id,
      department_id: scope.department_id,
      assigned_at: scope.assigned_at,
    }
  })
}

export async function loadCurrentUser(get: ApiGetter = apiFetch): Promise<CurrentUserData> {
  const account = parseApplicationUser(await get('users/me'))
  const [roles, scopes] = await Promise.all([
    get('users/me/roles').then(parseRoles),
    get('users/me/scopes').then(parseScopes),
  ])
  return { applicationUser: account, roles, scopes }
}

export function hasRoleCode(roles: readonly ApplicationRole[], roleCode: string): boolean {
  return roles.some((role) => role.role_code === roleCode)
}

export function hasScopeType(
  scopes: readonly OrganisationAccessScope[],
  scopeType: OrganisationScopeType,
): boolean {
  return scopes.some((scope) => scope.scope_type === scopeType)
}
