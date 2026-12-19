import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { FEATURES } from '../features'

const roleBadges = {
  Student: { bg: 'rgba(59, 130, 246, 0.2)', color: '#BFDBFE', text: 'STUDENT' },
  DepartmentAdmin: { bg: 'rgba(16, 185, 129, 0.18)', color: '#6EE7B7', text: 'DEPT ADMIN' },
  SuperAdmin: { bg: 'rgba(56, 189, 248, 0.18)', color: '#BAE6FD', text: 'SUPER ADMIN' },
  SecurityGuard: { bg: 'rgba(168, 85, 247, 0.2)', color: '#D8B4FE', text: 'SECURITY' },
  Librarian: { bg: 'rgba(14, 165, 233, 0.2)', color: '#7DD3FC', text: 'LIBRARY' },
  ExamAdmin: { bg: 'rgba(244, 63, 94, 0.2)', color: '#FDA4AF', text: 'EXAM ADMIN' },
  LabAdmin: { bg: 'rgba(20, 184, 166, 0.2)', color: '#5EEAD4', text: 'LAB ADMIN' },
  Ssc: { bg: 'rgba(99, 102, 241, 0.22)', color: '#C7D2FE', text: 'SSC' },
}

const topbarRolePills = {
  Student: { bg: '#EDF3FE', color: '#1D5FE0', text: 'Student' },
  DepartmentAdmin: { bg: '#E7F6EF', color: '#146C4E', text: 'Dept Admin' },
  SuperAdmin: { bg: '#EDF3FE', color: '#0A2A66', text: 'Super Admin' },
  SecurityGuard: { bg: '#F3E8FF', color: '#7E22CE', text: 'Security' },
  Librarian: { bg: '#E0F2FE', color: '#0369A1', text: 'Library' },
  ExamAdmin: { bg: '#FFE4E6', color: '#BE123C', text: 'Exam Admin' },
  LabAdmin: { bg: '#ECFDF5', color: '#047857', text: 'Lab Admin' },
  Ssc: { bg: '#EEF2FF', color: '#4338CA', text: 'SSC' },
}

function getRouteMeta(pathname) {
  if (pathname === '/') return { section: 'Overview', title: 'Dashboard' }
  if (pathname.startsWith('/add-student')) return { section: 'Administration', title: 'Add Student' }
  if (pathname.startsWith('/bulk-import')) return { section: 'Administration', title: 'Bulk Import Students' }
  if (pathname.includes('/card-preview')) return { section: 'Administration', title: 'Student Card Preview' }
  if (pathname.startsWith('/students')) return { section: 'Administration', title: 'Students Directory' }
  if (pathname.startsWith('/card-requests')) return { section: 'Administration', title: 'Card Requests' }
  if (pathname.startsWith('/face-requests')) return { section: 'Administration', title: 'Face Re-Enroll Requests' }
  if (pathname.startsWith('/my-card')) return { section: 'Student Services', title: 'Digital ID Card' }
  if (pathname.startsWith('/face')) return { section: 'Student Services', title: 'Face Biometrics' }
  if (pathname.startsWith('/borrow')) return { section: 'Student Services', title: 'Borrow & Lend Exchange' }
  if (pathname.startsWith('/scan')) return { section: 'Campus Security', title: 'Gate QR Verification' }
  if (pathname.startsWith('/departments')) return { section: 'Governance', title: 'Departments' }
  if (pathname.startsWith('/staff')) return { section: 'Governance', title: 'Staff Management' }
  return { section: 'CampusKey', title: 'Portal' }
}

function initials(name) {
  return (name ?? '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)

  const canManageStudents = ['DepartmentAdmin', 'SuperAdmin'].includes(user.role)
  const isStudent = user.role === 'Student'
  const canScan = ['SecurityGuard', 'SuperAdmin'].includes(user.role)
  const isSuperAdmin = user.role === 'SuperAdmin'

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  async function handleSignOut() {
    await logout()
    navigate('/login', { replace: true })
  }

  const roleBadge = roleBadges[user.role] ?? {
    bg: 'rgba(59, 130, 246, 0.18)',
    color: '#93C5FD',
    text: user.role,
  }
  const topPill = topbarRolePills[user.role] ?? {
    bg: '#EDF3FE',
    color: '#1D5FE0',
    text: user.role,
  }
  const routeMeta = getRouteMeta(location.pathname)

  return (
    <div className="shell ck-exec-shell">
      {drawerOpen && (
        <button
          type="button"
          className="ck-drawer-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside className={`sidebar ck-exec-sidebar ${drawerOpen ? 'is-open' : ''}`}>
        {/* Executive University Brand Header */}
        <div className="sidebar-brand-box">
          <div className="brand-crest-wrapper">
            <div className="brand-crest">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2L3 6V12C3 17.5 6.8 22.2 12 23.5C17.2 22.2 21 17.5 21 12V6L12 2Z"
                  fill="url(#crestGrad)"
                  stroke="#93C5FD"
                  strokeWidth="1.2"
                />
                <path
                  d="M9 8.5V13.5C9 15.2 10.3 16.5 12 16.5C13.7 16.5 15 15.2 15 13.5V8.5"
                  stroke="#FFFFFF"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="crestGrad" x1="3" y1="2" x2="21" y2="23.5" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#1D5FE0" />
                    <stop offset="1" stopColor="#0284C7" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <div className="brand-meta">
              <span className="brand-uni-tag">UNIVERSITY</span>
              <strong className="brand-title">CampusKey</strong>
              <span className="brand-sub">Smart Campus Identity</span>
            </div>
          </div>
          <div className="brand-accent-line" />
        </div>

        {/* Navigation Links with Executive SVG Icons */}
        <nav className="nav">
          <div className="nav-section-title">MAIN NAVIGATION</div>

          <NavLink
            to="/"
            end
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="9" rx="1.5" />
              <rect x="14" y="3" width="7" height="5" rx="1.5" />
              <rect x="14" y="12" width="7" height="9" rx="1.5" />
              <rect x="3" y="16" width="7" height="5" rx="1.5" />
            </svg>
            <span>Dashboard</span>
          </NavLink>

          {canManageStudents && (
            <>
              <div className="nav-section-title">ADMINISTRATION</div>

              <NavLink
                to="/add-student"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="8.5" cy="7" r="4" />
                  <line x1="20" y1="8" x2="20" y2="14" />
                  <line x1="23" y1="11" x2="17" y2="11" />
                </svg>
                <span>Add Student</span>
              </NavLink>

              <NavLink
                to="/bulk-import"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span>Bulk Import</span>
              </NavLink>

              <NavLink
                to="/students"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                  <path d="M6 12v5c3 3 9 3 12 0v-5" />
                </svg>
                <span>Students Directory</span>
              </NavLink>

              <NavLink
                to="/card-requests"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <line x1="2" y1="10" x2="22" y2="10" />
                  <circle cx="6" cy="15" r="1" />
                </svg>
                <span>Card Requests</span>
              </NavLink>

              <NavLink
                to="/face-requests"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>Face Requests</span>
              </NavLink>
            </>
          )}

          {isStudent && (
            <>
              <div className="nav-section-title">STUDENT SERVICES</div>

              <NavLink
                to="/my-card"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                  <circle cx="7" cy="15" r="1.5" />
                </svg>
                <span>Digital ID Card</span>
              </NavLink>

              {FEATURES.faceVerification && (
                <NavLink
                  to="/face"
                  className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
                >
                  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="10" r="4" />
                    <path d="M12 18c-3.3 0-6 1.3-6 3h12c0-1.7-2.7-3-6-3z" />
                    <path d="M4 4h3" />
                    <path d="M4 4v3" />
                    <path d="M20 4h-3" />
                    <path d="M20 4v3" />
                  </svg>
                  <span>Face Biometrics</span>
                </NavLink>
              )}

              {FEATURES.borrowingLending && (
                <NavLink
                  to="/borrow"
                  className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
                >
                  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                    <path d="M9 7h6" />
                    <path d="M9 11h4" />
                  </svg>
                  <span>Borrow &amp; Lend</span>
                </NavLink>
              )}
            </>
          )}

          {canScan && FEATURES.scanId && (
            <NavLink
              to="/scan"
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                <line x1="7" y1="12" x2="17" y2="12" />
              </svg>
              <span>Scan QR &amp; Pass</span>
            </NavLink>
          )}

          {isSuperAdmin && (
            <>
              <div className="nav-section-title">CAMPUS GOVERNANCE</div>

              <NavLink
                to="/departments"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 21h18" />
                  <path d="M5 21V7l7-4 7 4v14" />
                  <path d="M9 10h1" />
                  <path d="M14 10h1" />
                  <path d="M9 14h1" />
                  <path d="M14 14h1" />
                </svg>
                <span>Departments</span>
              </NavLink>

              <NavLink
                to="/staff"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                <span>Staff Management</span>
              </NavLink>
            </>
          )}
        </nav>

        {/* User Session Footer */}
        <div className="sidebar-footer">
          <div className="user-chip">
            <span className="avatar">{initials(user.fullName ?? user.username)}</span>
            <div className="user-meta">
              <strong>{user.fullName ?? user.username}</strong>
              <div className="user-role-badge" style={{ backgroundColor: roleBadge.bg, color: roleBadge.color }}>
                {roleBadge.text}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-signout" onClick={handleSignOut}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Sign out
          </button>
        </div>
      </aside>

      <div className="ck-workspace-col">
        <header className="ck-topbar">
          <div className="ck-topbar-left">
            <button
              type="button"
              className="ck-menu-toggle"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen((open) => !open)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>

            <div className="ck-breadcrumb">
              <span className="ck-breadcrumb-section">{routeMeta.section}</span>
              <span className="ck-breadcrumb-sep">/</span>
              <strong className="ck-breadcrumb-title">{routeMeta.title}</strong>
            </div>
          </div>

          <div className="ck-topbar-right">
            <div className="ck-topbar-status">
              <span className="status-indicator-dot" />
              <span>Encrypted · Live</span>
            </div>

            <div className="ck-topbar-user">
              <span className="ck-topbar-avatar">{initials(user.fullName ?? user.username)}</span>
              <div className="ck-topbar-user-copy">
                <strong>{user.fullName ?? user.username}</strong>
                <span style={{ backgroundColor: topPill.bg, color: topPill.color }}>
                  {topPill.text}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="main ck-exec-main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
