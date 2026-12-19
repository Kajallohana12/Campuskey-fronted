import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import Layout from './components/Layout'
import AddStudentPage from './pages/AddStudentPage'
import BorrowPage from './pages/BorrowPage'
import CardRequestsPage from './pages/CardRequestsPage'
import ChangePasswordPage from './pages/ChangePasswordPage'
import DashboardPage from './pages/DashboardPage'
import DepartmentsPage from './pages/DepartmentsPage'
import FacePage from './pages/FacePage'
import FaceRequestsPage from './pages/FaceRequestsPage'
import LoginPage from './pages/LoginPage'
import MyCardPage from './pages/MyCardPage'
import ScanIdPage from './pages/ScanIdPage'
import SetupPage from './pages/SetupPage'
import StaffPage from './pages/StaffPage'
import StudentCardPreviewPage from './pages/StudentCardPreviewPage'
import StudentsPage from './pages/StudentsPage'
import VerifyPage from './pages/VerifyPage'
import { FEATURES } from './features'

const ALL_ROLES = [
  'Student',
  'DepartmentAdmin',
  'ExamAdmin',
  'Librarian',
  'LabAdmin',
  'SuperAdmin',
  'SecurityGuard',
  'Ssc',
]

function FullPageLoader() {
  return (
    <div className="centered-page">
      <p className="muted">Loading CampusKey…</p>
    </div>
  )
}

function RequireUser({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireRole({ roles, children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />
  if (!roles.includes(user.role)) return <Navigate to="/" replace />
  return children
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (user) return <Navigate to={user.mustChangePassword ? '/change-password' : '/'} replace />
  return children
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />
      <Route path="/setup" element={<SetupPage />} />
      <Route path="/verify" element={<VerifyPage />} />
      <Route
        path="/change-password"
        element={
          <RequireUser>
            <ChangePasswordPage />
          </RequireUser>
        }
      />

      <Route
        element={
          <RequireUser>
            <Layout />
          </RequireUser>
        }
      >
        <Route
          path="/"
          element={
            <RequireRole roles={ALL_ROLES}>
              <DashboardPage />
            </RequireRole>
          }
        />
        <Route
          path="/add-student"
          element={
            <RequireRole roles={['DepartmentAdmin', 'SuperAdmin']}>
              <AddStudentPage />
            </RequireRole>
          }
        />
        <Route
          path="/bulk-import"
          element={
            <RequireRole roles={['DepartmentAdmin', 'SuperAdmin']}>
              <AddStudentPage defaultMode="bulk" />
            </RequireRole>
          }
        />
        <Route
          path="/students"
          element={
            <RequireRole roles={['DepartmentAdmin', 'SuperAdmin']}>
              <StudentsPage />
            </RequireRole>
          }
        />
        <Route
          path="/students/:id/card-preview"
          element={
            <RequireRole roles={['DepartmentAdmin', 'SuperAdmin']}>
              <StudentCardPreviewPage />
            </RequireRole>
          }
        />
        <Route
          path="/staff"
          element={
            <RequireRole roles={['SuperAdmin']}>
              <StaffPage />
            </RequireRole>
          }
        />
        <Route
          path="/departments"
          element={
            <RequireRole roles={['SuperAdmin']}>
              <DepartmentsPage />
            </RequireRole>
          }
        />
        <Route
          path="/card-requests"
          element={
            <RequireRole roles={['DepartmentAdmin', 'SuperAdmin']}>
              <CardRequestsPage />
            </RequireRole>
          }
        />
        <Route
          path="/face-requests"
          element={
            <RequireRole roles={['DepartmentAdmin', 'SuperAdmin']}>
              <FaceRequestsPage />
            </RequireRole>
          }
        />
        <Route
          path="/my-card"
          element={
            <RequireRole roles={['Student']}>
              <MyCardPage />
            </RequireRole>
          }
        />
        {FEATURES.faceVerification && (
          <Route
            path="/face"
            element={
              <RequireRole roles={['Student']}>
                <FacePage />
              </RequireRole>
            }
          />
        )}
        {FEATURES.borrowingLending && (
          <Route
            path="/borrow"
            element={
              <RequireRole roles={['Student']}>
                <BorrowPage />
              </RequireRole>
            }
          />
        )}
        {FEATURES.scanId && (
          <Route
            path="/scan"
            element={
              <RequireRole roles={['SecurityGuard', 'SuperAdmin']}>
                <ScanIdPage />
              </RequireRole>
            }
          />
        )}
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
