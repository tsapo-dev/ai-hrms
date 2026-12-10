import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ApiRequestError } from '../src/services/api.ts'
import { createNotificationReadService } from '../src/services/notificationsRead.ts'
import { createOperationsReadService } from '../src/services/operationsRead.ts'

const report = {
  organisation: { clusters: 0, sbus: 0, departments: 0, positions: 0 }, employees: { profiles: 0 },
  recruitment: { candidates: 0, vacancies: 0, applications: 0, interviews: 0 }, attendance: 0,
  leave_requests: 0, scope: 'Visible rows only', limitations: ['No unsupported calculations'],
}
const notification = {
  id: '11111111-1111-4111-8111-111111111111', notification_type: 'system', title: 'Record title', message: 'Record message',
  reference_table: null, reference_id: null, delivery_channel: 'in_app', delivery_status: 'pending', is_read: false,
  read_at: null, scheduled_at: null, sent_at: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
}
const page = (items, limit = 20, offset = 0) => ({ items, total: items.length, limit, offset })

test('report summary validates and preserves actual zero-valued visible-row counts', async () => {
  const requested = []
  const service = createOperationsReadService(async (path) => { requested.push(path); return report })
  const result = await service.getReportSummary()
  assert.deepEqual(result.organisation, { clusters: 0, sbus: 0, departments: 0, positions: 0 })
  assert.equal(result.employees.profiles, 0)
  assert.equal(result.attendance, 0)
  assert.equal(result.leave_requests, 0)
  assert.deepEqual(requested, ['reports/summary'])
})

test('notification service uses current-account list, unread-count, detail and page filters', async () => {
  const calls = []
  const service = createNotificationReadService(async (path) => {
    calls.push(path)
    if (path === 'notifications/unread-count') return { count: 3 }
    if (path.endsWith(notification.id)) return notification
    return page([notification])
  })
  assert.equal((await service.listNotifications({ limit: 20, offset: 0, is_read: false })).items[0].is_read, false)
  assert.equal(await service.getUnreadCount(), 3)
  assert.equal((await service.getNotification(notification.id)).delivery_channel, 'in_app')
  assert.deepEqual(calls, ['notifications?limit=20&offset=0&is_read=false', 'notifications/unread-count', `notifications/${notification.id}`])
})

test('email integration service returns only the backend metadata fields and pagination', async () => {
  const email = {
    id: notification.id, integration_name: 'Mail metadata', email_address: 'hr@example.test', email_provider: 'gmail',
    mailbox_purpose: null, connection_status: 'connected', granted_scopes: [], connected_at: null, last_sync_at: null,
    last_sync_status: null, is_active: true, created_at: notification.created_at, updated_at: notification.updated_at,
  }
  const service = createOperationsReadService(async (path) => { assert.equal(path, 'integrations/email?limit=20&offset=0'); return page([email]) })
  const result = await service.listEmailIntegrations({ limit: 20, offset: 0 })
  assert.equal(result.items[0].connection_status, 'connected')
  assert.equal(result.items[0].last_sync_status, null)
  assert.deepEqual({ total: result.total, limit: result.limit, offset: result.offset }, { total: 1, limit: 20, offset: 0 })
})

test('automation rules and logs honor their actual supported filters and statuses', async () => {
  const calls = []
  const rule = { id: notification.id, rule_code: 'R-1', rule_name: 'Metadata', description: null, module: 'hr', trigger_type: 'event', is_active: false, execution_frequency: null, last_executed_at: null, next_execution_at: null, created_at: notification.created_at, updated_at: notification.updated_at }
  const log = { id: notification.id, automation_rule_id: null, rule_code: null, execution_status: 'skipped', started_at: notification.created_at, completed_at: null, duration_ms: null, records_processed: 0, created_at: notification.created_at }
  const service = createOperationsReadService(async (path) => { calls.push(path); return path.startsWith('automation/rules') ? page([rule]) : page([log]) })
  assert.equal((await service.listAutomationRules({ limit: 20, offset: 0, module: 'hr', is_active: false })).items[0].is_active, false)
  assert.equal((await service.listAutomationLogs({ limit: 20, offset: 20, execution_status: 'skipped' })).items[0].execution_status, 'skipped')
  assert.deepEqual(calls, ['automation/rules?limit=20&offset=0&module=hr&is_active=false', 'automation/logs?limit=20&offset=20&execution_status=skipped'])
})

test('report, notification, and administrative API failures and malformed responses remain errors', async () => {
  const badReport = createOperationsReadService(async () => ({ ...report, recruitment: {} }))
  await assert.rejects(badReport.getReportSummary(), (error) => error.code === 'invalid_response')
  const badNotifications = createNotificationReadService(async () => ({ items: [], total: 0, limit: '20', offset: 0 }))
  await assert.rejects(badNotifications.listNotifications(), (error) => error.code === 'invalid_response')
  for (const status of [401, 403, 404]) {
    const denied = createNotificationReadService(async () => { throw new ApiRequestError(status, 'private backend detail') })
    await assert.rejects(denied.getNotification(notification.id), (error) => error.status === status)
  }
  const offline = createOperationsReadService(async () => { throw new TypeError('network error') })
  await assert.rejects(offline.listAutomationLogs(), TypeError)
})

test('connected dashboard and administration screens contain no mock records or write requests', async () => {
  const paths = ['../src/pages/Dashboard.tsx', '../src/pages/NotificationsReadScreen.tsx', '../src/pages/AdministrativeReadScreens.tsx']
  const sources = await Promise.all(paths.map((path) => readFile(new URL(path, import.meta.url), 'utf8')))
  for (const source of sources) {
    assert.doesNotMatch(source, /mockData|Illustrative data|mock records/)
    assert.doesNotMatch(source, /(^|[^a-z])fetch\s*\(|apiFetch\([^,]+,\s*\{\s*method:\s*['"](?:POST|PATCH|PUT|DELETE)/i)
    assert.match(source, /isError/)
    assert.match(source, /isPending/)
  }
})
