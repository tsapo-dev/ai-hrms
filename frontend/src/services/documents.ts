import { ApiRequestError, apiFetch } from './api.ts'
import type { Page } from './organisation.ts'

export type DocumentVerificationStatus = 'pending' | 'verified' | 'rejected' | 'expired'

export interface DocumentEmployee {
  id: string
  employee_number: string
  first_name: string
  other_names: string | null
  surname: string
}

export interface EmployeeDocument {
  id: string
  profile_id: string
  document_type: string
  document_title: string | null
  file_name: string
  mime_type: string | null
  file_size: number | null
  issue_date: string | null
  expiry_date: string | null
  verification_status: DocumentVerificationStatus
  uploaded_at: string
  employee: DocumentEmployee | null
}

export type EmployeeDocumentPage = Page<EmployeeDocument>

export interface DocumentListRequest {
  limit?: number
  offset?: number
  profile_id?: string
  document_type?: string
  search?: string
}

export interface EmployeeDocumentUpload {
  profile_id: string
  document_type: string
  document_title?: string
  issue_date?: string
  expiry_date?: string
  file: File
}

export interface DocumentSignedUrl {
  url: string
  expires_in: number
  file_name: string
  mime_type: string | null
}

type DocumentRequest = (path: string, init?: RequestInit) => Promise<unknown>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isDateOrNull(value: unknown): value is string | null {
  return value === null || (
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
  )
}

function invalidResponse(): ApiRequestError {
  return new ApiRequestError(502, 'The document response did not match the supported API format', 'invalid_response')
}

function parseEmployee(value: unknown): DocumentEmployee {
  if (
    !isRecord(value) || !isUuid(value.id) ||
    typeof value.employee_number !== 'string' || typeof value.first_name !== 'string' ||
    !isNullableString(value.other_names) || typeof value.surname !== 'string'
  ) throw invalidResponse()
  return {
    id: value.id,
    employee_number: value.employee_number,
    first_name: value.first_name,
    other_names: value.other_names,
    surname: value.surname,
  }
}

function parseDocument(value: unknown): EmployeeDocument {
  if (
    !isRecord(value) || !isUuid(value.id) || !isUuid(value.profile_id) ||
    typeof value.document_type !== 'string' || !isNullableString(value.document_title) ||
    typeof value.file_name !== 'string' || !isNullableString(value.mime_type) ||
    !(value.file_size === null || (Number.isInteger(value.file_size) && Number(value.file_size) >= 0)) ||
    !isDateOrNull(value.issue_date) || !isDateOrNull(value.expiry_date) ||
    !['pending', 'verified', 'rejected', 'expired'].includes(String(value.verification_status)) ||
    typeof value.uploaded_at !== 'string' || Number.isNaN(Date.parse(value.uploaded_at)) ||
    !(value.employee === null || isRecord(value.employee))
  ) throw invalidResponse()
  return {
    id: value.id,
    profile_id: value.profile_id,
    document_type: value.document_type,
    document_title: value.document_title,
    file_name: value.file_name,
    mime_type: value.mime_type,
    file_size: value.file_size as number | null,
    issue_date: value.issue_date,
    expiry_date: value.expiry_date,
    verification_status: value.verification_status as DocumentVerificationStatus,
    uploaded_at: value.uploaded_at,
    employee: value.employee === null ? null : parseEmployee(value.employee),
  }
}

function parsePage(value: unknown): EmployeeDocumentPage {
  if (
    !isRecord(value) || !Array.isArray(value.items) ||
    !Number.isInteger(value.total) || !Number.isInteger(value.limit) || !Number.isInteger(value.offset)
  ) throw invalidResponse()
  return {
    items: value.items.map(parseDocument),
    total: value.total as number,
    limit: value.limit as number,
    offset: value.offset as number,
  }
}

function queryString(parameters: DocumentListRequest): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query.size ? `?${query.toString()}` : ''
}

function parseSignedUrl(value: unknown): DocumentSignedUrl {
  if (
    !isRecord(value) || typeof value.url !== 'string' ||
    !Number.isInteger(value.expires_in) || typeof value.file_name !== 'string' ||
    !isNullableString(value.mime_type)
  ) throw invalidResponse()
  return {
    url: value.url,
    expires_in: value.expires_in as number,
    file_name: value.file_name,
    mime_type: value.mime_type,
  }
}

export function createDocumentService(request: DocumentRequest = apiFetch) {
  return {
    async listDocuments(parameters: DocumentListRequest = {}): Promise<EmployeeDocumentPage> {
      return parsePage(await request(`documents${queryString(parameters)}`))
    },
    async uploadDocument(payload: EmployeeDocumentUpload): Promise<EmployeeDocument> {
      const body = new FormData()
      body.append('profile_id', payload.profile_id)
      body.append('document_type', payload.document_type)
      if (payload.document_title) body.append('document_title', payload.document_title)
      if (payload.issue_date) body.append('issue_date', payload.issue_date)
      if (payload.expiry_date) body.append('expiry_date', payload.expiry_date)
      body.append('file', payload.file)
      return parseDocument(await request('documents', { method: 'POST', body }))
    },
    async getDocumentSignedUrl(documentId: string, download = false): Promise<DocumentSignedUrl> {
      const query = download ? '?download=true' : ''
      return parseSignedUrl(await request(`documents/${encodeURIComponent(documentId)}/signed-url${query}`))
    },
  }
}

const documentService = createDocumentService()
export const listDocuments = documentService.listDocuments
export const uploadDocument = documentService.uploadDocument
export const getDocumentSignedUrl = documentService.getDocumentSignedUrl
