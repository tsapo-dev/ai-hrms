import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'on_leave' | 'holiday' | 'weekend' | 'rest_day'
export interface AttendanceRecord {
  id: string; profile_id: string; attendance_date: string; clock_in: string | null; clock_out: string | null
  clocking_method: 'tap_card' | 'fingerprint' | 'face_recognition' | 'mobile' | 'web' | 'manual'
  attendance_status: AttendanceStatus; late_minutes: number; early_departure_minutes: number; overtime_minutes: number
  correction_status: 'none' | 'pending' | 'approved' | 'rejected'; corrected_at: string | null
  created_at: string; updated_at: string
  employee: { id: string; employee_number: string; first_name: string; surname: string } | null
  current_organisation: { position_id: string; position_title: string | null; sbu_id: string; sbu_name: string | null; cluster_id: string | null; department_id: string; department_name: string | null } | null
}
export interface AttendanceSummary { date_from: string | null; date_to: string | null; total_records: number; by_status: Partial<Record<AttendanceStatus, number>> }
export interface AttendanceFilters { limit?: number; offset?: number; employee_id?: string; date_from?: string; date_to?: string; attendance_status?: AttendanceStatus; sbu_id?: string; cluster_id?: string; department_id?: string }
const statuses = new Set<AttendanceStatus>(['present','absent','late','half_day','on_leave','holiday','weekend','rest_day'])
const methods = new Set(['tap_card','fingerprint','face_recognition','mobile','web','manual'])
const corrections = new Set(['none','pending','approved','rejected'])
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string'
const nullableStr = (v: unknown): v is string | null => v === null || str(v)
function invalid(): ApiRequestError { return new ApiRequestError(502, 'Attendance response did not match the supported API format', 'invalid_response') }
function parseEmployee(value: unknown): AttendanceRecord['employee'] {
  if (value === null) return null
  if (!record(value) || !str(value.id) || !str(value.employee_number) || !str(value.first_name) || !str(value.surname)) throw invalid()
  return value as AttendanceRecord['employee']
}
function parseOrganisation(value: unknown): AttendanceRecord['current_organisation'] {
  if (value === null) return null
  if (!record(value) || !str(value.position_id) || !nullableStr(value.position_title) || !str(value.sbu_id) || !nullableStr(value.sbu_name) ||
    !nullableStr(value.cluster_id) || !str(value.department_id) || !nullableStr(value.department_name)) throw invalid()
  return value as AttendanceRecord['current_organisation']
}
function parseAttendance(value: unknown): AttendanceRecord {
  if (!record(value) || !str(value.id) || !str(value.profile_id) || !str(value.attendance_date) ||
    !(value.clock_in === null || str(value.clock_in)) || !(value.clock_out === null || str(value.clock_out)) ||
    !str(value.clocking_method) || !methods.has(value.clocking_method) || !str(value.attendance_status) || !statuses.has(value.attendance_status as AttendanceStatus) ||
    !Number.isInteger(value.late_minutes) || !Number.isInteger(value.early_departure_minutes) || !Number.isInteger(value.overtime_minutes) ||
    !str(value.correction_status) || !corrections.has(value.correction_status) || !nullableStr(value.corrected_at) || !str(value.created_at) || !str(value.updated_at)) throw invalid()
  return { ...value, employee: parseEmployee(value.employee), current_organisation: parseOrganisation(value.current_organisation) } as unknown as AttendanceRecord
}
function params(filters: AttendanceFilters): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') q.set(key, String(value))
  return q.size ? `?${q}` : ''
}
function parsePage(value: unknown): Page<AttendanceRecord> {
  if (!record(value) || !Array.isArray(value.items) || !Number.isInteger(value.total) || !Number.isInteger(value.limit) || !Number.isInteger(value.offset)) throw invalid()
  return { items: value.items.map(parseAttendance), total: value.total as number, limit: value.limit as number, offset: value.offset as number }
}
function parseSummary(value: unknown): AttendanceSummary {
  if (!record(value) || !(value.date_from === null || str(value.date_from)) || !(value.date_to === null || str(value.date_to)) || !Number.isInteger(value.total_records) || !record(value.by_status)) throw invalid()
  for (const [key, count] of Object.entries(value.by_status)) if (!statuses.has(key as AttendanceStatus) || !Number.isInteger(count)) throw invalid()
  return value as unknown as AttendanceSummary
}
type Getter = (path: string) => Promise<unknown>
export function createAttendanceReadService(get: Getter = apiFetch) {
  return {
    listAttendance: async (filters: AttendanceFilters = {}) => parsePage(await get(`attendance${params(filters)}`)),
    getAttendance: async (id: string) => parseAttendance(await get(`attendance/${encodeURIComponent(id)}`)),
    getAttendanceSummary: async (filters: Omit<AttendanceFilters, 'limit' | 'offset' | 'attendance_status'> = {}) => parseSummary(await get(`attendance/summary${params(filters)}`)),
  }
}
const service = createAttendanceReadService()
export const { listAttendance, getAttendance, getAttendanceSummary } = service
