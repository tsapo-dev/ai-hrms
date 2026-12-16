import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import { RequireAuth } from './auth/RequireAuth'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import EmployeeDirectory from './pages/EmployeeDirectory'
import EmployeeProfile from './pages/EmployeeProfile'
import Modules from './pages/Modules'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/employees" element={<EmployeeDirectory />} />
            <Route path="/employees/:id" element={<EmployeeProfile />} />
            <Route path="/assignments" element={<Modules.Assignments />} />
            <Route path="/contracts" element={<Modules.Contracts />} />
            <Route path="/documents" element={<Modules.Documents />} />
            <Route path="/organisation/:section" element={<Modules.Organisation />} />
            <Route path="/recruitment/vacancies" element={<Modules.VacancyDirectory />} />
            <Route path="/recruitment/vacancies/:id" element={<Modules.VacancyProfile />} />
            <Route path="/recruitment/candidates" element={<Modules.CandidateDirectory />} />
            <Route path="/recruitment/candidates/:id" element={<Modules.CandidateProfile />} />
            <Route path="/recruitment/applications" element={<Modules.ApplicationDirectory />} />
            <Route path="/recruitment/applications/:id" element={<Modules.ApplicationProfile />} />
            <Route path="/recruitment/interviews" element={<Modules.InterviewDirectory />} />
            <Route path="/recruitment/interviews/:id" element={<Modules.InterviewProfile />} />
            <Route path="/recruitment/:section" element={<Modules.Recruitment />} />
            <Route path="/leave/:section?" element={<Modules.Leave />} />
            <Route path="/attendance/:section?" element={<Modules.Attendance />} />
            <Route path="/administration/:section" element={<Modules.Administration />} />
            <Route path="/settings/:section" element={<Modules.Settings />} />
            <Route path="/notifications" element={<Modules.Notifications />} />
            <Route path="*" element={<Modules.NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
