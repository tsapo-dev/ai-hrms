import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ApiRequestError } from '../src/services/api.ts'
import { createAttendanceReadService } from '../src/services/attendanceRead.ts'
import { createLeaveReadService } from '../src/services/leaveRead.ts'
import { createRecruitmentReadService } from '../src/services/recruitmentRead.ts'

const candidate = {
  id: '11111111-1111-4111-8111-111111111111', candidate_number: 'C-001', first_name: 'Ada', middle_name: null,
  last_name: 'Example', email: null, phone: null, alternative_phone: null, city: null, country_code: null,
  current_employer: null, current_job_title: null, highest_qualification: null, years_of_experience: null,
  candidate_status: 'new', source: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
}
const attendance = {
  id: '22222222-2222-4222-8222-222222222222', profile_id: candidate.id, attendance_date: '2026-02-01',
  clock_in: null, clock_out: null, clocking_method: 'manual', attendance_status: 'present', late_minutes: 0,
  early_departure_minutes: 0, overtime_minutes: 0, correction_status: 'none', corrected_at: null,
  created_at: '2026-02-01T00:00:00Z', updated_at: '2026-02-01T00:00:00Z', employee: null, current_organisation: null,
}
const leave = {
  id: '33333333-3333-4333-8333-333333333333', profile_id: candidate.id, leave_type: 'Annual', start_date: '2026-04-01',
  end_date: '2026-04-02', leave_days: 2, reason: null, supporting_document_id: null, approval_status: 'pending',
  approver_id: null, approval_date: null, rejection_reason: null, created_at: '2026-03-01T00:00:00Z',
  updated_at: '2026-03-01T00:00:00Z', employee: null,
}

test('recruitment uses verified GET paths, pagination, filters, and nullable fields', async () => {
  const calls = []
  const api = createRecruitmentReadService(async (path) => {
    calls.push(path)
    return { items: [candidate], total: 1, limit: 20, offset: 0 }
  })
  const result = await api.listCandidates({ limit: 20, offset: 0, search: 'Ada', candidate_status: 'new' })
  assert.equal(result.items[0].middle_name, null)
  assert.equal(calls[0], 'recruitment/candidates?limit=20&offset=0&search=Ada&candidate_status=new')
  assert.deepEqual({ total: result.total, limit: result.limit, offset: result.offset }, { total: 1, limit: 20, offset: 0 })
})

test('recruitment participant GET exposes existing participant/feedback read contract only', async () => {
  const requested = []
  const participant = { id: candidate.id, interview_id: candidate.id, user_id: null, external_name: 'Panel member', external_email: null, participant_role: 'interviewer', participation_status: 'attended', evaluation_score: null, feedback: null, recommendation: null, evaluation_submitted_at: null, created_at: candidate.created_at, updated_at: candidate.updated_at }
  const api = createRecruitmentReadService(async (path) => { requested.push(path); return { items: [participant], total: 1, limit: 10, offset: 0 } })
  assert.equal((await api.listInterviewParticipants(candidate.id, { limit: 10, offset: 0 })).items[0].feedback, null)
  assert.equal(requested[0], `recruitment/interviews/${candidate.id}/participants?limit=10&offset=0`)
  assert.ok(requested.every((path) => !/^(POST|PATCH|PUT|DELETE)\b/i.test(path)))
})

test('attendance list, detail, filters and summary preserve actual nullable fields', async () => {
  const calls = []
  const api = createAttendanceReadService(async (path) => {
    calls.push(path)
    if (path.includes('/summary')) return { date_from: null, date_to: null, total_records: 1, by_status: { present: 1 } }
    if (path === `attendance/${attendance.id}`) return attendance
    return { items: [attendance], total: 1, limit: 20, offset: 0 }
  })
  assert.equal((await api.listAttendance({ limit: 20, offset: 0, employee_id: attendance.profile_id, date_from: '2026-02-01' })).items[0].clock_in, null)
  assert.equal((await api.getAttendance(attendance.id)).current_organisation, null)
  assert.equal((await api.getAttendanceSummary({ date_from: '2026-02-01' })).by_status.present, 1)
  assert.deepEqual(calls, [`attendance?limit=20&offset=0&employee_id=${attendance.profile_id}&date_from=2026-02-01`, `attendance/${attendance.id}`, 'attendance/summary?date_from=2026-02-01'])
})

test('leave list, own-list and detail use only read endpoints and preserve nullable fields', async () => {
  const calls = []
  const api = createLeaveReadService(async (path) => {
    calls.push(path)
    if (path === `leave-requests/${leave.id}`) return leave
    return { items: [leave], total: 1, limit: 20, offset: 0 }
  })
  assert.equal((await api.listLeaveRequests({ limit: 20, offset: 0, approval_status: 'pending', date_from: '2026-01-01' })).items[0].reason, null)
  assert.equal((await api.listMyLeaveRequests({ limit: 20, offset: 0 })).items[0].employee, null)
  assert.equal((await api.getLeaveRequest(leave.id)).rejection_reason, null)
  assert.deepEqual(calls, ['leave-requests?limit=20&offset=0&approval_status=pending&date_from=2026-01-01', 'leave-requests/me?limit=20&offset=0', `leave-requests/${leave.id}`])
})

test('RLS and network failures and malformed responses are not converted into empty lists', async () => {
  for (const status of [401, 403, 404]) {
    const api = createRecruitmentReadService(async () => { throw new ApiRequestError(status, 'private details') })
    await assert.rejects(api.listVacancies(), (error) => error.status === status)
  }
  const malformed = createLeaveReadService(async () => ({ items: 'bad', total: 0, limit: 20, offset: 0 }))
  await assert.rejects(malformed.listLeaveRequests(), (error) => error.code === 'invalid_response')
  const unavailable = createAttendanceReadService(async () => { throw new TypeError('network error') })
  await assert.rejects(unavailable.listAttendance(), TypeError)
})

test('integrated screens have no mock fallback and expose no write API requests', async () => {
  const paths = ['../src/pages/RecruitmentReadScreen.tsx', '../src/pages/AttendanceReadScreen.tsx', '../src/pages/LeaveReadScreen.tsx']
  const sources = await Promise.all(paths.map((path) => readFile(new URL(path, import.meta.url), 'utf8')))
  for (const source of sources) {
    assert.doesNotMatch(source, /mockData|(^|[^a-z])fetch\s*\(|apiFetch\([^,]+,\s*\{\s*method:\s*['"](?:POST|PATCH|PUT|DELETE)/i)
    assert.match(source, /isError/)
    assert.match(source, /isPending/)
    assert.match(source, /EmptyState/)
  }
})
