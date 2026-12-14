import { ApiError } from '@/api/errors'

export type DeckFormInput = {
  title: string
  description: string
  language: string
}

export type DeckFormFieldErrors = {
  title?: string
  description?: string
  language?: string
}

export type ValidatedDeckFormData = {
  title: string
  description: string | null
  language: string
}

const LANGUAGE_REGEX = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/

export function validateDeckForm(
  input: DeckFormInput,
):
  | { valid: true; data: ValidatedDeckFormData }
  | { valid: false; errors: DeckFormFieldErrors } {
  const errors: DeckFormFieldErrors = {}

  const title = input.title.trim()
  if (title.length === 0) {
    errors.title = 'Vui lòng nhập tên bộ từ.'
  } else if (title.length > 120) {
    errors.title = 'Tên bộ từ tối đa 120 ký tự.'
  }

  const trimmedDescription = input.description.trim()
  if (trimmedDescription.length > 500) {
    errors.description = 'Mô tả tối đa 500 ký tự.'
  }

  const language = input.language.trim() || 'en'
  if (!LANGUAGE_REGEX.test(language)) {
    errors.language = 'Mã ngôn ngữ không hợp lệ (ví dụ: en, en-GB, ja).'
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors }
  }

  return {
    valid: true,
    data: {
      title,
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
      language,
    },
  }
}

export function mapDeckErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.isTimeout) {
      return 'Kết nối tới máy chủ quá thời gian. Vui lòng thử lại.'
    }
    if (err.isNetworkError) {
      return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng.'
    }
    if (err.status === 404) {
      return 'Không tìm thấy bộ từ hoặc bạn không có quyền truy cập.'
    }
    if (err.status === 403) {
      return err.message || 'Tài khoản đã đạt giới hạn bộ từ của gói hiện tại.'
    }
    if (err.message) {
      return err.message
    }
  }

  return fallback
}
