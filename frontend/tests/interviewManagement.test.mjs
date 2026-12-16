import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ApiRequestError, createApiClient } from '../src/services/api.ts'
import { getInterviewMutationErrorMessage } from '../src/services/recruitmentErrors.ts'
import { createParticipantUserService } from '../src/services/participantUsers.ts'
import { createRecruitmentReadService } from '../src/services/recruitmentRead.ts'

const interviewId = '11111111-1111-4111-8111-111111111111'
const applicationId = '22222222-2222-4222-8222-222222222222'
const participantId = '33333333-3333-4333-8333-333333333333'
const userId = '44444444-4444-4444-8444-444444444444'
const interview = {
  id: interviewId,
  application_id: applicationId,
  interview_number: 1,
  interview_type: 'virtual',
  interview_title: 'Technical interview',
  scheduled_start: '2026-07-01T10:00:00Z',
  scheduled_end: null,
  interview_location: null,
  meeting_link: 'https://meet.example.test/session',
  interview_status: 'scheduled',
  created_at: '2026-06-01T10:00:00Z',
  updated_at: '2026-06-01T10:00:00Z',
}
const participant = {
  id: participantId,
  interview_id: interviewId,
  user_id: userId,
  external_name: null,
  external_email: null,
  participant_role: 'interviewer',
  participation_status: 'invited',
  evaluation_score: null,
  feedback: null,
  recommendation: null,
  evaluation_submitted_at: null,
  created_at: '2026-06-01T10:00:00Z',
  updated_at: '2026-06-01T10:00:00Z',
}

test('interview management uses authenticated existing endpoints and exact payloads', async () => {
  const calls = []
  const fetcher = async (url, init) => {
    const requestUrl = String(url)
    calls.push({ url: requestUrl, init })
    if (requestUrl.includes('/participants?')) {
      return Response.json({ items: [participant], total: 1, limit: 20, offset: 0 })
    }
    if (requestUrl.endsWith(`/participants/${participantId}/attendance`)) {
      return Response.json({ ...participant, participation_status: 'attended' })
    }
    if (requestUrl.endsWith(`/interview-participants/${participantId}/feedback`)) {
      return Response.json({ submitted: true })
    }
    if (requestUrl.endsWith(`/interviews/${interviewId}/participants`)) {
      return Response.json({ ...participant, ...JSON.parse(init.body) }, { status: 201 })
    }
    if (requestUrl.endsWith('/interviews') && init.method === 'POST') {
      return Response.json(interview, { status: 201 })
    }
    if (requestUrl.endsWith(`/interviews/${interviewId}`) && init.method === 'PATCH') {
      return Response.json({ ...interview, ...JSON.parse(init.body), updated_at: '2026-06-02T10:00:00Z' })
    }
    if (requestUrl.includes('/interviews?')) {
      return Response.json({ items: [interview], total: 1, limit: 20, offset: 0 })
    }
    return Response.json(interview)
  }
  const request = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetcher,
    getAccessToken: async () => 'interview-access-token',
    clearSession: async () => {},
  })
  const api = createRecruitmentReadService(request)
  const createPayload = {
    application_id: applicationId,
    interview_type: 'virtual',
    scheduled_start: '2026-07-01T10:00:00Z',
    interview_number: 1,
  }
  const patchPayload = { scheduled_end: null, interview_status: 'confirmed' }
  const participantPayload = { user_id: userId, participant_role: 'interviewer' }
  const attendancePayload = { participation_status: 'attended' }
  const feedbackPayload = { evaluation_score: '92.50', feedback: 'Clear technical reasoning', recommendation: 'recommend' }

  assert.equal((await api.listInterviews({ limit: 20, offset: 0, interview_status: 'scheduled', application_id: applicationId })).items[0].id, interviewId)
  assert.equal((await api.getInterview(interviewId)).interview_number, 1)
  assert.equal((await api.createInterview(createPayload)).interview_type, 'virtual')
  assert.equal((await api.updateInterview(interviewId, patchPayload)).interview_status, 'confirmed')
  assert.equal((await api.listInterviewParticipants(interviewId, { limit: 20, offset: 0 })).items[0].id, participantId)
  assert.equal((await api.createInterviewParticipant(interviewId, participantPayload)).user_id, userId)
  assert.equal((await api.updateInterviewParticipantAttendance(interviewId, participantId, attendancePayload)).participation_status, 'attended')
  assert.deepEqual(await api.submitInterviewFeedback(participantId, feedbackPayload), { submitted: true })

  assert.deepEqual(calls.map(({ url, init }) => [url, init.method ?? 'GET']), [
    [`https://api.example.test/api/v1/recruitment/interviews?limit=20&offset=0&interview_status=scheduled&application_id=${applicationId}`, 'GET'],
    [`https://api.example.test/api/v1/recruitment/interviews/${interviewId}`, 'GET'],
    ['https://api.example.test/api/v1/recruitment/interviews', 'POST'],
    [`https://api.example.test/api/v1/recruitment/interviews/${interviewId}`, 'PATCH'],
    [`https://api.example.test/api/v1/recruitment/interviews/${interviewId}/participants?limit=20&offset=0`, 'GET'],
    [`https://api.example.test/api/v1/recruitment/interviews/${interviewId}/participants`, 'POST'],
    [`https://api.example.test/api/v1/recruitment/interviews/${interviewId}/participants/${participantId}/attendance`, 'PATCH'],
    [`https://api.example.test/api/v1/recruitment/interview-participants/${participantId}/feedback`, 'POST'],
  ])
  for (const { init } of calls) {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer interview-access-token')
  }
  assert.deepEqual(JSON.parse(calls[2].init.body), createPayload)
  assert.deepEqual(JSON.parse(calls[3].init.body), patchPayload)
  assert.deepEqual(JSON.parse(calls[5].init.body), participantPayload)
  assert.deepEqual(JSON.parse(calls[6].init.body), attendancePayload)
  assert.deepEqual(JSON.parse(calls[7].init.body), feedbackPayload)
})

test('internal participant options use the authenticated active-users endpoint and validate its response', async () => {
  let requestUrl
  let requestHeaders
  const request = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    fetcher: async (url, init) => {
      requestUrl = String(url)
      requestHeaders = new Headers(init.headers)
      return Response.json({
      items: [{ id: userId, profile_id: null, account_status: 'active' }],
      total: 1,
      limit: 20,
      offset: 0,
      })
    },
    getAccessToken: async () => 'participant-user-token',
    clearSession: async () => {},
  })
  const users = createParticipantUserService((path) => request(path))
  assert.deepEqual(await users.listActiveUsers({ limit: 20, offset: 0 }), {
    items: [{ id: userId, profile_id: null }],
    total: 1,
    limit: 20,
    offset: 0,
  })
  assert.equal(requestUrl, 'https://api.example.test/api/v1/users?limit=20&offset=0&account_status=active')
  assert.equal(requestHeaders.get('Authorization'), 'Bearer participant-user-token')
  await assert.rejects(
    createParticipantUserService(async () => ({
      items: [{ id: userId, profile_id: null, account_status: 'suspended' }],
      total: 1,
      limit: 20,
      offset: 0,
    })).listActiveUsers(),
    /supported API format/,
  )
})

test('interview API and feedback errors retain status and never expose backend internals', async () => {
  for (const status of [401, 403, 404, 422, 500]) {
    const request = createApiClient({
      baseUrl: 'https://api.example.test/api/v1',
      fetcher: async () => Response.json({
        error: {
          code: 'api_error',
          message: 'Internal database detail',
          details: status === 422 ? [{ location: ['body', 'scheduled_start'], message: 'invalid datetime', input: 'secret' }] : undefined,
        },
      }, { status }),
      getAccessToken: async () => 'interview-access-token',
      clearSession: async () => {},
    })
    const api = createRecruitmentReadService(request)
    await assert.rejects(api.getInterview(interviewId), (error) => error instanceof ApiRequestError && error.status === status)
  }
  assert.equal(getInterviewMutationErrorMessage(new ApiRequestError(403, 'Forbidden')), 'This interview operation is not permitted for this account or participant.')
  const validation = getInterviewMutationErrorMessage(new ApiRequestError(
    422,
    'Request validation failed',
    'validation_error',
    [{ location: ['body', 'scheduled_start'], message: 'must include timezone', input: 'private value' }],
  ))
  assert.equal(validation, 'scheduled_start: must include timezone')
  assert.doesNotMatch(validation, /private value|Internal database detail/)
  const serverError = getInterviewMutationErrorMessage(new ApiRequestError(500, 'Internal database detail'))
  assert.match(serverError, /temporarily unavailable/)
  assert.doesNotMatch(serverError, /Internal database detail/)
})

test('interview screens expose role-aware directory, details, participant, attendance, and RPC-feedback controls', async () => {
  const files = [
    '../src/pages/InterviewDirectoryScreen.tsx',
    '../src/pages/InterviewProfileScreen.tsx',
    '../src/components/InterviewForm.tsx',
    '../src/components/InterviewParticipantsManager.tsx',
    '../src/App.tsx',
  ]
  const sources = await Promise.all(files.map((file) => readFile(new URL(file, import.meta.url), 'utf8')))
  const [directory, profile, form, participants, routes] = sources
  for (const source of [directory, profile, form, participants]) {
    assert.match(source, /LoadingState|Loading/)
    assert.match(source, /ErrorState/)
  }
  assert.match(directory, /listInterviews/)
  assert.match(directory, /interview_status/)
  assert.match(directory, /application_id/)
  assert.match(directory, /PageControls/)
  assert.match(directory, /Refresh/)
  assert.match(directory, /recruitment_officer/)
  assert.match(profile, /getInterview/)
  assert.match(profile, /Edit interview/)
  assert.match(profile, /getApplication/)
  assert.match(form, /createInterview/)
  assert.match(form, /updateInterview/)
  assert.match(form, /interview\?\.interview_number \?\? Number/)
  assert.match(form, /scheduled_end must be after scheduled_start/)
  assert.match(participants, /listInterviewParticipants/)
  assert.match(participants, /createInterviewParticipant/)
  assert.match(participants, /updateInterviewParticipantAttendance/)
  assert.match(participants, /submitInterviewFeedback/)
  assert.match(participants, /did not confirm that feedback was submitted/)
  assert.match(participants, /attendanceStatuses/)
  assert.match(participants, /recommendations/)
  assert.match(participants, /getInterviewMutationErrorMessage/)
  assert.match(routes, /recruitment\/interviews\/:id/)
  assert.doesNotMatch(sources.join('\n'), /deleteInterview|DELETE.*interview/i)
})
