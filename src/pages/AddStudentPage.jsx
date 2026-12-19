import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import Modal from '../components/Modal'
import {
  downloadBulkCredentialsCsv,
  downloadSampleCsvTemplate,
  downloadSampleExcelTemplate,
  parseStudentSpreadsheet,
} from '../utils/spreadsheetParser'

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

function analyzePreviewRows(parsedRows, existingStudents) {
  const existingRegNos = new Set(
    (existingStudents || []).map((s) => (s.username || '').trim().toUpperCase()).filter(Boolean),
  )
  const existingEmails = new Set(
    (existingStudents || []).map((s) => (s.email || '').trim().toLowerCase()).filter(Boolean),
  )

  const seenRegNos = new Map()
  const seenEmails = new Map()

  return parsedRows.map((row) => {
    const fullName = (row.fullName || '').trim()
    const regNo = (row.regNo || '').trim().toUpperCase()
    const email = (row.email || '').trim().toLowerCase()

    if (fullName.length < 3 || fullName.length > 160) {
      return {
        ...row,
        previewStatus: 'Error',
        previewReason: 'Full name must be between 3 and 160 characters.',
      }
    }

    if (regNo.length < 3 || regNo.length > 32) {
      return {
        ...row,
        previewStatus: 'Error',
        previewReason: 'Registration number must be between 3 and 32 characters.',
      }
    }

    if (email && !email.includes('@')) {
      return {
        ...row,
        previewStatus: 'Error',
        previewReason: 'Invalid email format.',
      }
    }

    if (seenRegNos.has(regNo)) {
      return {
        ...row,
        previewStatus: 'Duplicate',
        previewReason: `Duplicate Reg No in file (matches row ${seenRegNos.get(regNo)}) — will be skipped`,
      }
    }

    if (email && seenEmails.has(email)) {
      return {
        ...row,
        previewStatus: 'Duplicate',
        previewReason: `Duplicate Email in file (matches row ${seenEmails.get(email)}) — will be skipped`,
      }
    }

    if (existingRegNos.has(regNo)) {
      return {
        ...row,
        previewStatus: 'Duplicate',
        previewReason: 'Duplicate Reg No — already exists in CampusKey (will be skipped)',
      }
    }

    if (email && existingEmails.has(email)) {
      return {
        ...row,
        previewStatus: 'Duplicate',
        previewReason: 'Duplicate Email — already exists in CampusKey (will be skipped)',
      }
    }

    seenRegNos.set(regNo, row.rowNumber)
    if (email) seenEmails.set(email, row.rowNumber)

    return {
      ...row,
      previewStatus: 'Ready',
      previewReason: 'Ready to import',
    }
  })
}

export default function AddStudentPage({ defaultMode = 'single' }) {
  const { user } = useAuth()
  const isSuperAdmin = user.role === 'SuperAdmin'
  const [searchParams, setSearchParams] = useSearchParams()
  const modeParam = searchParams.get('mode')
  const activeMode =
    modeParam === 'bulk' ? 'bulk' : modeParam === 'single' ? 'single' : defaultMode

  const [departments, setDepartments] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(null)
  const [copied, setCopied] = useState(false)
  const [issuingCard, setIssuingCard] = useState(false)
  const [issuedCard, setIssuedCard] = useState(null)
  const [issueError, setIssueError] = useState('')

  // Bulk import state
  const fileInputRef = useRef(null)
  const resultsRef = useRef(null)
  const [existingStudents, setExistingStudents] = useState([])
  const [bulkDefaultDeptId, setBulkDefaultDeptId] = useState('')
  const [sendBulkEmails, setSendBulkEmails] = useState(true)
  const [selectedFileName, setSelectedFileName] = useState('')
  const [parsedRows, setParsedRows] = useState([])
  const [dragOver, setDragOver] = useState(false)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkProgress, setBulkProgress] = useState('')
  const [bulkError, setBulkError] = useState('')
  const [bulkResult, setBulkResult] = useState(null)
  const [resultFilter, setResultFilter] = useState('All')

  useEffect(() => {
    api
      .departments()
      .then((list) => {
        setDepartments(list)
        const defaultId = isSuperAdmin ? list[0]?.id || '' : user.departmentId ?? ''
        setForm((current) => ({
          ...current,
          departmentId: isSuperAdmin ? current.departmentId || defaultId : defaultId,
        }))
        setBulkDefaultDeptId((current) => (isSuperAdmin ? current || defaultId : defaultId))
      })
      .catch((err) => setError(err.message))
  }, [isSuperAdmin, user.departmentId])

  const loadExistingStudents = useCallback(async () => {
    try {
      const list = await api.listStudents()
      setExistingStudents(list || [])
    } catch {
      // Non-fatal: server will still detect duplicates authoritatively
    }
  }, [])

  useEffect(() => {
    if (activeMode === 'bulk') {
      loadExistingStudents()
    }
  }, [activeMode, loadExistingStudents])

  const defaultDeptCode = useMemo(() => {
    const match = departments.find((d) => d.id === bulkDefaultDeptId)
    return match?.code || departments[0]?.code || 'CS'
  }, [departments, bulkDefaultDeptId])

  const previewRows = useMemo(
    () => analyzePreviewRows(parsedRows, existingStudents),
    [parsedRows, existingStudents],
  )

  const previewCounts = useMemo(() => {
    let ready = 0
    let duplicates = 0
    let errors = 0
    for (const r of previewRows) {
      if (r.previewStatus === 'Ready') ready++
      else if (r.previewStatus === 'Duplicate') duplicates++
      else errors++
    }
    return { total: previewRows.length, ready, duplicates, errors }
  }, [previewRows])

  const filteredBulkResults = useMemo(() => {
    if (!bulkResult?.results) return []
    if (resultFilter === 'All') return bulkResult.results
    return bulkResult.results.filter((r) => r.status === resultFilter)
  }, [bulkResult, resultFilter])

  function switchMode(nextMode) {
    setError('')
    setBulkError('')
    const nextParams = new URLSearchParams(searchParams)
    if (nextMode === 'bulk') {
      nextParams.set('mode', 'bulk')
    } else if (defaultMode === 'bulk') {
      nextParams.set('mode', 'single')
    } else {
      nextParams.delete('mode')
    }
    setSearchParams(nextParams, { replace: true })
  }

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

  async function processUploadedFile(file) {
    if (!file) return
    setBulkError('')
    setBulkResult(null)
    setResultFilter('All')

    try {
      const rows = await parseStudentSpreadsheet(file)
      if (rows.length > 500) {
        setBulkError(
          `Your file contains ${rows.length} rows. Please split it into batches of at most 500 students per upload.`,
        )
        setParsedRows([])
        setSelectedFileName('')
        return
      }
      setSelectedFileName(file.name)
      setParsedRows(rows)
      // For large batches (> 10 rows), turn off synchronous email sending by default to avoid SMTP timeouts
      if (rows.length > 10) {
        setSendBulkEmails(false)
      } else {
        setSendBulkEmails(true)
      }
      loadExistingStudents()
    } catch (err) {
      setBulkError(err.message || 'Could not parse the selected file.')
      setParsedRows([])
      setSelectedFileName('')
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0]
    if (file) processUploadedFile(file)
  }

  function handleDrop(event) {
    event.preventDefault()
    setDragOver(false)
    const file = event.dataTransfer.files?.[0]
    if (file) processUploadedFile(file)
  }

  function clearBulkUpload() {
    setSelectedFileName('')
    setParsedRows([])
    setBulkResult(null)
    setBulkError('')
    setResultFilter('All')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleBulkImport() {
    if (parsedRows.length === 0 || bulkBusy) return
    setBulkError('')
    setBulkBusy(true)
    setBulkProgress('')

    const CHUNK_SIZE = 25
    const allResults = []
    let totalCreated = 0
    let totalDuplicates = 0
    let totalErrors = 0

    try {
      for (let start = 0; start < parsedRows.length; start += CHUNK_SIZE) {
        const slice = parsedRows.slice(start, start + CHUNK_SIZE)
        const processed = Math.min(start + slice.length, parsedRows.length)
        setBulkProgress(`Importing ${processed} of ${parsedRows.length}…`)

        const payload = {
          defaultDepartmentId: isSuperAdmin ? bulkDefaultDeptId || null : null,
          sendEmails: sendBulkEmails,
          students: slice.map((row) => ({
            rowNumber: row.rowNumber,
            fullName: row.fullName,
            regNo: row.regNo,
            departmentCode: row.departmentCode || null,
            program: row.program || null,
            batch: row.batch || null,
            semester: row.semester ?? null,
            email: row.email || null,
            phone: row.phone || null,
          })),
        }

        const chunkResult = await api.bulkCreateStudents(payload)
        totalCreated += chunkResult.createdCount ?? 0
        totalDuplicates += chunkResult.duplicateCount ?? 0
        totalErrors += chunkResult.errorCount ?? 0
        if (Array.isArray(chunkResult.results)) {
          allResults.push(...chunkResult.results)
        }
      }

      setBulkResult({
        totalRows: parsedRows.length,
        createdCount: totalCreated,
        duplicateCount: totalDuplicates,
        errorCount: totalErrors,
        results: allResults,
      })
      setResultFilter('All')
      loadExistingStudents()
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
    } catch (err) {
      if (err?.status === 404) {
        setBulkError(
          'Bulk import endpoint is not live on the backend server yet (HTTP 404). Please upload the updated files from monster-upload to MonsterASP.NET and start the site, then click Import again.',
        )
      } else {
        setBulkError(err?.message || 'Bulk import failed.')
      }
      if (allResults.length > 0) {
        setBulkResult({
          totalRows: allResults.length,
          createdCount: totalCreated,
          duplicateCount: totalDuplicates,
          errorCount: totalErrors,
          results: allResults,
        })
      }
    } finally {
      setBulkBusy(false)
      setBulkProgress('')
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">STUDENT ONBOARDING</p>
          <h1>Add Student</h1>
          <p className="muted">
            Register an individual university student or import a full batch via CSV / Excel.
            Duplicate records are automatically highlighted and skipped while all remaining valid
            students are created.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={activeMode === 'bulk' ? 'btn btn-ghost' : 'btn btn-primary'}
            onClick={() => switchMode(activeMode === 'bulk' ? 'single' : 'bulk')}
          >
            {activeMode === 'bulk' ? 'Switch to Single Entry' : 'Import CSV / Excel File'}
          </button>
          <Link className="btn btn-ghost" to="/students">
            View Students Directory
          </Link>
        </div>
      </header>

      {/* Mode Switcher Tabs */}
      <div
        style={{
          display: 'inline-flex',
          gap: '0.4rem',
          padding: '0.35rem',
          background: '#FFFFFF',
          border: '1px solid var(--line)',
          borderRadius: '12px',
          marginBottom: '1.25rem',
        }}
        role="tablist"
        aria-label="Student onboarding mode"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === 'single'}
          onClick={() => switchMode('single')}
          style={{
            padding: '0.55rem 1.1rem',
            borderRadius: '9px',
            border: 'none',
            fontWeight: 600,
            fontSize: '0.9rem',
            cursor: 'pointer',
            background: activeMode === 'single' ? 'var(--navy)' : 'transparent',
            color: activeMode === 'single' ? '#FFFFFF' : 'var(--muted)',
            transition: 'background 0.15s ease, color 0.15s ease',
          }}
        >
          Single Student Entry
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === 'bulk'}
          onClick={() => switchMode('bulk')}
          style={{
            padding: '0.55rem 1.1rem',
            borderRadius: '9px',
            border: 'none',
            fontWeight: 600,
            fontSize: '0.9rem',
            cursor: 'pointer',
            background: activeMode === 'bulk' ? 'var(--navy)' : 'transparent',
            color: activeMode === 'bulk' ? '#FFFFFF' : 'var(--muted)',
            transition: 'background 0.15s ease, color 0.15s ease',
          }}
        >
          Bulk Import (CSV / Excel)
        </button>
      </div>

      {activeMode === 'single' && (
        <>
          {error && <p className="form-error">{error}</p>}

          <section className="card form-card">
            <header>
              <h2>Student Details</h2>
              <p className="muted">
                Enter the student&apos;s university record details. The temporary password will be
                shown once after creation and emailed if an email address is provided.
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
        </>
      )}

      {activeMode === 'bulk' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {bulkError && <p className="form-error">{bulkError}</p>}

          {/* Upload & Options Card */}
          <section className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '1rem',
                flexWrap: 'wrap',
                marginBottom: '1rem',
              }}
            >
              <div>
                <h2 style={{ marginBottom: '0.3rem' }}>Import Students from CSV or Excel</h2>
                <p className="muted" style={{ fontSize: '0.9rem' }}>
                  Upload a <code>.csv</code> or Excel <code>.xlsx</code> file with columns:{' '}
                  <code>FullName</code>, <code>RegNo</code>, <code>Department</code>,{' '}
                  <code>Program</code>, <code>Batch</code>, <code>Semester</code>,{' '}
                  <code>Email</code>, <code>Phone</code>. Duplicates are highlighted and skipped
                  automatically while the rest are added.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => downloadSampleCsvTemplate(defaultDeptCode)}
                >
                  Download CSV Template
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => downloadSampleExcelTemplate(defaultDeptCode)}
                >
                  Download Excel (.xlsx) Template
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '1rem',
                marginBottom: '1.15rem',
                alignItems: 'end',
              }}
            >
              <label className="field">
                <span>
                  {isSuperAdmin
                    ? 'Default department (used if Department column is empty)'
                    : 'Assigned department'}
                </span>
                <select
                  value={bulkDefaultDeptId}
                  onChange={(e) => setBulkDefaultDeptId(e.target.value)}
                  disabled={!isSuperAdmin}
                >
                  {departments.length === 0 && <option value="">Loading…</option>}
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name} ({department.code})
                    </option>
                  ))}
                </select>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  padding: '0.7rem 0.9rem',
                  border: '1px solid var(--line)',
                  borderRadius: 'var(--radius-sm)',
                  background: '#F9FBFF',
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                  fontWeight: 500,
                }}
              >
                <input
                  type="checkbox"
                  checked={sendBulkEmails}
                  onChange={(e) => setSendBulkEmails(e.target.checked)}
                  style={{ width: 'auto', margin: 0 }}
                />
                <span>Email temporary credentials automatically to students with an email</span>
              </label>
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  fileInputRef.current?.click()
                }
              }}
              style={{
                border: `2px dashed ${dragOver ? 'var(--blue)' : '#B8C9E8'}`,
                borderRadius: '14px',
                background: dragOver ? '#EDF3FE' : '#F8FAFF',
                padding: '2rem 1.5rem',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'border-color 0.15s ease, background 0.15s ease',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '12px',
                  background: 'var(--blue-soft)',
                  color: 'var(--blue)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '0.65rem',
                }}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>
              <p style={{ fontWeight: 650, color: 'var(--navy)', marginBottom: '0.25rem' }}>
                {selectedFileName
                  ? `Selected file: ${selectedFileName}`
                  : 'Drop your CSV or Excel (.xlsx) file here, or click to browse'}
              </p>
              <p className="muted" style={{ fontSize: '0.84rem' }}>
                Supports .csv and .xlsx workbooks (up to 500 students per batch). Required columns:{' '}
                <strong>FullName</strong> and <strong>RegNo</strong>.
              </p>
            </div>
          </section>

          {/* Pre-Import Preview Table (before clicking Import) */}
          {parsedRows.length > 0 && !bulkResult && (
            <section className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  flexWrap: 'wrap',
                  marginBottom: '1rem',
                }}
              >
                <div>
                  <h2 style={{ marginBottom: '0.25rem' }}>
                    File Preview — {selectedFileName}
                  </h2>
                  <p className="muted" style={{ fontSize: '0.88rem' }}>
                    {previewCounts.duplicates > 0 ? (
                      <>
                        <strong style={{ color: '#9A5B00' }}>
                          {previewCounts.duplicates} duplicate{' '}
                          {previewCounts.duplicates === 1 ? 'row' : 'rows'} detected and highlighted
                          below
                        </strong>{' '}
                        — they will be skipped automatically while the remaining{' '}
                        <strong style={{ color: 'var(--success)' }}>
                          {previewCounts.ready} valid{' '}
                          {previewCounts.ready === 1 ? 'student' : 'students'}
                        </strong>{' '}
                        will be added.
                      </>
                    ) : (
                      <>
                        Parsed <strong>{previewCounts.total}</strong> rows (
                        <strong style={{ color: 'var(--success)' }}>
                          {previewCounts.ready} ready to add
                        </strong>
                        {previewCounts.errors > 0 && (
                          <>
                            ,{' '}
                            <strong style={{ color: 'var(--danger)' }}>
                              {previewCounts.errors} invalid
                            </strong>
                          </>
                        )}
                        ).
                      </>
                    )}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={clearBulkUpload}
                    disabled={bulkBusy}
                  >
                    Clear File
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleBulkImport}
                    disabled={bulkBusy || parsedRows.length === 0}
                  >
                    {bulkBusy
                      ? bulkProgress || 'Importing students…'
                      : previewCounts.duplicates > 0
                        ? `Import ${previewCounts.ready} Valid Students (Skip ${previewCounts.duplicates} Duplicates)`
                        : `Import ${previewCounts.total} Students`}
                  </button>
                </div>
              </div>

              {bulkError && (
                <p className="form-error" style={{ marginBottom: '1rem' }}>
                  {bulkError}
                </p>
              )}

              <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                  <thead>
                    <tr
                      style={{
                        background: '#F5F8FD',
                        borderBottom: '1px solid var(--line)',
                        textAlign: 'left',
                      }}
                    >
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Row</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Status</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Reg No</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Full Name</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Dept</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Program / Batch</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Email</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row) => {
                      const isDup = row.previewStatus === 'Duplicate'
                      const isErr = row.previewStatus === 'Error'
                      const rowBg = isDup ? '#FFF6E0' : isErr ? '#FDECEA' : '#FFFFFF'
                      const leftAccent = isDup
                        ? '4px solid #D97706'
                        : isErr
                          ? '4px solid #B42318'
                          : '4px solid transparent'

                      return (
                        <tr
                          key={`${row.rowNumber}-${row.regNo}`}
                          style={{
                            background: rowBg,
                            borderBottom: '1px solid var(--line-soft)',
                            borderLeft: leftAccent,
                          }}
                        >
                          <td style={{ padding: '0.65rem 0.8rem', fontWeight: 600 }}>
                            #{row.rowNumber}
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '0.2rem 0.55rem',
                                borderRadius: '999px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                background: isDup
                                  ? '#FEF3C7'
                                  : isErr
                                    ? '#FADBD8'
                                    : '#E7F6EF',
                                color: isDup
                                  ? '#92400E'
                                  : isErr
                                    ? '#991B1B'
                                    : '#146C4E',
                                border: isDup
                                  ? '1px solid #F59E0B'
                                  : isErr
                                    ? '1px solid #F1948A'
                                    : '1px solid #A7F3D0',
                              }}
                            >
                              {isDup ? 'DUPLICATE' : isErr ? 'INVALID' : 'READY'}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem' }}>
                            <code>{row.regNo || '—'}</code>
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem', fontWeight: 600 }}>
                            {row.fullName || '—'}
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem' }}>
                            {row.departmentCode || defaultDeptCode}
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>
                            {[row.program, row.batch].filter(Boolean).join(' · ') || '—'}
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem' }}>{row.email || '—'}</td>
                          <td
                            style={{
                              padding: '0.65rem 0.8rem',
                              color: isDup ? '#92400E' : isErr ? '#991B1B' : 'var(--muted)',
                              fontWeight: isDup || isErr ? 600 : 400,
                            }}
                          >
                            {row.previewReason}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Post-Import Results Card */}
          {bulkResult && (
            <section ref={resultsRef} className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '1rem',
                  flexWrap: 'wrap',
                  marginBottom: '1rem',
                }}
              >
                <div>
                  <h2 style={{ marginBottom: '0.25rem' }}>Bulk Import Complete</h2>
                  <p className="muted" style={{ fontSize: '0.9rem' }}>
                    {bulkResult.createdCount} student
                    {bulkResult.createdCount === 1 ? '' : 's'} added to CampusKey.
                    {bulkResult.duplicateCount > 0 &&
                      ` ${bulkResult.duplicateCount} duplicate ${bulkResult.duplicateCount === 1 ? 'record was' : 'records were'} highlighted and skipped.`}
                    {bulkResult.errorCount > 0 &&
                      ` ${bulkResult.errorCount} invalid ${bulkResult.errorCount === 1 ? 'row was' : 'rows were'} skipped.`}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  {bulkResult.createdCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => downloadBulkCredentialsCsv(bulkResult.results)}
                    >
                      Download Created Credentials (.csv)
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost" onClick={clearBulkUpload}>
                    Import Another File
                  </button>
                  <Link className="btn btn-ghost" to="/students">
                    View Students Directory
                  </Link>
                </div>
              </div>

              {/* Summary KPI Tiles */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                  gap: '0.75rem',
                  marginBottom: '1.1rem',
                }}
              >
                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '12px',
                    background: '#F5F8FD',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--muted)' }}>
                    TOTAL ROWS
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--navy)' }}>
                    {bulkResult.totalRows}
                  </div>
                </div>

                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '12px',
                    background: '#E7F6EF',
                    border: '1px solid #A7F3D0',
                  }}
                >
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#146C4E' }}>
                    ADDED SUCCESSFULLY
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#146C4E' }}>
                    {bulkResult.createdCount}
                  </div>
                </div>

                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '12px',
                    background: '#FFF6E0',
                    border: '1px solid #F59E0B',
                  }}
                >
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#92400E' }}>
                    DUPLICATES SKIPPED
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#92400E' }}>
                    {bulkResult.duplicateCount}
                  </div>
                </div>

                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '12px',
                    background: '#FDECEA',
                    border: '1px solid #F5C2C7',
                  }}
                >
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#991B1B' }}>
                    INVALID ROWS
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#991B1B' }}>
                    {bulkResult.errorCount}
                  </div>
                </div>
              </div>

              {/* Filter Pills */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
                {[
                  { key: 'All', label: `All (${bulkResult.totalRows})` },
                  { key: 'Created', label: `Added (${bulkResult.createdCount})` },
                  { key: 'Duplicate', label: `Duplicates (${bulkResult.duplicateCount})` },
                  { key: 'Error', label: `Invalid (${bulkResult.errorCount})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setResultFilter(tab.key)}
                    style={{
                      padding: '0.38rem 0.85rem',
                      borderRadius: '999px',
                      border: `1px solid ${resultFilter === tab.key ? 'var(--navy)' : 'var(--line)'}`,
                      background: resultFilter === tab.key ? 'var(--navy)' : '#FFFFFF',
                      color: resultFilter === tab.key ? '#FFFFFF' : 'var(--text)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Color-Coded Results Table */}
              <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                  <thead>
                    <tr
                      style={{
                        background: '#F5F8FD',
                        borderBottom: '1px solid var(--line)',
                        textAlign: 'left',
                      }}
                    >
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Row</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Status</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Reg No</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Full Name</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Department</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Temp Password</th>
                      <th style={{ padding: '0.65rem 0.8rem', color: 'var(--muted)' }}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBulkResults.map((row) => {
                      const isDup = row.status === 'Duplicate'
                      const isErr = row.status === 'Error'
                      const isOk = row.status === 'Created'
                      const rowBg = isDup ? '#FFF6E0' : isErr ? '#FDECEA' : '#FFFFFF'
                      const leftAccent = isDup
                        ? '4px solid #D97706'
                        : isErr
                          ? '4px solid #B42318'
                          : '4px solid #146C4E'

                      return (
                        <tr
                          key={`${row.rowNumber}-${row.regNo}-${row.status}`}
                          style={{
                            background: rowBg,
                            borderBottom: '1px solid var(--line-soft)',
                            borderLeft: leftAccent,
                          }}
                        >
                          <td style={{ padding: '0.65rem 0.8rem', fontWeight: 600 }}>
                            #{row.rowNumber}
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '0.2rem 0.55rem',
                                borderRadius: '999px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                background: isDup
                                  ? '#FEF3C7'
                                  : isErr
                                    ? '#FADBD8'
                                    : '#E7F6EF',
                                color: isDup
                                  ? '#92400E'
                                  : isErr
                                    ? '#991B1B'
                                    : '#146C4E',
                                border: isDup
                                  ? '1px solid #F59E0B'
                                  : isErr
                                    ? '1px solid #F1948A'
                                    : '1px solid #A7F3D0',
                              }}
                            >
                              {isDup ? 'DUPLICATE' : isErr ? 'ERROR' : 'ADDED'}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem' }}>
                            <code>{row.regNo || '—'}</code>
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem', fontWeight: 600 }}>
                            {row.fullName || '—'}
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem' }}>
                            {row.departmentName || '—'}
                          </td>
                          <td style={{ padding: '0.65rem 0.8rem' }}>
                            {isOk && row.temporaryPassword ? (
                              <div>
                                <code
                                  style={{
                                    background: '#EEF4FF',
                                    color: 'var(--navy)',
                                    padding: '0.15rem 0.45rem',
                                    borderRadius: '6px',
                                    fontWeight: 700,
                                  }}
                                >
                                  {row.temporaryPassword}
                                </code>
                                <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: '0.2rem' }}>
                                  {row.emailSent
                                    ? 'Emailed'
                                    : row.email
                                      ? 'Share manually'
                                      : 'No email'}
                                </div>
                              </div>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td
                            style={{
                              padding: '0.65rem 0.8rem',
                              color: isDup ? '#92400E' : isErr ? '#991B1B' : '#146C4E',
                              fontWeight: isDup || isErr ? 600 : 500,
                            }}
                          >
                            {row.message}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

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
          {issueError && (
            <p className="form-error" style={{ marginTop: '0.75rem' }}>
              {issueError}
            </p>
          )}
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
