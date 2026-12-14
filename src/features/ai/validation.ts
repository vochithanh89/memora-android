import { ApiError } from '@/api/errors'
import type { AiAutofillResponse, AiCard, AiTextToDeckResponse } from '@/types/ai'

export const TEXT_TO_DECK_MIN_CHARS = 20
export const TEXT_TO_DECK_MAX_CHARS = 5000

export function validateTextToDeckText(
  rawText: string,
): { valid: true; text: string } | { valid: false; error: string } {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return { valid: false, error: 'Vui lòng nhập hoặc dán đoạn văn bản tiếng Anh.' }
  }
  if (trimmed.length < TEXT_TO_DECK_MIN_CHARS) {
    return {
      valid: false,
      error: `Đoạn văn bản cần ít nhất ${TEXT_TO_DECK_MIN_CHARS} ký tự.`,
    }
  }
  if (trimmed.length > TEXT_TO_DECK_MAX_CHARS) {
    return {
      valid: false,
      error: `Đoạn văn bản tối đa ${TEXT_TO_DECK_MAX_CHARS} ký tự.`,
    }
  }
  return { valid: true, text: trimmed }
}

function asOptionalNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function sanitizeAiAutofillCard(response: unknown): Partial<AiCard> | null {
  if (!response || typeof response !== 'object') return null
  const record = response as Partial<AiAutofillResponse>
  if (!record.card || typeof record.card !== 'object') return null

  const raw = record.card as Record<string, unknown>
  const cleaned: Partial<AiCard> = {}
  const meaning = asOptionalNonEmptyString(raw.meaning)
  const ipa = asOptionalNonEmptyString(raw.ipa)
  const partOfSpeech = asOptionalNonEmptyString(raw.partOfSpeech)
  const example = asOptionalNonEmptyString(raw.example)

  if (meaning !== undefined) cleaned.meaning = meaning
  if (ipa !== undefined) cleaned.ipa = ipa
  if (partOfSpeech !== undefined) cleaned.partOfSpeech = partOfSpeech
  if (example !== undefined) cleaned.example = example

  return cleaned
}

export function parseTextToDeckResponse(
  response: unknown,
): { valid: true; title: string; cards: AiCard[] } | { valid: false; error: string } {
  if (!response || typeof response !== 'object') {
    return { valid: false, error: 'Dữ liệu AI trả về không hợp lệ.' }
  }

  const record = response as Partial<AiTextToDeckResponse>
  if (typeof record.title !== 'string' || !Array.isArray(record.cards)) {
    return { valid: false, error: 'Dữ liệu AI trả về thiếu tiêu đề hoặc danh sách thẻ.' }
  }

  const title = record.title.trim() || 'Bộ từ mới từ AI'
  const cards: AiCard[] = []
  for (const item of record.cards) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const word = asOptionalNonEmptyString(raw.word)
    const meaning = asOptionalNonEmptyString(raw.meaning)
    if (!word || !meaning) continue

    cards.push({
      word,
      meaning,
      ipa: asOptionalNonEmptyString(raw.ipa) ?? '',
      partOfSpeech: asOptionalNonEmptyString(raw.partOfSpeech) ?? '',
      example: asOptionalNonEmptyString(raw.example) ?? '',
    })
  }

  return { valid: true, title, cards }
}

export type MappedAiError = {
  message: string
  isPremiumRequired: boolean
}

export function mapAiError(err: unknown, fallback: string): MappedAiError {
  if (err instanceof ApiError) {
    if (err.status === 402 || err.code === 'premium_required') {
      return {
        message: 'Tính năng AI yêu cầu gói Premium hoặc còn thời gian dùng thử.',
        isPremiumRequired: true,
      }
    }
    if (err.status === 429 || err.code === 'ai_quota_exceeded') {
      return {
        message: 'Bạn đã dùng hết lượt AI hôm nay. Vui lòng thử lại vào ngày mai.',
        isPremiumRequired: false,
      }
    }
    if (err.status === 503 || err.code === 'ai_unavailable') {
      return {
        message: 'Dịch vụ AI hiện chưa được bật trên máy chủ.',
        isPremiumRequired: false,
      }
    }
    if (err.status === 502 || err.code === 'ai_failed') {
      return {
        message: 'AI không thể xử lý yêu cầu lúc này. Vui lòng thử lại.',
        isPremiumRequired: false,
      }
    }
    if (err.status === 401) {
      return {
        message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        isPremiumRequired: false,
      }
    }
    if (err.isTimeout) {
      return {
        message: 'Yêu cầu AI quá thời gian chờ. Vui lòng kiểm tra mạng và thử lại.',
        isPremiumRequired: false,
      }
    }
    if (err.isNetworkError) {
      return {
        message: 'Tính năng AI cần kết nối Internet. Vui lòng kiểm tra mạng và thử lại.',
        isPremiumRequired: false,
      }
    }
    if (err.message) {
      return { message: err.message, isPremiumRequired: false }
    }
  }

  return { message: fallback, isPremiumRequired: false }
}
