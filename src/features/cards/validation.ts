import { ApiError } from '@/api/errors'

export const PARTS_OF_SPEECH_SUGGESTIONS = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'phrasal verb',
  'idiom',
  'phrase',
  'preposition',
  'conjunction',
  'pronoun',
] as const

export type CardFormInput = {
  word: string
  meaning: string
  ipa: string
  partOfSpeech: string
  example: string
}

export type CardFormFieldErrors = {
  word?: string
  meaning?: string
  ipa?: string
  partOfSpeech?: string
  example?: string
}

export type ValidatedCardFormData = {
  word: string
  meaning: string
  ipa: string | null
  partOfSpeech: string | null
  example: string | null
}

export function normalizeCardWord(word: string): string {
  return word.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function validateCardForm(
  input: CardFormInput,
):
  | { valid: true; data: ValidatedCardFormData }
  | { valid: false; errors: CardFormFieldErrors } {
  const errors: CardFormFieldErrors = {}

  const word = input.word.trim()
  if (word.length === 0) {
    errors.word = 'Vui lòng nhập từ vựng.'
  } else if (word.length > 100) {
    errors.word = 'Từ vựng tối đa 100 ký tự.'
  }

  const meaning = input.meaning.trim()
  if (meaning.length === 0) {
    errors.meaning = 'Vui lòng nhập nghĩa của từ.'
  } else if (meaning.length > 500) {
    errors.meaning = 'Nghĩa tối đa 500 ký tự.'
  }

  const ipa = input.ipa.trim()
  if (ipa.length > 100) {
    errors.ipa = 'Phiên âm IPA tối đa 100 ký tự.'
  }

  const partOfSpeech = input.partOfSpeech.trim()
  if (partOfSpeech.length > 40) {
    errors.partOfSpeech = 'Loại từ tối đa 40 ký tự.'
  }

  const example = input.example.trim()
  if (example.length > 500) {
    errors.example = 'Ví dụ tối đa 500 ký tự.'
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors }
  }

  return {
    valid: true,
    data: {
      word,
      meaning,
      ipa: ipa.length > 0 ? ipa : null,
      partOfSpeech: partOfSpeech.length > 0 ? partOfSpeech : null,
      example: example.length > 0 ? example : null,
    },
  }
}

export function mapCardErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.isTimeout) {
      return 'Kết nối tới máy chủ quá thời gian. Vui lòng thử lại.'
    }
    if (err.isNetworkError) {
      return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng.'
    }
    if (err.status === 409 || err.code === 'card_duplicate') {
      return 'Từ vựng này đã tồn tại trong bộ từ.'
    }
    if (err.status === 404) {
      return 'Không tìm thấy thẻ hoặc bộ từ.'
    }
    if (err.message) {
      return err.message
    }
  }

  return fallback
}
