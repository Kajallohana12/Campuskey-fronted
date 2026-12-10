import { useEffect, useRef, useState } from 'react'
import { api } from '../api/client'

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function initials(name) {
  return (name ?? '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

function upsertMeta(name, content) {
  const existing = document.querySelector(`meta[name="${name}"]`)
  const previousContent = existing?.getAttribute('content') ?? null
  const created = !existing
  const tag = existing ?? document.createElement('meta')
  tag.setAttribute('name', name)
  tag.setAttribute('content', content)
  if (created) document.head.appendChild(tag)
  return () => {
    if (created) {
      tag.remove()
    } else if (previousContent !== null) {
      tag.setAttribute('content', previousContent)
    }
  }
}

export default function VerifyPage() {
  // Capture token synchronously once so React StrictMode double-effect never
  // loses it after history.replaceState strips the query string.
  const tokenRef = useRef(null)
  if (tokenRef.current === null) {
    tokenRef.current = new URLSearchParams(window.location.search).get('t') ?? ''
  }

  const [state, setState] = useState({ loading: true, result: null, error: '' })

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'CampusKey — Identity Verification'
    const restoreRobots = upsertMeta('robots', 'noindex, nofollow')
    const restoreReferrer = upsertMeta('referrer', 'no-referrer')

    // Immediately remove the token from the browser address bar.
    if (window.location.search || window.location.hash) {
      window.history.replaceState({}, '', '/verify')
    }

    return () => {
      document.title = previousTitle
      restoreRobots()
      restoreReferrer()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const token = tokenRef.current

    if (!token) {
      setState({
        loading: false,
        result: {
          status: 'Invalid',
          message: 'No verification code was provided in this link.',
          checkedAtUtc: new Date().toISOString(),
        },
        error: '',
      })
      return undefined
    }

    api
      .verifyCardLink(token)
      .then((result) => {
        if (!cancelled) {
          setState({ loading: false, result, error: '' })
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setState({
            loading: false,
            result: null,
            error:
              err.status === 429
                ? 'Too many verification checks. Please wait a moment and try again.'
                : err.message || 'Unable to verify right now. Please try again.',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  const { loading, result, error } = state
  const status = result?.status
  const isValid = status === 'Valid'
  const isExpired = status === 'Expired'
  const showAdminFields = Boolean(result?.regNo || result?.batch || result?.cardStatus)

  const theme = isValid
    ? {
        bar: '#15803D',
        bg: '#E7F6EF',
        color: '#146C4E',
        border: '#BBF7D0',
        badge: 'Verified',
        heading: 'Verified CampusKey student',
      }
    : isExpired
      ? {
          bar: '#D97706',
          bg: '#FFF6E0',
          color: '#8A5A00',
          border: '#FDE68A',
          badge: 'Expired',
          heading: 'Expired',
        }
      : {
          bar: '#B42318',
          bg: '#FDECEA',
          color: '#B42318',
          border: '#FECACA',
          badge: 'Invalid',
          heading: 'Invalid',
        }

  return (
    <div
      style={{
        minHeight: '100vh',
        background:
          'radial-gradient(900px 480px at 50% -10%, rgba(29, 95, 224, 0.14), transparent 65%), #F3F6FC',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem 1rem',
      }}
    >
      <main
        style={{
          width: '100%',
          maxWidth: '470px',
          background: '#FFFFFF',
          borderRadius: '22px',
          border: '1px solid rgba(203, 213, 225, 0.85)',
          boxShadow: '0 26px 60px -28px rgba(10, 42, 102, 0.34), 0 0 0 1px rgba(15, 23, 42, 0.03)',
          overflow: 'hidden',
        }}
      >
        {/* Executive Navy Brand Bar */}
        <header
          style={{
            background: 'linear-gradient(135deg, #071E4A 0%, #0A2A66 60%, #1749B8 100%)',
            color: '#FFFFFF',
            padding: '1.15rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
            <span
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: '#FFFFFF',
                color: '#0A2A66',
                fontWeight: 900,
                fontSize: '0.85rem',
                display: 'grid',
                placeItems: 'center',
                letterSpacing: '-0.02em',
              }}
            >
              CK
            </span>
            <div>
              <strong style={{ display: 'block', fontSize: '1rem', lineHeight: 1.2 }}>
                CampusKey
              </strong>
              <small style={{ color: '#BFDBFE', fontSize: '0.72rem', letterSpacing: '0.06em' }}>
                OFFICIAL ID VERIFICATION
              </small>
            </div>
          </div>

          {!loading && !error && (
            <span
              className="badge"
              style={{
                background: theme.bg,
                color: theme.color,
                border: `1px solid ${theme.border}`,
                fontWeight: 800,
              }}
            >
              {theme.badge}
            </span>
          )}
        </header>

        {/* Top Status Accent Strip */}
        {!loading && !error && (
          <div style={{ height: '4px', width: '100%', background: theme.bar }} />
        )}

        <div style={{ padding: '1.35rem 1.25rem', display: 'grid', gap: '1.1rem' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '2rem 0.5rem' }}>
              <p className="eyebrow" style={{ marginBottom: '0.35rem' }}>
                CHECKING SIGNATURE
              </p>
              <h1 style={{ fontSize: '1.25rem', margin: '0 0 0.4rem', color: '#0B1B33' }}>
                Verifying CampusKey ID…
              </h1>
              <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                Validating the cryptographic signature and 60-second window.
              </p>
            </div>
          ) : error ? (
            <div
              role="alert"
              style={{
                padding: '1rem',
                borderRadius: '14px',
                background: '#FDECEA',
                border: '1px solid #FECACA',
                color: '#B42318',
              }}
            >
              <strong style={{ display: 'block', marginBottom: '0.25rem' }}>
                Verification unavailable
              </strong>
              <span style={{ fontSize: '0.9rem' }}>{error}</span>
            </div>
          ) : (
            <>
              {/* Status Banner */}
              <div
                role="status"
                style={{
                  padding: '0.95rem 1rem',
                  borderRadius: '14px',
                  background: theme.bg,
                  border: `1px solid ${theme.border}`,
                  color: theme.color,
                }}
              >
                <h1
                  style={{
                    margin: 0,
                    fontSize: '1.15rem',
                    fontWeight: 800,
                    color: theme.color,
                  }}
                >
                  {theme.heading}
                </h1>
                {isExpired ? (
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.9rem', fontWeight: 600 }}>
                    Ask the student to open a fresh code.
                  </p>
                ) : !isValid ? (
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.9rem', fontWeight: 600 }}>
                    {result?.message || 'This CampusKey verification link is not valid.'}
                  </p>
                ) : null}
              </div>

              {/* Verified Student Identity Details */}
              {isValid && (
                <>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.85rem',
                      padding: '0.9rem',
                      borderRadius: '14px',
                      background: '#F5F8FD',
                      border: '1px solid #E3EAF4',
                    }}
                  >
                    <div
                      aria-hidden="true"
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '14px',
                        background: '#0A2A66',
                        color: '#FFFFFF',
                        fontWeight: 800,
                        fontSize: '1.05rem',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {initials(result.fullName)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span
                        style={{
                          display: 'block',
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          letterSpacing: '0.09em',
                          textTransform: 'uppercase',
                          color: '#1D5FE0',
                        }}
                      >
                        Student Name
                      </span>
                      <strong
                        style={{
                          display: 'block',
                          fontSize: '1.15rem',
                          color: '#0B1B33',
                          lineHeight: 1.25,
                        }}
                      >
                        {result.fullName}
                      </strong>
                    </div>
                  </div>

                  <dl
                    style={{
                      margin: 0,
                      borderRadius: '14px',
                      border: '1px solid #E3EAF4',
                      background: '#FFFFFF',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        padding: '0.75rem 0.95rem',
                        borderBottom: '1px solid #EFF3FA',
                      }}
                    >
                      <dt style={{ color: '#5B6B85', fontSize: '0.85rem', fontWeight: 600 }}>
                        Program
                      </dt>
                      <dd
                        style={{
                          margin: 0,
                          color: '#0B1B33',
                          fontSize: '0.88rem',
                          fontWeight: 700,
                          textAlign: 'right',
                        }}
                      >
                        {result.program ?? '—'}
                      </dd>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        padding: '0.75rem 0.95rem',
                        borderBottom: '1px solid #EFF3FA',
                      }}
                    >
                      <dt style={{ color: '#5B6B85', fontSize: '0.85rem', fontWeight: 600 }}>
                        Department
                      </dt>
                      <dd
                        style={{
                          margin: 0,
                          color: '#0B1B33',
                          fontSize: '0.88rem',
                          fontWeight: 700,
                          textAlign: 'right',
                        }}
                      >
                        {result.departmentName ?? '—'}
                      </dd>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        padding: '0.75rem 0.95rem',
                      }}
                    >
                      <dt style={{ color: '#5B6B85', fontSize: '0.85rem', fontWeight: 600 }}>
                        Valid until
                      </dt>
                      <dd
                        style={{
                          margin: 0,
                          color: '#146C4E',
                          fontSize: '0.88rem',
                          fontWeight: 800,
                          textAlign: 'right',
                        }}
                      >
                        {formatDate(result.validUntilUtc)}
                      </dd>
                    </div>
                  </dl>
                </>
              )}

              {/* Admin-only extra fields (returned by server only for SuperAdmin / own-dept DepartmentAdmin) */}
              {showAdminFields && (
                <section
                  aria-label="Administrator details"
                  style={{
                    borderRadius: '14px',
                    border: '1px solid #BFDBFE',
                    background: '#EDF3FE',
                    padding: '0.85rem 0.95rem',
                    display: 'grid',
                    gap: '0.55rem',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      letterSpacing: '0.09em',
                      textTransform: 'uppercase',
                      color: '#1749B8',
                    }}
                  >
                    Administrator View
                  </span>
                  {result.regNo && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                      <span style={{ color: '#334155', fontSize: '0.84rem', fontWeight: 600 }}>
                        Registration no
                      </span>
                      <strong className="mono" style={{ color: '#0A2A66', fontSize: '0.86rem' }}>
                        {result.regNo}
                      </strong>
                    </div>
                  )}
                  {result.batch && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                      <span style={{ color: '#334155', fontSize: '0.84rem', fontWeight: 600 }}>
                        Batch
                      </span>
                      <strong style={{ color: '#0A2A66', fontSize: '0.86rem' }}>
                        {result.batch}
                      </strong>
                    </div>
                  )}
                  {result.cardStatus && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                      <span style={{ color: '#334155', fontSize: '0.84rem', fontWeight: 600 }}>
                        Card status
                      </span>
                      <strong style={{ color: '#0A2A66', fontSize: '0.86rem' }}>
                        {result.cardStatus}
                      </strong>
                    </div>
                  )}
                </section>
              )}

              <p
                style={{
                  margin: 0,
                  fontSize: '0.78rem',
                  color: '#5B6B85',
                  textAlign: 'center',
                }}
              >
                Checked {formatDateTime(result?.checkedAtUtc)} · CampusKey Digital ID
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
