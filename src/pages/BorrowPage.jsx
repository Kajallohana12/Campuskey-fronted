import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import Modal from '../components/Modal'
import QrScanner from '../components/QrScanner'

const tabs = [
  { id: 'open', label: 'Peer Requests' },
  { id: 'catalog', label: '20 Essentials' },
  { id: 'mine', label: 'My Requests & History' },
  { id: 'offers', label: 'My Offers' },
  { id: 'handovers', label: 'Handovers & Loans' },
]

const emptyPost = { title: '', description: '', category: '' }

const CAMPUS_PRESETS = [
  {
    key: 'calculator',
    title: 'Scientific Calculator (Casio FX-991EX)',
    category: 'Electronics',
    icon: '🔢',
    badge: 'Library & Exam',
    description: 'Casio FX-991EX or similar scientific calculator needed for math/engineering study session.',
    sampleImage: 'https://images.unsplash.com/photo-1594980596870-8aa52a78d8cd?w=600&q=80',
  },
  {
    key: 'highlighters',
    title: 'Highlighters & Sticky Index Tabs',
    category: 'Stationery',
    icon: '🖊️',
    badge: 'Exam Revision',
    description: 'Fluorescent/pastel highlighter pack and sticky page markers for library textbook reading.',
    sampleImage: 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=600&q=80',
  },
  {
    key: 'mouse',
    title: 'Wireless Optical Mouse & USB Dongle',
    category: 'Accessories',
    icon: '🖱️',
    badge: 'Computer Lab',
    description: 'Wireless optical mouse for drafting CAD sheets, coding, or long assignment work at library desks.',
    sampleImage: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=600&q=80',
  },
  {
    key: 'textbook',
    title: 'Course Textbook / Reference Book',
    category: 'Books',
    icon: '📚',
    badge: 'Library Study',
    description: 'Course reference manual or textbook for study & assignment prep in Central Library.',
    sampleImage: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&q=80',
  },
  {
    key: 'bottle',
    title: 'Insulated Stainless Steel Water Bottle',
    category: 'Daily Essentials',
    icon: '💧',
    badge: 'All-Day Study',
    description: 'Vacuum insulated thermal water bottle for hydration during marathon library study hours.',
    sampleImage: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600&q=80',
  },
  {
    key: 'charger',
    title: 'Laptop Charger (Type-C / 65W)',
    category: 'Electronics',
    icon: '🔌',
    badge: 'Battery Low',
    description: 'Laptop battery running low in library. Need a 65W USB-C or laptop charger for 2-3 hours.',
    sampleImage: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=600&q=80',
  },
  {
    key: 'stapler',
    title: 'Heavy-Duty Stapler & 2-Hole Punch',
    category: 'Stationery',
    icon: '📎',
    badge: 'Assignment Deadline',
    description: 'Stapler with staples and punch machine to bind printed lab report right before submission deadline.',
    sampleImage: 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?w=600&q=80',
  },
  {
    key: 'dongle',
    title: 'USB-C Hub / HDMI Display Adapter',
    category: 'Accessories',
    icon: '💻',
    badge: 'Presentation',
    description: 'HDMI display adapter or multi-port USB-C dongle for class seminar presentation.',
    sampleImage: 'https://images.unsplash.com/photo-1625948515291-696130d46b99?w=600&q=80',
  },
  {
    key: 'labcoat',
    title: 'White Lab Coat & Safety Goggles',
    category: 'Lab Kit',
    icon: '🥼',
    badge: 'Practical Lab',
    description: 'Standard cotton white lab coat (size M/L) and safety glasses for practical lab session.',
    sampleImage: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=600&q=80',
  },
  {
    key: 'umbrella',
    title: 'Compact Windproof Campus Umbrella',
    category: 'Daily Essentials',
    icon: '☂️',
    badge: 'Campus Commute',
    description: 'Foldable rain umbrella for walking between departments, library, and campus transport.',
    sampleImage: 'https://images.unsplash.com/photo-1534349762230-e0cadf78f5da?w=600&q=80',
  },
  {
    key: 'flashdrive',
    title: 'USB 3.0 Flash Drive (32GB / Fast)',
    category: 'Electronics',
    icon: '💾',
    badge: 'Print Shop & Lab',
    description: 'USB 3.0 thumb drive needed urgently to transfer report to library computer or campus print shop.',
    sampleImage: 'https://images.unsplash.com/photo-1627843563095-f6e94676cfe0?w=600&q=80',
  },
  {
    key: 'clipboard',
    title: 'Hardboard Exam Writing Clipboard',
    category: 'Stationery',
    icon: '📋',
    badge: 'Midterm & Final Exam',
    description: 'Sturdy exam writing clipboard for hall seating without attached armrest desks.',
    sampleImage: 'https://images.unsplash.com/photo-1586282391129-76a6df230234?w=600&q=80',
  },
  {
    key: 'headphones',
    title: 'Noise-Cancelling Headphones',
    category: 'Accessories',
    icon: '🎧',
    badge: 'Silent Zone',
    description: 'Over-ear headphones or ear protection for deep focus reading in library quiet zone.',
    sampleImage: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80',
  },
  {
    key: 'powerbank',
    title: 'Power Bank & Fast Charging Cable',
    category: 'Electronics',
    icon: '🔋',
    badge: 'Campus Study',
    description: 'Portable power bank with fast-charging USB-C or Lightning cable for quiet desk study.',
    sampleImage: 'https://images.unsplash.com/photo-1609592807664-80b675567b43?w=600&q=80',
  },
  {
    key: 'geometry',
    title: 'Engineering Geometry / Drafting Set',
    category: 'Stationery',
    icon: '📐',
    badge: 'Technical Drawing',
    description: 'Compass, protractor, set squares, and scale ruler for technical drawing sheets.',
    sampleImage: 'https://images.unsplash.com/photo-1585776245991-cf89dd7fc73a?w=600&q=80',
  },
  {
    key: 'glasses',
    title: 'Anti-Glare Blue Light Screen Glasses',
    category: 'Accessories',
    icon: '👓',
    badge: 'Coding & Research',
    description: 'Computer glasses to protect eyes from strain during late night screen research and coding in library.',
    sampleImage: 'https://images.unsplash.com/photo-1591076482161-42ce6da69f67?w=600&q=80',
  },
  {
    key: 'powerstrip',
    title: 'Power Strip & Extension Board',
    category: 'Electronics',
    icon: '⚡',
    badge: 'Group Study Table',
    description: 'Multi-outlet extension board with surge protection for group project table in library.',
    sampleImage: 'https://images.unsplash.com/photo-1517420704952-d9f39e95b43e?w=600&q=80',
  },
  {
    key: 'notebook',
    title: 'Spiral Lecture Notebook & Sticky Tabs',
    category: 'Stationery',
    icon: '📒',
    badge: 'Lecture Notes',
    description: 'A4 spiral lecture notebook with numbered pages for classroom notes and library research.',
    sampleImage: 'https://images.unsplash.com/photo-1517842645767-c639042777db?w=600&q=80',
  },
  {
    key: 'presenter',
    title: 'Wireless Presentation Clicker & Laser Pointer',
    category: 'Electronics',
    icon: '📽️',
    badge: 'FYP / Thesis Defense',
    description: '2.4GHz wireless slide changer with red laser pointer for auditorium seminar or FYP defense.',
    sampleImage: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=600&q=80',
  },
  {
    key: 'stylus',
    title: 'Active Touch Screen Stylus Pen',
    category: 'Electronics',
    icon: '✏️',
    badge: 'Digital Note-Taking',
    description: 'Palm rejection rechargeable stylus for digital PDF annotation, math problem solving, and sketches.',
    sampleImage: 'https://images.unsplash.com/photo-1628863353691-0071c8c1874c?w=600&q=80',
  },
]

const PRESET_CATEGORIES = [
  'All',
  'Electronics',
  'Stationery',
  'Accessories',
  'Daily Essentials',
  'Lab & Books',
]

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function statusClass(status) {
  return `badge badge-${String(status).toLowerCase()}`
}

function defaultDueInput() {
  const date = new Date()
  date.setDate(date.getDate() + 7)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

export default function BorrowPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState('open')
  const [openPosts, setOpenPosts] = useState([])
  const [myPosts, setMyPosts] = useState([])
  const [myOffers, setMyOffers] = useState([])
  const [handovers, setHandovers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState(emptyPost)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState('')
  const [offerTarget, setOfferTarget] = useState(null)
  const [offerMessage, setOfferMessage] = useState('')
  const [offerPhoto, setOfferPhoto] = useState(null)
  const [offerGivingTime, setOfferGivingTime] = useState('now')
  const [offerReturnOption, setOfferReturnOption] = useState('4h')
  const [previewPhoto, setPreviewPhoto] = useState(null)
  const [acceptTarget, setAcceptTarget] = useState(null)
  const [handoverTarget, setHandoverTarget] = useState(null)
  const [handoverDue, setHandoverDue] = useState(defaultDueInput)
  const [handoverNotes, setHandoverNotes] = useState('')
  const [scannedToken, setScannedToken] = useState('')
  const [manualToken, setManualToken] = useState('')
  const [handoverError, setHandoverError] = useState('')
  const [presetCategory, setPresetCategory] = useState('All')
  const [presetQuery, setPresetQuery] = useState('')
  const [showAllPresets, setShowAllPresets] = useState(false)
  const [peerScope, setPeerScope] = useState('others')
  const [historyFilter, setHistoryFilter] = useState('All')
  const [handoverFilter, setHandoverFilter] = useState('all')
  const [composerOpen, setComposerOpen] = useState(false)
  const [selectedPreset, setSelectedPreset] = useState(null)
  const [departments, setDepartments] = useState([])
  const [requestDepartment, setRequestDepartment] = useState('')
  const [requestTime, setRequestTime] = useState('2 Hours')
  const [customRequestTime, setCustomRequestTime] = useState('')
  const initialLoad = useRef(false)

  const otherOpenPosts = useMemo(
    () => openPosts.filter((p) => p.ownerUserId !== user.id),
    [openPosts, user.id],
  )

  const visiblePeerPosts = peerScope === 'others' ? otherOpenPosts : openPosts

  const filteredMyPosts = useMemo(() => {
    if (historyFilter === 'All') return myPosts
    return myPosts.filter((p) => String(p.status).toLowerCase() === historyFilter.toLowerCase())
  }, [myPosts, historyFilter])

  const borrowedHandovers = useMemo(
    () => handovers.filter((h) => h.borrowerUserId === user.id),
    [handovers, user.id],
  )

  const lentHandovers = useMemo(
    () => handovers.filter((h) => h.lenderUserId === user.id),
    [handovers, user.id],
  )

  const visibleHandovers =
    handoverFilter === 'borrowed'
      ? borrowedHandovers
      : handoverFilter === 'lent'
        ? lentHandovers
        : handovers

  const currentPresets = useMemo(() => {
    const q = presetQuery.trim().toLowerCase()
    return CAMPUS_PRESETS.filter((p) => {
      const catOk =
        presetCategory === 'All'
          ? true
          : presetCategory === 'Lab & Books'
            ? p.category === 'Lab Kit' || p.category === 'Books'
            : p.category === presetCategory
      if (!catOk) return false
      if (!q) return true
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.badge.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      )
    })
  }, [presetCategory, presetQuery])

  const visiblePresets =
    showAllPresets || presetCategory !== 'All' || presetQuery.trim()
      ? currentPresets
      : currentPresets.slice(0, 8)

  function selectPreset(preset) {
    setSelectedPreset(preset)
    setForm({
      title: preset.title,
      category: preset.category,
      description: preset.description,
    })
    setRequestTime('2 Hours')
    setCustomRequestTime('')
    setError('')
    setNotice('')
    setComposerOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function openCustomComposer() {
    setSelectedPreset(null)
    setForm(emptyPost)
    setRequestTime('2 Hours')
    setCustomRequestTime('')
    setError('')
    setNotice('')
    setComposerOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function closeComposer() {
    setComposerOpen(false)
    setSelectedPreset(null)
    setError('')
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [open, mine, offers, loans] = await Promise.all([
        api.listBorrowPosts(),
        api.listMyBorrowPosts(),
        api.listMyBorrowOffers(),
        api.listBorrowHandovers(),
      ])
      setOpenPosts(Array.isArray(open) ? open : [])
      setMyPosts(Array.isArray(mine) ? mine : [])
      setMyOffers(Array.isArray(offers) ? offers : [])
      setHandovers(Array.isArray(loans) ? loans : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // React StrictMode mounts effects twice in development. Without this guard
    // the page fires eight parallel calls through Chrome's six-connection limit
    // and the initial load can stall behind the queued CORS preflights.
    if (initialLoad.current) return
    initialLoad.current = true
    load()

    api
      .departments()
      .then((list) => {
        if (!Array.isArray(list)) return
        setDepartments(list)
        const own = list.find((d) => d.id === user?.departmentId)
        if (own?.name) {
          setRequestDepartment((prev) => prev || own.name)
        } else if (list[0]?.name) {
          setRequestDepartment((prev) => prev || list[0].name)
        }
      })
      .catch(() => {})
  }, [load, user?.departmentId])

  const acceptedOfferCount = useMemo(
    () => myOffers.filter((offer) => offer.offerStatus === 'Accepted' && !offer.hasHandover).length,
    [myOffers],
  )

  function updateForm(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  async function createPost(event) {
    event.preventDefault()
    setCreating(true)
    setError('')
    try {
      const submittedTitle = form.title.trim()
      const chosenTime =
        requestTime === 'Custom' ? customRequestTime.trim() : requestTime.trim()
      const metaParts = []
      if (requestDepartment.trim()) metaParts.push(`Department: ${requestDepartment.trim()}`)
      if (chosenTime) metaParts.push(`Duration / Time: ${chosenTime}`)
      const baseDetails = form.description.trim()
      const combinedDescription =
        metaParts.length > 0
          ? baseDetails
            ? `${metaParts.join(' · ')} — ${baseDetails}`
            : metaParts.join(' · ')
          : baseDetails || null

      await api.createBorrowPost({
        title: submittedTitle,
        description: combinedDescription,
        category: form.category || null,
      })
      setForm(emptyPost)
      setSelectedPreset(null)
      setComposerOpen(false)
      setTab('mine')
      setNotice(`Your borrow request for "${submittedTitle}" is now live! Other students can now send offers.`)
      await load()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  function calculateReturnDueDate(option) {
    const now = new Date()
    if (option === '2h') return new Date(now.getTime() + 2 * 3600000)
    if (option === '4h') return new Date(now.getTime() + 4 * 3600000)
    if (option === 'eod') {
      const eod = new Date(now)
      eod.setHours(18, 0, 0, 0)
      if (eod <= now) eod.setDate(eod.getDate() + 1)
      return eod
    }
    if (option === 'tomorrow') {
      const tmrw = new Date(now)
      tmrw.setDate(tmrw.getDate() + 1)
      tmrw.setHours(12, 0, 0, 0)
      return tmrw
    }
    return new Date(now.getTime() + 4 * 3600000)
  }

  function calculateAvailableFromDate(givingTime) {
    const now = new Date()
    if (givingTime === '15m') return new Date(now.getTime() + 15 * 60000)
    if (givingTime === '30m') return new Date(now.getTime() + 30 * 60000)
    if (givingTime === 'after_class') {
      const target = new Date(now)
      target.setHours(14, 0, 0, 0)
      if (target <= now) target.setDate(target.getDate() + 1)
      return target
    }
    return now
  }

  function handlePhotoUpload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (e) => {
      setOfferPhoto(e.target?.result || null)
    }
    reader.readAsDataURL(file)
  }

  async function sendOffer(event) {
    event.preventDefault()
    if (!offerTarget) return
    setBusy(offerTarget.id)
    setError('')
    try {
      const returnDueDate = calculateReturnDueDate(offerReturnOption)
      const availableFromDate = calculateAvailableFromDate(offerGivingTime)
      await api.createBorrowOffer(offerTarget.id, {
        message: offerMessage.trim() || null,
        itemPhoto: offerPhoto || null,
        availableFromUtc: availableFromDate.toISOString(),
        returnDueUtc: returnDueDate.toISOString(),
      })
      setNotice(`Your offer with item photo was sent to ${offerTarget.ownerName}.`)
      setOfferTarget(null)
      setOfferMessage('')
      setOfferPhoto(null)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  async function acceptOffer() {
    if (!acceptTarget) return
    setBusy(acceptTarget.offer.id)
    setError('')
    try {
      await api.acceptBorrowOffer(acceptTarget.offer.id)
      setNotice(
        'Offer accepted. The lender must scan your card QR at handover to complete the exchange.',
      )
      setAcceptTarget(null)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  async function declineOffer(offer) {
    setBusy(offer.id)
    setError('')
    try {
      await api.declineBorrowOffer(offer.id)
      setNotice('Offer declined.')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  function openHandover(offer) {
    setHandoverTarget(offer)
    setHandoverDue(defaultDueInput())
    setHandoverNotes('')
    setScannedToken('')
    setManualToken('')
    setHandoverError('')
  }

  async function submitHandover(event) {
    event.preventDefault()
    if (!handoverTarget) return
    const token = scannedToken || manualToken.trim()
    if (!token) {
      setHandoverError('Scan the borrower’s card QR, or paste a current token.')
      return
    }

    setBusy(handoverTarget.id)
    setHandoverError('')
    try {
      await api.createBorrowHandover({
        offerId: handoverTarget.id,
        qrToken: token,
        dueAtUtc: new Date(handoverDue).toISOString(),
        notes: handoverNotes || null,
      })
      setHandoverTarget(null)
      setNotice('Handover recorded. Both students can see the active loan under Handovers.')
      await load()
      setTab('handovers')
    } catch (err) {
      setHandoverError(err.message)
    } finally {
      setBusy('')
    }
  }

  if (composerOpen) {
    return (
      <div className="page ck-borrow-composer-page">
        {/* Compact Single-Row Executive Header */}
        <div className="ck-composer-headbar">
          <div className="ck-composer-head-left">
            <button
              type="button"
              className="btn btn-ghost btn-small ck-icon-btn"
              onClick={closeComposer}
              disabled={creating}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
              Back
            </button>
            <div>
              <span className="ck-dash-eyebrow">NEW BORROW REQUEST</span>
              <h1 className="ck-composer-h1">
                {selectedPreset ? 'Confirm Item Request' : 'Post a Custom Borrow Request'}
              </h1>
            </div>
          </div>
          <span className="ck-student-pill ck-student-pill-blue">
            <i aria-hidden="true" /> Peer Exchange
          </span>
        </div>

        {error && <p className="form-error">{error}</p>}

        <section className="ck-composer-grid">
          {/* Left Compact Item Spotlight + Numbered Steps */}
          <aside className="card ck-composer-preview">
            {selectedPreset ? (
              <>
                <div className="ck-composer-img-wrap">
                  <img src={selectedPreset.sampleImage} alt={selectedPreset.title} />
                  <span className="essential-tag">{selectedPreset.badge}</span>
                </div>
                <div className="ck-composer-preview-body">
                  <span className="ck-composer-cat-pill">
                    {selectedPreset.icon} {selectedPreset.category}
                  </span>
                  <h3>{selectedPreset.title}</h3>
                </div>
              </>
            ) : (
              <div className="ck-composer-custom-hero">
                <div className="ck-composer-custom-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                    <path d="M9 7h6M9 11h4" />
                  </svg>
                </div>
                <h3>Custom Campus Item</h3>
                <p className="muted small">
                  Specify the item, department, and needed time so verified classmates can lend it quickly.
                </p>
              </div>
            )}

            <div className="ck-composer-steps">
              <span className="ck-dash-eyebrow">HOW THIS EXCHANGE WORKS</span>
              <ol className="ck-composer-step-list">
                <li>
                  <span className="ck-step-num">1</span>
                  <div>
                    <strong>Post goes live</strong>
                    <span>Visible to verified students under Open Requests.</span>
                  </div>
                </li>
                <li>
                  <span className="ck-step-num">2</span>
                  <div>
                    <strong>Inspect peer offers</strong>
                    <span>Lenders attach a real item photo &amp; return deadline.</span>
                  </div>
                </li>
                <li>
                  <span className="ck-step-num">3</span>
                  <div>
                    <strong>QR-verified handover</strong>
                    <span>Show your rotating Digital ID QR at pickup.</span>
                  </div>
                </li>
              </ol>
            </div>
          </aside>

          {/* Right Form Card */}
          <section className="card ck-composer-form-card">
            <div className="ck-composer-form-head">
              <h2>Request Details</h2>
              <p className="muted small">
                Choose your department and needed duration so nearby students can respond quickly.
              </p>
            </div>

            <form className="ck-composer-form" onSubmit={createPost}>
              <div className="ck-composer-row-2">
                <label className="field">
                  <span>What do you need?</span>
                  <input
                    value={form.title}
                    onChange={updateForm('title')}
                    minLength={3}
                    maxLength={160}
                    placeholder="e.g. Laptop Charger (Type-C / 65W)"
                    required
                  />
                </label>

                <label className="field">
                  <span>Category</span>
                  <input
                    value={form.category}
                    onChange={updateForm('category')}
                    maxLength={64}
                    placeholder="Electronics, Stationery…"
                  />
                </label>
              </div>

              <div className="ck-composer-row-equal">
                <label className="field">
                  <span>Department / Campus Location</span>
                  <select
                    value={requestDepartment}
                    onChange={(event) => setRequestDepartment(event.target.value)}
                    required
                  >
                    <option value="">Select department or location…</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.name}>
                        {dept.name} ({dept.code})
                      </option>
                    ))}
                    <option value="Central Library">Central Library</option>
                    <option value="Exam Hall / Auditorium">Exam Hall / Auditorium</option>
                    <option value="Main Campus Lounge">Main Campus Lounge</option>
                  </select>
                </label>

                <label className="field">
                  <span>Needed Time / Duration</span>
                  <select
                    value={requestTime}
                    onChange={(event) => setRequestTime(event.target.value)}
                    required
                  >
                    <option value="1 Hour">1 Hour</option>
                    <option value="2 Hours">2 Hours</option>
                    <option value="4 Hours">4 Hours</option>
                    <option value="Same Day (by 5:00 PM)">Same Day (by 5:00 PM)</option>
                    <option value="Until Tomorrow (12:00 PM)">Until Tomorrow (12:00 PM)</option>
                    <option value="Custom">Custom time…</option>
                  </select>
                </label>
              </div>

              {requestTime === 'Custom' && (
                <label className="field">
                  <span>Specify custom time / return window</span>
                  <input
                    value={customRequestTime}
                    onChange={(event) => setCustomRequestTime(event.target.value)}
                    placeholder="e.g. Today 2:00 PM – 4:30 PM"
                    required
                  />
                </label>
              )}

              <label className="field">
                <span>Additional notes (room, floor, or condition)</span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={updateForm('description')}
                  maxLength={2000}
                  placeholder="Example: Room 304, 2nd floor — needed for quiz."
                />
              </label>

              <div className="ck-composer-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={closeComposer}
                  disabled={creating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary ck-composer-submit" disabled={creating}>
                  {creating ? 'Posting request…' : 'Post Request Live →'}
                </button>
              </div>
            </form>
          </section>
        </section>
      </div>
    )
  }

  return (
    <div className="page ck-borrow-page">
      {/* Compact Executive Hero Banner (No Duplicate Stat Pills) */}
      <header className="ck-borrow-hero">
        <div className="ck-borrow-hero-copy">
          <span className="ck-borrow-hero-eyebrow">CAMPUS RESOURCE EXCHANGE</span>
          <h1>Borrow &amp; Lend</h1>
          <p>
            Request campus essentials in one tap, inspect condition photos from peer lenders, and
            verify every handover with your rotating CampusKey QR.
          </p>
        </div>

        <div className="ck-borrow-hero-actions">
          <button type="button" className="btn ck-hero-btn-primary" onClick={openCustomComposer}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            New Request
          </button>
          <button type="button" className="btn ck-hero-btn-ghost" onClick={load} disabled={loading}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            Refresh
          </button>
        </div>
      </header>

      {/* Segmented Executive Tab Bar */}
      <div className="ck-borrow-tabs" role="tablist">
        {tabs.map((item) => {
          const count =
            item.id === 'open'
              ? otherOpenPosts.length
              : item.id === 'catalog'
                ? CAMPUS_PRESETS.length
                : item.id === 'mine'
                  ? myPosts.length
                  : item.id === 'offers'
                    ? acceptedOfferCount > 0
                      ? acceptedOfferCount
                      : myOffers.length
                    : handovers.length
          const isAlert = item.id === 'offers' && acceptedOfferCount > 0
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? 'ck-borrow-tab active' : 'ck-borrow-tab'}
              onClick={() => {
                setTab(item.id)
                setNotice('')
              }}
            >
              <span>{item.label}</span>
              <span className={`ck-borrow-tab-badge ${isAlert ? 'is-alert' : ''}`}>{count}</span>
            </button>
          )
        })}
      </div>

      {error && <p className="form-error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {loading ? (
        <p className="muted">Loading borrowing activity…</p>
      ) : tab === 'catalog' ? (
        /* Dedicated 20 Verified Campus & Library Essentials Catalog Tab */
        <section className="card essentials-catalog-card">
          <div className="essentials-catalog-header">
            <div>
              <span className="eyebrow" style={{ color: '#1D5FE0', letterSpacing: '0.08em' }}>
                VERIFIED CAMPUS INVENTORY
              </span>
              <h2 style={{ margin: '0.2rem 0 0.15rem 0', fontSize: '1.18rem', color: '#0A2A66' }}>
                Quick-Request Campus Essentials
              </h2>
              <p className="muted small" style={{ margin: 0 }}>
                Select any item below to open the dedicated request screen with department &amp; time options.
              </p>
            </div>

            <div className="ck-essentials-search-wrap">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="search"
                value={presetQuery}
                onChange={(e) => setPresetQuery(e.target.value)}
                placeholder="Search essentials…"
                aria-label="Search campus essentials"
              />
            </div>
          </div>

          <div className="essentials-pills-row">
            {PRESET_CATEGORIES.map((cat) => {
              const count =
                cat === 'All'
                  ? CAMPUS_PRESETS.length
                  : cat === 'Lab & Books'
                    ? CAMPUS_PRESETS.filter((p) => p.category === 'Lab Kit' || p.category === 'Books').length
                    : CAMPUS_PRESETS.filter((p) => p.category === cat).length
              const active = presetCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  className={active ? 'essential-pill active' : 'essential-pill'}
                  onClick={() => {
                    setPresetCategory(cat)
                    setShowAllPresets(false)
                  }}
                >
                  {cat} ({count})
                </button>
              )
            })}
          </div>

          {visiblePresets.length === 0 ? (
            <div className="ck-essentials-empty">
              <p className="muted small">
                No essentials match &quot;{presetQuery}&quot;. You can post a custom item request instead.
              </p>
              <button type="button" className="btn btn-primary btn-small" onClick={openCustomComposer}>
                Post Custom Request
              </button>
            </div>
          ) : (
            <>
              <div className="essentials-scroll-container">
                {visiblePresets.map((preset) => (
                  <article key={preset.key} className="essential-product-card">
                    <div className="essential-img-wrapper">
                      <img src={preset.sampleImage} alt={preset.title} loading="lazy" />
                      <span className="essential-tag">{preset.badge}</span>
                    </div>
                    <div className="essential-body">
                      <div className="essential-cat">
                        {preset.icon} {preset.category}
                      </div>
                      <strong className="essential-title">{preset.title}</strong>
                      <p className="essential-desc">{preset.description}</p>
                      <button
                        type="button"
                        className="btn btn-primary btn-small btn-block ck-essential-cta"
                        onClick={() => selectPreset(preset)}
                      >
                        Request Item
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {presetCategory === 'All' && !presetQuery.trim() && currentPresets.length > 8 && (
                <div className="ck-essentials-more">
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => setShowAllPresets((prev) => !prev)}
                  >
                    {showAllPresets
                      ? 'Show fewer essentials ↑'
                      : `View all ${currentPresets.length} campus essentials ↓`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      ) : tab === 'open' ? (
        /* Peer Requests Tab — Immediately Visible at Top! */
        <section className="borrow-list">
          <div className="ck-section-toolbar">
            <div>
              <span className="ck-dash-eyebrow">PEER BORROW FEED</span>
              <h2 className="ck-section-h2">
                {peerScope === 'others'
                  ? `Classmates Seeking an Item (${otherOpenPosts.length})`
                  : `All Open Campus Requests (${openPosts.length})`}
              </h2>
            </div>

            <div className="ck-filter-pills">
              <button
                type="button"
                className={peerScope === 'others' ? 'essential-pill active' : 'essential-pill'}
                onClick={() => setPeerScope('others')}
              >
                Others&apos; Requests ({otherOpenPosts.length})
              </button>
              <button
                type="button"
                className={peerScope === 'all' ? 'essential-pill active' : 'essential-pill'}
                onClick={() => setPeerScope('all')}
              >
                All Open ({openPosts.length})
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => setTab('catalog')}
              >
                Browse 20 Essentials →
              </button>
            </div>
          </div>

          {visiblePeerPosts.length === 0 ? (
            <div className="card empty-state">
              <h2>
                {peerScope === 'others'
                  ? 'No other students have open requests right now'
                  : 'No open requests right now'}
              </h2>
              <p className="muted">
                {peerScope === 'others'
                  ? 'When another student (e.g. Ali or Sara) posts a borrow request, it will appear right here so you can click "Offer to lend".'
                  : 'Browse the 20 Campus Essentials or click "+ New Request" to ask the campus for an item.'}
              </p>
              <div style={{ marginTop: '0.9rem', display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                {peerScope === 'others' && openPosts.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setPeerScope('all')}
                  >
                    Show All Open ({openPosts.length})
                  </button>
                )}
                <button type="button" className="btn btn-primary" onClick={() => setTab('catalog')}>
                  Browse 20 Essentials
                </button>
              </div>
            </div>
          ) : (
            visiblePeerPosts.map((post) => (
              <article className="card borrow-item" key={post.id}>
                <div className="borrow-item-head">
                  <div>
                    <span className={statusClass(post.status)}>{post.status}</span>
                    <h3>{post.title}</h3>
                  </div>
                  <span className="muted small">{formatDate(post.createdAtUtc)}</span>
                </div>
                {post.description && <p className="borrow-description">{post.description}</p>}
                <div className="borrow-meta">
                  <span>
                    <strong>{post.ownerName}</strong>
                    <span className="muted small"> · {post.ownerRegNo ?? 'student'}</span>
                  </span>
                  <span className="muted small">{post.ownerDepartment ?? '—'}</span>
                  <span className="muted small">
                    {post.offerCount} {post.offerCount === 1 ? 'offer' : 'offers'}
                  </span>
                  {post.category && <span className="badge">{post.category}</span>}
                </div>
                <div className="borrow-actions">
                  {post.ownerUserId === user.id ? (
                    <span className="muted small">This is your request</span>
                  ) : post.myOffer ? (
                    <span className={statusClass(post.myOffer.status)}>
                      Your offer: {post.myOffer.status}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-small btn-primary"
                      onClick={() => {
                        setOfferTarget(post)
                        setOfferMessage('')
                        setOfferPhoto(null)
                        setOfferGivingTime('now')
                        setOfferReturnOption('4h')
                      }}
                    >
                      Offer to lend
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      ) : tab === 'mine' ? (
        <section className="borrow-list">
          <div className="ck-section-toolbar">
            <div>
              <span className="ck-dash-eyebrow">REQUEST HISTORY</span>
              <h2 className="ck-section-h2">Your Borrow Requests ({myPosts.length})</h2>
            </div>

            <div className="ck-filter-pills">
              {['All', 'Open', 'Claimed', 'Completed'].map((st) => {
                const cnt =
                  st === 'All'
                    ? myPosts.length
                    : myPosts.filter((p) => String(p.status).toLowerCase() === st.toLowerCase()).length
                return (
                  <button
                    key={st}
                    type="button"
                    className={historyFilter === st ? 'essential-pill active' : 'essential-pill'}
                    onClick={() => setHistoryFilter(st)}
                  >
                    {st} ({cnt})
                  </button>
                )
              })}
            </div>
          </div>

          {filteredMyPosts.length === 0 ? (
            <div className="card empty-state">
              <h2>
                {historyFilter === 'All'
                  ? 'You have no borrow requests yet'
                  : `No ${historyFilter.toLowerCase()} requests`}
              </h2>
              <p className="muted">
                {historyFilter === 'All'
                  ? 'Pick any item from the 20 Essentials tab or click "+ New Request" to ask the campus.'
                  : 'Switch filter to "All" to view your complete request history.'}
              </p>
              <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                {historyFilter !== 'All' ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setHistoryFilter('All')}
                  >
                    Show All History ({myPosts.length})
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn btn-primary" onClick={openCustomComposer}>
                      Create Borrow Request
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setTab('catalog')}>
                      Browse 20 Essentials
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            filteredMyPosts.map((post) => {
                const pendingOffers = (post.offers ?? []).filter(
                  (offer) => offer.status === 'Pending',
                )
                const stepLevel =
                  post.status === 'Completed' ? 3 : post.status === 'Claimed' ? 2 : 1
                return (
                  <article className="card borrow-item" key={post.id}>
                    <div className="borrow-item-head">
                      <div>
                        <span className={statusClass(post.status)}>{post.status}</span>
                        <h3>{post.title}</h3>
                      </div>
                      <span className="muted small">Posted {formatDate(post.createdAtUtc)}</span>
                    </div>

                    {/* Visual 3-Step Request Lifecycle Bar */}
                    <div className="ck-request-tracker" aria-label="Request progress">
                      <span className="ck-tracker-step is-done">
                        <i /> 1. Requested
                      </span>
                      <span className={`ck-tracker-line ${stepLevel >= 2 ? 'is-done' : ''}`} />
                      <span className={`ck-tracker-step ${stepLevel >= 2 ? 'is-done' : ''}`}>
                        <i /> 2. Offer Accepted
                      </span>
                      <span className={`ck-tracker-line ${stepLevel >= 3 ? 'is-done' : ''}`} />
                      <span className={`ck-tracker-step ${stepLevel >= 3 ? 'is-done' : ''}`}>
                        <i /> 3. QR Handover
                      </span>
                    </div>

                    {post.description && <p className="borrow-description">{post.description}</p>}
                    {post.category && <span className="badge">{post.category}</span>}

                    <div className="offer-list">
                      <h4>
                        Offers <span className="muted">({post.offerCount})</span>
                      </h4>
                      {(post.offers ?? []).length === 0 ? (
                        <p className="muted small">No offers yet.</p>
                      ) : (
                        post.offers.map((offer) => (
                          <div className="offer-row" key={offer.id}>
                            {offer.itemPhoto && (
                              <div style={{ flexShrink: 0, marginRight: '0.65rem' }}>
                                <img
                                  src={offer.itemPhoto}
                                  alt="Item condition"
                                  onClick={() => setPreviewPhoto(offer.itemPhoto)}
                                  style={{
                                    width: '64px',
                                    height: '64px',
                                    borderRadius: '6px',
                                    objectFit: 'cover',
                                    cursor: 'pointer',
                                    border: '1px solid var(--line)',
                                    display: 'block',
                                  }}
                                  title="Click to inspect full photo"
                                />
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    color: 'var(--blue)',
                                    cursor: 'pointer',
                                    display: 'block',
                                    textAlign: 'center',
                                    marginTop: '2px',
                                    fontWeight: 500,
                                  }}
                                  onClick={() => setPreviewPhoto(offer.itemPhoto)}
                                >
                                  🔍 Enlarge
                                </span>
                              </div>
                            )}
                            <div className="offer-person" style={{ flex: 1 }}>
                              <strong>{offer.lenderName}</strong>
                              <span className="muted small">
                                {offer.lenderRegNo ?? 'student'} · {formatDate(offer.createdAtUtc)}
                              </span>
                              {offer.returnDueUtc && (
                                <div
                                  style={{
                                    marginTop: '0.35rem',
                                    fontSize: '0.78rem',
                                    color: '#8A5A00',
                                    background: '#FFF6E0',
                                    border: '1px solid #FFE4A3',
                                    padding: '0.2rem 0.5rem',
                                    borderRadius: '4px',
                                    display: 'inline-block',
                                    fontWeight: 600,
                                  }}
                                >
                                  ⏰ Mandatory Return: {formatDate(offer.returnDueUtc)}
                                </div>
                              )}
                              {offer.message && <p>{offer.message}</p>}
                            </div>
                            <div className="offer-actions">
                              <span className={statusClass(offer.status)}>{offer.status}</span>
                              {post.status === 'Open' && offer.status === 'Pending' && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-small btn-primary"
                                    disabled={busy === offer.id}
                                    onClick={() => setAcceptTarget({ post, offer })}
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-small btn-danger-ghost"
                                    disabled={busy === offer.id}
                                    onClick={() => declineOffer(offer)}
                                  >
                                    Decline
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {post.status === 'Claimed' && (
                      <p className="borrow-hint">
                        Offer accepted. The lender scans your card QR at handover — open{' '}
                        <strong>My digital card</strong> when you meet.
                      </p>
                    )}
                    {post.status === 'Completed' && (
                      <p className="borrow-hint muted">
                        Handover recorded. Return and condition tracking arrive in FYP-II.
                      </p>
                    )}
                    {post.status === 'Open' && pendingOffers.length > 0 && (
                      <p className="borrow-hint muted">
                        Accept one offer to stop receiving new offers.
                      </p>
                    )}
                  </article>
                )
              })
            )}
          </section>
      ) : tab === 'offers' ? (
        <section className="borrow-list">
          {myOffers.length === 0 ? (
            <div className="card empty-state">
              <h2>You have not offered anything yet</h2>
              <p className="muted">
                Browse open requests and offer an item you can lend to another student.
              </p>
            </div>
          ) : (
            myOffers.map((offer) => (
              <article className="card borrow-item" key={offer.id}>
                <div className="borrow-item-head">
                  <div>
                    <span className={statusClass(offer.offerStatus)}>{offer.offerStatus}</span>
                    <h3>{offer.postTitle}</h3>
                  </div>
                  <span className="muted small">{formatDate(offer.createdAtUtc)}</span>
                </div>
                <div className="borrow-meta">
                  <span>
                    Borrower: <strong>{offer.ownerName}</strong>
                    <span className="muted small"> · {offer.ownerRegNo ?? 'student'}</span>
                  </span>
                  <span className="muted small">{offer.ownerDepartment ?? '—'}</span>
                  <span className={statusClass(offer.postStatus)}>Request {offer.postStatus}</span>
                </div>
                {offer.itemPhoto && (
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '0.65rem' }}>
                    <img
                      src={offer.itemPhoto}
                      alt="Offered item"
                      onClick={() => setPreviewPhoto(offer.itemPhoto)}
                      style={{
                        width: '72px',
                        height: '72px',
                        borderRadius: '6px',
                        objectFit: 'cover',
                        cursor: 'pointer',
                        border: '1px solid var(--line)',
                        flexShrink: 0,
                      }}
                      title="Click to inspect full photo"
                    />
                    <span
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--blue)',
                        cursor: 'pointer',
                        fontWeight: 500,
                      }}
                      onClick={() => setPreviewPhoto(offer.itemPhoto)}
                    >
                      🔍 Click to inspect condition photo
                    </span>
                  </div>
                )}
                {offer.returnDueUtc && (
                  <div
                    style={{
                      marginTop: '0.45rem',
                      fontSize: '0.78rem',
                      color: '#8A5A00',
                      background: '#FFF6E0',
                      border: '1px solid #FFE4A3',
                      padding: '0.25rem 0.5rem',
                      borderRadius: '4px',
                      display: 'inline-block',
                      fontWeight: 600,
                    }}
                  >
                    ⏰ Mandatory Return Deadline: {formatDate(offer.returnDueUtc)}
                  </div>
                )}
                {offer.message && <p className="borrow-description">{offer.message}</p>}
                <div className="borrow-actions">
                  {offer.offerStatus === 'Accepted' && !offer.hasHandover && (
                    <button
                      type="button"
                      className="btn btn-small btn-primary"
                      onClick={() => openHandover(offer)}
                    >
                      Scan borrower card &amp; record handover
                    </button>
                  )}
                  {offer.hasHandover && (
                    <span className="borrow-hint muted">
                      Handover {offer.handoverStatus?.toLowerCase()} — due{' '}
                      {formatDate(offer.dueAtUtc)}
                    </span>
                  )}
                  {offer.offerStatus === 'Pending' && (
                    <span className="muted small">Waiting for the borrower to decide.</span>
                  )}
                  {offer.offerStatus === 'Declined' && (
                    <span className="muted small">The borrower chose another offer.</span>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      ) : (
        <section className="borrow-list">
          {/* Handover History Summary & Filter Bar */}
          <div className="ck-section-toolbar">
            <div>
              <span className="ck-dash-eyebrow">VERIFIED HANDOVER LOG</span>
              <h2 className="ck-section-h2">Handover &amp; Active Loan History ({handovers.length})</h2>
            </div>

            <div className="ck-filter-pills">
              <button
                type="button"
                className={handoverFilter === 'all' ? 'essential-pill active' : 'essential-pill'}
                onClick={() => setHandoverFilter('all')}
              >
                All ({handovers.length})
              </button>
              <button
                type="button"
                className={handoverFilter === 'borrowed' ? 'essential-pill active' : 'essential-pill'}
                onClick={() => setHandoverFilter('borrowed')}
              >
                Borrowed by Me ({borrowedHandovers.length})
              </button>
              <button
                type="button"
                className={handoverFilter === 'lent' ? 'essential-pill active' : 'essential-pill'}
                onClick={() => setHandoverFilter('lent')}
              >
                Lent by Me ({lentHandovers.length})
              </button>
            </div>
          </div>

          {visibleHandovers.length === 0 ? (
            <div className="card empty-state">
              <h2>No handovers recorded yet</h2>
              <p className="muted">
                When you accept an offer and the lender scans your 60-second rotating CampusKey QR,
                the full handover audit record (who gave, who received, timestamp &amp; return
                deadline) will appear here.
              </p>
            </div>
          ) : (
            visibleHandovers.map((loan) => {
              const isBorrower = loan.borrowerUserId === user.id
              return (
                <article className="card borrow-item ck-handover-card" key={loan.id}>
                  <div className="borrow-item-head">
                    <div className="ck-handover-title-block">
                      <div className="ck-handover-badges">
                        <span className={statusClass(loan.status)}>{loan.status}</span>
                        <span
                          className={`ck-student-pill ${isBorrower ? 'ck-student-pill-blue' : 'ck-student-pill-green'}`}
                        >
                          {isBorrower ? 'YOU BORROWED' : 'YOU LENT'}
                        </span>
                        <span className="ck-qr-verified-stamp">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 2L3 6v6c0 5.5 3.8 10.2 9 11.5 5.2-1.3 9-6 9-11.5V6l-9-4z" />
                            <path d="M9 12l2 2 4-4" />
                          </svg>
                          Verified via 60s CampusKey QR
                        </span>
                      </div>
                      <h3>{loan.postTitle}</h3>
                    </div>
                  </div>

                  {/* Two-Party Audit Strip */}
                  <div className="ck-handover-audit-grid">
                    <div className="ck-handover-audit-cell">
                      <span className="ck-audit-label">Lender (Owner)</span>
                      <strong>{loan.lenderName}</strong>
                      <small>{loan.lenderUserId === user.id ? 'Your account' : 'Verified student'}</small>
                    </div>

                    <div className="ck-handover-audit-cell">
                      <span className="ck-audit-label">Borrower (Recipient)</span>
                      <strong>{loan.borrowerName}</strong>
                      <small>
                        ID {loan.borrowerRegNo ?? '—'}
                        {loan.borrowerDepartment ? ` · ${loan.borrowerDepartment}` : ''}
                      </small>
                    </div>

                    <div className="ck-handover-audit-cell">
                      <span className="ck-audit-label">Handed Over On</span>
                      <strong>{formatDate(loan.handedOverAtUtc)}</strong>
                      <small>QR scan confirmed</small>
                    </div>

                    <div className="ck-handover-audit-cell ck-handover-due-cell">
                      <span className="ck-audit-label">Mandatory Return By</span>
                      <strong>{formatDate(loan.dueAtUtc)}</strong>
                      <small>
                        {loan.returnedAtUtc
                          ? `Returned ${formatDate(loan.returnedAtUtc)}`
                          : loan.status === 'Overdue'
                            ? 'Overdue — return immediately'
                            : 'Active campus loan'}
                      </small>
                    </div>
                  </div>

                  {loan.handoverNotes && (
                    <div className="ck-handover-notes">
                      <strong>Handover notes:</strong> {loan.handoverNotes}
                    </div>
                  )}
                </article>
              )
            })
          )}
        </section>
      )}

      {offerTarget && (
        <Modal
          title={`Offer to lend: ${offerTarget.title}`}
          onClose={() => {
            setOfferTarget(null)
            setOfferPhoto(null)
          }}
        >
          <p className="muted">
            Tell {offerTarget.ownerName} what you can provide, upload your item&apos;s physical condition photo, and set your mandatory return deadline.
          </p>
          <form onSubmit={sendOffer}>
            {/* 1. Item Condition Photo */}
            <div className="field" style={{ marginTop: '0.75rem' }}>
              <span style={{ fontWeight: 600, color: 'var(--navy)' }}>
                📸 1. Item Condition Photo (Upload item picture)
              </span>
              <p className="muted small" style={{ marginTop: '0.2rem', marginBottom: '0.5rem' }}>
                Upload a picture of your item so the borrower can verify its physical condition before accepting:
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <label className="btn btn-small btn-primary" style={{ cursor: 'pointer', margin: 0 }}>
                  📁 Choose Photo / File
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ display: 'none' }}
                  />
                </label>
                {offerPhoto && (
                  <button
                    type="button"
                    className="btn btn-small btn-danger-ghost"
                    onClick={() => setOfferPhoto(null)}
                  >
                    🗑️ Remove Photo
                  </button>
                )}
              </div>
              {offerPhoto && (
                <div style={{ marginTop: '0.65rem' }}>
                  <img
                    src={offerPhoto}
                    alt="Item preview"
                    style={{
                      maxHeight: '140px',
                      borderRadius: '8px',
                      border: '1px solid var(--line)',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                </div>
              )}
            </div>

            {/* 2. Giving Time */}
            <div className="field" style={{ marginTop: '0.85rem' }}>
              <span style={{ fontWeight: 600, color: 'var(--navy)' }}>
                ⏱️ 2. Giving Time (When can you meet?)
              </span>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                {[
                  { id: 'now', label: '⚡ Right Now' },
                  { id: '15m', label: 'In 15 Mins' },
                  { id: '30m', label: 'In 30 Mins' },
                  { id: 'after_class', label: 'After Class (2 PM)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`btn btn-small ${offerGivingTime === opt.id ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setOfferGivingTime(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Return Deadline */}
            <div className="field" style={{ marginTop: '0.85rem' }}>
              <span style={{ fontWeight: 600, color: 'var(--navy)' }}>
                ⏰ 3. Mandatory Return Deadline (When borrower must return)
              </span>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                {[
                  { id: '2h', label: 'In 2 Hours' },
                  { id: '4h', label: 'In 4 Hours' },
                  { id: 'eod', label: 'End of Day (6 PM)' },
                  { id: 'tomorrow', label: 'Tomorrow Noon' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`btn btn-small ${offerReturnOption === opt.id ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setOfferReturnOption(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div
                style={{
                  marginTop: '0.5rem',
                  padding: '0.55rem 0.75rem',
                  background: '#FFF6E0',
                  border: '1px solid #FFE4A3',
                  borderRadius: '6px',
                  color: '#8A5A00',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                }}
              >
                MANDATORY RETURN: {formatDate(calculateReturnDueDate(offerReturnOption))}
              </div>
            </div>

            {/* 4. Meeting Spot & Note */}
            <label className="field" style={{ marginTop: '0.85rem' }}>
              <span style={{ fontWeight: 600, color: 'var(--navy)' }}>
                📍 4. Meeting Spot &amp; Note (Optional)
              </span>
              <textarea
                rows={2}
                maxLength={1000}
                value={offerMessage}
                onChange={(event) => setOfferMessage(event.target.value)}
                placeholder="e.g. Central Library 2nd floor desk 14. Item is in perfect working condition."
              />
            </label>

            <div className="modal-actions" style={{ marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setOfferTarget(null)
                  setOfferPhoto(null)
                }}
                disabled={busy === offerTarget.id}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy === offerTarget.id}>
                {busy === offerTarget.id ? 'Sending…' : 'Send Lending Offer'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {previewPhoto && (
        <Modal title="Item Physical Condition Inspection" onClose={() => setPreviewPhoto(null)}>
          <div style={{ textAlign: 'center', padding: '0.5rem' }}>
            <img
              src={previewPhoto}
              alt="Inspected item"
              style={{
                maxWidth: '100%',
                maxHeight: '65vh',
                borderRadius: '8px',
                objectFit: 'contain',
              }}
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-primary" onClick={() => setPreviewPhoto(null)}>
              Close Inspection
            </button>
          </div>
        </Modal>
      )}

      {acceptTarget && (
        <Modal title={`Accept ${acceptTarget.offer.lenderName}’s offer?`} onClose={() => setAcceptTarget(null)}>
          <p className="muted">
            Other pending offers for “{acceptTarget.post.title}” will be declined automatically.
            The lender then scans your card QR to record the handover.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setAcceptTarget(null)}
              disabled={busy === acceptTarget.offer.id}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={acceptOffer}
              disabled={busy === acceptTarget.offer.id}
            >
              {busy === acceptTarget.offer.id ? 'Accepting…' : 'Accept offer'}
            </button>
          </div>
        </Modal>
      )}

      {handoverTarget && (
        <Modal
          title={`Record handover: ${handoverTarget.postTitle}`}
          onClose={() => setHandoverTarget(null)}
          wide
        >
          <p className="muted">
            You offered this item to {handoverTarget.ownerName} ({handoverTarget.ownerRegNo}). Scan
            the borrower&apos;s current card QR to prove the item went to the right student.
          </p>

          <QrScanner onScan={setScannedToken} disabled={Boolean(scannedToken)} />

          {scannedToken && (
            <p className="notice">
              QR captured. It will be verified and logged when you record the handover.
            </p>
          )}

          <details className="manual-token">
            <summary>Camera unavailable? Paste a QR token</summary>
            <label className="field">
              <span>Current card QR token</span>
              <textarea
                rows={2}
                className="mono"
                value={manualToken}
                onChange={(event) => setManualToken(event.target.value)}
                placeholder="CK1.…"
              />
            </label>
          </details>

          <form onSubmit={submitHandover} className="handover-form">
            <label className="field">
              <span>Return by</span>
              <input
                type="datetime-local"
                value={handoverDue}
                onChange={(event) => setHandoverDue(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Handover notes (optional)</span>
              <textarea
                rows={2}
                maxLength={2000}
                value={handoverNotes}
                onChange={(event) => setHandoverNotes(event.target.value)}
                placeholder="Item condition, accessories included, pickup point…"
              />
            </label>

            {handoverError && <p className="form-error">{handoverError}</p>}

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setHandoverTarget(null)}
                disabled={busy === handoverTarget.id}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy === handoverTarget.id || (!scannedToken && !manualToken.trim())}
              >
                {busy === handoverTarget.id ? 'Recording…' : 'Record handover'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
