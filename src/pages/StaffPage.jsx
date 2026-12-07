import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import Modal from '../components/Modal'

const staffRoles = [
  { value: 'DepartmentAdmin', label: 'Department Admin', department: true },
  { value: 'ExamAdmin', label: 'Exam Admin' },
  { value: 'Librarian', label: 'Librarian' },
  { value: 'LabAdmin', label: 'Lab Admin' },
  { value: 'SecurityGuard', label: 'Security Guard' },
  { value: 'Ssc', label: 'SSC Officer' },
  { value: 'SuperAdmin', label: 'Super Admin' },
]

const roleLabels = Object.fromEntries(staffRoles.map((role) => [role.value, role.label]))

const emptyForm = {
  fullName: '',
  username: '',
  email: '',
  phone: '',
  role: 'DepartmentAdmin',
  departmentId: '',
}

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

export default function StaffPage() {
  const [departments, setDepartments] = useState([])
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [rowBusy, setRowBusy] = useState(null)
  const [created, setCreated] = useState(null)
  const [copied, setCopied] = useState(false)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('All')
  const [showForm, setShowForm] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRows(await api.listStaff())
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
          departmentId: current.departmentId || list[0]?.id || '',
        }))
      })
      .catch((err) => setError(err.message))
  }, [])

  function update(field) {
    return (event) => {
      const value = event.target.value
      setForm((current) => {
        const next = { ...current, [field]: value }
        if (field === 'role' && value === 'DepartmentAdmin' && !next.departmentId) {
          next.departmentId = departments[0]?.id ?? ''
        }
        return next
      })
    }
  }

  const selectedRole = staffRoles.find((role) => role.value === form.role)
  const departmentRequired = Boolean(selectedRole?.department)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)

    try {
      const result = await api.createStaff({
        fullName: form.fullName,
        username: form.username,
        role: form.role,
        email: form.email || null,
        phone: form.phone || null,
        departmentId: form.departmentId || null,
      })
      setCreated(result)
      setCopied(false)
      setForm((current) => ({
        ...emptyForm,
        role: current.role,
        departmentId: current.departmentId,
      }))
      setShowForm(false)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive(staff) {
    const nextActive = !staff.isActive
    if (!nextActive && !window.confirm(`Disable ${staff.fullName}? They will be signed out immediately.`)) {
      return
    }

    setRowBusy(staff.id)
    setError('')

    try {
      const updated = await api.setStaffActive(staff.id, nextActive)
      setRows((current) => current.map((row) => (row.id === updated.id ? updated : row)))
    } catch (err) {
      setError(err.message)
    } finally {
      setRowBusy(null)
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

  const filteredRows = rows.filter((r) => {
    if (roleFilter !== 'All' && r.role !== roleFilter) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      r.fullName?.toLowerCase().includes(q) ||
      r.username?.toLowerCase().includes(q) ||
      r.email?.toLowerCase().includes(q) ||
      r.role?.toLowerCase().includes(q) ||
      r.departmentName?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">CAMPUS GOVERNANCE</p>
          <h1>Staff Directory &amp; Roles</h1>
          <p className="muted">
            Department Administrators, Exam Controllers, Librarians, Lab Admins, Security Officers, and System Admins.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            type="button"
            className={showForm ? 'btn btn-ghost' : 'btn btn-primary'}
            onClick={() => setShowForm((prev) => !prev)}
          >
            {showForm ? '✕ Close Form' : '+ New Staff Account'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>
      </header>

      {error && <p className="form-error">{error}</p>}

      {showForm && (
        <section className="card form-card">
          <header>
            <h2>Create staff account</h2>
            <p className="muted">
              Usernames cannot be changed later. The new staff member must choose a new password at
              first sign-in.
            </p>
          </header>

        <form onSubmit={handleSubmit} className="form-grid">
          <label className="field span-2">
            <span>Full name</span>
            <input value={form.fullName} onChange={update('fullName')} required minLength={3} />
          </label>

          <label className="field">
            <span>Username</span>
            <input
              value={form.username}
              onChange={update('username')}
              placeholder="e.g. dept.cs"
              required
              minLength={3}
              maxLength={64}
            />
          </label>

          <label className="field">
            <span>Role</span>
            <select value={form.role} onChange={update('role')} required>
              {staffRoles.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Department {departmentRequired ? '' : '(optional)'}</span>
            <select
              value={form.departmentId}
              onChange={update('departmentId')}
              required={departmentRequired}
            >
              <option value="">{departmentRequired ? 'Select a department' : 'No department'}</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name} ({department.code})
                </option>
              ))}
            </select>
            {departmentRequired && <small>Required for Department Admins.</small>}
          </label>

          <label className="field">
            <span>Email (used for credentials)</span>
            <input
              type="email"
              value={form.email}
              onChange={update('email')}
              placeholder="name@university.edu"
            />
            <small>When supplied, the temporary password is emailed automatically.</small>
          </label>

          <label className="field">
            <span>Phone (optional)</span>
            <input value={form.phone} onChange={update('phone')} />
          </label>

          <div className="span-2 form-actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={busy || (departmentRequired && !form.departmentId)}
            >
              {busy ? 'Creating…' : 'Create staff account'}
            </button>
          </div>
        </form>
      </section>
      )}

      {/* Directory Search & Filter Toolbar */}
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.6rem', flex: 1, minWidth: '280px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, username, email, department..."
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
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            style={{
              padding: '0.55rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid var(--line)',
              fontSize: '0.9rem',
              background: '#fff',
              color: 'var(--text)',
            }}
          >
            <option value="All">All Roles ({rows.length})</option>
            {staffRoles.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div style={{ fontSize: '0.85rem', color: 'var(--muted)', fontWeight: 500 }}>
          Showing <strong>{filteredRows.length}</strong> of <strong>{rows.length}</strong> accounts
        </div>
      </div>

      <section className="card table-card">
        {loading ? (
          <p className="muted table-empty">Loading staff accounts…</p>
        ) : rows.length === 0 ? (
          <p className="muted table-empty">No staff accounts registered yet.</p>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
            <p className="muted" style={{ marginBottom: '0.75rem' }}>No staff members match the current search or role filter.</p>
            <button
              type="button"
              className="btn btn-small btn-ghost"
              onClick={() => {
                setSearch('')
                setRoleFilter('All')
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
                  <th>Name</th>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Password</th>
                  <th>Last sign-in</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((staff) => (
                  <tr key={staff.id}>
                    <td>
                      <strong>{staff.fullName}</strong>
                      <div className="muted small">{staff.email ?? 'No email'}</div>
                    </td>
                    <td className="mono">{staff.username}</td>
                    <td>{roleLabels[staff.role] ?? staff.role}</td>
                    <td>{staff.departmentName ?? '—'}</td>
                    <td>
                      {staff.isActive ? (
                        <span className="badge badge-approved">Active</span>
                      ) : (
                        <span className="badge badge-rejected">Disabled</span>
                      )}
                    </td>
                    <td>
                      {staff.mustChangePassword ? (
                        <span className="badge badge-pending">Temporary</span>
                      ) : (
                        <span className="badge">Changed</span>
                      )}
                    </td>
                    <td>{formatDate(staff.lastLoginAtUtc)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className={staff.isActive ? 'btn btn-small btn-danger-ghost' : 'btn btn-small btn-ghost'}
                          onClick={() => toggleActive(staff)}
                          disabled={rowBusy === staff.id}
                        >
                          {rowBusy === staff.id ? 'Saving…' : staff.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {created && (
        <Modal title="Staff account created" onClose={() => setCreated(null)}>
          <p className="muted">
            {created.emailSent
              ? `Credentials were emailed to ${created.staff.email}. The temporary password is shown only once and must be changed at first sign-in.`
              : created.staff.email
                ? `Email delivery failed. Share these credentials with ${created.staff.fullName} manually; the temporary password is shown only once.`
                : `No email address was provided. Share these credentials with ${created.staff.fullName} manually; the temporary password is shown only once.`}
          </p>
          <div className="credential-box">
            <div>
              <span>Username</span>
              <code>{created.username}</code>
            </div>
            <div>
              <span>Temporary password</span>
              <code>{created.temporaryPassword}</code>
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setCreated(null)}>
              Close
            </button>
            <button type="button" className="btn btn-primary" onClick={copyCredentials}>
              {copied ? 'Copied' : 'Copy credentials'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
