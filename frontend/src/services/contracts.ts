import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export type ContractType =
  | 'permanent'
  | 'fixed_term'
  | 'temporary'
  | 'casual'
  | 'internship'
  | 'consultancy'
  | 'other'

export type ContractStatus =
  | 'draft'
  | 'active'
  | 'expired'
  | 'terminated'
  | 'renewed'
  | 'cancelled'

export type ContractRenewalStatus =
  | 'not_due'
  | 'upcoming'
  | 'due'
  | 'renewed'
  | 'not_renewed'

export interface ContractEmployee {
  id: string
  employee_number: string
  first_name: string
  other_names: string | null
  surname: string
}

export interface Contract {
  id: string
  profile_id: string
  contract_number: string
  contract_type: ContractType
  start_date: string
  expiry_date: string | null
  probation_start_date: string | null
  probation_end_date: string | null
  renewal_status: ContractRenewalStatus
  notice_period_days: number
  contract_status: ContractStatus
  created_at: string
  updated_at: string
  employee: ContractEmployee | null
}

export type ContractPage = Page<Contract>

export interface ContractListRequest {
  limit?: number
  offset?: number
  search?: string
  profile_id?: string
  contract_status?: ContractStatus
}

export interface ContractCreate {
  profile_id: string
  contract_number: string
  contract_type: ContractType
  start_date: string
  expiry_date?: string
  probation_start_date?: string
  probation_end_date?: string
  notice_period_days?: number
}

type ContractRequest = (path: string, init?: RequestInit) => Promise<unknown>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value))
}

function isNullableDate(value: unknown): value is string | null {
  return value === null || isDate(value)
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function invalidResponse(): ApiRequestError {
  return new ApiRequestError(502, 'The contract response did not match the supported API format', 'invalid_response')
}

function parseEmployee(value: unknown): ContractEmployee {
  if (
    !isRecord(value) ||
    !isUuid(value.id) ||
    typeof value.employee_number !== 'string' ||
    typeof value.first_name !== 'string' ||
    !isNullableString(value.other_names) ||
    typeof value.surname !== 'string'
  ) {
    throw invalidResponse()
  }
  return {
    id: value.id,
    employee_number: value.employee_number,
    first_name: value.first_name,
    other_names: value.other_names,
    surname: value.surname,
  }
}

function parseContract(value: unknown): Contract {
  if (
    !isRecord(value) ||
    !isUuid(value.id) ||
    !isUuid(value.profile_id) ||
    typeof value.contract_number !== 'string' ||
    !['permanent', 'fixed_term', 'temporary', 'casual', 'internship', 'consultancy', 'other']
      .includes(String(value.contract_type)) ||
    !isDate(value.start_date) ||
    !isNullableDate(value.expiry_date) ||
    !isNullableDate(value.probation_start_date) ||
    !isNullableDate(value.probation_end_date) ||
    !['not_due', 'upcoming', 'due', 'renewed', 'not_renewed']
      .includes(String(value.renewal_status)) ||
    !Number.isInteger(value.notice_period_days) ||
    Number(value.notice_period_days) < 0 ||
    !['draft', 'active', 'expired', 'terminated', 'renewed', 'cancelled']
      .includes(String(value.contract_status)) ||
    typeof value.created_at !== 'string' ||
    Number.isNaN(Date.parse(value.created_at)) ||
    typeof value.updated_at !== 'string' ||
    Number.isNaN(Date.parse(value.updated_at)) ||
    !(value.employee === null || isRecord(value.employee))
  ) {
    throw invalidResponse()
  }
  return {
    id: value.id,
    profile_id: value.profile_id,
    contract_number: value.contract_number,
    contract_type: value.contract_type as ContractType,
    start_date: value.start_date,
    expiry_date: value.expiry_date,
    probation_start_date: value.probation_start_date,
    probation_end_date: value.probation_end_date,
    renewal_status: value.renewal_status as ContractRenewalStatus,
    notice_period_days: value.notice_period_days as number,
    contract_status: value.contract_status as ContractStatus,
    created_at: value.created_at,
    updated_at: value.updated_at,
    employee: value.employee === null ? null : parseEmployee(value.employee),
  }
}

function parsePage(value: unknown): ContractPage {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    !Number.isInteger(value.total) ||
    !Number.isInteger(value.limit) ||
    !Number.isInteger(value.offset)
  ) {
    throw invalidResponse()
  }
  return {
    items: value.items.map(parseContract),
    total: value.total as number,
    limit: value.limit as number,
    offset: value.offset as number,
  }
}

function queryString(parameters: ContractListRequest): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query.size ? `?${query.toString()}` : ''
}

export function createContractService(request: ContractRequest = apiFetch) {
  return {
    async listContracts(parameters: ContractListRequest = {}): Promise<ContractPage> {
      return parsePage(await request(`contracts${queryString(parameters)}`))
    },
    async createContract(payload: ContractCreate): Promise<Contract> {
      return parseContract(await request('contracts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }))
    },
  }
}

const contractService = createContractService()
export const listContracts = contractService.listContracts
export const createContract = contractService.createContract
