import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTheme } from 'next-themes'
import { useQuery } from '@tanstack/react-query'
import { getHealth } from '../services/api'
import { useAuth } from '../auth/useAuth'
import { useCurrentUser } from '../auth/useCurrentUser'
import {
  Bell, Building2, CalendarDays, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardCheck, ContactRound, FileText, LayoutDashboard, Menu,
  Moon, Network, Search, Settings, ShieldCheck, Sun, Users, X, Zap,
} from 'lucide-react'

const navSections = [
  { title: 'DASHBOARD', items: [{ label: 'Executive Dashboard', path: '/dashboard', icon: LayoutDashboard }] },
  { title: 'WORKFORCE', items: [
    { label: 'Employee Directory', path: '/employees', icon: Users },
    { label: 'Employee Profiles', path: '/employees', icon: ContactRound },
    { label: 'Employee Assignments', path: '/assignments', icon: ClipboardCheck },
    { label: 'Contracts', path: '/contracts', icon: FileText },
    { label: 'Employee Documents', path: '/documents', icon: FileText },
  ] },
  { title: 'ORGANISATION', items: [
    { label: 'Clusters', path: '/organisation/clusters', icon: Network },
    { label: 'SBUs', path: '/organisation/sbus', icon: Building2 },
    { label: 'Departments', path: '/organisation/departments', icon: Building2 },
    { label: 'SBU Departments', path: '/organisation/sbu-departments', icon: Building2 },
    { label: 'Positions', path: '/organisation/positions', icon: ContactRound },
    { label: 'Organisation Structure', path: '/organisation/structure', icon: Network },
  ] },
  { title: 'RECRUITMENT', items: [
    { label: 'Vacancies', path: '/recruitment/vacancies', icon: ClipboardCheck },
    { label: 'Candidates', path: '/recruitment/candidates', icon: Users },
    { label: 'Applications', path: '/recruitment/applications', icon: FileText },
    { label: 'Interviews', path: '/recruitment/interviews', icon: CalendarDays },
    { label: 'AI CV Screening', path: '/recruitment/screening', icon: Zap },
  ] },
  { title: 'HR OPERATIONS', items: [
    { label: 'Leave Management', path: '/leave/dashboard', icon: CalendarDays },
    { label: 'Attendance', path: '/attendance/dashboard', icon: ClipboardCheck },
  ] },
  { title: 'ADMINISTRATION', items: [
    { label: 'Users', path: '/administration/users', icon: Users },
    { label: 'Roles and Permissions', path: '/administration/roles', icon: ShieldCheck },
    { label: 'Notifications', path: '/administration/notifications', icon: Bell },
    { label: 'Automation Rules', path: '/administration/rules', icon: Zap },
    { label: 'Automation Logs', path: '/administration/logs', icon: ClipboardCheck },
    { label: 'Email Integrations', path: '/administration/integrations', icon: Settings },
  ] },
  { title: 'SETTINGS', items: [
    { label: 'General Settings', path: '/settings/general', icon: Settings },
    { label: 'Appearance', path: '/settings/appearance', icon: Sun },
    { label: 'My Account', path: '/settings/account', icon: ContactRound },
  ] },
]

function Sidebar({
  collapsed,
  mobile,
  setCollapsed,
  closeMobile,
}: {
  collapsed: boolean
  mobile?: boolean
  setCollapsed: (collapsed: boolean) => void
  closeMobile: () => void
}) {
  return (
    <aside className={`flex h-full flex-col bg-[#102044] text-slate-200 ${collapsed && !mobile ? 'w-[76px]' : 'w-[248px]'}`}>
      <div className="flex h-16 items-center border-b border-white/10 px-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-900 font-bold">H</div>
        {(!collapsed || mobile) && <div className="ml-3"><div className="font-semibold text-white">PeopleOS</div><div className="text-xs text-slate-400">AI-HRMS</div></div>}
        {mobile && <button className="ml-auto text-slate-300" onClick={closeMobile} aria-label="Close navigation"><X size={20} /></button>}
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {navSections.map(section => (
          <div key={section.title} className="mb-4">
            {(!collapsed || mobile) && <div className="mb-2 px-2 text-[10px] font-bold tracking-[0.12em] text-slate-500">{section.title}</div>}
            {section.items.map(item => {
              const Icon = item.icon
              return (
                <NavLink key={item.path} to={item.path} onClick={mobile ? closeMobile : undefined} title={collapsed && !mobile ? item.label : undefined}
                  className={({ isActive }) => `mb-1 flex h-9 items-center rounded-md px-2 text-[13px] transition ${isActive ? 'bg-white/12 text-white' : 'text-slate-300 hover:bg-white/7 hover:text-white'} ${collapsed && !mobile ? 'justify-center' : ''}`}>
                  <Icon size={17} className="shrink-0" />
                  {(!collapsed || mobile) && <span className="ml-3 truncate">{item.label}</span>}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>
      {!mobile && (
        <button onClick={() => setCollapsed(!collapsed)} className="m-3 flex h-9 items-center justify-center rounded-md border border-white/10 text-slate-400 hover:text-white" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <ChevronRight size={18} /> : <><ChevronLeft size={18} /><span className="ml-2 text-xs">Collapse</span></>}
        </button>
      )}
    </aside>
  )
}

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const { user, signOut } = useAuth()
  const { state: currentUserState } = useCurrentUser()
  const [signOutError, setSignOutError] = useState('')
  const location = useLocation()
  const health = useQuery({
    queryKey: ['backend-health'],
    queryFn: getHealth,
    refetchInterval: 30_000,
    retry: 1,
  })
  const healthLabel = health.status === 'pending'
    ? 'Connecting to API'
    : health.status === 'error'
      ? 'API unavailable'
      : `API connected · ${health.data.application}`
  const healthTone = health.status === 'error'
    ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
    : health.status === 'success'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
  const healthDotTone = health.status === 'error'
    ? 'bg-red-500'
    : health.status === 'success'
      ? 'bg-emerald-500'
      : 'bg-slate-400 animate-pulse'
  const identity = user?.email || 'Authenticated user'
  const initials = user?.email?.slice(0, 2).toUpperCase() || 'U'
  const applicationUser = currentUserState.status === 'ready' && currentUserState.authUserId === user?.id
    ? currentUserState.data.applicationUser
    : null
  const applicationRoles = currentUserState.status === 'ready' && currentUserState.authUserId === user?.id
    ? currentUserState.data.roles
    : []
  const organisationScopes = currentUserState.status === 'ready' && currentUserState.authUserId === user?.id
    ? currentUserState.data.scopes
    : []

  async function handleSignOut() {
    const message = await signOut()
    if (message) setSignOutError(message)
    else setProfileOpen(false)
  }

  const pageName = navSections.flatMap(s => s.items).find(i => location.pathname === i.path || location.pathname.startsWith(i.path + '/'))?.label

  return (
    <div className="min-h-screen bg-[#f7f9fc] dark:bg-[#0d1526]">
      <div className={`fixed inset-y-0 left-0 z-30 hidden transition-all lg:block ${collapsed ? 'w-[76px]' : 'w-[248px]'}`}><Sidebar collapsed={collapsed} setCollapsed={setCollapsed} closeMobile={() => setMobileOpen(false)} /></div>
      {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} aria-label="Close navigation" /><div className="relative h-full"><Sidebar mobile collapsed={collapsed} setCollapsed={setCollapsed} closeMobile={() => setMobileOpen(false)} /></div></div>}

      <div className={`transition-[margin] ${collapsed ? 'lg:ml-[76px]' : 'lg:ml-[248px]'}`}>
        <header className="sticky top-0 z-20 flex h-16 items-center border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-[#111b2e]/95 lg:px-6">
          <button className="mr-3 rounded-md p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <button onClick={() => setSearchOpen(true)} className="flex h-9 w-full max-w-[420px] items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900">
            <Search size={16} /><span className="ml-2">Search employees, documents, records...</span><span className="ml-auto hidden rounded border border-slate-200 px-1.5 text-xs sm:block dark:border-slate-700">⌘K</span>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <div className={`hidden items-center rounded-full px-2.5 py-1 text-[11px] sm:flex ${healthTone}`} role="status" aria-live="polite">
              <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${healthDotTone}`} />
              {healthLabel}
            </div>
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Toggle theme">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <NavLink to="/notifications" className="relative rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Notifications"><Bell size={18} /><span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-white bg-red-500 dark:border-[#111b2e]" /></NavLink>
            <div className="relative ml-2">
              <button onClick={() => setProfileOpen(!profileOpen)} className="flex items-center rounded-md p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{initials}</div><ChevronDown size={14} className="ml-1 text-slate-400" />
              </button>
              {profileOpen && <div className="absolute right-0 mt-2 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"><div className="px-3 py-2"><div className="truncate font-medium text-slate-900 dark:text-white">{identity}</div><div className="text-xs text-slate-500">Supabase account</div></div>{applicationUser && <div className="border-t border-slate-100 px-3 py-2 text-xs dark:border-slate-800"><div className="text-slate-500">Application user</div><div className="break-all text-slate-700 dark:text-slate-300">{applicationUser.id}</div><div className="mt-1 text-slate-500">Account status: {applicationUser.account_status}</div>{applicationUser.profile_id ? <div className="mt-1 break-all text-slate-600 dark:text-slate-400">Linked employee profile: {applicationUser.profile_id}</div> : <div className="mt-1 text-slate-600 dark:text-slate-400">No employee profile linked</div>}</div>}{applicationUser && <div className="border-t border-slate-100 px-3 py-2 text-xs dark:border-slate-800"><div className="mb-1 font-medium text-slate-600 dark:text-slate-300">Application roles</div>{applicationRoles.length ? applicationRoles.map((role) => <div key={role.id} className="py-0.5 text-slate-700 dark:text-slate-300">{role.role_name} <span className="text-slate-500">({role.role_code})</span></div>) : <div className="text-slate-500">No active roles assigned</div>}</div>}{applicationUser && <div className="border-t border-slate-100 px-3 py-2 text-xs dark:border-slate-800"><div className="mb-1 font-medium text-slate-600 dark:text-slate-300">Organisation scopes</div>{organisationScopes.length ? organisationScopes.map((scope) => {
                const targetId = scope.scope_type === 'cluster' ? scope.cluster_id : scope.scope_type === 'sbu' ? scope.sbu_id : scope.scope_type === 'department' ? scope.department_id : null
                return <div key={scope.id} className="break-all py-0.5 text-slate-700 dark:text-slate-300">{scope.scope_type}{targetId ? ` · ${targetId}` : ''}</div>
              }) : <div className="text-slate-500">No access scopes assigned</div>}</div>}{signOutError && <div className="px-3 pb-2 text-xs text-red-600" role="alert">{signOutError}</div>}<NavLink to="/settings/account" className="block rounded px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">My account</NavLink><NavLink to="/settings/appearance" className="block rounded px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">Appearance</NavLink><button onClick={handleSignOut} className="block w-full rounded px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">Sign out</button></div>}
            </div>
          </div>
        </header>
        <main className="min-h-[calc(100vh-64px)] px-4 py-5 text-slate-900 dark:text-slate-100 lg:px-6">
          {pageName && <div className="mb-4 text-xs text-slate-500"><span>AI-HRMS</span><span className="mx-2">/</span><span>{pageName}</span></div>}
          <Outlet />
        </main>
      </div>
      {searchOpen && <div className="fixed inset-0 z-[60] flex items-start justify-center bg-slate-950/40 p-4 pt-[12vh]"><div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900"><div className="flex items-center rounded-lg border border-slate-200 px-3 dark:border-slate-700"><Search size={18} className="text-slate-400" /><input autoFocus placeholder="Search the HRMS..." className="h-12 w-full bg-transparent px-3 text-sm outline-none" /><button onClick={() => setSearchOpen(false)} className="text-xs text-slate-400">ESC</button></div><div className="py-10 text-center text-sm text-slate-400">Start typing to search people, documents and records</div></div></div>}
    </div>
  )
}
