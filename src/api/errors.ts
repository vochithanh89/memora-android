import type { ApiErrorPayload } from '@/types/api'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>
  readonly isNetworkError: boolean
  readonly isTimeout: boolean

  constructor(options: {
    status: number
    code: string
    message: string
    fields?: Record<string, string>
    isNetworkError?: boolean
    isTimeout?: boolean
  }) {
    super(options.message)
    this.name = 'ApiError'
    this.status = options.status
    this.code = options.code
    this.fields = options.fields
    this.isNetworkError = options.isNetworkError ?? false
    this.isTimeout = options.isTimeout ?? false
  }

  get isUnauthorized(): boolean {
    return this.status === 401
  }
}

export function normalizeHttpError(status: number, body: unknown): ApiError {
  const payload = (typeof body === 'object' && body !== null ? body : {}) as ApiErrorPayload
  const code =
    typeof payload.error?.code === 'string' && payload.error.code.length > 0
      ? payload.error.code
      : `http_${status}`
  const message =
    typeof payload.error?.message === 'string' && payload.error.message.length > 0
      ? payload.error.message
      : `Request failed with status ${status}`
  const fields =
    payload.error?.fields && typeof payload.error.fields === 'object'
      ? payload.error.fields
      : undefined

  return new ApiError({ status, code, message, fields })
}

export function normalizeThrownError(error: unknown, didTimeout: boolean): ApiError {
  if (error instanceof ApiError) return error

  if (didTimeout) {
    return new ApiError({
      status: 0,
      code: 'request_timeout',
      message: 'Request timed out',
      isTimeout: true,
      isNetworkError: true,
    })
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return new ApiError({
      status: 0,
      code: 'request_aborted',
      message: 'Request was cancelled',
      isNetworkError: true,
    })
  }

  return new ApiError({
    status: 0,
    code: 'network_error',
    message: 'Unable to reach the server',
    isNetworkError: true,
  })
}

export type FormatApiErrorOptions = {
  networkMessage?: string
  timeoutMessage?: string
  unauthorizedMessage?: string
  validationMessage?: string
  serverMessage?: string
}

export function formatApiError(
  error: unknown,
  fallbackMessage: string,
  options: FormatApiErrorOptions = {},
): string {
  if (!(error instanceof ApiError)) {
    return fallbackMessage
  }

  if (error.isTimeout) {
    return options.timeoutMessage ?? 'Kết nối tới máy chủ quá thời gian. Vui lòng thử lại.'
  }

  if (error.isNetworkError) {
    return options.networkMessage ?? 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng.'
  }

  if (error.status === 401) {
    return options.unauthorizedMessage ?? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  }

  if (error.status === 422 || error.code === 'validation_error') {
    return error.message || options.validationMessage || 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.'
  }

  if (error.status >= 500) {
    return error.message || options.serverMessage || 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.'
  }

  if (error.message) {
    return error.message
  }

  return fallbackMessage
}
