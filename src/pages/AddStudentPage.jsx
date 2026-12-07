import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import Modal from '../components/Modal'

const emptyForm = {
  fullName: '',
  regNo: '',
  departmentId: '',
  program: '',
  batch: '',
  email: '',
  phone: '',
}

function downloadCredentialsFile(fullName, username, temporaryPassword) {
  const lines = [
    'CampusKey — Student Account Credentials',
    '========================================',
    `Student Name       : ${fullName}`,
    `Username (Reg No)  : ${username}`,
    `Temporary Password : ${temporaryPassword}`,
    '',
    'Important: You will be required to change this temporary password on your first sign-in.',
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `CampusKey-${username}-credentials.txt`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export default function AddStudentPage() {
  const { user } = useAuth()
  const isSuperAdmin = user.role === 'SuperAdmin'

  const [departments, setDepartments] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(null)
  const [copied, setCopied] = useState(false)
  const [issuingCard, setIssuingCard] = useState(false)
  const [issuedCard, setIssuedCard] = useState(null)
  const [issueError, setIssueError] = useState('')

  useEffect(() => {
    api
      .departments()
      .then((list) => {
        setDepartments(list)
        setForm((current) => ({
          ...current,
          departmentId: isSuperAdmin
            ? current.departmentId || list[0]?.id || ''
            : user.departmentId ?? '',
        }))
      })
      .catch((err) => setError(err.message))
  }, [isSuperAdmin, user.departmentId])

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)

    try {
      const result = await api.createStudent({
        fullName: form.fullName.trim(),
        regNo: form.regNo.trim(),
        departmentId: isSuperAdmin ? form.departmentId : null,
        program: form.program.trim() || null,
        batch: form.batch.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
      })
      setCreated(result)
      setCopied(false)
      setIssuedCard(null)
      setIssueError('')
      setForm((current) => ({ ...emptyForm, departmentId: current.departmentId }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleIssueCreatedCard() {
    if (!created || issuingCard) return
    setIssuingCard(true)
    setIssueError('')
    try {
      const preview = await api.issueStudentCard(created.student.id)
      setIssuedCard(preview)
    } catch (err) {
      setIssueError(err.message)
    } finally {
      setIssuingCard(false)
    }
  }

  async function copyCredentials() {
    if (!created) return
    try {
      await navigator.clipboard.writeText(
        `CampusKey username: ${created.username}\nTemporary password: ${created.temporaryPassword}`,
      )
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">STUDENT ONBOARDING</p>
          <h1>Add Student</h1>
          <p className="muted">
            Register an enrolled university student in CampusKey. Their registration number becomes
            their permanent username and the system issues a one-time temporary password.
          </p>
        </div>
        <Link className="btn btn-ghost" to="/students">
          View Students Directory
        </Link>
      </header>

      {error && <p className="form-error">{error}</p>}

      <section className="card form-card">
        <header>
          <h2>Student Details</h2>
          <p className="muted">
            Enter the student&apos;s university record details. The temporary password will be shown
            once after creation and emailed if an email address is provided.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="form-grid">
          <label className="field span-2">
            <span>Full name</span>
            <input
              value={form.fullName}
              onChange={update('fullName')}
              placeholder="e.g. Ali Ahmed"
              required
              minLength={3}
            />
          </label>

          <label className="field">
            <span>Registration number</span>
            <input
              value={form.regNo}
              onChange={update('regNo')}
              placeholder="e.g. 2480112"
              required
              minLength={3}
            />
            <small>Locked as the student&apos;s permanent CampusKey username.</small>
          </label>

          <label className="field">
            <span>Department</span>
            <select
              value={form.departmentId}
              onChange={update('departmentId')}
              disabled={!isSuperAdmin}
              required
            >
              {departments.length === 0 && <option value="">Loading…</option>}
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name} ({department.code})
                </option>
              ))}
            </select>
            {!isSuperAdmin && <small>Locked to your department.</small>}
          </label>

          <label className="field">
            <span>Program</span>
            <input
              value={form.program}
              onChange={update('program')}
              placeholder="e.g. BS Computer Science"
            />
          </label>

          <label className="field">
            <span>Batch</span>
            <input
              value={form.batch}
              onChange={update('batch')}
              placeholder="e.g. 2026"
            />
          </label>

          <label className="field">
            <span>Email (used for credentials &amp; 2FA)</span>
            <input
              type="email"
              value={form.email}
              onChange={update('email')}
              placeholder="student@university.edu"
            />
          </label>

          <label className="field">
            <span>Phone</span>
            <input
              value={form.phone}
              onChange={update('phone')}
              placeholder="e.g. +92 300 1234567"
            />
          </label>

          <div className="span-2 form-actions">
            <Link className="btn btn-ghost" to="/students">
              Cancel
            </Link>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={busy || !form.departmentId}
            >
              {busy ? 'Creating student…' : 'Add Student & Issue Credentials'}
            </button>
          </div>
        </form>
      </section>

      {created && (
        <Modal title="Student account created" onClose={() => setCreated(null)}>
          <p className="muted">
            {created.emailSent
              ? `Credentials were emailed to ${created.student.email}. Save or copy this temporary password now — it is shown only once and must be changed at first sign-in.`
              : created.student.email
                ? `Email delivery was unavailable. Share these credentials with ${created.student.fullName} manually — the temporary password is shown only once.`
                : `Share these credentials with ${created.student.fullName} manually — the temporary password is shown only once and must be changed at first sign-in.`}
          </p>
          <div className="credential-box">
            <div>
              <span>Username (Registration No)</span>
              <code>{created.username}</code>
            </div>
            <div>
              <span>Temporary password</span>
              <code>{created.temporaryPassword}</code>
            </div>
          </div>
          {issueError && <p className="form-error" style={{ marginTop: '0.75rem' }}>{issueError}</p>}
          {issuedCard && (
            <p
              style={{
                marginTop: '0.75rem',
                padding: '0.65rem 0.9rem',
                borderRadius: '10px',
                background: '#E7F6EF',
                border: '1px solid #BBF7D0',
                color: '#146C4E',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              Digital card {issuedCard.cardNumber} issued (Card issued - face pending).
            </p>
          )}
          <div className="modal-actions" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ghost" onClick={() => setCreated(null)}>
              Close
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                downloadCredentialsFile(
                  created.student.fullName,
                  created.username,
                  created.temporaryPassword,
                )
              }
            >
              Download credentials
            </button>
            <button type="button" className="btn btn-ghost" onClick={copyCredentials}>
              {copied ? 'Copied' : 'Copy credentials'}
            </button>
            <Link
              className="btn btn-ghost"
              to={`/students/${created.student.id}/card-preview`}
            >
              View card
            </Link>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleIssueCreatedCard}
              disabled={issuingCard || Boolean(issuedCard)}
            >
              {issuedCard ? 'Card issued' : issuingCard ? 'Issuing card…' : 'Issue card'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
