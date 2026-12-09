import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react'
import { employees } from '../data/mockData'

export default function EmployeeProfile() {
  const { id } = useParams()
  const employee = employees.find(e => e.id === Number(id)) ?? employees[0]
  const [tab, setTab] = useState('Personal Information')
  const tabs = ['Personal Information','Employment Information','Assignments and History','Contracts','Documents','Leave History','Attendance History']

  return (
    <div>
      <Link to="/employees" className="mb-4 inline-flex items-center text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={15} className="mr-1"/>Back to directory</Link>
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111b2e]">
        <div className="flex flex-wrap items-center p-5"><div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-100 text-xl font-bold text-brand-700 dark:bg-brand-900/40 dark:text-brand-100">{employee.avatar}</div><div className="ml-4"><div className="flex items-center"><h1 className="text-xl font-semibold">{employee.name}</h1><span className="ml-2 rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700 dark:bg-emerald-950/40">{employee.status}</span></div><p className="mt-1 text-sm text-slate-500">{employee.title} · {employee.department}</p><div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500"><span className="flex items-center"><Mail size={13} className="mr-1"/>{employee.email}</span><span className="flex items-center"><Phone size={13} className="mr-1"/>{employee.phone}</span><span className="flex items-center"><MapPin size={13} className="mr-1"/>{employee.cluster}</span></div></div><div className="ml-auto mt-4 w-full sm:mt-0 sm:w-auto"><div className="text-right text-xs text-slate-500">Profile completeness</div><div className="mt-1 flex items-center"><div className="h-2 w-32 rounded-full bg-slate-100 dark:bg-slate-700"><div className="h-2 rounded-full bg-brand-500" style={{width:`${employee.completeness}%`}}/></div><span className="ml-2 text-sm font-medium">{employee.completeness}%</span></div></div></div>
        <div className="flex overflow-x-auto border-t border-slate-100 px-3 dark:border-slate-800">{tabs.map(t => <button key={t} onClick={()=>setTab(t)} className={`whitespace-nowrap border-b-2 px-3 py-3 text-xs ${tab===t?'border-brand-600 text-brand-700 dark:text-brand-100':'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}>{t}</button>)}</div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e] lg:col-span-2"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">{tab}</h2><span className="flex items-center text-xs text-slate-400"><ShieldCheck size={14} className="mr-1"/>HR-managed information</span></div>
          {tab === 'Personal Information' ? <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">{[['Full name',employee.name],['Email address',employee.email],['Phone',employee.phone],['Employee status',employee.status],['Employment start',employee.joined],['Preferred cluster',employee.cluster]].map(([k,v])=> <div key={k} className="border-b border-slate-100 pb-3 dark:border-slate-800"><div className="text-xs text-slate-500">{k}</div><div className="mt-1 text-sm">{v}</div></div>)}</div> :
          tab === 'Employment Information' ? <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">{[['Job title',employee.title],['Department',employee.department],['SBU',employee.sbu],['Employment status',employee.status],['Joined',employee.joined],['Manager','Amara Okafor']].map(([k,v])=> <div key={k} className="border-b border-slate-100 pb-3 dark:border-slate-800"><div className="text-xs text-slate-500">{k}</div><div className="mt-1 text-sm">{v}</div></div>)}</div> :
          <div className="rounded-md border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500 dark:border-slate-700">No illustrative {tab.toLowerCase()} records are available for this profile.</div>}
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]"><h2 className="font-semibold">Profile summary</h2><div className="mt-4 space-y-4 text-sm"><div className="flex justify-between"><span className="text-slate-500">Employee ID</span><span>EMP-{String(employee.id).padStart(4,'0')}</span></div><div className="flex justify-between"><span className="text-slate-500">Cluster</span><span>{employee.cluster}</span></div><div className="flex justify-between"><span className="text-slate-500">SBU</span><span>{employee.sbu}</span></div><div className="flex justify-between"><span className="text-slate-500">Joined</span><span>{employee.joined}</span></div></div><div className="mt-5 rounded-md bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">Employee profile changes are restricted to authorised HR staff. This view is read-only for most users.</div></div>
      </div>
    </div>
  )
}
