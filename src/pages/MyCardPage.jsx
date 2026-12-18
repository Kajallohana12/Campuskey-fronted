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
        throw new Error('This browser does not expose a camera. Use a device with a webcam or upload a photo.')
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

      const reason = verified?.failureReason
        ? verified.failureReason.replaceAll('_', ' ').toLowerCase()
        : 'face did not match your enrolled profile'
      setVerifyError(`Verification failed (${reason}). Centre your face in good lighting and try again.`)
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

  async function handleUploadAndUnlock(event) {
    const file = event.target.files?.[0]
    if (!file) return

    setVerifyError('')
    try {
      const imageBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      await runBiometricVerification(imageBase64)
    } catch (err) {
      setVerifyError(describeFaceError(err))
    } finally {
      event.target.value = ''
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
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Student identity</p>
          <h1>My digital card</h1>
          <p className="muted">
            Your CampusKey ID and rotating 60-second QR are protected by live face biometric
            verification on both web and mobile.
          </p>
        </div>
        <div className="header-actions">
          <span className={statusClass(status)}>{status === 'NotRequested' ? 'Not requested' : status}</span>
          <button type="button" className="btn btn-ghost" onClick={load}>
            Refresh
          </button>
        </div>
      </header>

      {error && <p className="form-error">{error}</p>}

      {activeCard ? (
        !isBiometricUnlocked ? (
          <section className="card card-biometric-gate" aria-label="Face biometric unlock required">
            <div className="card-biometric-gate-head">
              <div>
                <span className="card-lock-chip">Biometric Verification Required</span>
                <h2>Verify your face to unlock your Digital ID</h2>
                <p className="muted small">
                  To protect your official student card and live rotating QR code, confirm your
                  identity using live camera verification. Once verified, your card stays unlocked
                  for 10 minutes.
                </p>
              </div>
              <div className="card-biometric-student-pill">
                <span className="card-biometric-avatar">
                  {initials(data.studentName ?? user.fullName ?? user.username)}
                </span>
                <div>
                  <strong>{data.studentName ?? user.fullName ?? user.username}</strong>
                  <small>{data.regNo ?? user.username}</small>
                </div>
              </div>
            </div>

            {verifyError && <p className="form-error">{verifyError}</p>}

            {!faceRegistered ? (
              <div className="card-biometric-empty">
                <p className="muted">
                  Your face biometric profile is not enrolled yet. Complete a quick one-time face
                  enrolment to unlock your digital student ID card.
                </p>
                <div className="face-actions">
                  <Link className="btn btn-primary" to="/face">
                    Enrol Face Now
                  </Link>
                </div>
              </div>
            ) : (
              <div className="card-biometric-scanner">
                <div className={`face-viewport card-biometric-viewport ${cameraState === 'live' ? 'is-live' : ''}`}>
                  <video ref={videoRef} className="face-video" playsInline muted />
                  {cameraState !== 'live' && (
                    <div className="face-placeholder">
                      <span className="face-placeholder-mark">◎</span>
                      <strong>
                        {cameraState === 'starting'
                          ? 'Starting webcam…'
                          : cameraState === 'error'
                            ? 'Camera unavailable'
                            : 'Camera is ready'}
                      </strong>
                      <span>
                        {cameraError ||
                          'Click Start Camera below and centre your face inside the oval to unlock your ID.'}
                      </span>
                    </div>
                  )}
                  {cameraState === 'live' && (
                    <div className="face-oval" aria-hidden="true" />
                  )}
                </div>
                <canvas ref={canvasRef} className="face-canvas" aria-hidden="true" />

                <div className="face-actions card-biometric-actions">
                  {cameraState === 'live' ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleCaptureAndUnlock}
                        disabled={verifyBusy || faceLocked}
                      >
                        {verifyBusy ? 'Verifying face…' : 'Capture & Unlock ID'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={stopCamera}
                        disabled={verifyBusy}
                      >
                        Stop camera
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={startCamera}
                        disabled={cameraState === 'starting' || !faceEngineReady || faceLocked}
                      >
                        {cameraState === 'starting' ? 'Starting camera…' : 'Start Camera & Unlock'}
                      </button>
                      <label
                        className={`btn btn-secondary ${verifyBusy || !faceEngineReady || faceLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', margin: 0 }}
                      >
                        Upload photo
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={handleUploadAndUnlock}
                          disabled={verifyBusy || !faceEngineReady || faceLocked}
                        />
                      </label>
                      <Link className="btn btn-ghost" to="/face">
                        Manage face profile
                      </Link>
                    </>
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
                  className="btn btn-ghost btn-small"
                  onClick={lockFaceSession}
                >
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

            <section className="card qr-help">
              <div>
                <h2>How the rotating QR works</h2>
                <p className="muted">
                  Each code is signed for this card only and expires after 60 seconds. Security guards
                  and campus staff verify it against CampusKey before trusting the identity.
                </p>
              </div>
              <div className="qr-help-actions">
                {qrError && <p className="form-error">{qrError}</p>}
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setRefreshKey((value) => value + 1)}
                >
                  Refresh QR now
                </button>
              </div>
            </section>

            {FEATURES.faceVerification && (
              <section className="card qr-help">
                <div>
                  <h2>Face identity</h2>
                  <p className="muted">
                    Enrol a live face capture and use it to confirm that the person opening this card
                    is really you. Photos and screens are rejected by the liveness model.
                  </p>
                </div>
                <div className="qr-help-actions">
                  <Link className="btn btn-primary" to="/face">
                    Manage face profile
                  </Link>
                </div>
              </section>
            )}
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
