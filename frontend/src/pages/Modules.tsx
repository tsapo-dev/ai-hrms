import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  AlertTriangle, LockKeyhole, Plus, Search,
} from 'lucide-react'
import OrganisationScreen from './OrganisationScreen'
import RecruitmentReadScreen from './RecruitmentReadScreen'
import AttendanceReadScreen from './AttendanceReadScreen'
import LeaveReadScreen from './LeaveReadScreen'
import NotificationsReadScreen from './NotificationsReadScreen'
import { AutomationReadScreen, EmailIntegrationsReadScreen } from './AdministrativeReadScreens'

function PageHeader({ title, description, action }: { title: string; description: string; action?: string }) {
  return <div className="mb-5 flex items-end justify-between gap-3"><div><h1 className="text-2xl font-semibold">{title}</h1><p className="mt-1 text-sm text-slate-500">{description}</p></div>{action && <button className="flex h-10 items-center rounded-md bg-brand-700 px-4 text-sm font-medium text-white"><Plus size={16} className="mr-2"/>{action}</button>}</div>
}

function Table({ columns, rows }: { columns: string[]; rows: (string | number)[][] }) {
  return <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111b2e]"><table className="w-full text-left"><thead><tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-slate-800">{columns.map(c=><th key={c} className="px-5 py-3 font-medium">{c}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i} className="border-b border-slate-100 last:border-0 dark:border-slate-800">{row.map((cell,j)=><td key={j} className="px-5 py-3 text-sm">{j===row.length-1 ? <span className="rounded-full bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">{cell}</span> : cell}</td>)}</tr>)}</tbody></table></div>
}

function SearchToolbar({ placeholder = 'Search records...' }: { placeholder?: string }) {
  return <div className="mb-3 flex gap-2"><div className="flex h-9 flex-1 items-center rounded-md border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-[#111b2e]"><Search size={15} className="text-slate-400"/><input placeholder={placeholder} className="h-full w-full bg-transparent px-2 text-sm outline-none"/></div><button className="rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700">Filters</button></div>
}

function Organisation() {
  return <OrganisationScreen />
}

function Contracts() {
  return <><PageHeader title="Contracts" description="Contract directory and upcoming expirations" action="Create contract"/><SearchToolbar placeholder="Search contracts..."/><Table columns={['Employee','Contract','Start date','End date','Status']} rows={[['Amara Okafor','Permanent','14 Mar 2018','—','Active'],['Daniel Mensah','Fixed term','02 Jun 2023','02 Jun 2027','Active'],['Grace Ncube','Fixed term','28 Aug 2024','28 Feb 2027','Expiring']]}/></>
}

function Documents() {
  return <><PageHeader title="Employee Documents" description="Private, access-controlled employee records" action="Upload document"/><div className="mb-3 flex items-center rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30"><LockKeyhole size={16} className="mr-2"/>Employee documents are private and access-controlled. Preview availability depends on authorised HR permissions.</div><SearchToolbar placeholder="Search documents..."/><Table columns={['Employee','Document','Category','Expiry','Status']} rows={[['Amara Okafor','Employment Contract','Contract','—','Private'],['Daniel Mensah','Professional Certificate','Qualification','12 Jun 2028','Private'],['Grace Ncube','Right to Work','Compliance','28 Feb 2027','Expiring']]}/></>
}

function Assignments() {
  return <><PageHeader title="Employee Assignments" description="Position, reporting line and location assignments" action="Create assignment"/><SearchToolbar/><Table columns={['Employee','Position','Department','Location','Status']} rows={[['Amara Okafor','Head of Human Resources','Human Resources','Lagos HQ','Active'],['Daniel Mensah','Senior Finance Manager','Finance','Accra','Active'],['Michael Adeyemi','IT Infrastructure Analyst','Technology','Lagos HQ','Active']]}/></>
}

function Administration() {
  const { section } = useParams()
  if (section === 'notifications') return <NotificationsReadScreen />
  if (section === 'integrations') return <EmailIntegrationsReadScreen />
  if (section === 'rules' || section === 'logs') return <AutomationReadScreen section={section} />
  const configs: Record<string,{title:string;description:string;action:string;columns:string[];rows:(string|number)[][]}> = {
    users:{title:'Users',description:'System accounts and account status',action:'Invite user',columns:['User','Role','Department','Status'],rows:[['Amara Okafor','HR Administrator','Human Resources','Active'],['Daniel Mensah','Finance Approver','Finance','Active'],['Michael Adeyemi','IT Support','Technology','Active']]},
    roles:{title:'Roles and Permissions',description:'Role-based access and permission matrix',action:'Create role',columns:['Role','Users','Scope','Status'],rows:[['HR Administrator','8','Workforce','Active'],['Manager','42','Direct reports','Active'],['Finance Approver','12','Leave and contracts','Active']]},
  }
  const data = configs[section ?? 'users'] ?? configs.users
  if (section === 'roles') return <><PageHeader title={data.title} description={data.description} action={data.action}/><div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-slate-800"><th className="p-3">Permission</th>{['HR Admin','Manager','Employee'].map(r=><th key={r} className="p-3 text-center">{r}</th>)}</tr></thead><tbody>{['View employees','Edit employee profiles','Approve leave','View documents','Manage users'].map(p=><tr key={p} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="p-3">{p}</td>{[0,1,2].map(i=><td key={i} className="p-3 text-center"><input type="checkbox" defaultChecked={i===0 || (i===1 && p==='Approve leave')}/></td>)}</tr>)}</tbody></table></div></div></>
  return <><PageHeader title={data.title} description={data.description} action={data.action}/><SearchToolbar/><Table columns={data.columns} rows={data.rows}/></>
}

function SettingsPage() {
  const { section } = useParams()
  const title = section === 'appearance' ? 'Appearance' : section === 'account' ? 'My Account' : 'General Settings'
  const [saved,setSaved]=useState(false)
  return <><PageHeader title={title} description="Configure your AI-HRMS preferences"/>{saved&&<div className="mb-3 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30">Preferences saved locally for this session.</div>}<div className="max-w-2xl rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111b2e]">{section === 'appearance' ? <><h2 className="font-semibold">Theme</h2><div className="mt-4 grid grid-cols-3 gap-3">{['Light','Dark','System'].map(t=><button key={t} className="rounded-md border border-slate-200 p-4 text-sm hover:border-brand-400 dark:border-slate-700">{t}</button>)}</div></> : section === 'account' ? <div className="grid gap-4 sm:grid-cols-2">{[['Display name','Amara Okafor'],['Email','amara.okafor@company.com']].map(([l,v])=><label key={l} className="text-sm">{l}<input defaultValue={v} className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"/></label>)}</div> : <div className="space-y-4">{[['Company name','AI-HRMS Organisation'],['Primary timezone','West Africa Time'],['Time format','24-hour']].map(([l,v])=><label key={l} className="block text-sm">{l}<input defaultValue={v} className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"/></label>)}</div>}<button onClick={()=>setSaved(true)} className="mt-5 h-9 rounded-md bg-brand-700 px-4 text-sm text-white">Save preferences</button></div></>
}

function NotFound() {
  return <div className="py-24 text-center"><AlertTriangle size={28} className="mx-auto text-amber-500"/><h1 className="mt-3 text-xl font-semibold">Page not found</h1><p className="mt-1 text-sm text-slate-500">The requested HRMS route does not exist.</p><Link to="/dashboard" className="mt-4 inline-block rounded-md bg-brand-700 px-4 py-2 text-sm text-white">Return to dashboard</Link></div>
}

const Modules = { Organisation, Recruitment: RecruitmentReadScreen, Leave: LeaveReadScreen, Attendance: AttendanceReadScreen, Contracts, Documents, Assignments, Administration, Settings: SettingsPage, Notifications: NotificationsReadScreen, NotFound }
export default Modules
