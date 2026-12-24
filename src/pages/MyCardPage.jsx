import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { FEATURES } from '../features'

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

function statusClass(status) {
  return `badge badge-${String(status).toLowerCase()}`
}

function describeFaceError(error) {
  switch (error?.code) {
    case 'FACE_NOT_DETECTED':
      return 'No face was found. Centre your face inside the oval in good lighting and try again.'
    case 'FACE_LIVENESS_FAILED':
      return 'Liveness check failed. Use a live person in front of the camera — photos and screens are rejected.'
    case 'FACE_QUALITY_LOW':
      return 'Image is too dark or blurry. Move closer to the camera, hold still, and try again.'
    case 'FACE_CHALLENGE_EXPIRED':
    case 'FACE_CHALLENGE_USED':
      return 'Verification challenge expired. Click Capture & Unlock again.'
    case 'FACE_VERIFICATION_LOCKED':
      return 'Too many failed attempts. Please wait 10 minutes before trying again.'
    case 'FACE_NOT_REGISTERED':
      return 'Please enrol your face first to unlock your digital ID card.'
    case 'FACE_IMAGE_TOO_LARGE':
      return 'Image is too large. Please try again with a standard camera capture.'
    case 'FACE_ENGINE_INVALID_OUTPUT':
      return 'Face engine returned an unexpected result. Please try again.'
    default:
      return error?.message || 'Face verification failed. Please try again.'
  }
}

const statusCopy = {
  NotRequested: {
    title: 'Get your digital CampusKey ID',
    body: 'Apply once. Your department reviews the request, then your card, rotating QR and campus identity are available on web and mobile.',
  },
  Pending: {
    title: 'Your application is with your department',
    body: 'You will be able to open the card as soon as a Department Admin approves the request.',
  },
  Rejected: {
    title: 'Your application needs attention',
    body: 'Check the reviewer’s reason below, then submit a new request when the issue is resolved.',
  },
  Revoked: {
    title: 'This card has been revoked',
    body: 'The old card and QR are no longer valid. Contact your department, then apply for a replacement card.',
  },
  Expired: {
    title: 'This card has expired',
    body: 'Apply for a replacement to restore your digital ID and rotating QR.',
  },
}

export default function MyCardPage() {
  const {
    user,
    faceVerifiedAt,
    biometricSessionMs,
    markFaceVerified,
    lockFaceSession,
  } = useAuth()

  const [data, setData] = useState(null)
  const [faceStatus, setFaceStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [qr, setQr] = useState(null)
  const [qrError, setQrError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [nowTs, setNowTs] = useState(() => Date.now())

  // Inline biometric unlock camera state
  const [cameraState, setCameraState] = useState('off')
  const [cameraError, setCameraError] = useState('')
  const [verifyBusy, setVerifyBusy] = useState(false)
  const [verifyError, setVerifyError] = useState('')

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraState('off')
  }, [])

  useEffect(() => () => stopCamera(), [stopCamera])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const [cardRes, faceRes] = await Promise.allSettled([
      api.myCard(),
      FEATURES.faceVerification ? api.faceStatus() : Promise.resolve(null),
    ])

    if (cardRes.status === 'fulfilled') {
      setData(cardRes.value)
    } else {
      setError(cardRes.reason?.message || 'Unable to load your digital card.')
    }

    if (faceRes.status === 'fulfilled') {
      setFaceStatus(faceRes.value)
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!faceVerifiedAt) return undefined
    setNowTs(Date.now())
    const timer = setInterval(() => setNowTs(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [faceVerifiedAt])

  const activeCard = data?.card?.status === 'Active' ? data.card : null
  const activeCardId = activeCard?.id

  const remainingBiometricMs = faceVerifiedAt
    ? Math.max(0, biometricSessionMs - (nowTs - faceVerifiedAt))
    : 0
  const isBiometricUnlocked = !FEATURES.faceVerification || remainingBiometricMs > 0
  const remainingBiometricMins = Math.max(1, Math.ceil(remainingBiometricMs / 60000))

  useEffect(() => {
    if (isBiometricUnlocked) {
      stopCamera()
    }
  }, [isBiometricUnlocked, stopCamera])

  useEffect(() => {
    if (!activeCardId || !isBiometricUnlocked) {
      setQr(null)
      setQrError('')
      setSeconds(0)
      return undefined
    }

    let cancelled = false

    async function refreshQr() {
      try {
        const next = await api.myCardQr()
        if (cancelled) return
        setQr(next)
        setQrError('')
        setSeconds(
          Math.max(0, Math.round((new Date(next.expiresAtUtc).getTime() - Date.now()) / 1000)),
        )
      } catch (err) {
        if (!cancelled) setQrError(err.message)
      }
    }

    refreshQr()
    const rotate = setInterval(refreshQr, 50000)
    const tick = setInterval(() => setSeconds((value) => (value > 0 ? value - 1 : 0)), 1000)

    return () => {
      cancelled = true
      clearInterval(rotate)
      clearInterval(tick)
    }
  }, [activeCardId, isBiometricUnlocked, refreshKey])

  async function startCamera() {
    if (cameraState === 'starting' || cameraState === 'live') return

    setCameraError('')
    setVerifyError('')
    setCameraState('starting')

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser does not expose a camera. Use a device with a webcam or the mobile app.')
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
      })

      streamRef.current = stream
      const video = videoRef.current
      if (!video) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      video.srcObject = stream
      await video.play()
      setCameraState('live')
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setCameraState('error')
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser and try again.'
          : err?.name === 'NotFoundError'
            ? 'No webcam was found on this device.'
            : err?.name === 'NotReadableError'
              ? 'Your webcam is in use by another app (such as the emulator). Close it there and retry.'
              : err?.message ?? 'Could not start the camera.',
      )
    }
  }

  function captureFrame() {
    const video = videoRef.current
    if (!video || !video.videoWidth) {
      throw new Error('Camera is still starting. Wait a moment and try again.')
    }

    const maxSide = 1024
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight))
    const canvas = canvasRef.current
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.9)
  }

  async function runBiometricVerification(imageBase64) {
    setVerifyError('')
    setVerifyBusy(true)
    try {
      const challenge = await api.faceChallenge()
      const verified = await api.verifyFace(imageBase64, challenge.nonce, 'CardOpen')

      if (verified?.success) {
        stopCamera()
        markFaceVerified()
        return
      }

      const specificError =
        verified?.failureMessage ||
        (verified?.failureReason === 'LIVENESS_FAILED'
          ? 'Spoof / static photo detected! Printed photos, static images, and phone screens are rejected. Please show your live face directly to the camera.'
          : verified?.failureReason === 'FACE_MISMATCH'
            ? 'Live face does not match your enrolled CampusKey profile. Ensure only the registered student is in front of the camera.'
            : verified?.failureReason === 'LOW_QUALITY'
              ? 'Face image is too blurry, dark, or far from the camera. Move closer in clear lighting and hold steady.'
              : 'Face verification did not pass. Center your face in good lighting and try again.')
      setVerifyError(specificError)
      api.faceStatus().then(setFaceStatus).catch(() => {})
    } catch (err) {
      setVerifyError(describeFaceError(err))
      api.faceStatus().then(setFaceStatus).catch(() => {})
    } finally {
      setVerifyBusy(false)
    }
  }

  async function handleCaptureAndUnlock() {
    if (cameraState !== 'live') {
      setVerifyError('Start the camera and centre your face inside the oval first.')
      return
    }
    try {
      const imageBase64 = captureFrame()
      await runBiometricVerification(imageBase64)
    } catch (err) {
      setVerifyError(err.message || 'Could not capture frame from camera.')
    }
  }

  async function requestCard() {
    setBusy(true)
    setError('')
    try {
      await api.requestCard()
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="page">
        <p className="muted">Loading your digital card…</p>
      </div>
    )
  }

  const status = data?.status ?? 'NotRequested'
  const rejected = status === 'Rejected'
  const pending = status === 'Pending'
  const copy = statusCopy[status] ?? statusCopy.NotRequested
  const canRequest = data?.canRequest ?? status === 'NotRequested'
  const faceRegistered = Boolean(faceStatus?.isRegistered)
  const faceEngineReady = faceStatus?.engineReady !== false
  const faceLocked = Boolean(faceStatus?.isVerificationLocked)

  return (
    <div className="page ck-mycard-page">
      <header className="page-header ck-mycard-header">
        <div>
          <p className="eyebrow">Student Identity</p>
          <h1>My Digital ID Card</h1>
          <p className="muted">
            Your official CampusKey ID and rotating 60-second QR are protected by live biometric verification.
          </p>
        </div>
        <div className="header-actions">
          <span className={statusClass(status)}>
            {status === 'NotRequested' ? 'Not requested' : status}
          </span>
          <button type="button" className="btn btn-ghost ck-icon-btn" onClick={load}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            Refresh
          </button>
        </div>
      </header>

      {error && <p className="form-error">{error}</p>}

      {activeCard ? (
        !isBiometricUnlocked ? (
          <section className="card ck-vault-card" aria-label="Face biometric unlock required">
            <div className="ck-vault-grid">
              {/* Left Column: Identity Context & Security Assurance */}
              <div className="ck-vault-info">
                <div className="ck-vault-badge-row">
                  <span className="ck-vault-lock-pill">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="11" width="18" height="11" rx="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    Biometric Verification Required
                  </span>
                </div>

                <h2 className="ck-vault-title">Verify your face to unlock your Digital ID</h2>
                <p className="ck-vault-desc">
                  Confirm your identity with a quick live camera check to access your official
                  student credential and 60-second rotating verification QR code.
                </p>

                {/* Student Credential Strip */}
                <div className="ck-vault-student">
                  <span className="ck-vault-avatar">
                    {initials(data.studentName ?? user.fullName ?? user.username)}
                  </span>
                  <div className="ck-vault-student-meta">
                    <strong>{data.studentName ?? user.fullName ?? user.username}</strong>
                    <span className="mono">
                      ID {data.regNo ?? user.username}
                      {data.departmentName ? ` · ${data.departmentName}` : ''}
                    </span>
                  </div>
                  <span className="ck-vault-card-state">
                    <i aria-hidden="true" />
                    ID Locked
                  </span>
                </div>

                {/* Security Highlights */}
                <ul className="ck-vault-checklist">
                  <li>
                    <span className="ck-vault-check-icon ck-vault-check-blue" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
                        <path d="M9 12l2 2 4-4" />
                      </svg>
                    </span>
                    <div>
                      <strong>Passive Anti-Spoofing Active</strong>
                      <span>Live camera only — static photos, prints, and phone screens are rejected.</span>
                    </div>
                  </li>
                  <li>
                    <span className="ck-vault-check-icon ck-vault-check-teal" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="9" />
                        <polyline points="12 7 12 12 15 14" />
                      </svg>
                    </span>
                    <div>
                      <strong>10-Minute Verified Session</strong>
                      <span>Unlocks your official card and rotating HMAC-SHA256 QR immediately.</span>
                    </div>
                  </li>
                  <li>
                    <span className="ck-vault-check-icon ck-vault-check-navy" aria-hidden="true">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </span>
                    <div>
                      <strong>Privacy-First Processing</strong>
                      <span>Captured frame is discarded in memory after encrypted 512-D matching.</span>
                    </div>
                  </li>
                </ul>

                <div className="ck-vault-footer-link">
                  <Link className="ck-inline-link" to="/face">
                    Manage face biometric profile →
                  </Link>
                </div>
              </div>

              {/* Right Column: Live Biometric Scanner Console */}
              <div className="ck-vault-scanner-col">
                {verifyError && (
                  <div className="form-error ck-vault-error" role="alert">
                    {verifyError}
                  </div>
                )}

                {!faceRegistered ? (
                  <div className="ck-vault-not-enrolled">
                    <div className="ck-vault-not-enrolled-icon" aria-hidden="true">
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="10" r="3.5" />
                        <path d="M6 20c1.2-2.7 3.4-4 6-4s4.8 1.3 6 4" />
                        <path d="M4 4h3M4 4v3M20 4h-3M20 4v3" />
                      </svg>
                    </div>
                    <h3>Face enrolment required first</h3>
                    <p className="muted small">
                      Complete a quick one-time live camera enrolment to enable biometric unlock for
                      your Digital ID Card.
                    </p>
                    <Link className="btn btn-primary" to="/face">
                      Enrol Face Now
                    </Link>
                  </div>
                ) : (
                  <div className="ck-vault-console">
                    <div className={`face-viewport ck-vault-viewport ${cameraState === 'live' ? 'is-live' : ''}`}>
                      <span className={`ck-cam-status-chip ${cameraState === 'live' ? 'is-live' : ''}`}>
                        <i aria-hidden="true" />
                        {cameraState === 'live'
                          ? verifyBusy
                            ? 'Verifying liveness…'
                            : 'Live camera active'
                          : cameraState === 'starting'
                            ? 'Starting camera…'
                            : cameraState === 'error'
                              ? 'Camera unavailable'
                              : 'Scanner ready'}
                      </span>

                      <span className="ck-reticle ck-reticle-tl" aria-hidden="true" />
                      <span className="ck-reticle ck-reticle-tr" aria-hidden="true" />
                      <span className="ck-reticle ck-reticle-bl" aria-hidden="true" />
                      <span className="ck-reticle ck-reticle-br" aria-hidden="true" />

                      <video ref={videoRef} className="face-video" playsInline muted />

                      {cameraState !== 'live' && (
                        <div className="ck-vault-placeholder">
                          <div className="ck-vault-cam-ring" aria-hidden="true">
                            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M4 7V5a2 2 0 0 1 2-2h2" />
                              <path d="M16 3h2a2 2 0 0 1 2 2v2" />
                              <path d="M20 17v2a2 2 0 0 1-2 2h-2" />
                              <path d="M8 21H6a2 2 0 0 1-2-2v-2" />
                              <circle cx="12" cy="10" r="3" />
                              <path d="M8.5 16.5c.9-1.7 2.1-2.5 3.5-2.5s2.6.8 3.5 2.5" />
                            </svg>
                          </div>
                          <strong>
                            {cameraState === 'starting'
                              ? 'Connecting to camera…'
                              : cameraState === 'error'
                                ? 'Camera unavailable'
                                : 'Ready for live face check'}
                          </strong>
                          <span>
                            {cameraError ||
                              'Position your face in clear lighting, then start the camera below.'}
                          </span>
                        </div>
                      )}

                      {cameraState === 'live' && (
                        <div className="face-oval" aria-hidden="true" />
                      )}
                    </div>

                    <canvas ref={canvasRef} className="face-canvas" aria-hidden="true" />

                    <div className="ck-vault-cta-bar">
                      {cameraState === 'live' ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary ck-vault-btn-main"
                            onClick={handleCaptureAndUnlock}
                            disabled={verifyBusy || faceLocked}
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <rect x="3" y="11" width="18" height="11" rx="2" />
                              <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                            </svg>
                            {verifyBusy ? 'Verifying face…' : 'Capture & Unlock ID'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={stopCamera}
                            disabled={verifyBusy}
                          >
                            Stop
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary ck-vault-btn-main"
                          onClick={startCamera}
                          disabled={cameraState === 'starting' || !faceEngineReady || faceLocked}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                            <circle cx="12" cy="13" r="4" />
                          </svg>
                          {cameraState === 'starting' ? 'Starting camera…' : 'Start Camera & Unlock'}
                        </button>
                      )}
                    </div>

                    {!faceEngineReady && (
                      <p className="form-error">
                        Face verification engine is temporarily unavailable on the server.
                      </p>
                    )}

                    {faceLocked && (
                      <p className="form-error">
                        Verification is temporarily locked after repeated failures. Try again in 10 minutes.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : (
          <>
            {FEATURES.faceVerification && (
              <div className="card-biometric-banner" role="status">
                <div className="card-biometric-banner-info">
                  <span className="card-biometric-dot" aria-hidden="true" />
                  <span>
                    <strong>Face verified</strong> · Digital ID &amp; live QR unlocked for{' '}
                    {remainingBiometricMins} min
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-small ck-icon-btn"
                  onClick={lockFaceSession}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  Lock card
                </button>
              </div>
            )}

            <section className="digital-card" aria-label="CampusKey digital student card">
              <div className="liveness-ribbon" aria-hidden="true" />
              <div className="digital-card-head">
                <div className="digital-brand">
                  <span className="digital-brand-mark">CK</span>
                  <span>
                    <strong>CampusKey</strong>
                    <small>University</small>
                  </span>
                </div>
                <span className="card-live">
                  <i aria-hidden="true" /> Live card
                </span>
              </div>

              <div className="digital-card-main">
                <div className="card-photo" aria-hidden="true">
                  {initials(data.studentName ?? user.fullName ?? user.username)}
                </div>

                <div className="card-identity">
                  <p className="card-overline">Student</p>
                  <h2>{data.studentName ?? user.fullName ?? user.username}</h2>
                  <p className="card-reg">{data.regNo ?? user.username}</p>
                  <p className="card-department">{data.departmentName ?? 'Department not assigned'}</p>
                </div>

                <div className="card-qr-block">
                  {qr?.imageDataUrl ? (
                    <img className="card-qr" src={qr.imageDataUrl} alt="Rotating CampusKey card QR" />
                  ) : (
                    <div className="card-qr card-qr-loading">
                      <span>{qrError ? 'QR unavailable' : 'Preparing QR…'}</span>
                    </div>
                  )}
                  <span className="card-qr-caption">
                    {qr ? `Refreshes in ${seconds}s` : 'Signed and time-limited'}
                  </span>
                </div>
              </div>

              <div className="digital-card-foot">
                <div>
                  <span>Card number</span>
                  <strong className="mono">{activeCard.cardNumber}</strong>
                </div>
                <div>
                  <span>Valid through</span>
                  <strong>{formatDate(activeCard.expiresAtUtc)}</strong>
                </div>
                <div className="card-foot-note">Rotating signed QR · CampusKey ID</div>
              </div>
            </section>

            <div className="ck-card-info-grid">
              <section className="card ck-card-info-tile">
                <div className="ck-card-info-top">
                  <span className="ck-vault-check-icon ck-vault-check-blue" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="7" height="7" rx="1" />
                      <rect x="14" y="3" width="7" height="7" rx="1" />
                      <rect x="3" y="14" width="7" height="7" rx="1" />
                      <path d="M14 14h3v3h-3zM18 18h3v3h-3z" />
                    </svg>
                  </span>
                  <div>
                    <h3>60-Second Rotating QR</h3>
                    <p className="muted small">
                      Signed with per-card HMAC-SHA256 to invalidate screenshots. Campus staff and
                      security guards verify it in real time.
                    </p>
                  </div>
                </div>
                {qrError && <p className="form-error">{qrError}</p>}
                <div className="ck-card-info-foot">
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => setRefreshKey((value) => value + 1)}
                  >
                    Refresh QR now
                  </button>
                </div>
              </section>

              {FEATURES.faceVerification && (
                <section className="card ck-card-info-tile">
                  <div className="ck-card-info-top">
                    <span className="ck-vault-check-icon ck-vault-check-teal" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
                        <path d="M9 12l2 2 4-4" />
                      </svg>
                    </span>
                    <div>
                      <h3>Face Biometric Shield</h3>
                      <p className="muted small">
                        Enrolled 512-D facial identity protects this digital ID. Photos and screen
                        replays are blocked automatically.
                      </p>
                    </div>
                  </div>
                  <div className="ck-card-info-foot">
                    <Link className="btn btn-primary btn-small" to="/face">
                      Manage face profile
                    </Link>
                  </div>
                </section>
              )}
            </div>
          </>
        )
      ) : (
        <section className="card card-application">
          <div className="application-icon" aria-hidden="true">
            {pending ? '◷' : rejected ? '!' : 'CK'}
          </div>
          <div className="application-body">
            <div className="application-heading">
              <div>
                <p className="eyebrow">Card application</p>
                <h2>{copy.title}</h2>
              </div>
              <span className={statusClass(status)}>{status === 'NotRequested' ? 'Not requested' : status}</span>
            </div>
            <p className="muted">{copy.body}</p>

            {rejected && data?.latestRequest?.rejectionReason && (
              <div className="rejection-box">
                <strong>Reviewer feedback</strong>
                <p>{data.latestRequest.rejectionReason}</p>
              </div>
            )}

            {pending && data?.latestRequest && (
              <dl className="detail-list compact-details">
                <div>
                  <dt>Requested</dt>
                  <dd>{new Date(data.latestRequest.requestedAtUtc).toLocaleString()}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{data.latestRequest.departmentName ?? '—'}</dd>
                </div>
              </dl>
            )}

            {canRequest && (
              <button type="button" className="btn btn-primary" onClick={requestCard} disabled={busy}>
                {busy
                  ? 'Submitting…'
                  : rejected || status === 'Revoked' || status === 'Expired'
                    ? 'Apply for a new card'
                    : 'Apply for my digital card'}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
