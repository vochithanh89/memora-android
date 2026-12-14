import { ApiError } from '@/api/errors'
import type { CreateCardInput, ImportRow } from '@/types/deck'
import { normalizeCardWord, validateCardForm } from './validation'

export const CSV_MAX_ROWS = 2000
export const CSV_MAX_CHARS = 1_000_000

const HEADER_ALIASES: Record<string, keyof CreateCardInput> = {
  word: 'word',
  term: 'word',
  'từ': 'word',
  meaning: 'meaning',
  definition: 'meaning',
  'nghĩa': 'meaning',
  ipa: 'ipa',
  pronunciation: 'ipa',
  'phiên âm': 'ipa',
  pos: 'partOfSpeech',
  part_of_speech: 'partOfSpeech',
  partofspeech: 'partOfSpeech',
  'loại từ': 'partOfSpeech',
  example: 'example',
  'ví dụ': 'example',
}

const DEFAULT_COLUMNS: (keyof CreateCardInput)[] = [
  'word',
  'meaning',
  'ipa',
  'partOfSpeech',
  'example',
]

/**
 * RFC 4180 CSV/TSV parser supporting UTF-8 BOM, Vietnamese text, quoted fields,
 * embedded commas, embedded line breaks, and escaped quotes (`""`).
 */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const firstNewline = text.search(/\r?\n|$/)
  const firstLine = firstNewline >= 0 ? text.slice(0, firstNewline) : text
  const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ','

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"' && field === '') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''))
}

export type LocalCsvParseResult =
  | {
      ok: true
      hasHeader: boolean
      rows: ImportRow[]
      validCount: number
      invalidCount: number
      duplicateCount: number
    }
  | {
      ok: false
      errorMessage: string
    }

export function parseAndValidateCsv(input: string): LocalCsvParseResult {
  if (!input || input.trim().length === 0) {
    return { ok: false, errorMessage: 'Vui lòng chọn file CSV hoặc dán nội dung CSV.' }
  }
  if (input.length > CSV_MAX_CHARS) {
    return { ok: false, errorMessage: 'Nội dung CSV vượt quá giới hạn ~1 MB.' }
  }

  const table = parseCsv(input)
  if (table.length === 0) {
    return { ok: false, errorMessage: 'File CSV không có dữ liệu.' }
  }

  const firstRow = table[0] ?? []
  const mappedHeader = firstRow.map((h) => HEADER_ALIASES[h.trim().toLowerCase()])
  const hasHeader = mappedHeader.includes('word') && mappedHeader.includes('meaning')

  // Check if row 1 looks like an invalid/unrecognized header containing non-word/meaning labels
  const columns = hasHeader ? mappedHeader : DEFAULT_COLUMNS
  const dataRows = hasHeader ? table.slice(1) : table

  if (dataRows.length === 0) {
    return { ok: false, errorMessage: 'File CSV không có dòng dữ liệu nào.' }
  }
  if (dataRows.length > CSV_MAX_ROWS) {
    return { ok: false, errorMessage: `Tối đa ${CSV_MAX_ROWS} dòng mỗi lần nhập.` }
  }

  const seenWords = new Set<string>()
  let validCount = 0
  let invalidCount = 0
  let duplicateCount = 0

  const rows: ImportRow[] = dataRows.map((cells, index) => {
    const raw: Record<string, string> = {}
    columns.forEach((key, colIdx) => {
      const cell = cells[colIdx]
      if (key && cell !== undefined) {
        raw[key] = cell
      }
    })

    const line = index + 1 + (hasHeader ? 1 : 0)
    const validation = validateCardForm({
      word: raw.word ?? '',
      meaning: raw.meaning ?? '',
      ipa: raw.ipa ?? '',
      partOfSpeech: raw.partOfSpeech ?? '',
      example: raw.example ?? '',
    })

    if (!validation.valid) {
      invalidCount += 1
      const firstError =
        validation.errors.word ??
        validation.errors.meaning ??
        validation.errors.ipa ??
        validation.errors.partOfSpeech ??
        validation.errors.example ??
        'Dòng dữ liệu không hợp lệ.'
      return { line, card: raw, error: firstError }
    }

    const normalized = normalizeCardWord(validation.data.word)
    const duplicate = seenWords.has(normalized)
    seenWords.add(normalized)
    if (duplicate) {
      duplicateCount += 1
      return { line, card: validation.data, duplicate: true }
    }

    validCount += 1
    return { line, card: validation.data }
  })

  return {
    ok: true,
    hasHeader,
    rows,
    validCount,
    invalidCount,
    duplicateCount,
  }
}

export function mapImportErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.isTimeout || err.isNetworkError) {
      return 'Nhập CSV cần kết nối Internet để kiểm tra trùng lặp và lưu lên máy chủ.'
    }
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    }
    if (err.status === 404) {
      return 'Không tìm thấy bộ từ hoặc bạn không có quyền truy cập.'
    }
    if (err.code === 'import_empty') {
      return 'File CSV không có dòng dữ liệu nào.'
    }
    if (err.code === 'import_too_large') {
      return `Tối đa ${CSV_MAX_ROWS} dòng mỗi lần nhập.`
    }
    if (err.message) {
      return err.message
    }
  }

  return 'Không thể nhập CSV. Vui lòng thử lại.'
}
