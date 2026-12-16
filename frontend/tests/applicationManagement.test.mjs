import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ApiRequestError, createApiClient } from '../src/services/api.ts'
import { getApplicationMutationErrorMessage } from '../src/services/recruitmentErrors.ts'
import { createRecruitmentReadService } from '../src/services/recruitmentRead.ts'

const applicationId = '11111111-1111-4111-8111-111111111111'
const candidateId = '22222222-2222-4222-8222-222222222222'
const vacancyId = '33333333-3333-4333-8333-333333333333'
const application = {
  id: applicationId,
  application_number: 'APP-2026-001',
  candidate_id: candidateId,
  vacancy_id: vacancyId,
  application_date: '2026-06-01',
  application_source: 'Referral',
  application_status: 'submitted',
  created_at: '2026-06-01T10:00:00Z',
  updated_at: '2026-06-01T10:00:00Z',
}

test('application list, detail, create, and status update use the authenticated backend contracts', async () => {
  const calls = []
  const fetcher = async (url, init) => {
    const requestUrl = String(url)
    calls.push({ url: requestUrl, init })
    if (init.method === 'POST') return Response.json(application, { status: 201 })
    if (init.method === 'PATCH') {
      return Response.json({ ...application, ...JSON.parse(init.body), updated_at: '2026-06-02T10:00:00Z' })
    }
    if (requestUrl.includes('/recruitment/applications?')) {
      return Response.json({ items: [application], total: 1, limit: 20, offset: 0 })
    }
    return Response.json(application)
  }
  const request = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetcher,
    getAccessToken: async () => 'application-access-token',
    clearSession: async () => {},
  })
  const api = createRecruitmentReadService(request)
  const payload = {
    application_number: 'APP-2026-001',
    candidate_id: candidateId,
    vacancy_id: vacancyId,
    application_date: '2026-06-01',
    application_source: 'Referral',
  }

  assert.equal((await api.listApplications({
    limit: 20,
    offset: 0,
    application_status: 'submitted',
    candidate_id: candidateId,
    vacancy_id: vacancyId,
  })).items[0].application_number, 'APP-2026-001')
  assert.equal((await api.getApplication(applicationId)).candidate_id, candidateId)
  assert.equal((await api.createApplication(payload)).application_status, 'submitted')
  assert.equal((await api.updateApplicationStatus(applicationId, { application_status: 'shortlisted' })).application_status, 'shortlisted')

  assert.deepEqual(calls.map(({ url, init }) => [url, init.method ?? 'GET']), [
    [`https://api.example.test/api/v1/recruitment/applications?limit=20&offset=0&application_status=submitted&candidate_id=${candidateId}&vacancy_id=${vacancyId}`, 'GET'],
    [`https://api.example.test/api/v1/recruitment/applications/${applicationId}`, 'GET'],
    ['https://api.example.test/api/v1/recruitment/applications', 'POST'],
    [`https://api.example.test/api/v1/recruitment/applications/${applicationId}/status`, 'PATCH'],
  ])
  for (const { init } of calls) {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer application-access-token')
  }
  assert.deepEqual(JSON.parse(calls[2].init.body), payload)
  assert.deepEqual(JSON.parse(calls[3].init.body), { application_status: 'shortlisted' })
})

test('application API errors preserve HTTP status and validation feedback is safe', async () => {
  for (const status of [401, 403, 404, 422, 500]) {
    const request = createApiClient({
      baseUrl: 'https://api.example.test/api/v1',
      fetcher: async () => Response.json({
        error: {
          code: status === 422 ? 'validation_error' : 'api_error',
          message: 'Request failed',
          details: status === 422 ? [{ location: ['body', 'application_number'], message: 'field is required' }] : undefined,
        },
      }, { status }),
      getAccessToken: async () => 'application-access-token',
      clearSession: async () => {},
    })
    const api = createRecruitmentReadService(request)
    await assert.rejects(api.getApplication(applicationId), (error) => error instanceof ApiRequestError && error.status === status)
  }

  const message = getApplicationMutationErrorMessage(new ApiRequestError(
    422,
    'Request validation failed',
    'validation_error',
    [{ location: ['body', 'application_number'], message: 'field is required', input: 'private-value' }],
  ))
  assert.equal(message, 'application_number: field is required')
  assert.doesNotMatch(message, /private-value/)
  assert.match(getApplicationMutationErrorMessage(new ApiRequestError(403, 'Forbidden')), /permission/)
})

test('application creation leaves number assignment to the caller and omits optional fields when blank', async () => {
  let requestBody
  const request = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetcher: async (_url, init) => {
      requestBody = JSON.parse(init.body)
      return Response.json(application, { status: 201 })
    },
    getAccessToken: async () => 'application-access-token',
    clearSession: async () => {},
  })
  const api = createRecruitmentReadService(request)
  await api.createApplication({
    application_number: 'ORG-ASSIGNED-APP-42',
    candidate_id: candidateId,
    vacancy_id: vacancyId,
  })
  assert.deepEqual(requestBody, {
    application_number: 'ORG-ASSIGNED-APP-42',
    candidate_id: candidateId,
    vacancy_id: vacancyId,
  })
  assert.equal('application_status' in requestBody, false)
})

test('application screens use supported filters, linked records, role-aware writes, and no unsupported edit/delete routes', async () => {
  const files = [
    '../src/pages/ApplicationDirectoryScreen.tsx',
    '../src/pages/ApplicationProfileScreen.tsx',
    '../src/components/ApplicationForm.tsx',
    '../src/App.tsx',
  ]
  const sources = await Promise.all(files.map((file) => readFile(new URL(file, import.meta.url), 'utf8')))
  const [directory, profile, form, routes] = sources

  for (const source of [directory, profile, form]) {
    assert.match(source, /LoadingState|Loading/)
    assert.match(source, /ErrorState/)
  }
  assert.match(directory, /listApplications/)
  assert.match(directory, /application_status/)
  assert.match(directory, /candidate_id/)
  assert.match(directory, /vacancy_id/)
  assert.match(directory, /EmptyState/)
  assert.match(directory, /PageControls/)
  assert.match(directory, /useQueries/)
  assert.match(directory, /Refresh/)
  assert.match(directory, /recruitment_officer/)
  assert.match(form, /name="application_number"/)
  assert.match(form, /does not generate it/)
  assert.match(form, /listCandidates/)
  assert.match(form, /listVacancies/)
  assert.match(form, /createApplication/)
  assert.match(form, /required/)
  assert.match(form, /name="application_source"/)
  assert.ok(form.includes('name="application_source" maxLength={100}'))
  assert.match(form, /name="application_date"/)
  assert.match(profile, /getApplication/)
  assert.match(profile, /getCandidate/)
  assert.match(profile, /getVacancy/)
  assert.match(profile, /updateApplicationStatus/)
  assert.match(profile, /Confirm status change/)
  assert.match(profile, /shortlisted/)
  assert.match(routes, /recruitment\/applications\/:id/)
  assert.doesNotMatch(sources.join('\n'), /deleteApplication|updateApplication\s*\(/)
})
