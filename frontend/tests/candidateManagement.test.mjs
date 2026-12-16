import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ApiRequestError, createApiClient } from '../src/services/api.ts'
import { getCandidateMutationErrorMessage } from '../src/services/recruitmentErrors.ts'
import { createRecruitmentReadService } from '../src/services/recruitmentRead.ts'

const candidateId = '11111111-1111-4111-8111-111111111111'
const scopeId = '22222222-2222-4222-8222-222222222222'
const candidate = {
  id: candidateId, candidate_number: 'C-001', first_name: 'Ada', middle_name: null, last_name: 'Example',
  email: 'ada@example.test', phone: null, alternative_phone: null, city: null, country_code: null,
  current_employer: null, current_job_title: null, highest_qualification: null, years_of_experience: null,
  candidate_status: 'new', source: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
}
const candidateScope = {
  id: scopeId, candidate_id: candidateId, sbu_id: '33333333-3333-4333-8333-333333333333',
  department_id: '44444444-4444-4444-8444-444444444444',
  assigned_at: '2026-01-01T00:00:00Z', revoked_at: null,
}

test('candidate registration, detail, edit, and scope operations use the existing authenticated API contracts', async () => {
  const calls = []
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), init })
    if (init.method === 'DELETE') return new Response(null, { status: 204 })
    if (url.endsWith('/recruitment/candidates') && init.method === 'POST') {
      return Response.json({ id: candidateId, candidate_number: 'C-2026-0001' }, { status: 201 })
    }
    if (url.endsWith(`/recruitment/candidates/${candidateId}`) && init.method === 'PATCH') {
      return Response.json({ ...candidate, candidate_status: JSON.parse(init.body).candidate_status })
    }
    if (url.endsWith(`/recruitment/candidates/${candidateId}/scopes`) && init.method === 'POST') {
      return Response.json(candidateScope, { status: 201 })
    }
    if (url.endsWith(`/recruitment/candidates/${candidateId}/scopes`)) return Response.json([candidateScope])
    return Response.json(candidate)
  }
  const request = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetcher,
    getAccessToken: async () => 'test-access-token',
    clearSession: async () => {},
  })
  const api = createRecruitmentReadService(request)
  const createPayload = {
    sbu_id: candidateScope.sbu_id,
    department_id: candidateScope.department_id,
    first_name: 'Ada',
    last_name: 'Example',
  }

  assert.deepEqual(await api.createCandidate(createPayload), { id: candidateId, candidate_number: 'C-2026-0001' })
  assert.equal((await api.getCandidate(candidateId)).candidate_number, 'C-001')
  assert.equal((await api.updateCandidate(candidateId, { candidate_status: 'screening' })).candidate_status, 'screening')
  assert.deepEqual(await api.listCandidateScopes(candidateId), [candidateScope])
  assert.deepEqual(await api.assignCandidateScope(candidateId, { sbu_id: candidateScope.sbu_id, department_id: candidateScope.department_id }), candidateScope)
  assert.equal(await api.revokeCandidateScope(scopeId), undefined)

  assert.deepEqual(calls.map(({ url, init }) => [url, init.method ?? 'GET']), [
    ['https://api.example.test/api/v1/recruitment/candidates', 'POST'],
    [`https://api.example.test/api/v1/recruitment/candidates/${candidateId}`, 'GET'],
    [`https://api.example.test/api/v1/recruitment/candidates/${candidateId}`, 'PATCH'],
    [`https://api.example.test/api/v1/recruitment/candidates/${candidateId}/scopes`, 'GET'],
    [`https://api.example.test/api/v1/recruitment/candidates/${candidateId}/scopes`, 'POST'],
    [`https://api.example.test/api/v1/recruitment/candidate-scopes/${scopeId}`, 'DELETE'],
  ])
  for (const { init } of calls) {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer test-access-token')
  }
  assert.deepEqual(JSON.parse(calls[0].init.body), createPayload)
  assert.deepEqual(JSON.parse(calls[2].init.body), { candidate_status: 'screening' })
  assert.deepEqual(JSON.parse(calls[4].init.body), { sbu_id: candidateScope.sbu_id, department_id: candidateScope.department_id })
})

test('candidate mutation validation feedback shows field-specific API details without exposing request values', () => {
  const message = getCandidateMutationErrorMessage(new ApiRequestError(
    422,
    'Request validation failed',
    'validation_error',
    [{ location: ['body', 'email'], message: 'A valid email address is required', input: 'private-value' }],
  ))
  assert.equal(message, 'email: A valid email address is required')
  assert.doesNotMatch(message, /private-value/)
  assert.match(getCandidateMutationErrorMessage(new ApiRequestError(403, 'Forbidden')), /permission/)
})

test('candidate screens expose loading, empty, error, success, and role-aware controls without sensitive fields', async () => {
  const files = [
    '../src/pages/CandidateDirectoryScreen.tsx',
    '../src/pages/CandidateProfileScreen.tsx',
    '../src/components/CandidateRegistrationForm.tsx',
    '../src/components/CandidateScopeManager.tsx',
    '../src/App.tsx',
  ]
  const sources = await Promise.all(files.map((file) => readFile(new URL(file, import.meta.url), 'utf8')))
  const [directory, profile, registration, scopes, routes] = sources
  for (const source of [directory, profile, registration, scopes]) {
    assert.match(source, /LoadingState/)
    assert.match(source, /ErrorState/)
    assert.match(source, /EmptyState/)
  }
  assert.match(directory, /candidate_status/)
  assert.match(directory, /search/)
  assert.match(directory, /PageControls/)
  assert.match(directory, /View details/)
  assert.match(directory, /recruitment_officer/)
  assert.match(registration, /Register candidate/)
  assert.match(registration, /assigned by the backend/)
  assert.match(profile, /Edit candidate/)
  assert.match(profile, /Save changes/)
  assert.match(profile, /hr_officer/)
  assert.match(scopes, /Assign scope/)
  assert.match(scopes, /Revoke/)
  assert.match(profile, /hr_manager/)
  assert.match(routes, /recruitment\/candidates\/:id/)
  for (const source of [profile, registration]) {
    assert.doesNotMatch(source, /national_id|passport_number|residential_address|additional_information/)
  }
})
