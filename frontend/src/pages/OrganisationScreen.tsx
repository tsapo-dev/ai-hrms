import type { FormEvent, ReactNode } from 'react'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '../auth/useCurrentUser'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import { getSafeApiErrorMessage } from '../services/apiErrors'
import {
  addDepartmentToSbu,
  createCluster,
  createDepartment,
  createPosition,
  createSbu,
  getOrganisationStructure,
  isActiveSbuDepartmentRelationship,
  listClusters,
  listDepartments,
  listPositions,
  listSbuDepartments,
  listSbus,
  removeDepartmentFromSbu,
  updateCluster,
  updateDepartment,
  updatePosition,
  updateSbu,
  type Department,
  type Page,
} from '../services/organisation'

const PAGE_SIZE = 25
const PICKER_PAGE_SIZE = 100

function Heading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">Supabase-backed</span>
    </div>
  )
}

function DataTable({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]">
      <table className="w-full text-left">
        <thead><tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-slate-800">{columns.map((column) => <th key={column} className="px-5 py-3 font-medium">{column}</th>)}</tr></thead>
        <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex} className="border-b border-slate-100 last:border-0 dark:border-slate-800">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-5 py-3 text-sm">{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

function ActiveLabel({ active }: { active: boolean }) {
  return <span className={`rounded-full px-2 py-1 text-xs ${active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{active ? 'Active' : 'Inactive'}</span>
}

function TextField({
  label,
  name,
  defaultValue,
  required = false,
  maxLength,
  type = 'text',
}: {
  label: string
  name: string
  defaultValue?: string | null
  required?: boolean
  maxLength?: number
  type?: string
}) {
  return <label className="block text-xs text-slate-600 dark:text-slate-300">{label}<input name={name} type={type} required={required} maxLength={maxLength} defaultValue={defaultValue ?? ''} className="mt-1 h-10 w-full rounded-md border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700" /></label>
}

function SelectField({
  label,
  name,
  options,
  defaultValue,
  disabled,
  value,
  onChange,
}: {
  label: string
  name: string
  options: { id: string; label: string }[]
  defaultValue?: string
  disabled?: boolean
  value?: string
  onChange?: (value: string) => void
}) {
  return <label className="block text-xs text-slate-600 dark:text-slate-300">{label}<select name={name} required disabled={disabled} value={value} defaultValue={value === undefined ? defaultValue ?? '' : undefined} onChange={(event) => onChange?.(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950"><option value="" disabled>Select {label.toLowerCase()}</option>{options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
}

class DepartmentLinkFailedError extends Error {}

function FormFeedback({ mutation }: { mutation: { isPending: boolean; isSuccess: boolean; error: unknown } }) {
  if (mutation.isPending) return <p role="status" className="text-sm text-slate-500">Saving changes…</p>
  if (mutation.error instanceof DepartmentLinkFailedError) return <p role="alert" className="text-sm text-red-700 dark:text-red-300">{mutation.error.message}</p>
  if (mutation.error instanceof Error && 'status' in mutation.error && mutation.error.status === 422) {
    return <p role="alert" className="text-sm text-red-700 dark:text-red-300">Review required fields, character limits, and the selected organisation relationships.</p>
  }
  if (mutation.error instanceof Error && 'status' in mutation.error && mutation.error.status === 409) {
    return <p role="alert" className="text-sm text-red-700 dark:text-red-300">A record with these values or relationships already exists.</p>
  }
  if (mutation.error) return <p role="alert" className="text-sm text-red-700 dark:text-red-300">{getSafeApiErrorMessage(mutation.error)}</p>
  if (mutation.isSuccess) return <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">Changes saved.</p>
  return null
}

function SubmitButton({ label, pending }: { label: string; pending: boolean }) {
  return <button type="submit" disabled={pending} className="h-10 rounded-md bg-brand-700 px-4 text-sm font-medium text-white disabled:opacity-60">{pending ? 'Saving…' : label}</button>
}

function usePageOffset(): [number, (offset: number) => void] {
  return useState(0)
}

async function loadAllPages<T>(load: (parameters: { limit: number; offset: number }) => Promise<Page<T>>): Promise<T[]> {
  const first = await load({ limit: PICKER_PAGE_SIZE, offset: 0 })
  const items = [...first.items]
  for (let offset = first.limit; offset < first.total; offset += first.limit) {
    const next = await load({ limit: PICKER_PAGE_SIZE, offset })
    items.push(...next.items)
  }
  return items
}

function useOrganisationPermissions() {
  const { state } = useCurrentUser()
  const roleCodes = state.status === 'ready' ? state.data.roles.map((role) => role.role_code) : []
  const superAdmin = roleCodes.includes('super_administrator')
  const hrManager = roleCodes.includes('hr_manager')
  return {
    superAdmin,
    canManageSbu: superAdmin || hrManager,
    canManageMembershipsAndPositions: superAdmin || hrManager,
  }
}

function useRefreshOrganisation() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['organisation'] })
}

function ClustersScreen() {
  const [page, setPage] = usePageOffset()
  const [editing, setEditing] = useState<string | null>(null)
  const query = useQuery({ queryKey: ['organisation', 'clusters', page], queryFn: () => listClusters({ limit: PAGE_SIZE, offset: page }), retry: false })
  const refresh = useRefreshOrganisation()
  const permissions = useOrganisationPermissions()
  const create = useMutation({ mutationFn: createCluster, onSuccess: refresh })
  const edit = useMutation({ mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateCluster>[1] }) => updateCluster(id, payload), onSuccess: refresh })

  function submit(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = {
      name: String(form.get('name') ?? '').trim(),
      code: String(form.get('code') ?? '').trim(),
      city: String(form.get('city') ?? '').trim() || null,
      country_code: String(form.get('country_code') ?? '').trim().toUpperCase() || null,
      description: String(form.get('description') ?? '').trim() || null,
      address: String(form.get('address') ?? '').trim() || null,
    }
    if (id) {
      edit.mutate({ id, payload })
      setEditing(null)
    } else create.mutate(payload)
  }

  return <>
    <Heading title="Clusters" description="Create and manage the organisation’s top-level clusters." />
    {permissions.superAdmin && <form onSubmit={(event) => submit(event)} className="mb-5 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800 dark:bg-[#111b2e]">
      <TextField label="Cluster name" name="name" required maxLength={150} />
      <TextField label="Code" name="code" required maxLength={30} />
      <TextField label="City" name="city" maxLength={100} />
      <TextField label="Country code (2 letters)" name="country_code" maxLength={2} />
      <TextField label="Description" name="description" />
      <TextField label="Address" name="address" />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3"><SubmitButton label="Create cluster" pending={create.isPending} /><FormFeedback mutation={create} /><FormFeedback mutation={edit} /></div>
    </form>}
    {query.isPending ? <LoadingState label="Loading clusters…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No clusters are available for this account." /> : <>
      <DataTable columns={['Cluster', 'Code', 'City', 'Country', 'Status', ...(permissions.superAdmin ? ['Actions'] : [])]} rows={query.data.items.map((cluster) => [
        editing === cluster.id && permissions.superAdmin
          ? <form key={`${cluster.id}-edit`} onSubmit={(event) => submit(event, cluster.id)} className="grid min-w-64 gap-2"><TextField label="Name" name="name" defaultValue={cluster.name} required maxLength={150} /><TextField label="Code" name="code" defaultValue={cluster.code} required maxLength={30} /><TextField label="City" name="city" defaultValue={cluster.city} maxLength={100} /><TextField label="Country code" name="country_code" defaultValue={cluster.country_code} maxLength={2} /><TextField label="Description" name="description" defaultValue={cluster.description} /><TextField label="Address" name="address" defaultValue={cluster.address} /><div className="flex gap-2"><SubmitButton label="Save" pending={edit.isPending} /><button type="button" onClick={() => setEditing(null)} className="text-sm text-slate-500">Cancel</button></div></form>
          : cluster.name,
        cluster.code,
        cluster.city ?? '—',
        cluster.country_code ?? '—',
        <ActiveLabel key={`${cluster.id}-status`} active={cluster.is_active} />,
        ...(permissions.superAdmin ? [<div key={`${cluster.id}-actions`} className="flex gap-2"><button onClick={() => setEditing(editing === cluster.id ? null : cluster.id)} className="text-sm text-brand-700">{editing === cluster.id ? 'Close editor' : 'Edit'}</button><button onClick={() => edit.mutate({ id: cluster.id, payload: { is_active: !cluster.is_active } })} disabled={edit.isPending} className="text-sm text-brand-700">{cluster.is_active ? 'Deactivate' : 'Reactivate'}</button></div>] : []),
      ])} />
      <PageControls page={query.data} onPageChange={setPage} />
    </>}
  </>
}

function SbusScreen() {
  const [page, setPage] = usePageOffset()
  const [editing, setEditing] = useState<string | null>(null)
  const query = useQuery({ queryKey: ['organisation', 'sbus', page], queryFn: () => listSbus({ limit: PAGE_SIZE, offset: page }), retry: false })
  const clusters = useQuery({ queryKey: ['organisation', 'cluster-options'], queryFn: () => loadAllPages((parameters) => listClusters(parameters)), retry: false })
  const refresh = useRefreshOrganisation()
  const permissions = useOrganisationPermissions()
  const create = useMutation({ mutationFn: createSbu, onSuccess: refresh })
  const edit = useMutation({ mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateSbu>[1] }) => updateSbu(id, payload), onSuccess: refresh })
  const clusterOptions = (clusters.data ?? []).map((cluster) => ({ id: cluster.id, label: `${cluster.name} (${cluster.code})` }))

  function submit(event: FormEvent<HTMLFormElement>, id?: string, clusterMoveAllowed = true) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload: Parameters<typeof createSbu>[0] = {
      cluster_id: String(form.get('cluster_id') ?? ''),
      name: String(form.get('name') ?? '').trim(),
      code: String(form.get('code') ?? '').trim(),
      description: String(form.get('description') ?? '').trim() || null,
    }
    if (id && !clusterMoveAllowed) delete (payload as Partial<typeof payload>).cluster_id
    if (id) {
      edit.mutate({ id, payload })
      setEditing(null)
    } else create.mutate(payload)
  }

  return <>
    <Heading title="Strategic Business Units" description="Each SBU belongs to exactly one cluster." />
    {permissions.superAdmin && (clusters.isPending ? <LoadingState label="Loading clusters for SBU setup…" /> : clusters.isError ? <ErrorState error={clusters.error} onRetry={() => void clusters.refetch()} /> : <form onSubmit={(event) => submit(event)} className="mb-5 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-[#111b2e]">
      <SelectField label="Cluster" name="cluster_id" options={clusterOptions} />
      <TextField label="SBU name" name="name" required maxLength={150} />
      <TextField label="Code" name="code" required maxLength={30} />
      <TextField label="Description" name="description" />
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4"><SubmitButton label="Create SBU" pending={create.isPending} /><FormFeedback mutation={create} /><FormFeedback mutation={edit} /></div>
    </form>)}
    {query.isPending ? <LoadingState label="Loading SBUs…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No SBUs are available for this account." /> : <>
      <DataTable columns={['SBU', 'Code', 'Cluster', 'Status', ...(permissions.canManageSbu ? ['Actions'] : [])]} rows={query.data.items.map((sbu) => [
        editing === sbu.id && permissions.canManageSbu
          ? <form key={`${sbu.id}-edit`} onSubmit={(event) => submit(event, sbu.id, permissions.superAdmin)} className="grid min-w-64 gap-2"><SelectField label="Cluster" name="cluster_id" options={clusterOptions} defaultValue={sbu.cluster_id} disabled={!permissions.superAdmin} /><TextField label="Name" name="name" defaultValue={sbu.name} required maxLength={150} /><TextField label="Code" name="code" defaultValue={sbu.code} required maxLength={30} /><TextField label="Description" name="description" defaultValue={sbu.description} /><div className="flex gap-2"><SubmitButton label="Save" pending={edit.isPending} /><button type="button" onClick={() => setEditing(null)} className="text-sm text-slate-500">Cancel</button></div></form>
          : sbu.name,
        sbu.code,
        sbu.cluster_name ?? 'Cluster name unavailable',
        <ActiveLabel key={`${sbu.id}-status`} active={sbu.is_active} />,
        ...(permissions.canManageSbu ? [<div key={`${sbu.id}-actions`} className="flex gap-2"><button onClick={() => setEditing(editing === sbu.id ? null : sbu.id)} className="text-sm text-brand-700">{editing === sbu.id ? 'Close editor' : 'Edit'}</button><button onClick={() => edit.mutate({ id: sbu.id, payload: { is_active: !sbu.is_active } })} disabled={edit.isPending} className="text-sm text-brand-700">{sbu.is_active ? 'Deactivate' : 'Reactivate'}</button></div>] : []),
      ])} />
      <PageControls page={query.data} onPageChange={setPage} />
    </>}
  </>
}

function DepartmentsScreen() {
  const [page, setPage] = usePageOffset()
  const [editing, setEditing] = useState<string | null>(null)
  const query = useQuery({ queryKey: ['organisation', 'departments', page], queryFn: () => listDepartments({ limit: PAGE_SIZE, offset: page }), retry: false })
  const sbus = useQuery({ queryKey: ['organisation', 'sbu-options'], queryFn: () => loadAllPages((parameters) => listSbus(parameters)), retry: false })
  const refresh = useRefreshOrganisation()
  const permissions = useOrganisationPermissions()
  const create = useMutation({
    mutationFn: async (payload: { department: Parameters<typeof createDepartment>[0]; sbuId: string }) => {
      const department = await createDepartment(payload.department)
      try {
        await addDepartmentToSbu(payload.sbuId, department.id)
      } catch {
        throw new DepartmentLinkFailedError('Department was created, but linking it to the selected SBU failed. Contact an administrator before retrying.')
      }
      return department
    },
    onSuccess: refresh,
  })
  const edit = useMutation({ mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateDepartment>[1] }) => updateDepartment(id, payload), onSuccess: refresh })
  const options = (sbus.data ?? []).map((sbu) => ({ id: sbu.id, label: `${sbu.name} (${sbu.code})` }))

  function submit(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const code = String(form.get('code') ?? '').trim()
    const description = String(form.get('description') ?? '').trim() || null
    if (id) {
      edit.mutate({ id, payload: { name, code, description } })
      setEditing(null)
    } else create.mutate({ department: { name, code, description }, sbuId: String(form.get('sbu_id') ?? '') })
  }

  return <>
    <Heading title="Departments" description="Departments can be shared across SBUs. New departments are linked to an SBU as part of setup." />
    {permissions.superAdmin && (sbus.isPending ? <LoadingState label="Loading SBUs for department setup…" /> : sbus.isError ? <ErrorState error={sbus.error} onRetry={() => void sbus.refetch()} /> : <form onSubmit={(event) => submit(event)} className="mb-5 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-[#111b2e]">
      <SelectField label="Link to SBU" name="sbu_id" options={options} />
      <TextField label="Department name" name="name" required maxLength={150} />
      <TextField label="Code" name="code" required maxLength={30} />
      <TextField label="Description" name="description" />
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4"><SubmitButton label="Create and link department" pending={create.isPending} /><FormFeedback mutation={create} /><FormFeedback mutation={edit} /></div>
    </form>)}
    {query.isPending ? <LoadingState label="Loading departments…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No departments linked through active SBU relationships are available to this account." /> : <>
      <DataTable columns={['Department', 'Code', 'Description', 'Status', ...(permissions.superAdmin ? ['Actions'] : [])]} rows={query.data.items.map((department) => [
        editing === department.id && permissions.superAdmin
          ? <form key={`${department.id}-edit`} onSubmit={(event) => submit(event, department.id)} className="grid min-w-64 gap-2"><TextField label="Name" name="name" defaultValue={department.name} required maxLength={150} /><TextField label="Code" name="code" defaultValue={department.code} required maxLength={30} /><TextField label="Description" name="description" defaultValue={department.description} /><div className="flex gap-2"><SubmitButton label="Save" pending={edit.isPending} /><button type="button" onClick={() => setEditing(null)} className="text-sm text-slate-500">Cancel</button></div></form>
          : department.name,
        department.code,
        department.description ?? '—',
        <ActiveLabel key={`${department.id}-status`} active={department.is_active} />,
        ...(permissions.superAdmin ? [<div key={`${department.id}-actions`} className="flex gap-2"><button onClick={() => setEditing(editing === department.id ? null : department.id)} className="text-sm text-brand-700">{editing === department.id ? 'Close editor' : 'Edit'}</button><button onClick={() => edit.mutate({ id: department.id, payload: { is_active: !department.is_active } })} disabled={edit.isPending} className="text-sm text-brand-700">{department.is_active ? 'Deactivate' : 'Reactivate'}</button></div>] : []),
      ])} />
      <PageControls page={query.data} onPageChange={setPage} />
    </>}
  </>
}

function SbuDepartmentsScreen() {
  const [sbuId, setSbuId] = useState('')
  const sbus = useQuery({ queryKey: ['organisation', 'sbu-options'], queryFn: () => loadAllPages((parameters) => listSbus(parameters)), retry: false })
  const departments = useQuery({ queryKey: ['organisation', 'department-options'], queryFn: () => loadAllPages((parameters) => listDepartments(parameters)), retry: false })
  const relations = useQuery({
    queryKey: ['organisation', 'sbu-departments', sbuId],
    queryFn: () => loadAllPages((parameters) => listSbuDepartments(sbuId, parameters)),
    enabled: Boolean(sbuId),
    retry: false,
  })
  const refresh = useRefreshOrganisation()
  const permissions = useOrganisationPermissions()
  const add = useMutation({ mutationFn: ({ sbu, department }: { sbu: string; department: string }) => addDepartmentToSbu(sbu, department), onSuccess: refresh })
  const remove = useMutation({ mutationFn: ({ sbu, department }: { sbu: string; department: string }) => removeDepartmentFromSbu(sbu, department), onSuccess: refresh })
  const activeRelations = (relations.data ?? []).filter((relation) => relation.is_active)
  const relatedIds = new Set(activeRelations.map((relation) => relation.department_id))
  const candidates: Department[] = (departments.data ?? []).filter((department) => !relatedIds.has(department.id))

  return <>
    <Heading title="SBU-department relationships" description="Link shared departments to SBUs. Positions can only use active relationships." />
    {sbus.isPending || departments.isPending ? <LoadingState label="Loading SBUs and departments…" /> : sbus.isError ? <ErrorState error={sbus.error} onRetry={() => void sbus.refetch()} /> : departments.isError ? <ErrorState error={departments.error} onRetry={() => void departments.refetch()} /> : <>
      <div className="mb-4 max-w-xl">
        <SelectField label="SBU" name="selected_sbu" value={sbuId} onChange={setSbuId} options={(sbus.data ?? []).map((sbu) => ({ id: sbu.id, label: `${sbu.name} (${sbu.code})` }))} />
      </div>
      {sbuId && <section className="mb-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]">
        {permissions.canManageMembershipsAndPositions && <form onSubmit={(event) => { event.preventDefault(); const departmentId = String(new FormData(event.currentTarget).get('department_id') ?? ''); add.mutate({ sbu: sbuId, department: departmentId }) }} className="mb-4 flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1"><SelectField label="Department to associate" name="department_id" options={candidates.map((department) => ({ id: department.id, label: `${department.name} (${department.code})` }))} /></div>
          <SubmitButton label="Associate department" pending={add.isPending} />
        </form>}
        <FormFeedback mutation={add} /><FormFeedback mutation={remove} />
        {relations.isPending ? <LoadingState label="Loading SBU relationships…" /> : relations.isError ? <ErrorState error={relations.error} onRetry={() => void relations.refetch()} /> : activeRelations.length === 0 ? <EmptyState message="No active department relationships are set up for this SBU." /> : <DataTable columns={['Department', 'Code', 'Status', ...(permissions.canManageMembershipsAndPositions ? ['Actions'] : [])]} rows={activeRelations.map((relation) => [
          relation.department?.name ?? 'Department unavailable',
          relation.department?.code ?? '—',
          <ActiveLabel key={relation.id} active={relation.is_active} />,
          ...(permissions.canManageMembershipsAndPositions ? [<button key={`${relation.id}-remove`} onClick={() => remove.mutate({ sbu: sbuId, department: relation.department_id })} disabled={remove.isPending} className="text-sm text-brand-700">Remove from this SBU</button>] : []),
        ])} />}
      </section>}
    </>}
    <p className="text-xs text-slate-500">A department is selectable here when it is already linked to at least one active SBU. Newly created departments are linked to an SBU during creation.</p>
  </>
}

function PositionsScreen() {
  const [page, setPage] = usePageOffset()
  const [editing, setEditing] = useState<string | null>(null)
  const [selectedSbu, setSelectedSbu] = useState('')
  const [validationError, setValidationError] = useState('')
  const query = useQuery({ queryKey: ['organisation', 'positions', page], queryFn: () => listPositions({ limit: PAGE_SIZE, offset: page }), retry: false })
  const sbus = useQuery({ queryKey: ['organisation', 'sbu-options'], queryFn: () => loadAllPages((parameters) => listSbus(parameters)), retry: false })
  const relations = useQuery({
    queryKey: ['organisation', 'position-department-options', selectedSbu],
    queryFn: () => loadAllPages((parameters) => listSbuDepartments(selectedSbu, parameters)),
    enabled: Boolean(selectedSbu),
    retry: false,
  })
  const refresh = useRefreshOrganisation()
  const permissions = useOrganisationPermissions()
  const create = useMutation({ mutationFn: createPosition, onSuccess: refresh })
  const edit = useMutation({ mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updatePosition>[1] }) => updatePosition(id, payload), onSuccess: refresh })
  const sbuOptions = (sbus.data ?? []).map((sbu) => ({ id: sbu.id, label: `${sbu.name} (${sbu.code})` }))
  const departmentOptions = (relations.data ?? []).filter((relation) => relation.is_active && relation.department).map((relation) => ({
    id: relation.department_id,
    label: `${relation.department?.name} (${relation.department?.code})`,
  }))

  function submit(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const position_code = String(form.get('position_code') ?? '').trim()
    const description = String(form.get('description') ?? '').trim() || null
    const employment_category = String(form.get('employment_category') ?? '').trim() || null
    if (id) {
      edit.mutate({ id, payload: { title, position_code, description, employment_category } })
      setEditing(null)
    } else {
      const sbu_id = String(form.get('sbu_id') ?? '')
      const department_id = String(form.get('department_id') ?? '')
      if (!isActiveSbuDepartmentRelationship(sbu_id, department_id, relations.data ?? [])) {
        setValidationError('Choose a department actively associated with the selected SBU.')
        return
      }
      setValidationError('')
      create.mutate({ sbu_id, department_id, title, position_code, description, employment_category })
    }
  }

  return <>
    <Heading title="Positions" description="A position belongs to an SBU and only a department actively associated with that SBU." />
    {permissions.canManageMembershipsAndPositions && (sbus.isPending ? <LoadingState label="Loading SBUs for position setup…" /> : sbus.isError ? <ErrorState error={sbus.error} onRetry={() => void sbus.refetch()} /> : <form onSubmit={(event) => submit(event)} className="mb-5 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800 dark:bg-[#111b2e]">
      <SelectField label="SBU" name="sbu_id" value={selectedSbu} onChange={(value) => { setSelectedSbu(value); setValidationError('') }} options={sbuOptions} />
      <label className="block text-xs text-slate-600 dark:text-slate-300">Department within selected SBU<select name="department_id" required disabled={!selectedSbu || relations.isPending || departmentOptions.length === 0} className="mt-1 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950"><option value="">Select an active department relationship</option>{departmentOptions.map((department) => <option key={department.id} value={department.id}>{department.label}</option>)}</select></label>
      <TextField label="Position title" name="title" required maxLength={150} />
      <TextField label="Position code" name="position_code" required maxLength={50} />
      <TextField label="Employment category" name="employment_category" maxLength={50} />
      <TextField label="Description" name="description" />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3"><SubmitButton label="Create position" pending={create.isPending} /><FormFeedback mutation={create} /><FormFeedback mutation={edit} />{validationError && <span role="alert" className="text-sm text-red-700">{validationError}</span>}{relations.isError && <span className="text-sm text-red-700">{getSafeApiErrorMessage(relations.error)}</span>}</div>
    </form>)}
    {query.isPending ? <LoadingState label="Loading positions…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No positions are available for this account." /> : <>
      <DataTable columns={['Position', 'Code', 'SBU ID', 'Department ID', 'Employment category', 'Status', ...(permissions.canManageMembershipsAndPositions ? ['Actions'] : [])]} rows={query.data.items.map((position) => [
        editing === position.id && permissions.canManageMembershipsAndPositions
          ? <form key={`${position.id}-edit`} onSubmit={(event) => submit(event, position.id)} className="grid min-w-64 gap-2"><TextField label="Title" name="title" defaultValue={position.title} required maxLength={150} /><TextField label="Code" name="position_code" defaultValue={position.position_code} required maxLength={50} /><TextField label="Employment category" name="employment_category" defaultValue={position.employment_category} maxLength={50} /><TextField label="Description" name="description" defaultValue={position.description} /><div className="flex gap-2"><SubmitButton label="Save" pending={edit.isPending} /><button type="button" onClick={() => setEditing(null)} className="text-sm text-slate-500">Cancel</button></div></form>
          : position.title,
        position.position_code,
        <span key={`${position.id}-sbu`} className="break-all text-xs">{position.sbu_id}</span>,
        <span key={`${position.id}-department`} className="break-all text-xs">{position.department_id}</span>,
        position.employment_category ?? '—',
        <ActiveLabel key={`${position.id}-status`} active={position.is_active} />,
        ...(permissions.canManageMembershipsAndPositions ? [<div key={`${position.id}-actions`} className="flex gap-2"><button onClick={() => setEditing(editing === position.id ? null : position.id)} className="text-sm text-brand-700">{editing === position.id ? 'Close editor' : 'Edit'}</button><button onClick={() => edit.mutate({ id: position.id, payload: { is_active: !position.is_active } })} disabled={edit.isPending} className="text-sm text-brand-700">{position.is_active ? 'Deactivate' : 'Reactivate'}</button></div>] : []),
      ])} />
      <PageControls page={query.data} onPageChange={setPage} />
    </>}
  </>
}

function StructureScreen() {
  const query = useQuery({ queryKey: ['organisation', 'structure'], queryFn: getOrganisationStructure, retry: false })

  return <>
    <Heading title="Organisation Structure" description="Active cluster, SBU, department and position relationships returned by the backend." />
    {query.isPending ? <LoadingState label="Loading organisation structure…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.clusters.length === 0 ? <EmptyState message="No active organisation structure is available for this account." /> : <div className="space-y-4">
      {query.data.clusters.map((cluster) => <section key={cluster.id} className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]">
        <h2 className="font-semibold">{cluster.name} <span className="ml-2 text-xs font-normal text-slate-500">{cluster.code}</span></h2>
        {cluster.sbus.length === 0 ? <p className="mt-3 text-sm text-slate-500">No active SBUs returned for this cluster.</p> : <div className="mt-4 space-y-3">
          {cluster.sbus.map((sbu) => <div key={sbu.id} className="rounded-md border border-slate-100 p-4 dark:border-slate-800">
            <h3 className="text-sm font-medium">{sbu.name} <span className="ml-1 text-xs font-normal text-slate-500">{sbu.code}</span></h3>
            {sbu.departments.length === 0 ? <p className="mt-2 text-xs text-slate-500">No active department links returned for this SBU.</p> : <div className="mt-3 grid gap-3 md:grid-cols-2">
              {sbu.departments.map((department) => <div key={department.id} className="rounded bg-slate-50 p-3 dark:bg-slate-900">
                <div className="text-sm">{department.name} <span className="text-xs text-slate-500">{department.code}</span></div>
                {department.positions.length ? <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">{department.positions.map((position) => <li key={position.id}>{position.title} · {position.position_code}</li>)}</ul> : <p className="mt-2 text-xs text-slate-500">No active positions returned for this relationship.</p>}
              </div>)}
            </div>}
          </div>)}
        </div>}
      </section>)}
    </div>}
  </>
}

export default function OrganisationScreen() {
  const { section = 'clusters' } = useParams()
  if (section === 'sbus') return <SbusScreen />
  if (section === 'departments') return <DepartmentsScreen />
  if (section === 'sbu-departments') return <SbuDepartmentsScreen />
  if (section === 'positions') return <PositionsScreen />
  if (section === 'structure') return <StructureScreen />
  if (section === 'clusters') return <ClustersScreen />
  return <><Heading title="Organisation section unavailable" description="This organisation section is not supported by the current frontend integration." /><EmptyState message="No API request was made for this section." /></>
}
