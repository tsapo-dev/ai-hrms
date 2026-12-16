import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiRequestError, createApiClient } from '../src/services/api.ts'
import {
  createOrganisationService,
  isActiveSbuDepartmentRelationship,
} from '../src/services/organisation.ts'

const now = '2026-01-01T00:00:00Z'
const clusterId = '11111111-1111-4111-8111-111111111111'
const sbuId = '22222222-2222-4222-8222-222222222222'
const departmentId = '33333333-3333-4333-8333-333333333333'
const cluster = {
  id: clusterId,
  name: 'North Cluster',
  code: 'NORTH',
  description: null,
  address: null,
  city: null,
  country_code: null,
  is_active: true,
  created_at: now,
  updated_at: now,
}
const link = {
  id: '44444444-4444-4444-8444-444444444444',
  sbu_id: sbuId,
  department_id: departmentId,
  is_active: true,
  created_at: now,
  updated_at: now,
}

test('organisation writes use the authenticated API client and backend request contracts', async () => {
  const calls = []
  const api = createApiClient({
    baseUrl: '/api/v1',
    getAccessToken: async () => 'user-access-token',
    clearSession: async () => {},
    fetcher: async (url, init) => {
      calls.push({ url, init })
      return new Response(JSON.stringify(cluster), { status: 201 })
    },
  })
  const service = createOrganisationService(api)

  const result = await service.createCluster({ name: 'North Cluster', code: 'NORTH' })

  assert.equal(result.id, clusterId)
  assert.equal(calls[0].url, '/api/v1/organisation/clusters')
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(new Headers(calls[0].init.headers).get('Authorization'), 'Bearer user-access-token')
  assert.deepEqual(JSON.parse(calls[0].init.body), { name: 'North Cluster', code: 'NORTH' })
})

test('organisation create/list preserve empty pages and displayable server validation errors', async () => {
  const service = createOrganisationService(async (path, init = {}) => {
    if (init.method === 'POST') throw new ApiRequestError(422, 'Invalid cluster', 'validation_error')
    assert.equal(path, 'organisation/clusters?limit=25&offset=0')
    return { items: [], total: 0, limit: 25, offset: 0 }
  })

  assert.deepEqual(await service.listClusters({ limit: 25, offset: 0 }), {
    items: [],
    total: 0,
    limit: 25,
    offset: 0,
  })
  await assert.rejects(
    service.createCluster({ name: '', code: 'NORTH' }),
    (error) => error.status === 422 && error.code === 'validation_error',
  )
})

test('SBU-department association uses existing PUT and DELETE routes', async () => {
  const calls = []
  const service = createOrganisationService(async (path, init) => {
    calls.push({ path, init })
    return init.method === 'DELETE' ? undefined : link
  })

  assert.equal((await service.addDepartmentToSbu(sbuId, departmentId)).department_id, departmentId)
  await service.removeDepartmentFromSbu(sbuId, departmentId)
  assert.deepEqual(calls.map(({ path, init }) => [path, init.method]), [
    [`organisation/sbus/${sbuId}/departments/${departmentId}`, 'PUT'],
    [`organisation/sbus/${sbuId}/departments/${departmentId}`, 'DELETE'],
  ])
})

test('position relationships require an active matching SBU-department link', () => {
  assert.equal(isActiveSbuDepartmentRelationship(sbuId, departmentId, [link]), true)
  assert.equal(isActiveSbuDepartmentRelationship(clusterId, departmentId, [link]), false)
  assert.equal(isActiveSbuDepartmentRelationship(sbuId, clusterId, [link]), false)
  assert.equal(isActiveSbuDepartmentRelationship(sbuId, departmentId, [{ ...link, is_active: false }]), false)
})

test('position creation sends the selected valid relationship to the existing endpoint', async () => {
  let captured
  const position = {
    id: '55555555-5555-4555-8555-555555555555',
    sbu_id: sbuId,
    department_id: departmentId,
    title: 'HR Officer',
    position_code: 'HR-01',
    description: null,
    employment_category: null,
    is_active: true,
    created_at: now,
    updated_at: now,
  }
  const service = createOrganisationService(async (path, init) => {
    captured = { path, init }
    return position
  })

  const created = await service.createPosition({
    sbu_id: sbuId,
    department_id: departmentId,
    title: 'HR Officer',
    position_code: 'HR-01',
  })

  assert.equal(created.id, position.id)
  assert.equal(captured.path, 'organisation/positions')
  assert.equal(captured.init.method, 'POST')
  assert.deepEqual(JSON.parse(captured.init.body), {
    sbu_id: sbuId,
    department_id: departmentId,
    title: 'HR Officer',
    position_code: 'HR-01',
  })
})
