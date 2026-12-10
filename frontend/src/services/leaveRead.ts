import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'
export interface LeaveRequest {
  id: string; profile_id: string; leave_type: string; start_date: string; end_date: string; leave_days: number | string
  reason: string | null; supporting_document_id: string | null; approval_status: LeaveStatus; approver_id: string | null
  approval_date: string | null; rejection_reason: string | null; created_at: string; updated_at: string
  employee: { id: string; employee_number: string; first_name: string; surname: string } | null
}
export interface LeaveFilters { limit?: number; offset?: number; employee_id?: string; leave_type?: string; approval_status?: LeaveStatus; date_from?: string; date_to?: string; sbu_id?: string; cluster_id?: string; department_id?: string }
const statuses = new Set<LeaveStatus>(['pending','approved','rejected','cancelled'])
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string'
const nullableStr = (v: unknown): v is string | null => v === null || str(v)
function invalid(): ApiRequestError { return new ApiRequestError(502, 'Leave response did not match the supported API format', 'invalid_response') }
function parseEmployee(value: unknown): LeaveRequest['employee'] {
  if (value === null) return null
  if (!record(value) || !str(value.id) || !str(value.employee_number) || !str(value.first_name) || !str(value.surname)) throw invalid()
  return value as LeaveRequest['employee']
}
function parseLeave(value: unknown): LeaveRequest {
  if (!record(value) || !str(value.id) || !str(value.profile_id) || !str(value.leave_type) || !str(value.start_date) || !str(value.end_date) || (!(typeof value.leave_days === 'number' && Number.isFinite(value.leave_days)) && !(typeof value.leave_days === 'string' && /^\d+(?:\.\d+)?$/.test(value.leave_days))) ||
    !nullableStr(value.reason) || !nullableStr(value.supporting_document_id) || !str(value.approval_status) || !statuses.has(value.approval_status as LeaveStatus) ||
    !nullableStr(value.approver_id) || !nullableStr(value.approval_date) || !nullableStr(value.rejection_reason) || !str(value.created_at) || !str(value.updated_at)) throw invalid()
  return { ...value, employee: parseEmployee(value.employee) } as unknown as LeaveRequest
}
function params(filters: LeaveFilters): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') q.set(key, String(value))
  return q.size ? `?${q}` : ''
}
function parsePage(value: unknown): Page<LeaveRequest> {
  if (!record(value) || !Array.isArray(value.items) || !Number.isInteger(value.total) || !Number.isInteger(value.limit) || !Number.isInteger(value.offset)) throw invalid()
  return { items: value.items.map(parseLeave), total: value.total as number, limit: value.limit as number, offset: value.offset as number }
}
type Getter = (path: string) => Promise<unknown>
export function createLeaveReadService(get: Getter = apiFetch) {
  return {
    listLeaveRequests: async (filters: LeaveFilters = {}) => parsePage(await get(`leave-requests${params(filters)}`)),
    listMyLeaveRequests: async (filters: Pick<LeaveFilters, 'limit' | 'offset' | 'leave_type' | 'approval_status' | 'date_from' | 'date_to'> = {}) => parsePage(await get(`leave-requests/me${params(filters)}`)),
    getLeaveRequest: async (id: string) => parseLeave(await get(`leave-requests/${encodeURIComponent(id)}`)),
  }
}
const service = createLeaveReadService()
export const { listLeaveRequests, listMyLeaveRequests, getLeaveRequest } = service
