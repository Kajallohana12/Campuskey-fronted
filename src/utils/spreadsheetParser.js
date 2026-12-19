/**
 * Zero-dependency browser CSV & Excel (.xlsx / XML .xls) parser and template generator
 * for CampusKey bulk student onboarding.
 */

const textDecoder = new TextDecoder('utf-8')
const textEncoder = new TextEncoder()

// ---------------------------------------------------------------------------
// Header normalization & row mapping
// ---------------------------------------------------------------------------

const HEADER_ALIASES = {
  fullname: 'fullName',
  studentname: 'fullName',
  name: 'fullName',
  full_name: 'fullName',

  regno: 'regNo',
  registrationnumber: 'regNo',
  registrationno: 'regNo',
  regnumber: 'regNo',
  rollno: 'regNo',
  rollnumber: 'regNo',
  studentid: 'regNo',
  username: 'regNo',
  id: 'regNo',

  department: 'departmentCode',
  departmentcode: 'departmentCode',
  departmentname: 'departmentCode',
  dept: 'departmentCode',
  deptcode: 'departmentCode',

  program: 'program',
  degree: 'program',
  course: 'program',

  batch: 'batch',
  year: 'batch',
  session: 'batch',

  semester: 'semester',
  sem: 'semester',

  email: 'email',
  emailaddress: 'email',
  mail: 'email',

  phone: 'phone',
  phonenumber: 'phone',
  mobile: 'phone',
  contact: 'phone',
}

function normalizeHeaderKey(raw) {
  const cleaned = String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  return HEADER_ALIASES[cleaned] ?? null
}

function parseSemester(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return null
  const num = Number.parseInt(text, 10)
  return Number.isNaN(num) ? null : num
}

function mapMatrixToStudents(matrix) {
  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new Error('The uploaded file is empty.')
  }

  // Find first non-empty row as header
  let headerRowIndex = -1
  for (let i = 0; i < matrix.length; i++) {
    const hasValue = matrix[i].some((cell) => String(cell ?? '').trim() !== '')
    if (hasValue) {
      headerRowIndex = i
      break
    }
  }

  if (headerRowIndex === -1) {
    throw new Error('The uploaded file does not contain any data rows.')
  }

  const rawHeaders = matrix[headerRowIndex]
  const columnMap = rawHeaders.map(normalizeHeaderKey)

  const hasFullName = columnMap.includes('fullName')
  const hasRegNo = columnMap.includes('regNo')
  if (!hasFullName || !hasRegNo) {
    throw new Error(
      'Required columns not found. Make sure your file has header columns for "FullName" (or "Name") and "RegNo" (or "Registration Number").',
    )
  }

  const rows = []
  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const rawRow = matrix[r]
    const isEmpty = !rawRow || rawRow.every((cell) => String(cell ?? '').trim() === '')
    if (isEmpty) continue

    const record = {
      rowNumber: r + 1,
      fullName: '',
      regNo: '',
      departmentCode: '',
      program: '',
      batch: '',
      semester: null,
      email: '',
      phone: '',
    }

    for (let c = 0; c < columnMap.length; c++) {
      const field = columnMap[c]
      if (!field) continue
      const val = String(rawRow[c] ?? '').trim()
      if (field === 'semester') {
        record.semester = parseSemester(val)
      } else {
        record[field] = val
      }
    }

    rows.push(record)
  }

  if (rows.length === 0) {
    throw new Error('Header found, but there are no student rows below it.')
  }

  return rows
}

// ---------------------------------------------------------------------------
// CSV parser (RFC-4180 compliant with auto delimiter detection)
// ---------------------------------------------------------------------------

function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const commas = (firstLine.match(/,/g) || []).length
  const semicolons = (firstLine.match(/;/g) || []).length
  const tabs = (firstLine.match(/\t/g) || []).length
  if (tabs > commas && tabs >= semicolons) return '\t'
  if (semicolons > commas) return ';'
  return ','
}

function parseCsvText(rawText) {
  const text = rawText.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(text)
  const rows = []
  let row = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\r' && next === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      i++
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }

  return rows
}

// ---------------------------------------------------------------------------
// XLSX (Office Open XML ZIP) reader using native browser DecompressionStream
// ---------------------------------------------------------------------------

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      'Your browser does not support native Excel (.xlsx) decompression. Please use a modern Chrome/Edge/Firefox browser or upload a .csv file.',
    )
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const buffer = await new Response(stream).arrayBuffer()
  return new Uint8Array(buffer)
}

async function readZipEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer)
  const view = new DataView(arrayBuffer)

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from end
  const minOffset = Math.max(0, bytes.length - 65557)
  let eocdOffset = -1
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid Excel (.xlsx) archive structure.')
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true)
  let cdOffset = view.getUint32(eocdOffset + 16, true)

  const entries = new Map()
  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break

    const method = view.getUint16(cdOffset + 10, true)
    const compressedSize = view.getUint32(cdOffset + 20, true)
    const nameLen = view.getUint16(cdOffset + 28, true)
    const extraLen = view.getUint16(cdOffset + 30, true)
    const commentLen = view.getUint16(cdOffset + 32, true)
    const localHeaderOffset = view.getUint32(cdOffset + 42, true)

    const name = textDecoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen))
    cdOffset += 46 + nameLen + extraLen + commentLen

    // Read local header to find exact data start
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue
    const localNameLen = view.getUint16(localHeaderOffset + 26, true)
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const compressedSlice = bytes.subarray(dataStart, dataStart + compressedSize)

    entries.set(name.replace(/\\/g, '/'), { method, compressedSlice })
  }

  return entries
}

async function readZipEntryText(entries, path) {
  const normalized = path.replace(/^\/+/, '')
  const entry = entries.get(normalized)
  if (!entry) return null

  let raw
  if (entry.method === 0) {
    raw = entry.compressedSlice
  } else if (entry.method === 8) {
    raw = await inflateRaw(entry.compressedSlice)
  } else {
    throw new Error(`Unsupported Excel compression method (${entry.method}).`)
  }
  return textDecoder.decode(raw)
}

function columnLettersToIndex(ref) {
  const match = /^([A-Za-z]+)/.exec(ref || '')
  if (!match) return -1
  const letters = match[1].toUpperCase()
  let index = 0
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64)
  }
  return index - 1
}

function parseXmlDocument(xmlText) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlText, 'application/xml')
  const parseErr = doc.getElementsByTagName('parsererror')[0]
  if (parseErr) {
    throw new Error('Could not read Excel XML worksheet.')
  }
  return doc
}

async function parseXlsxBuffer(arrayBuffer) {
  const entries = await readZipEntries(arrayBuffer)

  // Shared strings table (optional in some generators)
  const sharedStrings = []
  const sstXml = await readZipEntryText(entries, 'xl/sharedStrings.xml')
  if (sstXml) {
    const sstDoc = parseXmlDocument(sstXml)
    const siNodes = sstDoc.getElementsByTagName('si')
    for (let i = 0; i < siNodes.length; i++) {
      const tNodes = siNodes[i].getElementsByTagName('t')
      let value = ''
      for (let j = 0; j < tNodes.length; j++) {
        value += tNodes[j].textContent ?? ''
      }
      sharedStrings.push(value)
    }
  }

  // Locate first worksheet via workbook.xml + rels, fallback to sheet1.xml
  let sheetPath = 'xl/worksheets/sheet1.xml'
  const wbXml = await readZipEntryText(entries, 'xl/workbook.xml')
  const relsXml = await readZipEntryText(entries, 'xl/_rels/workbook.xml.rels')
  if (wbXml && relsXml) {
    try {
      const wbDoc = parseXmlDocument(wbXml)
      const relsDoc = parseXmlDocument(relsXml)
      const firstSheet = wbDoc.getElementsByTagName('sheet')[0]
      const rId =
        firstSheet?.getAttribute('r:id') ||
        firstSheet?.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'id',
        )
      if (rId) {
        const relNodes = relsDoc.getElementsByTagName('Relationship')
        for (let i = 0; i < relNodes.length; i++) {
          if (relNodes[i].getAttribute('Id') === rId) {
            const target = relNodes[i].getAttribute('Target') || ''
            if (target) {
              sheetPath = target.startsWith('/')
                ? target.slice(1)
                : target.startsWith('xl/')
                  ? target
                  : `xl/${target}`
            }
            break
          }
        }
      }
    } catch {
      // Fallback to xl/worksheets/sheet1.xml
    }
  }

  const sheetXml =
    (await readZipEntryText(entries, sheetPath)) ??
    (await readZipEntryText(entries, 'xl/worksheets/sheet1.xml'))

  if (!sheetXml) {
    throw new Error('No worksheet was found inside the Excel file.')
  }

  const sheetDoc = parseXmlDocument(sheetXml)
  const rowNodes = sheetDoc.getElementsByTagName('row')
  const matrix = []

  for (let i = 0; i < rowNodes.length; i++) {
    const rowEl = rowNodes[i]
    const cells = rowEl.getElementsByTagName('c')
    const rowArr = []
    let fallbackCol = 0

    for (let j = 0; j < cells.length; j++) {
      const cellEl = cells[j]
      const ref = cellEl.getAttribute('r')
      const colIdx = ref ? columnLettersToIndex(ref) : fallbackCol
      fallbackCol = colIdx + 1

      const type = cellEl.getAttribute('t')
      let value = ''

      if (type === 's') {
        const vNode = cellEl.getElementsByTagName('v')[0]
        const idx = Number.parseInt(vNode?.textContent ?? '', 10)
        value = Number.isNaN(idx) ? '' : (sharedStrings[idx] ?? '')
      } else if (type === 'inlineStr') {
        const tNodes = cellEl.getElementsByTagName('t')
        for (let k = 0; k < tNodes.length; k++) {
          value += tNodes[k].textContent ?? ''
        }
      } else if (type === 'b') {
        const vNode = cellEl.getElementsByTagName('v')[0]
        value = vNode?.textContent === '1' ? 'TRUE' : 'FALSE'
      } else {
        const vNode = cellEl.getElementsByTagName('v')[0]
        value = vNode?.textContent ?? ''
      }

      if (colIdx >= 0) {
        rowArr[colIdx] = value
      }
    }

    matrix.push(rowArr)
  }

  return matrix
}

// ---------------------------------------------------------------------------
// Legacy SpreadsheetML XML / HTML-saved-as-.xls fallback
// ---------------------------------------------------------------------------

function parseSpreadsheetXmlText(xmlText) {
  const doc = parseXmlDocument(xmlText)
  const rowNodes = doc.getElementsByTagName('Row')
  const matrix = []
  for (let i = 0; i < rowNodes.length; i++) {
    const cells = rowNodes[i].getElementsByTagName('Cell')
    const rowArr = []
    let col = 0
    for (let j = 0; j < cells.length; j++) {
      const idxAttr =
        cells[j].getAttribute('ss:Index') || cells[j].getAttribute('Index')
      if (idxAttr) {
        const parsed = Number.parseInt(idxAttr, 10)
        if (!Number.isNaN(parsed) && parsed > 0) col = parsed - 1
      }
      const dataNode = cells[j].getElementsByTagName('Data')[0]
      rowArr[col] = dataNode?.textContent ?? cells[j].textContent ?? ''
      col++
    }
    matrix.push(rowArr)
  }
  return matrix
}

function parseHtmlTableText(htmlText) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(htmlText, 'text/html')
  const trs = doc.querySelectorAll('tr')
  const matrix = []
  trs.forEach((tr) => {
    const cells = tr.querySelectorAll('th, td')
    const rowArr = []
    cells.forEach((cell) => rowArr.push(cell.textContent?.trim() ?? ''))
    matrix.push(rowArr)
  })
  return matrix
}

// ---------------------------------------------------------------------------
// Public entry point: parse CSV or Excel file
// ---------------------------------------------------------------------------

export async function parseStudentSpreadsheet(file) {
  if (!file) throw new Error('Select a CSV or Excel file to import.')

  const fileName = (file.name || '').toLowerCase()
  const buffer = await file.arrayBuffer()
  const headerBytes = new Uint8Array(buffer.slice(0, 8))

  // Check ZIP magic bytes (PK\x03\x04) -> .xlsx
  const isZip =
    headerBytes.length >= 4 &&
    headerBytes[0] === 0x50 &&
    headerBytes[1] === 0x4b &&
    headerBytes[2] === 0x03 &&
    headerBytes[3] === 0x04

  // Check legacy binary OLE2 .xls magic bytes (D0 CF 11 E0)
  const isOleBinaryXls =
    headerBytes.length >= 4 &&
    headerBytes[0] === 0xd0 &&
    headerBytes[1] === 0xcf &&
    headerBytes[2] === 0x11 &&
    headerBytes[3] === 0xe0

  let matrix
  if (isZip || fileName.endsWith('.xlsx')) {
    if (!isZip) {
      throw new Error('This .xlsx file appears to be corrupted or is not a valid Excel workbook.')
    }
    matrix = await parseXlsxBuffer(buffer)
  } else if (isOleBinaryXls) {
    throw new Error(
      'Legacy Excel 97-2003 (.xls) binary files are not supported directly. Open the file in Excel and save it as "Excel Workbook (.xlsx)" or "CSV (Comma delimited) (.csv)", then upload again.',
    )
  } else {
    const text = textDecoder.decode(buffer)
    const trimmed = text.replace(/^\uFEFF/, '').trimStart()
    if (trimmed.startsWith('<?xml') && trimmed.includes('<Row')) {
      matrix = parseSpreadsheetXmlText(text)
    } else if (/^<!doctype\s+html|^<html|^<table/i.test(trimmed)) {
      matrix = parseHtmlTableText(text)
    } else {
      matrix = parseCsvText(text)
    }
  }

  return mapMatrixToStudents(matrix)
}

// ---------------------------------------------------------------------------
// Templates & Credentials Export (CSV + genuine .xlsx)
// ---------------------------------------------------------------------------

function csvCell(value) {
  const str = String(value ?? '')
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function sampleRows(defaultDeptCode) {
  const dept = defaultDeptCode || 'CS'
  return [
    ['FullName', 'RegNo', 'Department', 'Program', 'Batch', 'Semester', 'Email', 'Phone'],
    ['Ayesha Khan', '2680101', dept, 'BS Computer Science', '2026', '1', 'ayesha.khan@university.edu', '+92 300 1112233'],
    ['Bilal Ahmed', '2680102', dept, 'BS Computer Science', '2026', '1', 'bilal.ahmed@university.edu', '+92 301 2223344'],
    ['Hina Tariq', '2680103', dept, 'BS Software Engineering', '2026', '2', 'hina.tariq@university.edu', '+92 302 3334455'],
  ]
}

export function downloadSampleCsvTemplate(defaultDeptCode) {
  const rows = sampleRows(defaultDeptCode)
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
  triggerDownload(blob, 'CampusKey-Students-Template.csv')
}

// Minimal CRC-32 & uncompressed ZIP builder for genuine .xlsx Excel template
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes) {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function buildStoredZip(files) {
  const localParts = []
  const centralParts = []
  let offset = 0

  for (const { name, content } of files) {
    const nameBytes = textEncoder.encode(name)
    const dataBytes = typeof content === 'string' ? textEncoder.encode(content) : content
    const crc = crc32(dataBytes)

    const localHeader = new Uint8Array(30 + nameBytes.length)
    const lv = new DataView(localHeader.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0, true)
    lv.setUint16(8, 0, true) // Stored (uncompressed)
    lv.setUint16(10, 0, true)
    lv.setUint16(12, 0, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, dataBytes.length, true)
    lv.setUint32(22, dataBytes.length, true)
    lv.setUint16(26, nameBytes.length, true)
    lv.setUint16(28, 0, true)
    localHeader.set(nameBytes, 30)

    localParts.push(localHeader, dataBytes)

    const centralHeader = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(centralHeader.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, 0, true)
    cv.setUint16(14, 0, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, dataBytes.length, true)
    cv.setUint32(24, dataBytes.length, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint16(30, 0, true)
    cv.setUint16(32, 0, true)
    cv.setUint16(34, 0, true)
    cv.setUint16(36, 0, true)
    cv.setUint32(38, 0, true)
    cv.setUint32(42, offset, true)
    centralHeader.set(nameBytes, 46)

    centralParts.push(centralHeader)
    offset += localHeader.length + dataBytes.length
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0)
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(4, 0, true)
  ev.setUint16(6, 0, true)
  ev.setUint16(8, files.length, true)
  ev.setUint16(10, files.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)
  ev.setUint16(20, 0, true)

  return new Blob([...localParts, ...centralParts, eocd], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function colIndexToLetter(index) {
  let n = index + 1
  let result = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    result = String.fromCharCode(65 + rem) + result
    n = Math.floor((n - 1) / 26)
  }
  return result
}

export function downloadSampleExcelTemplate(defaultDeptCode) {
  const rows = sampleRows(defaultDeptCode)
  const sheetRowsXml = rows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((val, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rIdx + 1}`
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`
        })
        .join('')
      return `<row r="${rIdx + 1}">${cellsXml}</row>`
    })
    .join('')

  const files = [
    {
      name: '[Content_Types].xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Students" sheetId="1" r:id="rId1"/></sheets>' +
        '</workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<sheetData>${sheetRowsXml}</sheetData>` +
        '</worksheet>',
    },
  ]

  const blob = buildStoredZip(files)
  triggerDownload(blob, 'CampusKey-Students-Template.xlsx')
}

export function downloadBulkCredentialsCsv(results) {
  const created = (results || []).filter((r) => r.status === 'Created')
  const header = [
    'Row',
    'FullName',
    'Username (RegNo)',
    'Department',
    'Email',
    'TemporaryPassword',
    'EmailSent',
  ]
  const lines = [
    header.map(csvCell).join(','),
    ...created.map((r) =>
      [
        r.rowNumber,
        r.fullName,
        r.regNo,
        r.departmentName ?? '',
        r.email ?? '',
        r.temporaryPassword ?? '',
        r.emailSent ? 'Yes' : 'No',
      ]
        .map(csvCell)
        .join(','),
    ),
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n') + '\r\n'], {
    type: 'text/csv;charset=utf-8',
  })
  triggerDownload(blob, 'CampusKey-Imported-Students-Credentials.csv')
}
