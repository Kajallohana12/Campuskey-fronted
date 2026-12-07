import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'

const emptyForm = { name: '', code: '' }

function normaliseCode(value) {
  return value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16)
}

function suggestCode(name) {
  const words = name.trim().split(/[^A-Za-z0-9]+/).filter(Boolean)
  const initials = words.map((word) => word[0]).join('').toUpperCase()
  if (initials.length >= 2) return initials.slice(0, 6)

  const compact = name.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return compact.slice(0, 4)
}

export default function DepartmentsPage() {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [codeTouched, setCodeTouched] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRows(await api.listAllDepartments())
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

  function updateName(event) {
    const name = event.target.value
    setForm((current) => ({
      name,
      code: codeTouched ? current.code : suggestCode(name),
    }))
  }

  function updateCode(event) {
    setCodeTouched(true)
    setForm((current) => ({ ...current, code: normaliseCode(event.target.value) }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)

    try {
      const created = await api.createDepartment({
        name: form.name.trim(),
        code: form.code.trim(),
      })
      setRows((current) =>
        [...current, created].sort((a, b) => a.name.localeCompare(b.name)),
      )
      setForm(emptyForm)
      setCodeTouched(false)
      setShowForm(false)
      setNotice(
        `“${created.name}” was created. It is now available in the student and staff forms.`,
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const filteredRows = rows.filter((d) => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return d.name?.toLowerCase().includes(q) || d.code?.toLowerCase().includes(q)
  })

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">CAMPUS STRUCTURE</p>
          <h1>University Departments</h1>
          <p className="muted">
            Configure faculties and academic departments. New departments become selectable immediately in
            student onboarding and staff accounts.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            type="button"
            className={showForm ? 'btn btn-ghost' : 'btn btn-primary'}
            onClick={() => setShowForm((prev) => !prev)}
          >
            {showForm ? '✕ Close Form' : '+ New Department'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>
      </header>

      {error && <p className="form-error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {showForm && (
        <section className="card form-card">
        <header>
          <h2>Add a department</h2>
          <p className="muted">
            Names and codes must be unique. The code is the short label shown next to the
            department name throughout CampusKey.
          </p>
        </header>

        <form onSubmit={handleSubmit} className="form-grid">
          <label className="field">
            <span>Department name</span>
            <input
              value={form.name}
              onChange={updateName}
              placeholder="e.g. Business Administration"
              required
              minLength={2}
              maxLength={128}
            />
          </label>

          <label className="field">
            <span>Department code</span>
            <input
              value={form.code}
              onChange={updateCode}
              placeholder="e.g. BBA"
              required
              minLength={2}
              maxLength={16}
              pattern="[A-Za-z0-9-]+"
              title="2–16 letters, digits or hyphens"
            />
            <small>Suggested from the name; edit it if your university uses another code.</small>
          </label>

          <div className="span-2 form-actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={busy || form.name.trim().length < 2 || form.code.length < 2}
            >
              {busy ? 'Creating…' : 'Create department'}
            </button>
          </div>
        </form>
      </section>
      )}

      {/* Department Search & Summary Toolbar */}
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: '1rem', marginTop: '0.5rem' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '260px' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search departments by name or code (e.g. CS, Computing)..."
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
        <div style={{ fontSize: '0.85rem', color: 'var(--muted)', fontWeight: 500 }}>
          Showing <strong>{filteredRows.length}</strong> of <strong>{rows.length}</strong> departments
        </div>
      </div>

      <section className="card table-card">
        {loading ? (
          <p className="muted table-empty">Loading departments…</p>
        ) : rows.length === 0 ? (
          <p className="muted table-empty">No departments configured yet. Click &ldquo;+ New Department&rdquo; to create one.</p>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
            <p className="muted" style={{ marginBottom: '0.75rem' }}>No departments match &ldquo;{search}&rdquo;.</p>
            <button
              type="button"
              className="btn btn-small btn-ghost"
              onClick={() => setSearch('')}
            >
              Reset Search
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Code</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((department) => (
                  <tr key={department.id}>
                    <td>
                      <strong>{department.name}</strong>
                    </td>
                    <td className="mono">{department.code}</td>
                    <td>
                      {department.isActive ? (
                        <span className="badge badge-approved">Active</span>
                      ) : (
                        <span className="badge badge-rejected">Inactive</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
