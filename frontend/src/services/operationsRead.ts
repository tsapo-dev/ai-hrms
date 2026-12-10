import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export interface ReportSummary {
  organisation: { clusters: number; sbus: number; departments: number; positions: number }
  employees: { profiles: number }
  recruitment: { candidates: number; vacancies: number; applications: number; interviews: number }
  attendance: number
  leave_requests: number
  scope: string
  limitations: string[]
}
export type EmailConnectionStatus = 'pending' | 'connected' | 'expired' | 'disconnected' | 'error'
export type EmailSyncStatus = 'successful' | 'failed' | 'in_progress'
export interface EmailIntegration {
  id: string; integration_name: string; email_address: string; email_provider: 'gmail' | 'microsoft365'
  mailbox_purpose: string | null; connection_status: EmailConnectionStatus; granted_scopes: unknown[]
  connected_at: string | null; last_sync_at: string | null; last_sync_status: EmailSyncStatus | null
  is_active: boolean; created_at: string; updated_at: string
}
export interface AutomationRule {
  id: string; rule_code: string; rule_name: string; description: string | null; module: string; trigger_type: string
  is_active: boolean; execution_frequency: string | null; last_executed_at: string | null; next_execution_at: string | null
  created_at: string; updated_at: string
}
export interface AutomationLog {
  id: string; automation_rule_id: string | null; rule_code: string | null; execution_status: 'running' | 'succeeded' | 'failed' | 'skipped'
  started_at: string; completed_at: string | null; duration_ms: number | null; records_processed: number; created_at: string
}
export interface OperationFilters { limit?: number; offset?: number; module?: string; is_active?: boolean; execution_status?: AutomationLog['execution_status'] }
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string'
const nullableStr = (v: unknown): v is string | null => v === null || str(v)
const int = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0
function invalid(): ApiRequestError { return new ApiRequestError(502, 'The server response did not match the supported API format', 'invalid_response') }
function parsePage<T>(v: unknown, parse: (item: unknown) => T): Page<T> {
  if (!record(v) || !Array.isArray(v.items) || !int(v.total) || !int(v.limit) || !int(v.offset)) throw invalid()
  return { items: v.items.map(parse), total: v.total, limit: v.limit, offset: v.offset }
}
function parseSummary(v: unknown): ReportSummary {
  const group = (x: unknown, keys: string[]) => record(x) && keys.every((k) => int(x[k]))
  if (!record(v) || !group(v.organisation, ['clusters','sbus','departments','positions']) || !group(v.employees, ['profiles']) ||
    !group(v.recruitment, ['candidates','vacancies','applications','interviews']) || !int(v.attendance) || !int(v.leave_requests) ||
    !str(v.scope) || !Array.isArray(v.limitations) || !v.limitations.every(str)) throw invalid()
  return v as unknown as ReportSummary
}
const emailStatuses = new Set<EmailConnectionStatus>(['pending','connected','expired','disconnected','error'])
const syncStatuses = new Set<EmailSyncStatus>(['successful','failed','in_progress'])
function parseEmail(v: unknown): EmailIntegration {
  if (!record(v) || !str(v.id) || !str(v.integration_name) || !str(v.email_address) || !['gmail','microsoft365'].includes(String(v.email_provider)) ||
    !nullableStr(v.mailbox_purpose) || !str(v.connection_status) || !emailStatuses.has(v.connection_status as EmailConnectionStatus) || !Array.isArray(v.granted_scopes) ||
    !nullableStr(v.connected_at) || !nullableStr(v.last_sync_at) || !(v.last_sync_status === null || (str(v.last_sync_status) && syncStatuses.has(v.last_sync_status as EmailSyncStatus))) ||
    typeof v.is_active !== 'boolean' || !str(v.created_at) || !str(v.updated_at)) throw invalid()
  return v as unknown as EmailIntegration
}
function parseRule(v: unknown): AutomationRule {
  if (!record(v) || !str(v.id) || !str(v.rule_code) || !str(v.rule_name) || !nullableStr(v.description) || !str(v.module) || !str(v.trigger_type) ||
    typeof v.is_active !== 'boolean' || !nullableStr(v.execution_frequency) || !nullableStr(v.last_executed_at) || !nullableStr(v.next_execution_at) || !str(v.created_at) || !str(v.updated_at)) throw invalid()
  return v as unknown as AutomationRule
}
const executionStatuses = new Set(['running','succeeded','failed','skipped'])
function parseLog(v: unknown): AutomationLog {
  if (!record(v) || !str(v.id) || !nullableStr(v.automation_rule_id) || !nullableStr(v.rule_code) || !str(v.execution_status) || !executionStatuses.has(v.execution_status) ||
    !str(v.started_at) || !nullableStr(v.completed_at) || !(v.duration_ms === null || int(v.duration_ms)) || !int(v.records_processed) || !str(v.created_at)) throw invalid()
  return v as unknown as AutomationLog
}
function params(filters: OperationFilters = {}): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') q.set(key, String(value))
  return q.size ? `?${q}` : ''
}
type Getter = (path: string) => Promise<unknown>
export function createOperationsReadService(get: Getter = apiFetch) {
  return {
    getReportSummary: async () => parseSummary(await get('reports/summary')),
    listEmailIntegrations: async (f: OperationFilters = {}) => parsePage(await get(`integrations/email${params(f)}`), parseEmail),
    listAutomationRules: async (f: OperationFilters = {}) => parsePage(await get(`automation/rules${params(f)}`), parseRule),
    listAutomationLogs: async (f: OperationFilters = {}) => parsePage(await get(`automation/logs${params(f)}`), parseLog),
  }
}
const service = createOperationsReadService()
export const { getReportSummary, listEmailIntegrations, listAutomationRules, listAutomationLogs } = service
