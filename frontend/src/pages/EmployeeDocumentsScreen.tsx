import { useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import { useCurrentUser } from '../auth/useCurrentUser'
import { ApiRequestError } from '../services/api'
import { listEmployees, type Employee } from '../services/employees'
import {
  getDocumentSignedUrl,
  listDocuments,
  uploadDocument,
  type EmployeeDocument,
} from '../services/documents'
import type { Page } from '../services/organisation'

const PAGE_SIZE = 20
const EMPLOYEE_PAGE_SIZE = 100
const MAX_FILE_BYTES = 10 * 1024 * 1024

async function loadVisibleEmployees(): Promise<Employee[]> {
  const employees: Employee[] = []
  let offset = 0
  while (true) {
    const page: Page<Employee> = await listEmployees({ limit: EMPLOYEE_PAGE_SIZE, offset })
    employees.push(...page.items)
    offset += page.limit
    if (offset >= page.total || page.items.length === 0) break
  }
  return employees
}

function documentError(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return 'Your sign-in has expired. Sign in again to continue.'
    if (error.status === 403 && error.message === 'Document storage access is not permitted') {
      return 'Supabase Storage denied access. Apply the employee-documents Storage policies and retry.'
    }
    if (error.status === 403) return 'Your account or organisational scope does not permit this document operation.'
    if (error.status === 404) return 'The employee or document was not found or is not accessible.'
    if (error.status === 413) return 'Documents must be 10 MB or smaller.'
    if (error.status === 415) return 'Only valid PDF, JPEG, or PNG files are accepted.'
    if (error.status === 422) return 'Review the document type, dates, employee, and selected file.'
    if (error.status >= 500) return 'The document service is temporarily unavailable. Try again shortly.'
  }
  return 'The document service could not be reached. Check your connection and try again.'
}

function formatFileSize(size: number | null): string {
  if (size === null) return '—'
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function employeeName(employee: EmployeeDocument['employee']): string {
  if (!employee) return 'Employee profile'
  return [employee.first_name, employee.other_names, employee.surname].filter(Boolean).join(' ')
}

export default function EmployeeDocumentsScreen() {
  const { state: currentUserState } = useCurrentUser()
  const canUpload = currentUserState.status === 'ready' &&
    currentUserState.data.roles.some((role) =>
      ['super_administrator', 'hr_manager', 'hr_officer'].includes(role.role_code),
    )
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [uploadError, setUploadError] = useState('')
  const [uploadSuccess, setUploadSuccess] = useState('')
  const [downloadError, setDownloadError] = useState('')
  const [fallbackUrl, setFallbackUrl] = useState<{ url: string; fileName: string } | null>(null)
  const [openingId, setOpeningId] = useState('')
  const queryClient = useQueryClient()

  const documentsQuery = useQuery({
    queryKey: ['employee-documents', offset, search],
    queryFn: () => listDocuments({
      limit: PAGE_SIZE,
      offset,
      search: search.trim() || undefined,
    }),
    retry: false,
  })
  const employeesQuery = useQuery({
    queryKey: ['employee-document-upload-employees'],
    queryFn: loadVisibleEmployees,
    enabled: canUpload,
    retry: false,
  })
  const uploadMutation = useMutation({
    mutationFn: uploadDocument,
    onSuccess: async (document) => {
      await queryClient.invalidateQueries({ queryKey: ['employee-documents'] })
      setUploadSuccess(`${document.file_name} uploaded and queued for verification.`)
      setUploadError('')
    },
  })

  function updateSearch(value: string) {
    setSearch(value)
    setOffset(0)
  }

  function submitUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setUploadError('')
    setUploadSuccess('')
    const formData = new FormData(event.currentTarget)
    const file = formData.get('file')
    if (!(file instanceof File)) {
      setUploadError('Choose a document file to upload.')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError('Documents must be 10 MB or smaller.')
      return
    }
    const issueDate = String(formData.get('issue_date') ?? '')
    const expiryDate = String(formData.get('expiry_date') ?? '')
    if (issueDate && expiryDate && expiryDate < issueDate) {
      setUploadError('Expiry date cannot be before issue date.')
      return
    }
    const title = String(formData.get('document_title') ?? '').trim()
    uploadMutation.mutate({
      profile_id: String(formData.get('profile_id') ?? ''),
      document_type: String(formData.get('document_type') ?? '').trim(),
      document_title: title || undefined,
      issue_date: issueDate || undefined,
      expiry_date: expiryDate || undefined,
      file,
    })
  }

  async function openDocument(document: EmployeeDocument, download: boolean) {
    setDownloadError('')
    setFallbackUrl(null)
    setOpeningId(document.id)
    const popup = window.open('about:blank', '_blank')
    try {
      const signed = await getDocumentSignedUrl(document.id, download)
      if (popup) {
        popup.opener = null
        popup.location.replace(signed.url)
      } else {
        setFallbackUrl({ url: signed.url, fileName: signed.file_name })
      }
    } catch (error) {
      popup?.close()
      setDownloadError(documentError(error))
    } finally {
      setOpeningId('')
    }
  }

  const fieldClass = 'mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700'
  const labelClass = 'block text-sm font-medium'

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold">Employee Documents</h1>
        <p className="mt-1 text-sm text-slate-500">Private employee documents visible within your database-authorised scope.</p>
      </div>

      {canUpload && <section className="mb-5 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]">
        <h2 className="mb-3 font-semibold">Upload employee document</h2>
        {employeesQuery.isPending ? <LoadingState label="Loading employees available to your account…" /> : employeesQuery.isError ? <ErrorState error={employeesQuery.error} onRetry={() => void employeesQuery.refetch()} /> : employeesQuery.data.length === 0 ? <EmptyState message="No employee profiles are available for document upload." /> : <form onSubmit={submitUpload} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>Employee *
              <select className={fieldClass} name="profile_id" required defaultValue="">
                <option value="">Select an employee</option>
                {employeesQuery.data.map((employee) => <option key={employee.id} value={employee.id}>
                  {employee.employee_number} — {[employee.first_name, employee.other_names, employee.surname].filter(Boolean).join(' ')}
                </option>)}
              </select>
            </label>
            <label className={labelClass}>Document type *
              <input className={fieldClass} name="document_type" maxLength={60} required />
            </label>
            <label className={labelClass}>Title
              <input className={fieldClass} name="document_title" maxLength={200} />
            </label>
            <label className={labelClass}>Issue date
              <input className={fieldClass} name="issue_date" type="date" />
            </label>
            <label className={labelClass}>Expiry date
              <input className={fieldClass} name="expiry_date" type="date" />
            </label>
            <label className={labelClass}>File *
              <input
                className={`${fieldClass} pt-2`}
                name="file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                required
              />
            </label>
          </div>
          <p className="text-xs text-slate-500">Accepted files: PDF, JPEG, or PNG; maximum 10 MB. Uploads use the employee-documents private bucket and remain subject to Storage RLS.</p>
          {uploadError && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{uploadError}</p>}
          {uploadMutation.isError && <p className="text-sm text-red-700 dark:text-red-300" role="alert">{documentError(uploadMutation.error)}</p>}
          {uploadSuccess && <p className="text-sm text-emerald-700 dark:text-emerald-300" role="status">{uploadSuccess}</p>}
          <div className="flex justify-end">
            <button type="submit" disabled={uploadMutation.isPending || !employeesQuery.data.length} className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {uploadMutation.isPending ? 'Uploading…' : 'Upload document'}
            </button>
          </div>
        </form>}
      </section>}

      <div className="mb-4 flex items-center rounded-lg border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-[#111b2e]">
        <Search size={15} className="text-slate-400" />
        <input
          value={search}
          maxLength={100}
          onChange={(event) => updateSearch(event.target.value)}
          placeholder="Search title, document type, or file name"
          aria-label="Search employee documents"
          className="h-10 w-full bg-transparent px-2 text-sm outline-none"
        />
      </div>

      {downloadError && <p className="mb-3 text-sm text-red-700 dark:text-red-300" role="alert">{downloadError}</p>}
      {fallbackUrl && <p className="mb-3 text-sm" role="status">
        Your browser blocked the new tab. <a className="font-medium text-brand-700 underline dark:text-brand-200" href={fallbackUrl.url} target="_blank" rel="noopener noreferrer">{fallbackUrl.fileName}</a>
      </p>}
      {documentsQuery.isPending ? <LoadingState label="Loading employee documents…" /> : documentsQuery.isError ? <ErrorState error={documentsQuery.error} onRetry={() => void documentsQuery.refetch()} /> : documentsQuery.data.items.length === 0 ? <EmptyState message="No employee documents are available in your authorised scope." /> : <>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800">
                <th className="px-5 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Document</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Expiry</th>
                <th className="px-4 py-3 font-medium">Size</th>
                <th className="px-4 py-3 font-medium">Verification</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>{documentsQuery.data.items.map((document) => <tr key={document.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
              <td className="px-5 py-3">
                <div className="text-sm font-medium">{employeeName(document.employee)}</div>
                <div className="text-xs text-slate-500">{document.employee?.employee_number ?? '—'}</div>
              </td>
              <td className="px-4 py-3">
                <div className="text-sm">{document.document_title || document.file_name}</div>
                <div className="text-xs text-slate-500">Uploaded {new Date(document.uploaded_at).toLocaleDateString()}</div>
              </td>
              <td className="px-4 py-3 text-sm">{document.document_type}</td>
              <td className="px-4 py-3 text-sm">{document.expiry_date ?? '—'}</td>
              <td className="px-4 py-3 text-sm">{formatFileSize(document.file_size)}</td>
              <td className="px-4 py-3 text-sm">{document.verification_status}</td>
              <td className="px-5 py-3 text-right">
                <div className="flex justify-end gap-2">
                  <button type="button" disabled={openingId === document.id} onClick={() => void openDocument(document, false)} className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs disabled:opacity-50 dark:border-slate-700">
                    {openingId === document.id ? 'Opening…' : 'Preview'}
                  </button>
                  <button type="button" disabled={openingId === document.id} onClick={() => void openDocument(document, true)} className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs disabled:opacity-50 dark:border-slate-700">
                    Download
                  </button>
                </div>
              </td>
            </tr>)}</tbody>
          </table>
        </div>
        <PageControls page={documentsQuery.data} onPageChange={setOffset} />
      </>}
    </div>
  )
}
