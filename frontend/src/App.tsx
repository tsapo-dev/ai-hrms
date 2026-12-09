import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import EmployeeDirectory from './pages/EmployeeDirectory'
import EmployeeProfile from './pages/EmployeeProfile'
import Modules from './pages/Modules'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/employees" element={<EmployeeDirectory />} />
          <Route path="/employees/:id" element={<EmployeeProfile />} />
          <Route path="/assignments" element={<Modules.Assignments />} />
          <Route path="/contracts" element={<Modules.Contracts />} />
          <Route path="/documents" element={<Modules.Documents />} />
          <Route path="/organisation/:section" element={<Modules.Organisation />} />
          <Route path="/recruitment/:section" element={<Modules.Recruitment />} />
          <Route path="/leave/:section?" element={<Modules.Leave />} />
          <Route path="/attendance/:section?" element={<Modules.Attendance />} />
          <Route path="/administration/:section" element={<Modules.Administration />} />
          <Route path="/settings/:section" element={<Modules.Settings />} />
          <Route path="/notifications" element={<Modules.Notifications />} />
          <Route path="*" element={<Modules.NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
