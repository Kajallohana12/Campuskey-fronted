import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { STATUS_COLORS } from '../statusColors'

const VALID_STATUSES = [
  'Imported',
  'Activated',
  'FaceRegistered',
  'CardIssuedFacePending',
  'CardIssued',
]

const emptyForm = {
  fullName: '',
  regNo: '',
  departmentId: '',
  email: '',
  phone: '',
  program: '',
  batch: '',
  semester: '',
}

function formatDate(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(value))
}

const STATUS_STYLES = STATUS_COLORS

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

function Modal({ title, children, onClose }) {
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  )
}

export default function StudentsPage() {
  const { user } = useAuth()
  const isSuperAdmin = user.role === 'SuperAdmin'
  const [searchParams, setSearchParams] = useSearchParams()
  const rawStatusParam = searchParams.get('status')
  const statusFilter = VALID_STATUSES.includes(rawStatusParam) ? rawStatusParam : 'All'

  const [departments, setDepartments] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resetBusyId, setResetBusyId] = useState(null)
  const [credentialDialog, setCredentialDialog] = useState(null)
  const [copied, setCopied] = useState(false)
  const [issuingCard, setIssuingCard] = useState(false)
  const [issuedCard, setIssuedCard] = useState(null)
  const [issueError, setIssueError] = useState('')
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('All')
  const [showForm, setShowForm] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRows(await api.listStudents())
    } catch (err) {
      setError(err.message)
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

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
        fullName: form.fullName,
        regNo: form.regNo,
        departmentId: isSuperAdmin ? form.departmentId : null,
        email: form.email || null,
        phone: form.phone || null,
        program: form.program || null,
        batch: form.batch || null,
        semester: form.semester ? Number(form.semester) : null,
      })
      setCredentialDialog({
        title: 'Student account created',
        isNewStudent: true,
        ...result,
      })
      setCopied(false)
      setIssuedCard(null)
      setIssueError('')
      setForm((current) => ({ ...emptyForm, departmentId: current.departmentId }))
      setShowForm(false)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleIssueDialogCard() {
    if (!credentialDialog?.student?.id || issuingCard) return
    setIssuingCard(true)
    setIssueError('')
    try {
      const preview = await api.issueStudentCard(credentialDialog.student.id)
      setIssuedCard(preview)
      await load()
    } catch (err) {
      setIssueError(err.message)
    } finally {
      setIssuingCard(false)
    }
  }

  async function handleResetCredentials(student) {
    if (
      !window.confirm(
        `Reset temporary password for ${student.fullName} (${student.username})? They will be forced to change their password at next sign-in.`,
      )
    ) {
      return
    }

    setError('')
    setResetBusyId(student.id)

    try {
      const result = await api.resetStudentCredentials(student.id)
      setCredentialDialog({
        title: 'Temporary credentials reset',
        isNewStudent: false,
        ...result,
      })
      setCopied(false)
      setIssuedCard(null)
      setIssueError('')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setResetBusyId(null)
    }
  }

  async function copyCredentials() {
    if (!credentialDialog) return
    try {
      await navigator.clipboard.writeText(
        `CampusKey username: ${credentialDialog.username}\nTemporary password: ${credentialDialog.temporaryPassword}`,
      )
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  function handleStatusFilterChange(nextStatus) {
    const nextParams = new URLSearchParams(searchParams)
    if (VALID_STATUSES.includes(nextStatus)) {
      nextParams.set('status', nextStatus)
    } else {
      nextParams.delete('status')
    }
    setSearchParams(nextParams, { replace: true })
  }

  const filteredRows = rows.filter((r) => {
    const derivedStatus = r.status || (r.mustChangePassword ? 'Imported' : 'Activated')
    if (statusFilter !== 'All' && derivedStatus !== statusFilter) return false
    if (deptFilter !== 'All' && r.departmentId !== deptFilter && r.departmentName !== deptFilter) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      r.fullName?.toLowerCase().includes(q) ||
      r.username?.toLowerCase().includes(q) ||
      r.email?.toLowerCase().includes(q) ||
      r.departmentName?.toLowerCase().includes(q) ||
      r.program?.toLowerCase().includes(q) ||
      r.batch?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">STUDENT DIRECTORY</p>
          <h1>Students Directory</h1>
          <p className="muted">
            Manage enrolled university students, track activation and Digital ID status, and issue
            or reset one-time temporary credentials. Department Admins manage students in their own
            department.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={showForm ? 'btn btn-ghost' : 'btn btn-primary'}
            onClick={() => setShowForm((prev) => !prev)}
          >
            {showForm ? '✕ Close Form' : '+ Add Student'}
          </button>
          <Link className="btn btn-ghost" to="/bulk-import">
            Bulk Import (CSV / Excel)
          </Link>
          <button type="button" className="btn btn-ghost" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>
      </header>

      {error && <p className="form-error">{error}</p>}

      {showForm && (
        <section className="card form-card">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h2>Create student account</h2>
            <p className="muted">
              Registration numbers are used as the username and cannot be changed later. If an email
              address is supplied, the temporary password is emailed to the student; otherwise share
              the credentials shown after creation.
            </p>
          </div>
          <Link className="btn btn-primary btn-small" to="/bulk-import">
            Import CSV / Excel File
          </Link>
        </header>

        <form onSubmit={handleSubmit} className="form-grid">
          <label className="field span-2">
            <span>Full name</span>
            <input value={form.fullName} onChange={update('fullName')} required minLength={3} />
          </label>

          <label className="field">
            <span>Registration number</span>
            <input
              value={form.regNo}
              onChange={update('regNo')}
              placeholder="e.g. 2380111"
              required
              minLength={3}
            />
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
            {!isSuperAdmin && (
              <small>Locked to your department.</small>
            )}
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
            <input value={form.batch} onChange={update('batch')} placeholder="e.g. 2026" />
          </label>

          <label className="field">
            <span>Semester</span>
            <input
              type="number"
              min={1}
              max={16}
              value={form.semester}
              onChange={update('semester')}
              placeholder="e.g. 1"
            />
          </label>

          <label className="field">
            <span>Email (used for credentials)</span>
            <input type="email" value={form.email} onChange={update('email')} />
          </label>

          <label className="field">
            <span>Phone</span>
            <input value={form.phone} onChange={update('phone')} />
          </label>

          <div className="span-2 form-actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={busy || !form.departmentId}
            >
              {busy ? 'Creating…' : 'Create student account'}
            </button>
          </div>
        </form>
      </section>
      )}

      {/* Directory Search & Department Filter Toolbar */}
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.6rem', flex: 1, minWidth: '280px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by registration number, name, program, batch, email..."
              style={{
                width: '100%',
                padding: '0.55rem 0.85rem 0.55rem 2.2rem',
                borderRadius: '8px',
                border: '1px solid var(--line)',
                fontSize: '0.9rem',
                background: '#fff',
                outline: 'none',
              }}
            />
            <svg
              style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                style={{
                  position: 'absolute',
                  right: '0.6rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--muted)',
                  fontSize: '1rem',
                  padding: '0 4px',
                }}
              >
                ✕
              </button>
            )}
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => handleStatusFilterChange(e.target.value)}
            style={{
              padding: '0.55rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid var(--line)',
              fontSize: '0.9rem',
              background: '#fff',
              color: 'var(--text)',
            }}
          >
            <option value="All">All Statuses</option>
            <option value="Imported">Imported</option>
            <option value="Activated">Activated</option>
            <option value="FaceRegistered">Face Registered</option>
            <option value="CardIssuedFacePending">Card issued - face pending</option>
            <option value="CardIssued">Card Issued</option>
          </select>
          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            style={{
              padding: '0.55rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid var(--line)',
              fontSize: '0.9rem',
              background: '#fff',
              color: 'var(--text)',
            }}
          >
            <option value="All">All Departments ({rows.length})</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.code} - {dept.name}
              </option>
            ))}
          </select>
        </div>
        <div style={{ fontSize: '0.85rem', color: 'var(--muted)', fontWeight: 500 }}>
          Showing <strong>{filteredRows.length}</strong> of <strong>{rows.length}</strong> students
        </div>
      </div>

      <section className="card table-card">
        {loading ? (
          <p className="muted table-empty">Loading students…</p>
        ) : rows.length === 0 ? (
          <p className="muted table-empty">No student accounts in scope yet.</p>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
            <p className="muted" style={{ marginBottom: '0.75rem' }}>No student accounts match the current search or filters.</p>
            <button
              type="button"
              className="btn btn-small btn-ghost"
              onClick={() => {
                setSearch('')
                setDeptFilter('All')
                handleStatusFilterChange('All')
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Registration</th>
                  <th>Name</th>
                  <th>Department</th>
                  <th>Program / batch</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((student) => {
                  const statusKey = student.status || (student.mustChangePassword ? 'Imported' : 'Activated')
                  const badge = STATUS_STYLES[statusKey] ?? STATUS_STYLES.Imported
                  return (
                    <tr key={student.id}>
                      <td className="mono">{student.username}</td>
                      <td>
                        <strong>{student.fullName}</strong>
                        <div className="muted small">{student.email ?? 'No email'}</div>
                      </td>
                      <td>{student.departmentName ?? '—'}</td>
                      <td>
                        {student.program ?? '—'}
                        <div className="muted small">{student.batch ?? '—'}</div>
                      </td>
                      <td>
                        <span
                          className="badge"
                          style={{ background: badge.bg, color: badge.color, fontWeight: 700 }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td>{formatDate(student.createdAtUtc)}</td>
                      <td>
                        <div className="row-actions">
                          <Link
                            className="btn btn-small btn-ghost"
                            to={`/students/${student.id}/card-preview`}
                          >
                            View card
                          </Link>
                          <button
                            type="button"
                            className="btn btn-small btn-ghost"
                            onClick={() => handleResetCredentials(student)}
                            disabled={resetBusyId === student.id}
                          >
                            {resetBusyId === student.id ? 'Resetting…' : 'Reset credentials'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {credentialDialog && (
        <Modal title={credentialDialog.title} onClose={() => setCredentialDialog(null)}>
          <p className="muted">
            {credentialDialog.emailSent
              ? `Credentials were emailed to ${credentialDialog.student.email}. The temporary password is shown only once and must be changed at first sign-in.`
              : credentialDialog.student.email
                ? `Email delivery failed. Share these credentials with ${credentialDialog.student.fullName} manually; the temporary password is shown only once.`
                : `No email address was provided. Share these credentials with ${credentialDialog.student.fullName} manually; the temporary password is shown only once.`}
          </p>
          <div className="credential-box">
            <div>
              <span>Username</span>
              <code>{credentialDialog.username}</code>
            </div>
            <div>
              <span>Temporary password</span>
              <code>{credentialDialog.temporaryPassword}</code>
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
            <button type="button" className="btn btn-ghost" onClick={() => setCredentialDialog(null)}>
              Close
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                downloadCredentialsFile(
                  credentialDialog.student.fullName,
                  credentialDialog.username,
                  credentialDialog.temporaryPassword,
                )
              }
            >
              Download credentials
            </button>
            <button type="button" className="btn btn-ghost" onClick={copyCredentials}>
              {copied ? 'Copied' : 'Copy credentials'}
            </button>
            {credentialDialog.student?.id && (
              <Link
                className="btn btn-ghost"
                to={`/students/${credentialDialog.student.id}/card-preview`}
              >
                View card
              </Link>
            )}
            {credentialDialog.isNewStudent && credentialDialog.student?.id && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleIssueDialogCard}
                disabled={issuingCard || Boolean(issuedCard)}
              >
                {issuedCard ? 'Card issued' : issuingCard ? 'Issuing card…' : 'Issue card'}
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
