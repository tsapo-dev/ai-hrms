import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ApiRequestError } from '../src/services/api.ts'
import { getSafeApiErrorMessage } from '../src/services/apiErrors.ts'
import { createEmployeeService } from '../src/services/employees.ts'
import { createOrganisationService } from '../src/services/organisation.ts'

const cluster = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Cluster record from API',
  code: 'C-1',
  description: null,
  address: null,
  city: null,
  country_code: null,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const employee = {
  id: '22222222-2222-4222-8222-222222222222',
  employee_number: 'GROUP-0001',
  first_name: 'Ada',
  surname: 'Example',
  other_names: null,
  date_of_birth: null,
  gender: null,
  email: null,
  phone: null,
  residential_address: null,
  emergency_contact_name: null,
  emergency_contact_phone: null,
  emergency_contact_relationship: null,
  profile_photo_path: null,
  hire_date: '2022-03-01',
  employment_status: 'active',
  is_active: true,
  current_employment: null,
}

test('organisation list request uses the actual page response and query parameters', async () => {
  let path
  const service = createOrganisationService(async (requestedPath) => {
    path = requestedPath
    return { items: [cluster], total: 31, limit: 25, offset: 25 }
  })

  const page = await service.listClusters({ limit: 25, offset: 25 })
  assert.equal(path, 'organisation/clusters?limit=25&offset=25')
  assert.equal(page.items[0].name, 'Cluster record from API')
  assert.deepEqual({ total: page.total, limit: page.limit, offset: page.offset }, { total: 31, limit: 25, offset: 25 })
})

test('empty organisation pages remain valid empty results', async () => {
  const service = createOrganisationService(async () => ({ items: [], total: 0, limit: 25, offset: 0 }))
  assert.deepEqual(await service.listClusters({ limit: 25, offset: 0 }), { items: [], total: 0, limit: 25, offset: 0 })
})

test('organisation API failures and malformed pages are not converted to empty data', async () => {
  const deniedService = createOrganisationService(async () => { throw new ApiRequestError(403, 'forbidden') })
  await assert.rejects(deniedService.listClusters(), (error) => error.status === 403)

  const malformedService = createOrganisationService(async () => ({ items: 'not-an-array', total: 0, limit: 25, offset: 0 }))
  await assert.rejects(malformedService.listClusters(), (error) => error.code === 'invalid_response')
})

test('organisation services expose only confirmed read paths, including structure and detail', async () => {
  const requested = []
  const sbu = { ...cluster, cluster_id: cluster.id, cluster_name: cluster.name }
  const department = { ...cluster, name: 'Department record', description: null }
  delete department.address
  delete department.city
  delete department.country_code
  const position = {
    id: cluster.id,
    sbu_id: cluster.id,
    department_id: cluster.id,
    title: 'Position record',
    position_code: 'P-1',
    description: null,
    employment_category: null,
    is_active: true,
    created_at: cluster.created_at,
    updated_at: cluster.updated_at,
  }
  const service = createOrganisationService(async (path) => {
    requested.push(path)
    if (path.startsWith('organisation/clusters?')) return { items: [], total: 0, limit: 25, offset: 0 }
    if (path.startsWith('organisation/sbus?')) return { items: [], total: 0, limit: 25, offset: 0 }
    if (path.startsWith('organisation/departments?')) return { items: [], total: 0, limit: 25, offset: 0 }
    if (path.startsWith('organisation/positions?')) return { items: [], total: 0, limit: 25, offset: 0 }
    if (path.includes('/departments?')) return { items: [], total: 0, limit: 25, offset: 0 }
    if (path === 'organisation/structure') return { clusters: [] }
    if (path.startsWith('organisation/sbus/')) return sbu
    if (path.startsWith('organisation/departments/')) return department
    if (path.startsWith('organisation/positions/')) return position
    return cluster
  })

  await service.listClusters({ limit: 25, offset: 0 })
  await service.getCluster(cluster.id)
  await service.listSbus({ limit: 25, offset: 0 })
  await service.getSbu(cluster.id)
  await service.listDepartments({ limit: 25, offset: 0 })
  await service.getDepartment(cluster.id)
  await service.listSbuDepartments(cluster.id, { limit: 25, offset: 0 })
  await service.listPositions({ limit: 25, offset: 0 })
  await service.getPosition(cluster.id)
  assert.deepEqual(await service.getOrganisationStructure(), { clusters: [] })

  assert.equal(requested.some((path) => /^(POST|PATCH|PUT|DELETE)\b/i.test(path)), false)
  assert.ok(requested.includes(`organisation/clusters/${cluster.id}`))
  assert.ok(requested.includes(`organisation/sbus/${cluster.id}/departments?limit=25&offset=0&active_only=true`))
  assert.ok(requested.includes('organisation/structure'))
})

test('employee list sends supported filters and preserves pagination', async () => {
  let path
  const service = createEmployeeService(async (requestedPath) => {
    path = requestedPath
    return { items: [employee], total: 45, limit: 20, offset: 20 }
  })
  const page = await service.listEmployees({
    limit: 20,
    offset: 20,
    search: 'GROUP-0001',
    employment_status: 'active',
    active_employment: true,
  })
  assert.equal(path, 'employees?limit=20&offset=20&search=GROUP-0001&employment_status=active&active_employment=true')
  assert.equal(page.items[0].employee_number, 'GROUP-0001')
  assert.deepEqual({ total: page.total, limit: page.limit, offset: page.offset }, { total: 45, limit: 20, offset: 20 })
})

test('employee detail uses UUID, preserves nullable fields, and history uses its existing endpoint', async () => {
  const requested = []
  const service = createEmployeeService(async (path) => {
    requested.push(path)
    return path.endsWith('/employment-history') ? [] : employee
  })
  const detail = await service.getEmployee(employee.id)
  assert.equal(detail.id, employee.id)
  assert.equal(detail.other_names, null)
  assert.equal(detail.current_employment, null)
  assert.equal(detail.email, null)
  assert.deepEqual(await service.getEmploymentHistory(employee.id), [])
  assert.deepEqual(requested, [`employees/${employee.id}`, `employees/${employee.id}/employment-history`])
})

test('employee not-found and network failures remain errors rather than mock records', async () => {
  const missing = createEmployeeService(async () => { throw new ApiRequestError(404, 'not found') })
  await assert.rejects(missing.getEmployee(employee.id), (error) => error.status === 404)

  const unavailable = createEmployeeService(async () => { throw new TypeError('network error') })
  await assert.rejects(unavailable.listEmployees(), TypeError)
})

test('read-only UI errors do not expose backend details and distinguish 401 from 403', () => {
  assert.match(getSafeApiErrorMessage(new ApiRequestError(401, 'raw')), /sign-in has expired/)
  assert.match(getSafeApiErrorMessage(new ApiRequestError(403, 'raw')), /do not have permission/)
  assert.match(getSafeApiErrorMessage(new ApiRequestError(502, 'raw')), /temporarily unavailable/)
})

test('connected screens have no mock fallback and render query errors separately from empty results', async () => {
  const pages = [
    new URL('../src/pages/OrganisationScreen.tsx', import.meta.url),
    new URL('../src/pages/EmployeeDirectory.tsx', import.meta.url),
    new URL('../src/pages/EmployeeProfile.tsx', import.meta.url),
  ]
  const sources = await Promise.all(pages.map((path) => readFile(path, 'utf8')))
  for (const source of sources) {
    assert.doesNotMatch(source, /mockData/)
    assert.match(source, /(?:query|employeeQuery|historyQuery)\.isError/)
  }
})
