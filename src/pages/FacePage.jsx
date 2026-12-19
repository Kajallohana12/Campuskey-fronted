import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function percent(value) {
  if (value === null || value === undefined) return '—'
  return `${Math.round(Number(value) * 100)}%`
}

function describeError(error) {
  switch (error.code) {
    case 'FACE_NOT_DETECTED':
      return 'No face was detected. Center your face clearly inside the oval with good lighting and try again.'
    case 'FACE_LIVENESS_FAILED':
    case 'LIVENESS_FAILED':
      return 'Spoof / static photo detected! Printed photos, static images, and phone/screen replays are rejected. Please show your live face directly to the camera.'
    case 'FACE_QUALITY_LOW':
    case 'LOW_QUALITY':
      return 'The face image is too blurry, dark, or far from the camera. Move closer, hold still, and use clear lighting.'
    case 'FACE_MISMATCH':
      return 'Live face does not match your enrolled CampusKey profile. Make sure only the registered student is in front of the camera.'
    case 'FACE_REENROLL_APPROVAL_REQUIRED':
      return 'Your face is already enrolled. Request face re-enrollment approval from your administrator before enrolling again.'
    case 'FACE_CHALLENGE_EXPIRED':
    case 'FACE_CHALLENGE_USED':
      return 'The capture challenge expired. Press the capture button again.'
    case 'FACE_VERIFICATION_LOCKED':
      return 'Too many failed face checks. Wait ten minutes before trying again.'
    case 'FACE_NOT_REGISTERED':
      return 'Register your face before running a verification.'
    case 'FACE_IMAGE_TOO_LARGE':
      return 'The camera image is too large. Lower the camera resolution and try again.'
    case 'FACE_ENGINE_INVALID_OUTPUT':
      return 'The face models returned an unexpected result. Check the API logs and model files.'
    default:
      return error.message || 'The face request failed.'
  }
}

function describeFailureSummary(failureReason, serverMessage) {
  switch (failureReason) {
    case 'LIVENESS_FAILED':
    case 'FACE_LIVENESS_FAILED':
      return {
        title: 'Spoof / Static Photo Detected',
        badge: 'ANTI-SPOOFING REJECTED',
        detail:
          serverMessage ||
          'Static photo, printed image, or screen replay detected. Please hold a live face directly in front of the camera.',
      }
    case 'FACE_MISMATCH':
      return {
        title: 'Face Does Not Match Profile',
        badge: 'IDENTITY MISMATCH',
        detail:
          serverMessage ||
          'Live face does not match your enrolled CampusKey profile.',
      }
    case 'LOW_QUALITY':
    case 'FACE_QUALITY_LOW':
      return {
        title: 'Blurry or Low-Quality Image',
        badge: 'IMAGE QUALITY LOW',
        detail:
          serverMessage ||
          'The face image is too blurry, dark, or far away. Move closer and hold steady in clear lighting.',
      }
    case 'FACE_NOT_DETECTED':
      return {
        title: 'No Face Detected',
        badge: 'NO FACE FOUND',
        detail:
          serverMessage ||
          'No face was found in the frame. Center your face inside the oval and retry.',
      }
    default:
      return {
        title: 'Verification Failed',
        badge: 'VERIFICATION REJECTED',
        detail:
          serverMessage ||
          (failureReason ? failureReason.replaceAll('_', ' ').toLowerCase() : 'Please try again in clear lighting.'),
      }
  }
}

export default function FacePage() {
  const { markFaceVerified } = useAuth()
  const [status, setStatus] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState('register')
  const [consent, setConsent] = useState(false)
  const [cameraState, setCameraState] = useState('off')
  const [cameraError, setCameraError] = useState('')
  const [result, setResult] = useState(null)
  const [reenrollReason, setReenrollReason] = useState('')
  const [reenrollBusy, setReenrollBusy] = useState(false)
  const [reenrollNotice, setReenrollNotice] = useState('')

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)

  const load = useCallback(async () => {
    setError('')
    try {
      const [nextStatus, nextAttempts] = await Promise.all([
        api.faceStatus(),
        api.faceAttempts(),
      ])
      setStatus(nextStatus)
      setAttempts(nextAttempts ?? [])
      setMode(nextStatus.isRegistered ? 'verify' : 'register')
    } catch (err) {
      setError(describeError(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
    },
    [],
  )

  async function startCamera() {
    if (cameraState === 'starting' || cameraState === 'live') return

    setCameraError('')
    setResult(null)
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
          ? 'Camera permission was denied. Allow camera access in the browser and try again.'
          : err?.name === 'NotFoundError'
            ? 'No camera was found on this device.'
            : err?.message ?? 'The camera could not start.',
      )
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraState('off')
  }

  function captureFrame() {
    const video = videoRef.current
    if (!video || !video.videoWidth) {
      throw new Error('The camera is still starting. Wait for the preview and try again.')
    }

    const maxSide = 1024
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight))
    const canvas = canvasRef.current
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.9)
  }

  async function submit() {
    setError('')
    setResult(null)

    if (mode === 'register' && !consent) {
      setError('Tick the consent box before enrolling your face.')
      return
    }

    if (cameraState !== 'live') {
      setError('Start the camera and centre your face before capturing.')
      return
    }

    setBusy(true)
    try {
      const imageBase64 = captureFrame()
      const challenge = await api.faceChallenge()

      if (mode === 'register') {
        const registered = await api.registerFace(imageBase64, true, challenge.nonce)
        setResult({ kind: 'register', ...registered })
      } else {
        const verified = await api.verifyFace(imageBase64, challenge.nonce)
        if (verified?.success) {
          markFaceVerified()
        }
        setResult({ kind: 'verify', ...verified })
      }

      stopCamera()
      await load()
    } catch (err) {
      setError(describeError(err))
    } finally {
      setBusy(false)
    }
  }

  async function submitReenrollRequest(event) {
    event.preventDefault()
    if (reenrollBusy) return
    setError('')
    setReenrollNotice('')
    setReenrollBusy(true)
    try {
      await api.requestFaceReenroll(reenrollReason.trim())
      setReenrollReason('')
      setReenrollNotice(
        'Face re-enrollment request submitted. Once your administrator approves it, you will be able to re-enroll your face.',
      )
      await load()
    } catch (err) {
      setError(describeError(err))
    } finally {
      setReenrollBusy(false)
    }
  }

  const registered = status?.isRegistered
  const canReenroll = status?.canReenroll === true
  const reenrollReq = status?.reenrollmentRequest
  const locked = status?.isVerificationLocked
  const failureInfo =
    result && result.success === false
      ? describeFailureSummary(result.failureReason, result.failureMessage)
      : null

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Biometric identity</p>
          <h1>Face registration &amp; verification</h1>
          <p className="muted">
            CampusKey checks that a live person is present, then compares a 512-D face
            embedding with your enrolled profile. The raw photo is analysed in memory and
            never stored.
          </p>
        </div>
        <div className="header-actions">
          <span className={registered ? 'badge badge-active' : 'badge badge-pending'}>
            {registered ? 'Face enrolled' : 'Not enrolled'}
          </span>
          <button type="button" className="btn btn-ghost" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>
      </header>

      {error && <p className="form-error">{error}</p>}

      {loading && !status ? (
        <section className="card">
          <p className="muted">Reading your face profile…</p>
        </section>
      ) : (
        <>
          <section className="face-summary">
            <article className="card face-summary-card">
              <span className="stat-label">Enrolment</span>
              <strong className="stat-value">{registered ? 'Active' : 'Not registered'}</strong>
              <span className="muted small">
                {registered ? `Since ${formatDateTime(status.registeredAtUtc)}` : 'One clear capture is enough'}
              </span>
            </article>
            <article className="card face-summary-card">
              <span className="stat-label">Face engine</span>
              <strong className="stat-value">{status?.engineReady ? 'Ready' : 'Unavailable'}</strong>
              <span className="muted small">
                {status?.modelName ?? 'MiniFASNetV2 + InsightFace'}
                {status?.modelVersion ? ` · v${status.modelVersion}` : ''}
              </span>
            </article>
            <article className="card face-summary-card">
              <span className="stat-label">Enrolment scores</span>
              <strong className="stat-value">
                {registered ? percent(status.enrollmentLivenessScore) : '—'}
              </strong>
              <span className="muted small">
                Liveness · quality {registered ? percent(status.enrollmentQualityScore) : '—'}
              </span>
            </article>
            <article className="card face-summary-card">
              <span className="stat-label">Failed checks</span>
              <strong className={locked ? 'stat-value text-danger' : 'stat-value'}>
                {status?.failedAttemptsLast24Hours ?? 0}
              </strong>
              <span className="muted small">
                {locked ? 'Verification temporarily locked' : 'Last 24 hours'}
              </span>
            </article>
          </section>

          <section className="face-layout">
            <article className="card face-capture-card">
              <div className="card-heading">
                <div>
                  <h2>{mode === 'register' ? 'Enrol your face' : 'Verify your face'}</h2>
                  <p className="muted small">
                    {mode === 'register'
                      ? 'Look straight at the camera with your whole face inside the oval.'
                      : 'Confirm it is really you before opening your digital identity.'}
                  </p>
                </div>
                {registered && canReenroll && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      setMode(mode === 'register' ? 'verify' : 'register')
                      setResult(null)
                      setError('')
                    }}
                  >
                    {mode === 'register' ? 'Switch to verify' : 'Re-enrol face (Approved)'}
                  </button>
                )}
              </div>

              <div className={`face-viewport ${cameraState === 'live' ? 'is-live' : ''}`}>
                <video ref={videoRef} className="face-video" playsInline muted />
                {cameraState !== 'live' && (
                  <div className="face-placeholder">
                    <span className="face-placeholder-mark">◎</span>
                    <strong>
                      {cameraState === 'starting'
                        ? 'Starting camera…'
                        : cameraState === 'error'
                          ? 'Camera unavailable'
                          : 'Camera is off'}
                    </strong>
                    <span>
                      {cameraError ||
                        (mode === 'register'
                          ? 'A live camera capture is required for enrolment.'
                          : 'Use the front camera in a well-lit room.')}
                    </span>
                  </div>
                )}
                {cameraState === 'live' && (
                  <div className="face-oval" aria-hidden="true" />
                )}
              </div>
              <canvas ref={canvasRef} className="face-canvas" aria-hidden="true" />

              {mode === 'register' && (
                <label className="face-consent">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  <span>
                    I consent to CampusKey storing a protected face embedding for identity
                    verification. I can re-enrol or ask an administrator to remove it.
                  </span>
                </label>
              )}

              <div className="face-actions">
                {cameraState === 'live' ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={submit}
                      disabled={busy || (mode === 'register' && !consent)}
                    >
                      {busy
                        ? 'Checking…'
                        : mode === 'register'
                          ? 'Capture & enrol'
                          : 'Capture & verify'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={stopCamera} disabled={busy}>
                      Stop camera
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={startCamera}
                    disabled={cameraState === 'starting' || !status?.engineReady}
                  >
                    {cameraState === 'starting' ? 'Starting…' : 'Start live camera'}
                  </button>
                )}
              </div>

              {!status?.engineReady && (
                <p className="form-error">
                  The API could not load the face models. Run{' '}
                  <code>pwsh scripts/fetch-face-models.ps1</code> and restart the API.
                </p>
              )}

              {locked && (
                <p className="form-error">
                  Verification is locked after repeated failures. Try again in ten minutes.
                </p>
              )}
            </article>

            <aside className="face-side">
              {result && (
                <article className={`card face-result ${result.success === false ? 'is-failure' : ''}`}>
                  <p className="eyebrow">
                    {result.kind === 'register'
                      ? 'Enrolment result'
                      : result.success
                        ? 'Verification result'
                        : failureInfo?.badge ?? 'Verification rejected'}
                  </p>
                  <h2>
                    {result.kind === 'register'
                      ? 'Face enrolled'
                      : result.success
                        ? 'Identity verified'
                        : failureInfo?.title ?? 'Verification failed'}
                  </h2>
                  {failureInfo && (
                    <p
                      className="form-error"
                      style={{ margin: '0.5rem 0 0.75rem', fontSize: '0.88rem' }}
                    >
                      {failureInfo.detail}
                    </p>
                  )}
                  <dl className="detail-list compact-details">
                    <div>
                      <dt>Liveness</dt>
                      <dd>{percent(result.livenessScore)}</dd>
                    </div>
                    <div>
                      <dt>Quality</dt>
                      <dd>{percent(result.qualityScore)}</dd>
                    </div>
                    <div>
                      <dt>Detection</dt>
                      <dd>{percent(result.detectionScore)}</dd>
                    </div>
                    {result.kind === 'verify' && (
                      <div>
                        <dt>Similarity</dt>
                        <dd>{percent(result.similarity)}</dd>
                      </div>
                    )}
                    {result.failureReason && (
                      <div>
                        <dt>Reason</dt>
                        <dd>{failureInfo?.title ?? result.failureReason.replaceAll('_', ' ').toLowerCase()}</dd>
                      </div>
                    )}
                  </dl>
                  <p className="muted small">
                    {result.kind === 'register'
                      ? 'Your protected embedding is active on web and mobile.'
                      : `Checked ${formatDateTime(result.verifiedAtUtc)}`}
                  </p>
                </article>
              )}

              {registered && (
                <article className="card">
                  <div className="card-heading">
                    <h2>Face re-enrollment</h2>
                    {reenrollReq?.status && (
                      <span className={`badge badge-${reenrollReq.status.toLowerCase()}`}>
                        {reenrollReq.status}
                      </span>
                    )}
                  </div>
                  {reenrollNotice && <p className="notice">{reenrollNotice}</p>}
                  {canReenroll ? (
                    <>
                      <p className="muted small">
                        Your administrator approved one-time face re-enrollment. Use the live
                        camera to update your face profile.
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary btn-small"
                        onClick={() => {
                          setMode('register')
                          setResult(null)
                          setError('')
                        }}
                      >
                        Re-enrol face now
                      </button>
                    </>
                  ) : reenrollReq?.status === 'Pending' ? (
                    <p className="muted small">
                      Your re-enrollment request submitted on {formatDateTime(reenrollReq.requestedAtUtc)} is
                      waiting for administrator approval. Once approved, you can re-enroll via live camera.
                    </p>
                  ) : (
                    <form onSubmit={submitReenrollRequest}>
                      {reenrollReq?.status === 'Rejected' && (
                        <p className="form-error" style={{ marginBottom: '0.65rem' }}>
                          Previous request rejected: {reenrollReq.rejectionReason || 'Contact your administrator.'}
                        </p>
                      )}
                      <p className="muted small" style={{ marginBottom: '0.65rem' }}>
                        Face enrollment is locked after first registration. Need to re-enroll?
                        Request approval from your administrator.
                      </p>
                      <label className="field" style={{ marginBottom: '0.65rem' }}>
                        <span>Reason (optional)</span>
                        <input
                          type="text"
                          value={reenrollReason}
                          onChange={(e) => setReenrollReason(e.target.value)}
                          placeholder="e.g. Appearance changed / glasses / poor initial capture"
                          maxLength={300}
                        />
                      </label>
                      <button
                        type="submit"
                        className="btn btn-secondary btn-small"
                        disabled={reenrollBusy}
                      >
                        {reenrollBusy ? 'Submitting…' : 'Request Admin Approval to Re-Enroll'}
                      </button>
                    </form>
                  )}
                </article>
              )}

              <article className="card">
                <div className="card-heading">
                  <h2>Recent attempts</h2>
                  <span className="muted small">Last 10</span>
                </div>
                {attempts.length ? (
                  <ul className="face-attempts">
                    {attempts.map((attempt) => (
                      <li key={attempt.id}>
                        <span className={attempt.success ? 'face-dot ok' : 'face-dot fail'} />
                        <div>
                          <strong>
                            {attempt.success
                              ? 'Verified'
                              : describeFailureSummary(attempt.failureReason).title}
                          </strong>
                          <span className="muted small">
                            {attempt.purpose} · {formatDateTime(attempt.attemptedAtUtc)}
                            {attempt.livenessScore !== null && attempt.livenessScore !== undefined
                              ? ` · liveness ${percent(attempt.livenessScore)}`
                              : ''}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No face checks yet. Your first capture will appear here.</p>
                )}
                {status?.lastAttemptAtUtc && (
                  <p className="live-footnote">
                    Last attempt {formatDateTime(status.lastAttemptAtUtc)} ·{' '}
                    {status.lastAttemptSucceeded ? 'succeeded' : status.lastFailureReason?.replaceAll('_', ' ').toLowerCase() ?? 'failed'}
                  </p>
                )}
              </article>

              <article className="card">
                <h2>Privacy</h2>
                <p className="muted small">
                  The uploaded image is processed in memory by the API and discarded. Only an
                  encrypted 512-D embedding, liveness score and quality score are stored. Every
                  check is audit-logged, and five failures in ten minutes lock verification.
                </p>
                <p className="muted small">
                  Your digital card is available from <Link to="/my-card">My card</Link>.
                </p>
              </article>
            </aside>
          </section>
        </>
      )}
    </div>
  )
}
