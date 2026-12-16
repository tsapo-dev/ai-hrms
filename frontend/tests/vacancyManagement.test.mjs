import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ApiRequestError, createApiClient } from '../src/services/api.ts'
import { getVacancyMutationErrorMessage } from '../src/services/recruitmentErrors.ts'
import { createRecruitmentReadService } from '../src/services/recruitmentRead.ts'

const vacancyId = '11111111-1111-4111-8111-111111111111'
const sbuId = '22222222-2222-4222-8222-222222222222'
const departmentId = '33333333-3333-4333-8333-333333333333'
const positionId = '44444444-4444-4444-8444-444444444444'
const vacancy = {
  id: vacancyId,
  vacancy_code: 'VAC-001',
  title: 'Systems Analyst',
  sbu_id: sbuId,
  department_id: departmentId,
  position_id: positionId,
  number_of_positions: 2,
  employment_type: 'Permanent',
  work_location: 'Harare',
  description: 'Build and maintain systems.',
  responsibilities: null,
  requirements: 'Relevant experience',
  qualifications: null,
  salary_min: '1234.50',
  salary_max: '1500.00',
  currency_code: 'USD',
  opening_date: '2026-06-01',
  closing_date: '2026-06-30',
  vacancy_status: 'draft',
  created_at: '2026-05-01T10:00:00Z',
  updated_at: '2026-05-01T10:00:00Z',
}

test('vacancy list, details, create, and patch use verified routes and the authenticated API client', async () => {
  const calls = []
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), init })
    if (init.method === 'POST') return Response.json(vacancy, { status: 201 })
    if (init.method === 'PATCH') return Response.json({ ...vacancy, ...JSON.parse(init.body) })
    if (String(url).endsWith('/recruitment/vacancies?limit=20&offset=0&search=systems&sbu_id=' + sbuId + '&department_id=' + departmentId + '&position_id=' + positionId + '&vacancy_status=draft')) {
      return Response.json({ items: [vacancy], total: 1, limit: 20, offset: 0 })
    }
    return Response.json(vacancy)
  }
  const request = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetcher,
    getAccessToken: async () => 'vacancy-access-token',
    clearSession: async () => {},
  })
  const api = createRecruitmentReadService(request)
  const filters = {
    limit: 20,
    offset: 0,
    search: 'systems',
    sbu_id: sbuId,
    department_id: departmentId,
    position_id: positionId,
    vacancy_status: 'draft',
  }
  const createPayload = {
    vacancy_code: 'VAC-001',
    title: 'Systems Analyst',
    sbu_id: sbuId,
    department_id: departmentId,
    position_id: positionId,
    number_of_positions: 2,
    salary_min: '1234.50',
    salary_max: '1500.00',
    opening_date: '2026-06-01',
    closing_date: '2026-06-30',
    vacancy_status: 'draft',
  }
  const patchPayload = { title: 'Senior Systems Analyst', position_id: null, salary_min: null, closing_date: null }

  assert.equal((await api.listVacancies(filters)).items[0].salary_min, '1234.50')
  assert.equal((await api.getVacancy(vacancyId)).vacancy_code, 'VAC-001')
  assert.equal((await api.createVacancy(createPayload)).vacancy_code, 'VAC-001')
  const updated = await api.updateVacancy(vacancyId, patchPayload)
  assert.equal(updated.title, 'Senior Systems Analyst')
  assert.equal(updated.position_id, null)
  assert.equal(updated.salary_min, null)
  assert.equal(updated.closing_date, null)

  assert.deepEqual(calls.map(({ url, init }) => [url, init.method ?? 'GET']), [
    [`https://api.example.test/api/v1/recruitment/vacancies?limit=20&offset=0&search=systems&sbu_id=${sbuId}&department_id=${departmentId}&position_id=${positionId}&vacancy_status=draft`, 'GET'],
    [`https://api.example.test/api/v1/recruitment/vacancies/${vacancyId}`, 'GET'],
    ['https://api.example.test/api/v1/recruitment/vacancies', 'POST'],
    [`https://api.example.test/api/v1/recruitment/vacancies/${vacancyId}`, 'PATCH'],
  ])
  for (const { init } of calls) {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer vacancy-access-token')
  }
  assert.deepEqual(JSON.parse(calls[2].init.body), createPayload)
  assert.deepEqual(JSON.parse(calls[3].init.body), patchPayload)
})

test('vacancy API failures preserve 401, 403, 404, 422, and server status codes', async () => {
  for (const status of [401, 403, 404, 422, 500]) {
    const request = createApiClient({
      baseUrl: 'https://api.example.test/api/v1',
      fetcher: async () => Response.json({
        error: {
          code: status === 422 ? 'validation_error' : 'api_error',
          message: 'Request failed',
          details: status === 422 ? [{ location: ['body', 'closing_date'], message: 'closing date is invalid' }] : undefined,
        },
      }, { status }),
      getAccessToken: async () => 'vacancy-access-token',
      clearSession: async () => {},
    })
    const api = createRecruitmentReadService(request)
    await assert.rejects(api.getVacancy(vacancyId), (error) => error instanceof ApiRequestError && error.status === status)
  }
})

test('vacancy validation feedback includes safe field-specific API details', () => {
  const message = getVacancyMutationErrorMessage(new ApiRequestError(
    422,
    'Request validation failed',
    'validation_error',
    [{ location: ['body', 'closing_date'], message: 'closing_date must not precede opening_date', input: 'private-value' }],
  ))
  assert.equal(message, 'closing_date: closing_date must not precede opening_date')
  assert.doesNotMatch(message, /private-value/)
  assert.match(getVacancyMutationErrorMessage(new ApiRequestError(403, 'Forbidden')), /permission/)
})

test('vacancy screens expose filters, pagination, selectors, role-aware writes, and error states', async () => {
  const files = [
    '../src/pages/VacancyDirectoryScreen.tsx',
    '../src/pages/VacancyProfileScreen.tsx',
    '../src/components/VacancyForm.tsx',
    '../src/App.tsx',
  ]
  const sources = await Promise.all(files.map((file) => readFile(new URL(file, import.meta.url), 'utf8')))
  const [directory, profile, form, routes] = sources
  for (const source of [directory, profile, form]) {
    assert.match(source, /LoadingState/)
    assert.match(source, /ErrorState/)
    assert.match(source, /EmptyState/)
  }
  assert.match(directory, /position_id/)
  assert.match(directory, /PageControls/)
  assert.match(directory, /Clear filters/)
  assert.match(directory, /Refresh/)
  assert.match(directory, /recruitment_officer/)
  assert.match(form, /createVacancy/)
  assert.match(form, /updateVacancy/)
  assert.match(form, /closing_date must not precede opening_date/)
  assert.match(form, /salary_max must be greater than or equal to salary_min/)
  assert.match(form, /selectedSbu\?\.departments/)
  assert.match(form, /selectedDepartment\?\.positions/)
  assert.match(form, /pending_approval/)
  assert.match(profile, /getVacancy/)
  assert.match(profile, /Edit vacancy/)
  assert.match(profile, /salary_min/)
  assert.match(routes, /recruitment\/vacancies\/:id/)
})
