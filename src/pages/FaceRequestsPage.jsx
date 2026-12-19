import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import Modal from '../components/Modal'

const tabs = ['Pending', 'Approved', 'Rejected', 'Completed', 'All']

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function statusClass(status) {
  const s = String(status).toLowerCase()
  if (s === 'completed') return 'badge badge-active'
  return `badge badge-${s}`
}

export default function FaceRequestsPage() {
  const [status, setStatus] = useState('Pending')
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [approveTarget, setApproveTarget] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const list = await api.listFaceReenrollRequests(status === 'All' ? null : status)
      setRows(Array.isArray(list) ? list : [])
    } catch (err) {
      setError(err.message)
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  async function approve() {
    if (!approveTarget) return
    setWorking(true)
    setError('')
    try {
      await api.approveFaceReenroll(approveTarget.studentUserId)
      setNotice(
        `Approved one-time face re-enrollment for ${approveTarget.studentName} (${approveTarget.regNo}).`,
      )
      setApproveTarget(null)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setWorking(false)
    }
  }

  async function reject(event) {
    event.preventDefault()
    if (!rejectTarget) return
    setWorking(true)
    setError('')
    try {
      await api.rejectFaceReenroll(rejectTarget.studentUserId, rejectReason.trim())
      setNotice(`Face re-enrollment request for ${rejectTarget.studentName} rejected.`)
      setRejectTarget(null)
      setRejectReason('')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setWorking(false)
    }
  }

  const filteredRows = rows.filter((r) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      r.studentName?.toLowerCase().includes(q) ||
      r.regNo?.toLowerCase().includes(q) ||
      r.departmentName?.toLowerCase().includes(q) ||
      r.reason?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Biometric security</p>
          <h1>Face re-enrollment requests</h1>
          <p className="muted">
            Once a student enrolls their face, future re-enrollments are locked until an
            administrator approves their request. Each approval grants one live-camera
            re-enrollment.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={load} disabled={loading}>
          Refresh
        </button>
      </header>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        <div className="tabs" role="tablist" style={{ margin: 0 }}>
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={status === tab}
              className={status === tab ? 'tab active' : 'tab'}
              onClick={() => {
                setStatus(tab)
                setNotice('')
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by student, reg no, reason..."
          style={{
            width: '280px',
            maxWidth: '100%',
            padding: '0.45rem 0.85rem',
            borderRadius: '8px',
            border: '1px solid var(--border, #CBD5E1)',
            fontSize: '0.88rem',
          }}
        />
      </div>

      {notice && <p className="notice">{notice}</p>}
      {error && <p className="form-error">{error}</p>}

      {loading ? (
        <section className="card">
          <p className="muted">Loading face re-enrollment requests…</p>
        </section>
      ) : filteredRows.length === 0 ? (
        <section className="card">
          <p className="muted">
            No {status === 'All' ? '' : status.toLowerCase() + ' '}face re-enrollment requests found.
          </p>
        </section>
      ) : (
        <section className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Department</th>
                  <th>Reason</th>
                  <th>Requested</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.studentName}</strong>
                      <div className="muted small">Reg: {row.regNo}</div>
                    </td>
                    <td>{row.departmentName ?? '—'}</td>
                    <td style={{ maxWidth: '280px' }}>
                      <div>{row.reason || <span className="muted">No reason specified</span>}</div>
                      {row.rejectionReason && (
                        <div className="muted small" style={{ color: '#B91C1C', marginTop: '3px' }}>
                          Rejected: {row.rejectionReason}
                        </div>
                      )}
                    </td>
                    <td>
                      <div>{formatDate(row.requestedAtUtc)}</div>
                      {row.reviewedByName && (
                        <div className="muted small">
                          Reviewed by {row.reviewedByName}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={statusClass(row.status)}>{row.status}</span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {row.status === 'Pending' ? (
                        <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-small"
                            onClick={() => setApproveTarget(row)}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-small"
                            onClick={() => {
                              setRejectTarget(row)
                              setRejectReason('')
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : row.status === 'Completed' && row.completedAtUtc ? (
                        <span className="muted small">
                          Re-enrolled {formatDate(row.completedAtUtc)}
                        </span>
                      ) : (
                        <span className="muted small">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {approveTarget && (
        <Modal title="Approve face re-enrollment" onClose={() => !working && setApproveTarget(null)}>
          <p>
            Allow <strong>{approveTarget.studentName}</strong> ({approveTarget.regNo}) to
            re-enroll their face once using the live biometric camera?
          </p>
          {approveTarget.reason && (
            <p className="muted small" style={{ marginTop: '0.5rem' }}>
              Student reason: &ldquo;{approveTarget.reason}&rdquo;
            </p>
          )}
          <div className="modal-actions" style={{ marginTop: '1.25rem' }}>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={working}
              onClick={() => setApproveTarget(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={working}
              onClick={approve}
            >
              {working ? 'Approving…' : 'Approve Re-Enrollment'}
            </button>
          </div>
        </Modal>
      )}

      {rejectTarget && (
        <Modal title="Reject face re-enrollment" onClose={() => !working && setRejectTarget(null)}>
          <form onSubmit={reject}>
            <p>
              Provide a reason for rejecting <strong>{rejectTarget.studentName}</strong>&apos;s
              request.
            </p>
            <label className="field" style={{ marginTop: '0.75rem' }}>
              <span>Rejection reason</span>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Please visit the department office with your physical ID for identity verification."
                required
              />
            </label>
            <div className="modal-actions" style={{ marginTop: '1rem' }}>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={working}
                onClick={() => setRejectTarget(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                disabled={working || !rejectReason.trim()}
              >
                {working ? 'Rejecting…' : 'Reject Request'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
