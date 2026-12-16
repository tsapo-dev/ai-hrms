import { apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export interface ActiveParticipantUser {
  id: string
  profile_id: string | null
}

type UserRequest = (path: string) => Promise<unknown>
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const invalidResponse = () => new Error('The active-user response did not match the supported API format')

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parsePage(value: unknown): Page<ActiveParticipantUser> {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    !Number.isInteger(value.total) ||
    !Number.isInteger(value.limit) ||
    !Number.isInteger(value.offset)
  ) {
    throw invalidResponse()
  }
  const items = value.items.map((item): ActiveParticipantUser => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      !uuidPattern.test(item.id) ||
      !(item.profile_id === null || (typeof item.profile_id === 'string' && uuidPattern.test(item.profile_id))) ||
      item.account_status !== 'active'
    ) {
      throw invalidResponse()
    }
    return { id: item.id, profile_id: item.profile_id }
  })
  return {
    items,
    total: value.total as number,
    limit: value.limit as number,
    offset: value.offset as number,
  }
}

export function createParticipantUserService(request: UserRequest = apiFetch) {
  return {
    listActiveUsers: async ({ limit = 50, offset = 0 }: { limit?: number; offset?: number } = {}) => {
      const query = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
        account_status: 'active',
      })
      return parsePage(await request(`users?${query}`))
    },
  }
}

export const { listActiveUsers } = createParticipantUserService()
