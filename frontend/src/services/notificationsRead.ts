import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export interface Notification {
  id: string; notification_type: string; title: string; message: string; reference_table: string | null
  reference_id: string | null; delivery_channel: string; delivery_status: string; is_read: boolean
  read_at: string | null; scheduled_at: string | null; sent_at: string | null; created_at: string; updated_at: string
}
export interface NotificationFilters { limit?: number; offset?: number; is_read?: boolean }
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string'
const nullableStr = (v: unknown): v is string | null => v === null || str(v)
function invalid(): ApiRequestError { return new ApiRequestError(502, 'Notification response did not match the supported API format', 'invalid_response') }
function parseNotification(v: unknown): Notification {
  if (!record(v) || !str(v.id) || !str(v.notification_type) || !str(v.title) || !str(v.message) || !nullableStr(v.reference_table) || !nullableStr(v.reference_id) ||
    !str(v.delivery_channel) || !str(v.delivery_status) || typeof v.is_read !== 'boolean' || !nullableStr(v.read_at) || !nullableStr(v.scheduled_at) ||
    !nullableStr(v.sent_at) || !str(v.created_at) || !str(v.updated_at)) throw invalid()
  return v as unknown as Notification
}
function params(filters: NotificationFilters = {}): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value !== undefined) q.set(key, String(value))
  return q.size ? `?${q}` : ''
}
function parsePage(v: unknown): Page<Notification> {
  if (!record(v) || !Array.isArray(v.items) || !Number.isInteger(v.total) || !Number.isInteger(v.limit) || !Number.isInteger(v.offset)) throw invalid()
  return { items: v.items.map(parseNotification), total: v.total as number, limit: v.limit as number, offset: v.offset as number }
}
type Getter = (path: string) => Promise<unknown>
export function createNotificationReadService(get: Getter = apiFetch) {
  return {
    listNotifications: async (f: NotificationFilters = {}) => parsePage(await get(`notifications${params(f)}`)),
    getUnreadCount: async () => {
      const v = await get('notifications/unread-count')
      if (!record(v) || !Number.isInteger(v.count) || (v.count as number) < 0) throw invalid()
      return v.count as number
    },
    getNotification: async (id: string) => parseNotification(await get(`notifications/${encodeURIComponent(id)}`)),
  }
}
const service = createNotificationReadService()
export const { listNotifications, getUnreadCount, getNotification } = service
