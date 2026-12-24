import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { FEATURES, visibleActivity, visibleDashboardStats } from '../features'
import { getStatusColor } from '../statusColors'

function cardStatusSummary(cardData) {
  if (!cardData) return 'Checking…'
  if (cardData.card?.status === 'Active') return 'Active'
  switch (cardData.status) {
    case 'Pending':
      return 'Pending'
    case 'Rejected':
      return 'Action needed'
    case 'Expired':
      return 'Expired'
    case 'Revoked':
      return 'Revoked'
    default:
      return 'Not issued'
  }
}

function getInitials(name) {
  if (!name) return 'U'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

const REFRESH_MS = 15000
const KARACHI_TZ = 'Asia/Karachi'
const ROUTINE_ACTIONS = new Set(['auth.login', 'auth.logout'])

const ROLE_SUBTITLES = {
  SuperAdmin:
    'Face-verified digital university IDs, student onboarding progress, and biometric security across campus.',
  DepartmentAdmin:
    'Departmental student onboarding, digital ID issuance, and biometric verification overview.',
  ExamAdmin: 'Examination terms, admit card issuance, and student clearance status.',
  Librarian: 'Library catalogue overview, active book loans, and overdue tracking.',
  LabAdmin: 'Assigned computing labs and student workstation password requests.',
  SecurityGuard: 'Gate identity verification scans, active digital cards, and campus entry.',
  Ssc: 'Student Support Centre sports equipment inventory and active loans.',
  Student: 'Your face-verified CampusKey digital ID, rotating QR pass, and campus services.',
}

const STAT_SHORT_HINTS = {
  students: 'Across all departments',
  'pending-card-requests': 'Awaiting review',
  'active-cards': 'Issued and valid',
  'not-yet-activated': 'Awaiting first login',
}

const STAT_THEMES = {
  students: {
    iconBg: '#EDF3FE',
    iconColor: '#1D5FE0',
    accentGradient: 'linear-gradient(90deg, #1D5FE0 0%, #60A5FA 100%)',
  },
  'pending-card-requests': {
    iconBg: '#FEF3C7',
    iconColor: '#B45309',
    accentGradient: 'linear-gradient(90deg, #D97706 0%, #FBBF24 100%)',
  },
  'active-cards': {
    iconBg: '#E7F6EF',
    iconColor: '#15803D',
    accentGradient: 'linear-gradient(90deg, #15803D 0%, #34D399 100%)',
  },
  'not-yet-activated': {
    iconBg: '#EDE9FE',
    iconColor: '#6D28D9',
    accentGradient: 'linear-gradient(90deg, #7C3AED 0%, #A78BFA 100%)',
  },
  default: {
    iconBg: '#EDF3FE',
    iconColor: '#0A2A66',
    accentGradient: 'linear-gradient(90deg, #0A2A66 0%, #1D5FE0 100%)',
  },
}

function getKarachiGreeting(now = new Date()) {
  const hourParts = new Intl.DateTimeFormat('en-US', {
    timeZone: KARACHI_TZ,
    hour: 'numeric',
    hour12: false,
  }).formatToParts(now)
  const hour = Number(hourParts.find((part) => part.type === 'hour')?.value ?? 12)

  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatKarachiDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: KARACHI_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now)
}

function formatKarachiDateTime(value) {
  if (!value) return ''
  return `${new Intl.DateTimeFormat('en-GB', {
    timeZone: KARACHI_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(value))} PKT`
}

function formatKarachiTime(value) {
  if (!value) return ''
  return `${new Intl.DateTimeFormat('en-GB', {
    timeZone: KARACHI_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(value))} PKT`
}

function formatRelativeTime(value) {
  if (!value) return ''
  const diffMs = Math.max(0, Date.now() - new Date(value).getTime())
  const minutes = Math.floor(diffMs / 60000)

  if (minutes < 1) return 'Just now'
  if (minutes === 1) return '1 min ago'
  if (minutes < 60) return `${minutes} min ago`

  const hours = Math.floor(minutes / 60)
  if (hours === 1) return '1 hr ago'
  if (hours < 24) return `${hours} hr ago`

  const days = Math.floor(hours / 24)
  if (days === 1) return '1 day ago'
  return `${days} days ago`
}

function parseStatNumber(value) {
  const num = Number(String(value ?? '0').replace(/,/g, ''))
  return Number.isFinite(num) ? num : 0
}

function resolveGreetingName(user) {
  const fullName = user?.fullName?.trim()
  if (!fullName) return 'Admin'
  const lower = fullName.toLowerCase().replace(/\s+/g, '')
  const roleLower = String(user?.role ?? '').toLowerCase()
  if (lower === roleLower || lower === 'systemadministrator' || lower === 'superadministrator') {
    return 'Admin'
  }
  return fullName
}

function getStatHint(stat, role) {
  if (stat.key === 'students' && role === 'DepartmentAdmin') {
    return 'In your department'
  }
  return STAT_SHORT_HINTS[stat.key] ?? stat.hint ?? ''
}

function getStatIcon(key) {
  switch (key) {
    case 'students':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      )
    case 'pending-card-requests':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
          <line x1="6" y1="15" x2="10" y2="15" />
        </svg>
      )
    case 'active-cards':
    case 'card':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <line x1="3" y1="10" x2="21" y2="10" />
          <path d="M9 15l2 2 4-4" />
        </svg>
      )
    case 'not-yet-activated':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15 14" />
        </svg>
      )
    default:
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
        </svg>
      )
  }
}

function getActivityMeta(action = '') {
  const act = String(action).toLowerCase()
  if (act === 'face.verification.failed' || act === 'auth.login_failed') {
    return {
      tone: 'danger',
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
          <line x1="9" y1="9" x2="15" y2="15" />
          <line x1="15" y1="9" x2="9" y2="15" />
        </svg>
      ),
    }
  }
  if (
    act === 'student.credentials_reset' ||
    act === 'card.requested' ||
    act === 'card.revoked' ||
    act === 'card.request.rejected' ||
    act === 'staff.deactivated'
  ) {
    return {
      tone: 'warning',
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      ),
    }
  }
  if (
    act === 'card.request.approved' ||
    act === 'face.verification.succeeded' ||
    act === 'face.registered' ||
    act === 'student.created' ||
    act === 'auth.password_changed' ||
    act === 'staff.created' ||
    act === 'staff.activated' ||
    act === 'department.created'
  ) {
    return {
      tone: 'success',
      svg: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    }
  }
  return {
    tone: 'routine',
    svg: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <polyline points="12 7 12 12 15 14" />
      </svg>
    ),
  }
}

/** Inline CSS/SVG Digital ID Card preview for the Hero banner */
function HeroIdCardIllustration({ name = null, isVerified = true, to = null } = {}) {
  const cardInner = (
    <div className="ck-hero-id-card">
      <div className="ck-hero-id-ribbon" />
      <div className="ck-hero-id-head">
        <div className="ck-hero-id-brand">
          <span className="ck-hero-id-crest">U</span>
          <div>
            <span className="ck-hero-id-title">CampusKey</span>
            <span className="ck-hero-id-sub">VERIFIED ID</span>
          </div>
        </div>
        <span className="ck-hero-id-live">
          <i /> {isVerified ? 'LIVE' : 'ID'}
        </span>
      </div>

      <div className="ck-hero-id-body">
        <div className="ck-hero-id-photo">
          {name ? (
            <span className="ck-hero-id-initials">{getInitials(name)}</span>
          ) : (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8.5" r="3.5" />
              <path d="M5.5 19.5c1.3-3 3.7-4.5 6.5-4.5s5.2 1.5 6.5 4.5" />
            </svg>
          )}
        </div>
        <div className="ck-hero-id-lines">
          <span className="ck-hero-line ck-hero-line-lg" />
          <span className="ck-hero-line ck-hero-line-md" />
          <span className="ck-hero-line ck-hero-line-sm" />
        </div>
        <svg className="ck-hero-id-qr" width="40" height="40" viewBox="0 0 36 36" fill="none">
          <rect width="36" height="36" rx="5" fill="#FFFFFF" />
          <rect x="4" y="4" width="10" height="10" rx="1.5" stroke="#0A2A66" strokeWidth="2.2" />
          <rect x="7.5" y="7.5" width="3" height="3" fill="#0A2A66" />
          <rect x="22" y="4" width="10" height="10" rx="1.5" stroke="#0A2A66" strokeWidth="2.2" />
          <rect x="25.5" y="7.5" width="3" height="3" fill="#0A2A66" />
          <rect x="4" y="22" width="10" height="10" rx="1.5" stroke="#0A2A66" strokeWidth="2.2" />
          <rect x="7.5" y="25.5" width="3" height="3" fill="#0A2A66" />
          <rect x="17" y="17" width="3.5" height="3.5" fill="#1D5FE0" />
          <rect x="22" y="17" width="3.5" height="3.5" fill="#0A2A66" />
          <rect x="28" y="17" width="3.5" height="3.5" fill="#0A2A66" />
          <rect x="17" y="22" width="3.5" height="3.5" fill="#0A2A66" />
          <rect x="23" y="23" width="4" height="4" fill="#1D5FE0" />
          <rect x="28.5" y="28.5" width="3" height="3" fill="#0A2A66" />
          <rect x="17" y="28" width="4" height="3.5" fill="#0A2A66" />
        </svg>
      </div>

      <div className="ck-hero-id-foot">
        <span className="ck-hero-id-chip">{isVerified ? 'Face Verified' : 'Digital ID'}</span>
        <span className="ck-hero-id-rot">60s QR</span>
      </div>
    </div>
  )

  return (
    <div className="ck-hero-id-wrap" aria-hidden={to ? undefined : 'true'}>
      {to ? (
        <Link to={to} className="ck-hero-id-link" aria-label="Open your Digital ID Card">
          {cardInner}
        </Link>
      ) : (
        cardInner
      )}
    </div>
  )
}

/** Inline SVG Donut Chart showing % of students fully verified (Card Issued) */
function LifecycleDonut({ stages = [], totalStudents = 0 }) {
  const size = 112
  const strokeWidth = 11
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const cardIssuedStage = stages.find((s) => s.key === 'CardIssued')
  const verifiedPct = totalStudents > 0 ? cardIssuedStage?.percentage ?? 0 : 0

  let offset = 0

  return (
    <div className="ck-donut-wrap">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="ck-donut-svg"
        role="img"
        aria-label={`${verifiedPct}% of students fully verified with an issued digital ID card`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E3EAF4"
          strokeWidth={strokeWidth}
        />
        {totalStudents > 0 &&
          stages.map((stage) => {
            if (stage.percentage <= 0) return null
            const color = getStatusColor(stage.key)
            const segLen = (stage.percentage / 100) * circumference
            const dashArray = `${segLen} ${Math.max(0, circumference - segLen)}`
            const currentOffset = offset
            offset += segLen
            return (
              <circle
                key={stage.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={color.bar}
                strokeWidth={strokeWidth}
                strokeDasharray={dashArray}
                strokeDashoffset={-currentOffset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            )
          })}
      </svg>
      <div className="ck-donut-center">
        <strong className="ck-donut-value">{verifiedPct}%</strong>
        <span className="ck-donut-caption">Fully verified</span>
      </div>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <>
      <section className="ck-dash-stats" aria-busy="true" aria-label="Loading summary metrics">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ck-dash-card ck-dash-stat">
            <div className="ck-skel ck-skel-icon" />
            <div className="ck-skel ck-skel-num" />
            <div className="ck-skel ck-skel-label" />
            <div className="ck-skel ck-skel-sub" />
          </div>
        ))}
      </section>

      <section className="ck-dash-card ck-dash-lifecycle" aria-busy="true">
        <div className="ck-skel ck-skel-title" />
        <div className="ck-skel ck-skel-bar" />
        <div className="ck-dash-lifecycle-grid" style={{ marginTop: '1rem' }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="ck-dash-stage-skel">
              <div className="ck-skel ck-skel-label" />
              <div className="ck-skel ck-skel-num" />
              <div className="ck-skel ck-skel-sub" />
            </div>
          ))}
        </div>
      </section>

      <section className="ck-dash-grid" aria-busy="true">
        <div className="ck-dash-card">
          <div className="ck-skel ck-skel-title" />
          <div className="ck-skel ck-skel-row" />
          <div className="ck-skel ck-skel-row" />
          <div className="ck-skel ck-skel-row" />
        </div>
        <div className="ck-dash-card">
          <div className="ck-skel ck-skel-title" />
          <div className="ck-skel ck-skel-row" />
          <div className="ck-skel ck-skel-row" />
          <div className="ck-skel ck-skel-row" />
        </div>
      </section>
    </>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()
  const isStudent = user.role === 'Student'
  const [data, setData] = useState(null)
  const [faceStatus, setFaceStatus] = useState(null)
  const [cardData, setCardData] = useState(null)
  const [departmentName, setDepartmentName] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(
    async (background = false) => {
      if (background) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }

      setError('')

      try {
        if (isStudent) {
          const [dashRes, faceRes, cardRes] = await Promise.allSettled([
            api.dashboard(),
            FEATURES.faceVerification ? api.faceStatus() : Promise.resolve(null),
            api.myCard(),
          ])
          if (dashRes.status === 'fulfilled') {
            setData(dashRes.value)
          } else {
            setError(dashRes.reason?.message || 'Unable to refresh live campus data.')
          }
          if (faceRes.status === 'fulfilled') setFaceStatus(faceRes.value)
          if (cardRes.status === 'fulfilled') setCardData(cardRes.value)
        } else {
          setData(await api.dashboard())
        }
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [isStudent],
  )

  useEffect(() => {
    if (!isStudent || !user.departmentId) return
    let active = true
    api
      .departments()
      .then((list) => {
        if (!active) return
        const match = list.find((item) => item.id === user.departmentId)
        setDepartmentName(match?.name ?? null)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isStudent, user.departmentId])

  useEffect(() => {
    load()
    const timer = window.setInterval(() => load(true), REFRESH_MS)

    const onVisible = () => {
      if (document.visibilityState === 'visible') load(true)
    }

    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [load])

  const stats = visibleDashboardStats(data?.stats ?? [])
  const recentActivity = visibleActivity(data?.recentActivity ?? [])
  const lifecycle = data?.lifecycle ?? null
  const security = data?.security ?? null
  const isIdentityAdmin = user.role === 'SuperAdmin' || user.role === 'DepartmentAdmin'
  const greetingName = resolveGreetingName(user)
  const greeting = getKarachiGreeting()
  const todayLabel = formatKarachiDate()
  const regNo = user.studentProfile?.regNo ?? user.username
  const passwordDone = !user.mustChangePassword
  const faceDone = faceStatus?.isRegistered === true
  const cardDone = cardData?.card?.status === 'Active'
  const studentCompletedCount = [passwordDone, faceDone, cardDone].filter(Boolean).length

  const studentLifecycleStages = [
    {
      key: 'Activated',
      label: 'Activated',
      done: passwordDone,
      hint: passwordDone ? 'Password updated' : 'Change password',
      color: getStatusColor('Activated'),
      to: null,
    },
    {
      key: 'FaceRegistered',
      label: 'Face Enrolled',
      done: faceDone,
      hint: faceDone ? 'Liveness ready' : 'Click to enroll',
      color: getStatusColor('FaceRegistered'),
      to: FEATURES.faceVerification ? '/face' : null,
    },
    {
      key: 'CardIssued',
      label: 'Card Issued',
      done: cardDone,
      hint: cardDone ? 'Active ID' : cardStatusSummary(cardData),
      color: getStatusColor('CardIssued'),
      to: '/my-card',
    },
  ]

  const subtitle = isStudent
    ? `ID ${regNo}${departmentName ? ` · ${departmentName}` : ''} — Your face-verified CampusKey digital ID, rotating 60s QR pass, and campus services.`
    : (ROLE_SUBTITLES[user.role] ??
      'Face-verified digital student identity and campus verification overview.')

  // Sort Recent Activity by importance: meaningful events first, routine sign-in/out collapsed
  const meaningfulEvents = recentActivity.filter(
    (entry) => !ROUTINE_ACTIONS.has(String(entry.action ?? '').toLowerCase()),
  )
  const routineEvents = recentActivity.filter((entry) =>
    ROUTINE_ACTIONS.has(String(entry.action ?? '').toLowerCase()),
  )

  const pendingCardRequestsCount = parseStatNumber(
    stats.find((s) => s.key === 'pending-card-requests')?.value,
  )
  const notYetActivatedCount =
    lifecycle?.imported ??
    parseStatNumber(stats.find((s) => s.key === 'not-yet-activated')?.value)

  const actionItems = []
  if (pendingCardRequestsCount > 0) {
    actionItems.push({
      key: 'card-requests',
      title: `${pendingCardRequestsCount} card ${pendingCardRequestsCount === 1 ? 'request' : 'requests'} awaiting review`,
      description: 'Review and issue digital ID cards for verified students.',
      buttonLabel: 'Review requests',
      to: '/card-requests',
    })
  }
  if (notYetActivatedCount > 0) {
    actionItems.push({
      key: 'not-yet-activated',
      title: `${notYetActivatedCount} ${notYetActivatedCount === 1 ? 'student' : 'students'} not yet activated`,
      description: 'Students have not signed in and changed their temporary password yet.',
      buttonLabel: 'View students',
      to: '/students?status=Imported',
    })
  }

  return (
    <div className="page ck-dash">
      {/* Deep Navy-to-Blue Premium Hero Header + Digital ID Illustration */}
      <header className="ck-dash-hero-premium">
        <div className="ck-dash-hero-copy">
          <div className="ck-dash-date-row">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <p className="ck-dash-date">{todayLabel}</p>
          </div>
          <h1 className="ck-dash-greeting">
            {greeting}, {greetingName}
          </h1>
          <p className="ck-dash-subtitle">{subtitle}</p>

          <div className="ck-dash-hero-toolbar">
            {isStudent && (
              <>
                <Link to="/my-card" className="btn ck-hero-btn-primary">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                    <circle cx="7" cy="15" r="1.5" />
                  </svg>
                  Open Digital ID
                </Link>
                {FEATURES.faceVerification && (
                  <Link to="/face" className="btn ck-hero-btn-ghost">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="10" r="3.5" />
                      <path d="M6 20c1.2-2.7 3.4-4 6-4s4.8 1.3 6 4" />
                    </svg>
                    Face Passkey
                  </Link>
                )}
              </>
            )}
            {isIdentityAdmin && (
              <>
                <Link to="/add-student" className="btn ck-hero-btn-primary">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  Add Student
                </Link>
                <Link to="/bulk-import" className="btn ck-hero-btn-ghost">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  Bulk Import CSV / Excel
                </Link>
              </>
            )}
            <button
              type="button"
              className="btn ck-hero-btn-ghost"
              onClick={() => load(true)}
              disabled={loading || refreshing}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={refreshing ? 'ck-spin' : ''}
              >
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            {data?.generatedAtUtc && (
              <span className="ck-dash-updated">
                Updated {formatKarachiTime(data.generatedAtUtc)}
              </span>
            )}
          </div>
        </div>

        <HeroIdCardIllustration
          name={isStudent ? greetingName : null}
          isVerified={isStudent ? cardDone && faceDone : true}
          to={isStudent ? '/my-card' : null}
        />
      </header>

      {error && <p className="form-error">{error}</p>}

      {loading && !data ? (
        <DashboardSkeleton />
      ) : isStudent ? (
        <>
          {/* 4 Color-Accented Executive Student Tiles (Mirrors Mobile HomeScreen!) */}
          <section className="ck-dash-stats" aria-label="Student quick services">
            <Link to="/my-card" className="ck-dash-card ck-dash-stat ck-dash-stat-link">
              <span
                className="ck-stat-top-accent"
                style={{ background: 'linear-gradient(90deg, #1D5FE0 0%, #60A5FA 100%)' }}
                aria-hidden="true"
              />
              <div className="ck-dash-stat-head">
                <span
                  className="ck-dash-stat-icon"
                  style={{ backgroundColor: '#EDF3FE', color: '#1D5FE0' }}
                  aria-hidden="true"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                    <circle cx="7.5" cy="15" r="1.4" />
                  </svg>
                </span>
                <span className={`ck-student-pill ${cardDone ? 'ck-student-pill-green' : 'ck-student-pill-blue'}`}>
                  <i /> {cardDone ? 'LIVE' : 'ID'}
                </span>
              </div>
              <strong className="ck-dash-stat-value ck-student-stat-val">
                {loading && !cardData ? '—' : cardStatusSummary(cardData)}
              </strong>
              <span className="ck-dash-stat-label">Digital ID Card</span>
              <span className="ck-dash-stat-hint">Rotating 60s QR pass</span>
            </Link>

            {FEATURES.faceVerification && (
              <Link to="/face" className="ck-dash-card ck-dash-stat ck-dash-stat-link">
                <span
                  className="ck-stat-top-accent"
                  style={{ background: 'linear-gradient(90deg, #0D9488 0%, #2DD4BF 100%)' }}
                  aria-hidden="true"
                />
                <div className="ck-dash-stat-head">
                  <span
                    className="ck-dash-stat-icon"
                    style={{ backgroundColor: '#F0FDFA', color: '#0F766E' }}
                    aria-hidden="true"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="10" r="3.5" />
                      <path d="M6 20c1.2-2.7 3.4-4 6-4s4.8 1.3 6 4" />
                      <path d="M4 4h3M4 4v3M20 4h-3M20 4v3" />
                    </svg>
                  </span>
                  <span className={`ck-student-pill ${faceDone ? 'ck-student-pill-teal' : 'ck-student-pill-amber'}`}>
                    <i /> {faceDone ? 'READY' : 'SETUP'}
                  </span>
                </div>
                <strong className="ck-dash-stat-value ck-student-stat-val">
                  {loading && !faceStatus ? '—' : faceDone ? 'Enrolled' : 'Pending'}
                </strong>
                <span className="ck-dash-stat-label">Face Passkey</span>
                <span className="ck-dash-stat-hint">Liveness verification</span>
              </Link>
            )}

            {FEATURES.borrowingLending && (
              <Link to="/borrow" className="ck-dash-card ck-dash-stat ck-dash-stat-link">
                <span
                  className="ck-stat-top-accent"
                  style={{ background: 'linear-gradient(90deg, #D97706 0%, #FBBF24 100%)' }}
                  aria-hidden="true"
                />
                <div className="ck-dash-stat-head">
                  <span
                    className="ck-dash-stat-icon"
                    style={{ backgroundColor: '#FEF3C7', color: '#B45309' }}
                    aria-hidden="true"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                      <path d="M9 7h6M9 11h4" />
                    </svg>
                  </span>
                  <span className="ck-student-pill ck-student-pill-amber">20 ITEMS</span>
                </div>
                <strong className="ck-dash-stat-value ck-student-stat-val">Exchange</strong>
                <span className="ck-dash-stat-label">Borrow &amp; Lend</span>
                <span className="ck-dash-stat-hint">20 campus essentials</span>
              </Link>
            )}

            <Link to={cardDone ? '/my-card' : '/face'} className="ck-dash-card ck-dash-stat ck-dash-stat-link">
              <span
                className="ck-stat-top-accent"
                style={{ background: 'linear-gradient(90deg, #7C3AED 0%, #A78BFA 100%)' }}
                aria-hidden="true"
              />
              <div className="ck-dash-stat-head">
                <span
                  className="ck-dash-stat-icon"
                  style={{ backgroundColor: '#EDE9FE', color: '#6D28D9' }}
                  aria-hidden="true"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                </span>
                <span className="ck-student-pill ck-student-pill-purple">2FA ON</span>
              </div>
              <strong className="ck-dash-stat-value ck-student-stat-val">
                {studentCompletedCount} / 3
              </strong>
              <span className="ck-dash-stat-label">Identity Readiness</span>
              <span className="ck-dash-stat-hint">
                {studentCompletedCount === 3 ? 'Fully verified profile' : 'Complete setup steps'}
              </span>
            </Link>
          </section>

          {/* Student Identity Lifecycle Card (Mirrors Mobile HomeScreen!) */}
          <section className="ck-dash-card ck-dash-lifecycle" aria-label="Your verification progress">
            <div className="ck-dash-section-head">
              <div>
                <span className="ck-dash-eyebrow">IDENTITY LIFECYCLE</span>
                <h2>Your Verification Progress</h2>
              </div>
              <span
                className={`ck-dash-total-pill ${studentCompletedCount === 3 ? 'ck-dash-total-pill-green' : ''}`}
              >
                {studentCompletedCount} / 3 Ready
              </span>
            </div>

            <div
              className="ck-dash-stacked-bar"
              role="img"
              aria-label={`${studentCompletedCount} of 3 identity verification steps completed`}
              style={{ marginBottom: '18px' }}
            >
              {studentLifecycleStages.map((stage) => (
                <div
                  key={stage.key}
                  className="ck-dash-stacked-seg"
                  style={{
                    flex: 1,
                    backgroundColor: stage.done ? stage.color.bar : '#E3EAF4',
                  }}
                  title={`${stage.label}: ${stage.hint}`}
                />
              ))}
            </div>

            <div className="ck-dash-lifecycle-grid ck-dash-lifecycle-grid-3">
              {studentLifecycleStages.map((stage, idx) => {
                const boxStyle = stage.done
                  ? { borderColor: stage.color.border, backgroundColor: stage.color.bg }
                  : undefined
                const inner = (
                  <>
                    <div className="ck-dash-stage-top">
                      <span className="ck-dash-stage-step">
                        <span
                          className="ck-dash-step-dot"
                          style={{ backgroundColor: stage.done ? stage.color.bar : '#CBD5E1' }}
                        />
                        Step {idx + 1}
                      </span>
                      <span
                        className={stage.done ? 'ck-dash-stage-pct' : 'ck-dash-stage-empty-note'}
                        style={stage.done ? { color: stage.color.color } : undefined}
                      >
                        {stage.done ? 'Completed' : 'Pending'}
                      </span>
                    </div>
                    <div className="ck-dash-stage-main">
                      <span
                        className="ck-dash-stage-label"
                        style={stage.done ? { color: stage.color.color } : undefined}
                      >
                        {stage.label}
                      </span>
                    </div>
                    <div className="ck-dash-stage-foot">
                      <span className="ck-dash-stage-hint">{stage.hint}</span>
                      {stage.to && <span className="ck-dash-stage-cta">Open →</span>}
                    </div>
                  </>
                )

                return (
                  <div key={stage.key} className="ck-dash-stage-wrap">
                    {stage.to ? (
                      <Link to={stage.to} className="ck-dash-stage" style={boxStyle}>
                        {inner}
                      </Link>
                    ) : (
                      <div className="ck-dash-stage" style={boxStyle}>
                        {inner}
                      </div>
                    )}
                    {idx < studentLifecycleStages.length - 1 && (
                      <span className="ck-dash-stage-connector" aria-hidden="true">
                        ›
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          {/* Lower 2-Column Grid: Identity Security + Recent Activity */}
          <section className="ck-dash-grid">
            <article className="ck-dash-card ck-dash-security" aria-label="Identity security">
              <div className="ck-dash-section-head">
                <div>
                  <span className="ck-dash-eyebrow">IDENTITY SECURITY</span>
                  <h2>Live Protection Status</h2>
                </div>
                <span className="ck-shield-chip">
                  <span className="ck-shield-dot" aria-hidden="true" />
                  Shield active
                </span>
              </div>

              <div className="ck-dash-sec-list">
                <div className="ck-dash-sec-row">
                  <div className="ck-dash-sec-left">
                    <span className="ck-dash-sec-badge ck-dash-sec-badge-green" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
                        <path d="M9 12l2 2 4-4" />
                      </svg>
                    </span>
                    <div className="ck-dash-sec-copy">
                      <strong>Face Liveness Protection</strong>
                      <span>
                        {faceDone
                          ? 'Encrypted 512-D profile active with anti-spoofing'
                          : 'Enroll your face to enable live biometric checks'}
                      </span>
                    </div>
                  </div>
                  <span className={`ck-student-pill ${faceDone ? 'ck-student-pill-teal' : 'ck-student-pill-amber'}`}>
                    {faceDone ? 'ACTIVE' : 'PENDING'}
                  </span>
                </div>

                <div className="ck-dash-sec-row">
                  <div className="ck-dash-sec-left">
                    <span className="ck-dash-sec-badge ck-dash-sec-badge-blue" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="7" height="7" rx="1" />
                        <rect x="14" y="3" width="7" height="7" rx="1" />
                        <rect x="3" y="14" width="7" height="7" rx="1" />
                        <path d="M14 14h3v3h-3zM18 18h3v3h-3z" />
                      </svg>
                    </span>
                    <div className="ck-dash-sec-copy">
                      <strong>60-Second Rotating QR</strong>
                      <span>Cryptographically signed per card to prevent screenshots</span>
                    </div>
                  </div>
                  <span className="ck-student-pill ck-student-pill-blue">HMAC-256</span>
                </div>

                <div className="ck-dash-sec-row">
                  <div className="ck-dash-sec-left">
                    <span className="ck-dash-sec-badge ck-dash-sec-badge-amber" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </span>
                    <div className="ck-dash-sec-copy">
                      <strong>Email Two-Factor Authentication</strong>
                      <span>6-digit OTP verification required on every sign-in</span>
                    </div>
                  </div>
                  <span className="ck-student-pill ck-student-pill-green">ENABLED</span>
                </div>
              </div>
            </article>

            <article className="ck-dash-card ck-dash-activity" aria-label="Recent activity">
              <div className="ck-dash-section-head">
                <div>
                  <span className="ck-dash-eyebrow">AUDIT TRAIL</span>
                  <h2>Recent Activity</h2>
                </div>
                <span className="ck-dash-tz-note">Your account</span>
              </div>

              {meaningfulEvents.length > 0 || routineEvents.length > 0 ? (
                <ul className="ck-dash-activity-list">
                  {meaningfulEvents.map((entry, idx) => {
                    const meta = getActivityMeta(entry.action)
                    return (
                      <li
                        key={`${entry.createdAtUtc}-${entry.action}-${idx}`}
                        className="ck-dash-activity-item"
                      >
                        <span
                          className={`ck-dash-act-icon ck-dash-act-icon-${meta.tone}`}
                          aria-hidden="true"
                        >
                          {meta.svg}
                        </span>
                        <div className="ck-dash-act-body">
                          <p className="ck-dash-act-label">{entry.label}</p>
                          <span className="ck-dash-act-actor">{entry.actor ?? 'System'}</span>
                        </div>
                        <time
                          className="ck-dash-act-time"
                          dateTime={entry.createdAtUtc}
                          title={formatKarachiDateTime(entry.createdAtUtc)}
                        >
                          {formatRelativeTime(entry.createdAtUtc)}
                        </time>
                      </li>
                    )
                  })}

                  {routineEvents.length > 0 && (
                    <li className="ck-dash-activity-item ck-dash-activity-routine">
                      <span
                        className="ck-dash-act-icon ck-dash-act-icon-routine"
                        aria-hidden="true"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                          <polyline points="10 17 15 12 10 7" />
                          <line x1="15" y1="12" x2="3" y2="12" />
                        </svg>
                      </span>
                      <div className="ck-dash-act-body">
                        <p className="ck-dash-act-label ck-dash-act-label-muted">
                          {routineEvents.length === 1
                            ? '1 sign-in / sign-out event'
                            : `${routineEvents.length} sign-in / sign-out events`}
                        </p>
                        <span className="ck-dash-act-actor">Routine session activity</span>
                      </div>
                      <time
                        className="ck-dash-act-time"
                        dateTime={routineEvents[0].createdAtUtc}
                        title={formatKarachiDateTime(routineEvents[0].createdAtUtc)}
                      >
                        {formatRelativeTime(routineEvents[0].createdAtUtc)}
                      </time>
                    </li>
                  )}
                </ul>
              ) : (
                <div className="ck-dash-empty">
                  <p>No activity recorded yet. Face checks, digital ID scans, and borrow requests will appear here.</p>
                </div>
              )}
            </article>
          </section>
        </>
      ) : data ? (
        <>
          {/* 4 Color-Accented Stat Cards */}
          {stats.length > 0 && (
            <section className="ck-dash-stats" aria-label="Key metrics">
              {stats.map((stat) => {
                const icon = getStatIcon(stat.key)
                const shortHint = getStatHint(stat, user.role)
                const theme = STAT_THEMES[stat.key] ?? STAT_THEMES.default
                const content = (
                  <>
                    <span
                      className="ck-stat-top-accent"
                      style={{ background: theme.accentGradient }}
                      aria-hidden="true"
                    />
                    <div className="ck-dash-stat-head">
                      <span
                        className="ck-dash-stat-icon"
                        style={{ backgroundColor: theme.iconBg, color: theme.iconColor }}
                        aria-hidden="true"
                      >
                        {icon}
                      </span>
                      {stat.link && (
                        <span className="ck-dash-stat-arrow" aria-hidden="true">
                          →
                        </span>
                      )}
                    </div>
                    <strong className="ck-dash-stat-value">{stat.value}</strong>
                    <span className="ck-dash-stat-label">{stat.label}</span>
                    <span className="ck-dash-stat-hint">{shortHint}</span>
                  </>
                )

                return stat.link ? (
                  <Link
                    key={stat.key}
                    to={stat.link}
                    className="ck-dash-card ck-dash-stat ck-dash-stat-link"
                  >
                    {content}
                  </Link>
                ) : (
                  <article key={stat.key} className="ck-dash-card ck-dash-stat">
                    {content}
                  </article>
                )
              })}
            </section>
          )}

          {/* Identity Lifecycle: Donut Ring Chart + Stacked Bar + 4 Step Cards */}
          {lifecycle && (
            <section className="ck-dash-card ck-dash-lifecycle" aria-label="Student identity lifecycle">
              <div className="ck-dash-section-head">
                <div>
                  <span className="ck-dash-eyebrow">IDENTITY LIFECYCLE</span>
                  <h2>From University Roster to Verified Digital ID</h2>
                </div>
                <span className="ck-dash-total-pill">
                  {lifecycle.totalStudents} {lifecycle.totalStudents === 1 ? 'student' : 'students'} total
                </span>
              </div>

              {lifecycle.totalStudents === 0 ? (
                <div className="ck-dash-empty">
                  <p>No students have been added yet. Add a student to track activation, face enrollment, and digital card issuance.</p>
                  <Link to="/add-student" className="btn btn-primary btn-small">
                    Add First Student
                  </Link>
                </div>
              ) : (
                <>
                  <div className="ck-lifecycle-visual-row">
                    <LifecycleDonut
                      stages={lifecycle.stages ?? []}
                      totalStudents={lifecycle.totalStudents}
                    />

                    <div className="ck-lifecycle-bar-col">
                      <div className="ck-lifecycle-bar-meta">
                        <strong>Campus verification progress</strong>
                        <span>
                          {lifecycle.cardIssued} of {lifecycle.totalStudents} students hold an active digital ID
                        </span>
                      </div>

                      <div
                        className="ck-dash-stacked-bar"
                        role="img"
                        aria-label="Student distribution across identity lifecycle stages"
                      >
                        {(lifecycle.stages ?? []).map((stage) => {
                          const color = getStatusColor(stage.key)
                          if (stage.percentage <= 0) return null
                          return (
                            <div
                              key={stage.key}
                              className="ck-dash-stacked-seg"
                              style={{ width: `${stage.percentage}%`, backgroundColor: color.bar }}
                              title={`${stage.label}: ${stage.count} (${stage.percentage}%)`}
                            />
                          )
                        })}
                      </div>

                      <div className="ck-lifecycle-legend">
                        {(lifecycle.stages ?? []).map((stage) => {
                          const color = getStatusColor(stage.key)
                          return (
                            <span key={stage.key} className="ck-legend-item">
                              <span
                                className="ck-dash-step-dot"
                                style={{ backgroundColor: color.bar }}
                              />
                              <span>{stage.label}</span>
                              <strong>{stage.count}</strong>
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="ck-dash-lifecycle-grid">
                    {(lifecycle.stages ?? []).map((stage, idx) => {
                      const color = getStatusColor(stage.key)
                      const isEmpty = stage.count === 0
                      return (
                        <div key={stage.key} className="ck-dash-stage-wrap">
                          <Link
                            to={`/students?status=${encodeURIComponent(stage.key)}`}
                            className="ck-dash-stage"
                          >
                            <div className="ck-dash-stage-top">
                              <span className="ck-dash-stage-step">
                                <span
                                  className="ck-dash-step-dot"
                                  style={{ backgroundColor: color.bar }}
                                />
                                Step {idx + 1}
                              </span>
                              <span
                                className={
                                  isEmpty ? 'ck-dash-stage-empty-note' : 'ck-dash-stage-pct'
                                }
                                style={isEmpty ? undefined : { color: color.color }}
                              >
                                {isEmpty ? 'No students yet' : `${stage.percentage}%`}
                              </span>
                            </div>

                            <div className="ck-dash-stage-main">
                              <strong className="ck-dash-stage-count">{stage.count}</strong>
                              <span className="ck-dash-stage-label">{stage.label}</span>
                            </div>

                            <div className="ck-dash-stage-foot">
                              <span className="ck-dash-stage-hint">{color.hint}</span>
                              <span className="ck-dash-stage-cta">View →</span>
                            </div>
                          </Link>
                          {idx < (lifecycle.stages?.length ?? 0) - 1 && (
                            <span className="ck-dash-stage-connector" aria-hidden="true">
                              ›
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </section>
          )}

          {/* Action Needed Panel (Real Data Only) */}
          {isIdentityAdmin && lifecycle && (
            <section className="ck-dash-card ck-dash-actions-panel" aria-label="Action needed">
              <div className="ck-dash-section-head">
                <div>
                  <span className="ck-dash-eyebrow">NEXT STEPS</span>
                  <h2>Action needed</h2>
                </div>
                {actionItems.length > 0 && (
                  <span className="ck-dash-total-pill">
                    {actionItems.length} {actionItems.length === 1 ? 'item' : 'items'}
                  </span>
                )}
              </div>

              {actionItems.length > 0 ? (
                <div className="ck-dash-action-list">
                  {actionItems.map((item) => (
                    <div key={item.key} className="ck-dash-action-row">
                      <div className="ck-dash-action-copy">
                        <strong>{item.title}</strong>
                        <span>{item.description}</span>
                      </div>
                      <Link to={item.to} className="btn btn-small btn-primary">
                        {item.buttonLabel}
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ck-dash-caught-up">
                  <span className="ck-dash-caught-up-icon" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <div>
                    <strong>All caught up</strong>
                    <p>No card requests awaiting review and all onboarded students have activated their accounts.</p>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Lower Section: Biometric Security + Prioritized Recent Activity */}
          <section className={security ? 'ck-dash-grid' : 'ck-dash-single'}>
            {security && (
              <article className="ck-dash-card ck-dash-security" aria-label="Biometric security">
                <div className="ck-dash-section-head">
                  <div>
                    <span className="ck-dash-eyebrow">BIOMETRIC SECURITY</span>
                    <h2>Face Verification &amp; Liveness</h2>
                  </div>
                  <div className="ck-sec-head-chips">
                    <span className="ck-shield-chip">
                      <span className="ck-shield-dot" aria-hidden="true" />
                      Shield active
                    </span>
                    <span className="ck-dash-tz-note">Today · {security.timeZone ?? KARACHI_TZ}</span>
                  </div>
                </div>

                {security.failedVerificationsToday === 0 &&
                  security.livenessBlockedToday === 0 && (
                    <div className="ck-sec-clear-banner">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
                        <path d="M9 12l2 2 4-4" />
                      </svg>
                      <span>No incidents today — all biometric checks are clean</span>
                    </div>
                  )}

                <div className="ck-dash-sec-list">
                  <div className="ck-dash-sec-row">
                    <div className="ck-dash-sec-left">
                      <span className="ck-dash-sec-badge ck-dash-sec-badge-blue" aria-hidden="true">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="10" r="3.5" />
                          <path d="M6 20c1.2-2.7 3.4-4 6-4s4.8 1.3 6 4" />
                        </svg>
                      </span>
                      <div className="ck-dash-sec-copy">
                        <strong>Face verifications today</strong>
                        <span>Completed verification checks since midnight PKT</span>
                      </div>
                    </div>
                    <strong className="ck-dash-sec-num">{security.faceVerificationsToday}</strong>
                  </div>

                  <div className="ck-dash-sec-row">
                    <div className="ck-dash-sec-left">
                      <span className="ck-dash-sec-badge ck-dash-sec-badge-amber" aria-hidden="true">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="9" />
                          <line x1="12" y1="8" x2="12" y2="12" />
                          <line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                      </span>
                      <div className="ck-dash-sec-copy">
                        <strong>Failed verification attempts</strong>
                        <span>
                          Today ({security.failedVerificationsTotal} all-time in verification log)
                        </span>
                      </div>
                    </div>
                    <strong
                      className={
                        security.failedVerificationsToday > 0
                          ? 'ck-dash-sec-num ck-dash-sec-warn'
                          : 'ck-dash-sec-num'
                      }
                    >
                      {security.failedVerificationsToday}
                    </strong>
                  </div>

                  <div className="ck-dash-sec-row">
                    <div className="ck-dash-sec-left">
                      <span className="ck-dash-sec-badge ck-dash-sec-badge-green" aria-hidden="true">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
                          <path d="M9 12l2 2 4-4" />
                        </svg>
                      </span>
                      <div className="ck-dash-sec-copy">
                        <strong>Spoof / liveness blocked</strong>
                        <span>
                          Verification liveness rejections ({security.livenessBlockedTotal} all-time)
                        </span>
                      </div>
                    </div>
                    <strong
                      className={
                        security.livenessBlockedToday > 0
                          ? 'ck-dash-sec-num ck-dash-sec-warn'
                          : 'ck-dash-sec-num'
                      }
                    >
                      {security.livenessBlockedToday}
                    </strong>
                  </div>

                  <div className="ck-dash-sec-row ck-dash-sec-row-muted">
                    <div className="ck-dash-sec-left">
                      <span className="ck-dash-sec-badge ck-dash-sec-badge-neutral" aria-hidden="true">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="9" />
                          <line x1="12" y1="16" x2="12" y2="12" />
                          <line x1="12" y1="8" x2="12.01" y2="8" />
                        </svg>
                      </span>
                      <div className="ck-dash-sec-copy">
                        <strong>Registration-stage liveness blocks</strong>
                        <span>Initial face registration rejects spoofs without storing an attempt row</span>
                      </div>
                    </div>
                    <span className="ck-dash-not-tracked">
                      {security.registrationLivenessBlockedStatus ?? 'Not tracked yet'}
                    </span>
                  </div>
                </div>
              </article>
            )}

            <article className="ck-dash-card ck-dash-activity" aria-label="Recent activity">
              <div className="ck-dash-section-head">
                <div>
                  <span className="ck-dash-eyebrow">AUDIT TRAIL</span>
                  <h2>Recent Activity</h2>
                </div>
                <span className="ck-dash-tz-note">Prioritized events</span>
              </div>

              {meaningfulEvents.length > 0 || routineEvents.length > 0 ? (
                <ul className="ck-dash-activity-list">
                  {meaningfulEvents.map((entry, idx) => {
                    const meta = getActivityMeta(entry.action)
                    return (
                      <li
                        key={`${entry.createdAtUtc}-${entry.action}-${idx}`}
                        className="ck-dash-activity-item"
                      >
                        <span
                          className={`ck-dash-act-icon ck-dash-act-icon-${meta.tone}`}
                          aria-hidden="true"
                        >
                          {meta.svg}
                        </span>
                        <div className="ck-dash-act-body">
                          <p className="ck-dash-act-label">{entry.label}</p>
                          <span className="ck-dash-act-actor">{entry.actor ?? 'System'}</span>
                        </div>
                        <time
                          className="ck-dash-act-time"
                          dateTime={entry.createdAtUtc}
                          title={formatKarachiDateTime(entry.createdAtUtc)}
                        >
                          {formatRelativeTime(entry.createdAtUtc)}
                        </time>
                      </li>
                    )
                  })}

                  {routineEvents.length > 0 && (
                    <li className="ck-dash-activity-item ck-dash-activity-routine">
                      <span
                        className="ck-dash-act-icon ck-dash-act-icon-routine"
                        aria-hidden="true"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                          <polyline points="10 17 15 12 10 7" />
                          <line x1="15" y1="12" x2="3" y2="12" />
                        </svg>
                      </span>
                      <div className="ck-dash-act-body">
                        <p className="ck-dash-act-label ck-dash-act-label-muted">
                          {routineEvents.length === 1
                            ? '1 sign-in / sign-out event'
                            : `${routineEvents.length} sign-in / sign-out events`}
                        </p>
                        <span className="ck-dash-act-actor">Routine session activity</span>
                      </div>
                      <time
                        className="ck-dash-act-time"
                        dateTime={routineEvents[0].createdAtUtc}
                        title={formatKarachiDateTime(routineEvents[0].createdAtUtc)}
                      >
                        {formatRelativeTime(routineEvents[0].createdAtUtc)}
                      </time>
                    </li>
                  )}
                </ul>
              ) : (
                <div className="ck-dash-empty">
                  <p>No activity recorded yet. Student onboarding, card approvals, and face checks will appear here.</p>
                </div>
              )}
            </article>
          </section>
        </>
      ) : null}
    </div>
  )
}
