import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api/client'
import { STATUS_COLORS } from '../statusColors'

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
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

function formatBatchRange(rawBatch) {
  const value = rawBatch?.trim()
  if (!value) return null
  if (/^\d{4}\s*[-–]\s*\d{4}$/.test(value)) {
    return value.replace(/\s*[-–]\s*/, '–')
  }
  if (/^\d{4}$/.test(value)) {
    const endYear = Number(value)
    if (endYear >= 2004 && endYear <= 2100) {
      return `${endYear - 4}–${endYear}`
    }
  }
  return value
}

function cardStatusBadge(status) {
  switch (status) {
    case 'Active':
      return { bg: '#E7F6EF', color: '#146C4E', border: '#BBF7D0', label: 'Active' }
    case 'Pending':
      return { bg: '#EDF3FE', color: '#1749B8', border: '#BFDBFE', label: 'Pending' }
    case 'Revoked':
      return { bg: '#FDECEA', color: '#B42318', border: '#FECACA', label: 'Revoked' }
    case 'Expired':
      return { bg: '#FFF6E0', color: '#8A5A00', border: '#FDE68A', label: 'Expired' }
    default:
      return { bg: '#F1F5F9', color: '#334155', border: '#CBD5E1', label: 'None' }
  }
}

export default function StudentCardPreviewPage() {
  const { id } = useParams()
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [issuing, setIssuing] = useState(false)
  const [issueNotice, setIssueNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setPreview(await api.getStudentCardPreview(id))
    } catch (err) {
      setError(err.message)
      setPreview(null)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function handleIssueCard() {
    if (issuing) return
    setIssuing(true)
    setError('')
    setIssueNotice('')
    try {
      const updated = await api.issueStudentCard(id)
      setPreview(updated)
      setIssueNotice(
        updated.hasFaceRegistered
          ? `Digital card ${updated.cardNumber} issued and active.`
          : `Digital card ${updated.cardNumber} issued. Face enrollment is still pending on the student's mobile app.`,
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setIssuing(false)
    }
  }

  const cardBadge = cardStatusBadge(preview?.cardStatus)
  const isActive = preview?.cardStatus === 'Active'
  const batchRange = formatBatchRange(preview?.batch)
  const academicText =
    preview?.program &&
    preview?.departmentName &&
    preview.program.toLowerCase() !== preview.departmentName.toLowerCase()
      ? `${preview.program} · ${preview.departmentName}`
      : preview?.program || preview?.departmentName || 'Department not assigned'

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">ADMIN CARD PREVIEW</p>
          <h1>{preview ? `${preview.fullName} — Digital ID` : 'Student Card Preview'}</h1>
          <p className="muted">
            Inspect display details and issue an Active digital card directly. Live rotating QR
            passes are generated exclusively inside the student&apos;s own verified session.
          </p>
        </div>
        <div className="header-actions" style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Link className="btn btn-ghost" to="/students">
            ← Back to Directory
          </Link>
          {preview && !isActive && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleIssueCard}
              disabled={issuing}
            >
              {issuing ? 'Issuing card…' : 'Issue card'}
            </button>
          )}
        </div>
      </header>

      {/* Prominent non-identification watermark banner */}
      <div
        role="status"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          padding: '0.85rem 1.15rem',
          borderRadius: '12px',
          background: '#FFF6E0',
          border: '1px solid #FDE68A',
          color: '#8A5A00',
          fontWeight: 700,
          fontSize: '0.9rem',
        }}
      >
        <span>Admin preview - not valid for identification</span>
        <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
          Display-only view · No live QR code or biometric data shown
        </span>
      </div>

      {error && <p className="form-error">{error}</p>}

      {issueNotice && (
        <div
          style={{
            padding: '0.85rem 1.15rem',
            borderRadius: '12px',
            background: '#E7F6EF',
            border: '1px solid #BBF7D0',
            color: '#146C4E',
            fontWeight: 600,
            fontSize: '0.9rem',
          }}
        >
          {issueNotice}
        </div>
      )}

      {loading ? (
        <section className="card">
          <p className="muted">Loading student card preview…</p>
        </section>
      ) : preview ? (
        <>
          <section className="digital-card" aria-label="Admin preview of CampusKey digital student card">
            <div className="digital-card-head">
              <div className="digital-brand">
                <span className="digital-brand-mark">CK</span>
                <span>
                  <strong>CampusKey</strong>
                  <small>Official Student Identity · Admin Preview</small>
                </span>
              </div>
              <span
                className="badge"
                style={{
                  background: cardBadge.bg,
                  color: cardBadge.color,
                  border: `1px solid ${cardBadge.border}`,
                  fontWeight: 700,
                }}
              >
                {cardBadge.label}
              </span>
            </div>

            <div className="digital-card-main">
              <div className="card-photo" aria-hidden="true">
                {initials(preview.fullName)}
              </div>

              <div className="card-identity">
                <p className="card-overline">Name</p>
                <h2>{preview.fullName}</h2>
                <p className="card-reg">
                  ID {preview.regNo}
                  {batchRange ? ` · Batch ${batchRange}` : ''}
                </p>
                <p className="card-department">{academicText}</p>
              </div>

              {/* Deliberately no QR code in admin preview */}
              <div
                style={{
                  width: '168px',
                  minHeight: '140px',
                  borderRadius: '14px',
                  border: '1px dashed rgba(219, 234, 254, 0.38)',
                  background: 'rgba(7, 30, 74, 0.45)',
                  padding: '0.9rem',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  gap: '0.35rem',
                }}
              >
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    letterSpacing: '0.09em',
                    textTransform: 'uppercase',
                    color: '#93C5FD',
                  }}
                >
                  QR Hidden
                </span>
                <span style={{ fontSize: '0.72rem', color: 'rgba(219, 234, 254, 0.8)', lineHeight: 1.4 }}>
                  Admin preview — not valid for identification.
                </span>
              </div>
            </div>

            <div className="digital-card-foot">
              <div>
                <span>Card serial</span>
                <strong className="mono">{preview.cardNumber ?? 'Not yet issued'}</strong>
              </div>
              <div>
                <span>Issued</span>
                <strong>{formatDate(preview.issuedAtUtc)}</strong>
              </div>
              <div>
                <span>Valid until</span>
                <strong>{formatDate(preview.expiresAtUtc)}</strong>
              </div>
              <div className="card-foot-note">Admin preview · No live QR</div>
            </div>
          </section>

          <section className="card" style={{ maxWidth: '920px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <p className="eyebrow">IDENTITY STATUS</p>
                <h2 style={{ margin: '0.2rem 0 0.3rem' }}>Card &amp; Biometric Readiness</h2>
                <p className="muted">
                  {isActive && !preview.hasFaceRegistered
                    ? 'The digital card is Active, but the student has not enrolled their face yet. They will complete face verification in the mobile app.'
                    : isActive && preview.hasFaceRegistered
                      ? 'The digital card is Active and the student has enrolled their face biometric profile.'
                      : 'No Active digital card exists for this student yet. Issue a card directly below or wait for a student card request.'}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                {isActive && !preview.hasFaceRegistered ? (
                  <span
                    className="badge"
                    style={{
                      background: STATUS_COLORS.CardIssuedFacePending.bg,
                      color: STATUS_COLORS.CardIssuedFacePending.color,
                      border: `1px solid ${STATUS_COLORS.CardIssuedFacePending.border}`,
                      fontWeight: 700,
                    }}
                  >
                    {STATUS_COLORS.CardIssuedFacePending.label}
                  </span>
                ) : (
                  <span
                    className="badge"
                    style={{
                      background: preview.hasFaceRegistered ? '#E7F6EF' : '#F1F5F9',
                      color: preview.hasFaceRegistered ? '#146C4E' : '#334155',
                      fontWeight: 700,
                    }}
                  >
                    {preview.hasFaceRegistered ? 'Face enrolled' : 'Face not enrolled'}
                  </span>
                )}
                {!isActive && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleIssueCard}
                    disabled={issuing}
                  >
                    {issuing ? 'Issuing card…' : 'Issue card'}
                  </button>
                )}
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  )
}
