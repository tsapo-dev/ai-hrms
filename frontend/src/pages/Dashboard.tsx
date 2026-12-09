import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  BriefcaseBusiness, CalendarClock, CheckCircle2, ChevronRight, Clock3,
  FileCheck2, Plus, UserCheck, Users,
} from 'lucide-react'
import { clusterData, sbuData, workforceTrend } from '../data/mockData'

const kpis = [
  { label: 'Total Employees', value: '1,242', change: '+3.8%', icon: Users, tone: 'blue' },
  { label: 'Present Today', value: '1,105', change: '88.9%', icon: UserCheck, tone: 'green' },
  { label: 'Employees on Leave', value: '48', change: '3.9%', icon: CalendarClock, tone: 'amber' },
  { label: 'Active Vacancies', value: '26', change: '+4 this month', icon: BriefcaseBusiness, tone: 'purple' },
  { label: 'Contracts Expiring', value: '18', change: 'Next 90 days', icon: FileCheck2, tone: 'red' },
  { label: 'Pending Approvals', value: '14', change: 'Needs action', icon: Clock3, tone: 'slate' },
]

const tone: Record<string, string> = {
  blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  purple: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
  red: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
}

const card = 'rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111b2e]'

export default function Dashboard() {
  const [cluster, setCluster] = useState('All clusters')
  const [sbu, setSbu] = useState('All SBUs')
  const [department, setDepartment] = useState('All departments')

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Executive Dashboard</h1><p className="mt-1 text-sm text-slate-500">Company-wide workforce overview <span className="ml-1 rounded bg-brand-50 px-2 py-0.5 text-[11px] text-brand-700 dark:bg-brand-900/40 dark:text-brand-100">Illustrative data</span></p></div>
        <div className="flex flex-wrap gap-2">
          {[{ value: cluster, set: setCluster, values: ['All clusters', 'Lagos HQ', 'Abuja', 'Accra', 'Harare'] }, { value: sbu, set: setSbu, values: ['All SBUs', 'West Africa', 'Corporate Services', 'Technology'] }, { value: department, set: setDepartment, values: ['All departments', 'Human Resources', 'Finance', 'Operations', 'Technology'] }].map((filter) => (
            <select key={filter.value} value={filter.value} onChange={e => filter.set(e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-600 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              {filter.values.map(v => <option key={v}>{v}</option>)}
            </select>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-6">
        {kpis.map(kpi => {
          const Icon = kpi.icon
          return <div key={kpi.label} className={`${card} p-4`}><div className="flex items-start justify-between"><div className={`flex h-9 w-9 items-center justify-center rounded-md ${tone[kpi.tone]}`}><Icon size={18} /></div><span className="text-xs text-emerald-600 dark:text-emerald-400">{kpi.change}</span></div><div className="mt-4 text-2xl font-semibold">{kpi.value}</div><div className="mt-1 text-xs text-slate-500">{kpi.label}</div></div>
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <div className={`${card} p-5 xl:col-span-8`}><div className="mb-5 flex items-center justify-between"><div><h2 className="font-semibold">Workforce trends</h2><p className="mt-1 text-xs text-slate-500">Headcount and movement over six months</p></div><select className="rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs dark:border-slate-700"><option>Last 6 months</option><option>Last 12 months</option></select></div><div className="h-[270px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={workforceTrend}><defs><linearGradient id="headcount" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#477fbd" stopOpacity={0.25}/><stop offset="95%" stopColor="#477fbd" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dbe3ef" /><XAxis dataKey="month" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip /><Area type="monotone" dataKey="employees" stroke="#315f9b" strokeWidth={2} fill="url(#headcount)" /></AreaChart></ResponsiveContainer></div></div>
        <div className={`${card} p-5 xl:col-span-4`}><h2 className="font-semibold">Attendance overview</h2><p className="mt-1 text-xs text-slate-500">Today’s attendance status</p><div className="mt-5 h-[205px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{ name: 'Present', value: 1105 }, { name: 'Leave', value: 48 }, { name: 'Absent', value: 89 }]} dataKey="value" innerRadius={58} outerRadius={82} paddingAngle={3}>{['#3b82a0', '#f0b44c', '#d66b73'].map((c, i) => <Cell key={i} fill={c}/>)}</Pie><Tooltip /><Legend verticalAlign="bottom" iconSize={8} /></PieChart></ResponsiveContainer></div></div>

        <div className={`${card} p-5 xl:col-span-4`}><h2 className="font-semibold">Employees by cluster</h2><p className="mt-1 text-xs text-slate-500">Current illustrative distribution</p><div className="mt-5 h-[230px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={clusterData} layout="vertical" margin={{ left: 12 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#dbe3ef" /><XAxis type="number" tick={{ fontSize: 11 }} /><YAxis dataKey="name" type="category" width={68} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="value" fill="#315f9b" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div></div>
        <div className={`${card} p-5 xl:col-span-4`}><h2 className="font-semibold">Employees by SBU</h2><p className="mt-1 text-xs text-slate-500">Strategic business unit split</p><div className="mt-5 h-[230px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={sbuData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>{['#315f9b', '#477fbd', '#74a0c8', '#9eb6d1'].map((c,i)=><Cell key={i} fill={c}/>)}</Pie><Tooltip /><Legend verticalAlign="bottom" iconSize={8} /></PieChart></ResponsiveContainer></div></div>
        <div className={`${card} p-5 xl:col-span-4`}><h2 className="font-semibold">Recruitment pipeline</h2><p className="mt-1 text-xs text-slate-500">Active candidates by stage</p><div className="mt-5 space-y-4">{[['New applications', 86, 'bg-blue-500'],['Screening', 54, 'bg-violet-500'],['Interview', 31, 'bg-amber-500'],['Offer', 12, 'bg-emerald-500']].map(([label,value,color]) => <div key={String(label)}><div className="mb-1 flex justify-between text-xs"><span>{label}</span><span className="font-medium">{value}</span></div><div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-2 rounded-full ${color}`} style={{width: `${Number(value)/86*100}%`}} /></div></div>)}</div></div>

        <div className={`${card} xl:col-span-5`}><div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h2 className="font-semibold">Quick actions</h2><p className="mt-1 text-xs text-slate-500">Frequently used tasks</p></div><div className="grid grid-cols-2 gap-2 p-4">{[{label:'Add employee',path:'/employees',icon:Plus},{label:'Create vacancy',path:'/recruitment/vacancies',icon:BriefcaseBusiness},{label:'Record attendance',path:'/attendance/dashboard',icon:Clock3},{label:'Review approvals',path:'/leave/dashboard',icon:CheckCircle2}].map(a=>{const Icon=a.icon;return <Link key={a.label} to={a.path} className="flex min-h-20 flex-col justify-between rounded-md border border-slate-200 p-3 text-sm hover:border-brand-300 hover:bg-brand-50 dark:border-slate-700 dark:hover:border-brand-700 dark:hover:bg-brand-900/20"><Icon size={17} className="text-brand-600"/><span className="flex items-center justify-between">{a.label}<ChevronRight size={14}/></span></Link>})}</div></div>
      </div>
    </div>
  )
}
