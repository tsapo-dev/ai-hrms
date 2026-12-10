import type { ReactNode } from 'react'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState, PageControls } from '../components/ReadOnlyApiState'
import {
  getOrganisationStructure,
  listClusters,
  listDepartments,
  listPositions,
  listSbus,
} from '../services/organisation'

const PAGE_SIZE = 25

function Heading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">Read only</span>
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

function ClustersScreen() {
  const [page, setPage] = usePageOffset()
  const query = useQuery({
    queryKey: ['organisation', 'clusters', page],
    queryFn: () => listClusters({ limit: PAGE_SIZE, offset: page }),
    retry: false,
  })

  return <>
    <Heading title="Clusters" description="Cluster records visible to your account." />
    {query.isPending ? <LoadingState label="Loading clusters…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No clusters are available for this account." /> : <>
      <DataTable columns={['Cluster', 'Code', 'City', 'Country', 'Status']} rows={query.data.items.map((cluster) => [cluster.name, cluster.code, cluster.city ?? '—', cluster.country_code ?? '—', <ActiveLabel key={cluster.id} active={cluster.is_active} />])} />
      <PageControls page={query.data} onPageChange={setPage} />
    </>}
  </>
}

function SbusScreen() {
  const [page, setPage] = usePageOffset()
  const query = useQuery({
    queryKey: ['organisation', 'sbus', page],
    queryFn: () => listSbus({ limit: PAGE_SIZE, offset: page }),
    retry: false,
  })

  return <>
    <Heading title="Strategic Business Units" description="Operating SBUs and their returned cluster relationships." />
    {query.isPending ? <LoadingState label="Loading SBUs…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No SBUs are available for this account." /> : <>
      <DataTable columns={['SBU', 'Code', 'Cluster', 'Status']} rows={query.data.items.map((sbu) => [sbu.name, sbu.code, sbu.cluster_name ?? 'Cluster name unavailable', <ActiveLabel key={sbu.id} active={sbu.is_active} />])} />
      <PageControls page={query.data} onPageChange={setPage} />
    </>}
  </>
}

function DepartmentsScreen() {
  const [page, setPage] = usePageOffset()
  const query = useQuery({
    queryKey: ['organisation', 'departments', page],
    queryFn: () => listDepartments({ limit: PAGE_SIZE, offset: page }),
    retry: false,
  })

  return <>
    <Heading title="Departments" description="Department records returned by the backend. SBU memberships are shown in Organisation Structure where available." />
    {query.isPending ? <LoadingState label="Loading departments…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No departments linked through active SBU relationships are available to this account." /> : <>
      <DataTable columns={['Department', 'Code', 'Description', 'Status']} rows={query.data.items.map((department) => [department.name, department.code, department.description ?? '—', <ActiveLabel key={department.id} active={department.is_active} />])} />
      <PageControls page={query.data} onPageChange={setPage} />
    </>}
  </>
}

function PositionsScreen() {
  const [page, setPage] = usePageOffset()
  const query = useQuery({
    queryKey: ['organisation', 'positions', page],
    queryFn: () => listPositions({ limit: PAGE_SIZE, offset: page }),
    retry: false,
  })

  return <>
    <Heading title="Positions" description="Position records with their returned SBU and department identifiers." />
    {query.isPending ? <LoadingState label="Loading positions…" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data.items.length === 0 ? <EmptyState message="No positions are available for this account." /> : <>
      <DataTable columns={['Position', 'Code', 'SBU ID', 'Department ID', 'Employment category', 'Status']} rows={query.data.items.map((position) => [position.title, position.position_code, <span key={`${position.id}-sbu`} className="break-all text-xs">{position.sbu_id}</span>, <span key={`${position.id}-department`} className="break-all text-xs">{position.department_id}</span>, position.employment_category ?? '—', <ActiveLabel key={position.id} active={position.is_active} />])} />
      <PageControls page={query.data} onPageChange={setPage} />
    </>}
  </>
}

function StructureScreen() {
  const query = useQuery({
    queryKey: ['organisation', 'structure'],
    queryFn: getOrganisationStructure,
    retry: false,
  })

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

function usePageOffset(): [number, (offset: number) => void] {
  const [page, setPage] = useState(0)
  return [page, setPage]
}

export default function OrganisationScreen() {
  const { section = 'clusters' } = useParams()
  if (section === 'sbus') return <SbusScreen />
  if (section === 'departments') return <DepartmentsScreen />
  if (section === 'positions') return <PositionsScreen />
  if (section === 'structure') return <StructureScreen />
  if (section === 'clusters') return <ClustersScreen />
  return <><Heading title="Organisation section unavailable" description="This organisation section is not supported by the current frontend integration." /><EmptyState message="No API request was made for this section." /></>
}
