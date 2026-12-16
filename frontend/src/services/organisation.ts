import { ApiRequestError, apiFetch } from './api.ts'

export interface Page<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface Cluster {
  id: string
  name: string
  code: string
  description: string | null
  address: string | null
  city: string | null
  country_code: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Sbu {
  id: string
  cluster_id: string
  name: string
  code: string
  description: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  cluster_name: string | null
}

export interface Department {
  id: string
  name: string
  code: string
  description: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Position {
  id: string
  sbu_id: string
  department_id: string
  title: string
  position_code: string
  description: string | null
  employment_category: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type OrganisationPosition = Position
export interface OrganisationDepartment extends Department {
  positions: OrganisationPosition[]
}
export interface OrganisationSbu extends Sbu {
  departments: OrganisationDepartment[]
}
export interface OrganisationCluster extends Cluster {
  sbus: OrganisationSbu[]
}
export interface OrganisationStructure {
  clusters: OrganisationCluster[]
}

export interface SbuDepartmentLink {
  id: string
  sbu_id: string
  department_id: string
  is_active: boolean
  created_at: string
  updated_at: string
  department?: { id: string; name: string; code: string; is_active: boolean } | null
}

export interface PageRequest {
  limit?: number
  offset?: number
}

export interface ClusterInput {
  name: string
  code: string
  description?: string | null
  address?: string | null
  city?: string | null
  country_code?: string | null
  is_active?: boolean
}

export interface SbuInput {
  cluster_id: string
  name: string
  code: string
  description?: string | null
  is_active?: boolean
}

export interface DepartmentInput {
  name: string
  code: string
  description?: string | null
  is_active?: boolean
}

export interface PositionInput {
  sbu_id: string
  department_id: string
  title: string
  position_code: string
  description?: string | null
  employment_category?: string | null
  is_active?: boolean
}

export type OrganisationRequest = (path: string, init?: RequestInit) => Promise<unknown>

export function isActiveSbuDepartmentRelationship(
  sbuId: string,
  departmentId: string,
  relationships: readonly SbuDepartmentLink[],
): boolean {
  return relationships.some(
    (relationship) =>
      relationship.sbu_id === sbuId &&
      relationship.department_id === departmentId &&
      relationship.is_active,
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

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean'
}

function isTimestamp(value: unknown): value is string {
  return isString(value) && !Number.isNaN(Date.parse(value))
}

function invalidResponse(): ApiRequestError {
  return new ApiRequestError(502, 'The organisation response did not match the supported API format', 'invalid_response')
}

function parsePage<T>(value: unknown, parseItem: (item: unknown) => T): Page<T> {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    !Number.isInteger(value.total) ||
    !Number.isInteger(value.limit) ||
    !Number.isInteger(value.offset)
  ) throw invalidResponse()

  return {
    items: value.items.map(parseItem),
    total: value.total as number,
    limit: value.limit as number,
    offset: value.offset as number,
  }
}

function parseCluster(value: unknown): Cluster {
  if (
    !isRecord(value) || !isString(value.id) || !isString(value.name) || !isString(value.code) ||
    !isNullableString(value.description) || !isNullableString(value.address) ||
    !isNullableString(value.city) || !isNullableString(value.country_code) ||
    !isBoolean(value.is_active) || !isTimestamp(value.created_at) || !isTimestamp(value.updated_at)
  ) throw invalidResponse()

  return value as unknown as Cluster
}

function parseSbu(value: unknown): Sbu {
  if (
    !isRecord(value) || !isString(value.id) || !isString(value.cluster_id) ||
    !isString(value.name) || !isString(value.code) || !isNullableString(value.description) ||
    !isBoolean(value.is_active) || !isTimestamp(value.created_at) || !isTimestamp(value.updated_at) ||
    !isNullableString(value.cluster_name)
  ) throw invalidResponse()
  return value as unknown as Sbu
}

function parseDepartment(value: unknown): Department {
  if (
    !isRecord(value) || !isString(value.id) || !isString(value.name) || !isString(value.code) ||
    !isNullableString(value.description) || !isBoolean(value.is_active) ||
    !isTimestamp(value.created_at) || !isTimestamp(value.updated_at)
  ) throw invalidResponse()
  return value as unknown as Department
}

function parsePosition(value: unknown): Position {
  if (
    !isRecord(value) || !isString(value.id) || !isString(value.sbu_id) ||
    !isString(value.department_id) || !isString(value.title) || !isString(value.position_code) ||
    !isNullableString(value.description) || !isNullableString(value.employment_category) ||
    !isBoolean(value.is_active) || !isTimestamp(value.created_at) || !isTimestamp(value.updated_at)
  ) throw invalidResponse()
  return value as unknown as Position
}

function queryString(parameters: object): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined) query.set(key, String(value))
  }
  return query.size ? `?${query.toString()}` : ''
}

async function pageRequest<T>(
  get: (path: string) => Promise<unknown>,
  path: string,
  parameters: object,
  parseItem: (item: unknown) => T,
): Promise<Page<T>> {
  return parsePage(await get(`${path}${queryString(parameters)}`), parseItem)
}

function parseSbuDepartmentLink(value: unknown): SbuDepartmentLink {
  if (
    !isRecord(value) || !isString(value.id) || !isString(value.sbu_id) ||
    !isString(value.department_id) || !isBoolean(value.is_active) ||
    !isTimestamp(value.created_at) || !isTimestamp(value.updated_at)
  ) throw invalidResponse()

  let department: SbuDepartmentLink['department']
  if ('department' in value && value.department !== null) {
    if (
      !isRecord(value.department) || !isString(value.department.id) ||
      !isString(value.department.name) || !isString(value.department.code) ||
      !isBoolean(value.department.is_active)
    ) throw invalidResponse()
    department = {
      id: value.department.id,
      name: value.department.name,
      code: value.department.code,
      is_active: value.department.is_active,
    }
  } else if ('department' in value) {
    department = null
  }
  return { ...value, ...(department === undefined ? {} : { department }) } as unknown as SbuDepartmentLink
}

function jsonRequest(method: 'POST' | 'PATCH', body: object): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export function createOrganisationService(get: OrganisationRequest = apiFetch) {
  const listClusters = (parameters: PageRequest & { is_active?: boolean } = {}) =>
    pageRequest(get, 'organisation/clusters', parameters, parseCluster)
  const listSbus = (parameters: PageRequest & { cluster_id?: string; is_active?: boolean } = {}) =>
    pageRequest(get, 'organisation/sbus', parameters, parseSbu)
  const listDepartments = (parameters: PageRequest & { sbu_id?: string; is_active?: boolean } = {}) =>
    pageRequest(get, 'organisation/departments', parameters, parseDepartment)
  const listPositions = (parameters: PageRequest & { sbu_id?: string; department_id?: string; is_active?: boolean } = {}) =>
    pageRequest(get, 'organisation/positions', parameters, parsePosition)
  const listSbuDepartments = (
    sbuId: string,
    parameters: PageRequest & { active_only?: boolean } = {},
  ) => pageRequest(
    get,
    `organisation/sbus/${encodeURIComponent(sbuId)}/departments`,
    { ...parameters, active_only: parameters.active_only ?? true },
    parseSbuDepartmentLink,
  )
  const getCluster = async (id: string) => parseCluster(await get(`organisation/clusters/${encodeURIComponent(id)}`))
  const getSbu = async (id: string) => parseSbu(await get(`organisation/sbus/${encodeURIComponent(id)}`))
  const getDepartment = async (id: string) => parseDepartment(await get(`organisation/departments/${encodeURIComponent(id)}`))
  const getPosition = async (id: string) => parsePosition(await get(`organisation/positions/${encodeURIComponent(id)}`))
  const getOrganisationStructure = async (): Promise<OrganisationStructure> => {
    const value = await get('organisation/structure')
    if (!isRecord(value) || !Array.isArray(value.clusters)) throw invalidResponse()
    return { clusters: value.clusters.map(parseClusterNode) }
  }

  const createCluster = async (payload: ClusterInput) =>
    parseCluster(await get('organisation/clusters', jsonRequest('POST', payload)))
  const updateCluster = async (id: string, payload: Partial<ClusterInput>) =>
    parseCluster(await get(`organisation/clusters/${encodeURIComponent(id)}`, jsonRequest('PATCH', payload)))
  const createSbu = async (payload: SbuInput) =>
    parseSbu(await get('organisation/sbus', jsonRequest('POST', payload)))
  const updateSbu = async (id: string, payload: Partial<SbuInput>) =>
    parseSbu(await get(`organisation/sbus/${encodeURIComponent(id)}`, jsonRequest('PATCH', payload)))
  const createDepartment = async (payload: DepartmentInput) =>
    parseDepartment(await get('organisation/departments', jsonRequest('POST', payload)))
  const updateDepartment = async (id: string, payload: Partial<DepartmentInput>) =>
    parseDepartment(await get(`organisation/departments/${encodeURIComponent(id)}`, jsonRequest('PATCH', payload)))
  const createPosition = async (payload: PositionInput) =>
    parsePosition(await get('organisation/positions', jsonRequest('POST', payload)))
  const updatePosition = async (id: string, payload: Partial<PositionInput>) =>
    parsePosition(await get(`organisation/positions/${encodeURIComponent(id)}`, jsonRequest('PATCH', payload)))
  const addDepartmentToSbu = async (sbuId: string, departmentId: string) =>
    parseSbuDepartmentLink(await get(
      `organisation/sbus/${encodeURIComponent(sbuId)}/departments/${encodeURIComponent(departmentId)}`,
      { method: 'PUT' },
    ))
  const removeDepartmentFromSbu = async (sbuId: string, departmentId: string) => {
    await get(
      `organisation/sbus/${encodeURIComponent(sbuId)}/departments/${encodeURIComponent(departmentId)}`,
      { method: 'DELETE' },
    )
  }

  return {
    listClusters,
    listSbus,
    listDepartments,
    listPositions,
    listSbuDepartments,
    getCluster,
    getSbu,
    getDepartment,
    getPosition,
    getOrganisationStructure,
    createCluster,
    updateCluster,
    createSbu,
    updateSbu,
    createDepartment,
    updateDepartment,
    createPosition,
    updatePosition,
    addDepartmentToSbu,
    removeDepartmentFromSbu,
  }
}

function parseDepartmentNode(value: unknown): OrganisationDepartment {
  const department = parseDepartment(value)
  if (!isRecord(value) || !Array.isArray(value.positions)) throw invalidResponse()
  return { ...department, positions: value.positions.map(parsePosition) }
}

function parseSbuNode(value: unknown): OrganisationSbu {
  const sbu = parseSbu(value)
  if (!isRecord(value) || !Array.isArray(value.departments)) throw invalidResponse()
  return { ...sbu, departments: value.departments.map(parseDepartmentNode) }
}

function parseClusterNode(value: unknown): OrganisationCluster {
  const cluster = parseCluster(value)
  if (!isRecord(value) || !Array.isArray(value.sbus)) throw invalidResponse()
  return { ...cluster, sbus: value.sbus.map(parseSbuNode) }
}

const organisationService = createOrganisationService()

export const listClusters = organisationService.listClusters
export const listSbus = organisationService.listSbus
export const listDepartments = organisationService.listDepartments
export const listPositions = organisationService.listPositions
export const listSbuDepartments = organisationService.listSbuDepartments
export const getCluster = organisationService.getCluster
export const getSbu = organisationService.getSbu
export const getDepartment = organisationService.getDepartment
export const getPosition = organisationService.getPosition
export const getOrganisationStructure = organisationService.getOrganisationStructure
export const createCluster = organisationService.createCluster
export const updateCluster = organisationService.updateCluster
export const createSbu = organisationService.createSbu
export const updateSbu = organisationService.updateSbu
export const createDepartment = organisationService.createDepartment
export const updateDepartment = organisationService.updateDepartment
export const createPosition = organisationService.createPosition
export const updatePosition = organisationService.updatePosition
export const addDepartmentToSbu = organisationService.addDepartmentToSbu
export const removeDepartmentFromSbu = organisationService.removeDepartmentFromSbu
