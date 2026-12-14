import { z } from 'zod'
import { ApiError } from '@/api/errors'

export type LoginFieldErrors = Partial<Record<'email' | 'password', string>>
export type RegisterFieldErrors = Partial<
  Record<'name' | 'email' | 'password' | 'confirmPassword', string>
>
export type ForgotPasswordFieldErrors = Partial<Record<'email', string>>
export type ResetPasswordFieldErrors = Partial<
  Record<'token' | 'password' | 'confirmPassword', string>
>

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập email')
  .email('Email không đúng định dạng')

export const loginFormSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Vui lòng nhập mật khẩu')
    .max(128, 'Mật khẩu tối đa 128 ký tự'),
})

export const registerFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập họ và tên')
      .max(100, 'Họ và tên tối đa 100 ký tự'),
    email: emailSchema,
    password: z
      .string()
      .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
      .max(128, 'Mật khẩu tối đa 128 ký tự'),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['confirmPassword'],
  })

function extractZodErrors<T extends string>(
  issues: z.ZodIssue[],
): Partial<Record<T, string>> {
  const errors: Partial<Record<T, string>> = {}
  for (const issue of issues) {
    const key = issue.path[0]
    if (typeof key === 'string' && !(key in errors)) {
      errors[key as T] = issue.message
    }
  }
  return errors
}

export function validateLoginInput(input: { email: string; password: string }) {
  const result = loginFormSchema.safeParse(input)
  if (result.success) {
    return { valid: true as const, data: result.data, errors: {} as LoginFieldErrors }
  }
  return {
    valid: false as const,
    errors: extractZodErrors<'email' | 'password'>(result.error.issues),
  }
}

export function validateRegisterInput(input: {
  name: string
  email: string
  password: string
  confirmPassword: string
}) {
  const result = registerFormSchema.safeParse(input)
  if (result.success) {
    return { valid: true as const, data: result.data, errors: {} as RegisterFieldErrors }
  }
  return {
    valid: false as const,
    errors: extractZodErrors<'name' | 'email' | 'password' | 'confirmPassword'>(
      result.error.issues,
    ),
  }
}

export const forgotPasswordFormSchema = z.object({
  email: emailSchema,
})

export const resetPasswordFormSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(1, 'Thiếu mã đặt lại mật khẩu')
      .max(200, 'Mã đặt lại mật khẩu không hợp lệ'),
    password: z
      .string()
      .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
      .max(128, 'Mật khẩu tối đa 128 ký tự'),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['confirmPassword'],
  })

export function validateForgotPasswordInput(input: { email: string }) {
  const result = forgotPasswordFormSchema.safeParse(input)
  if (result.success) {
    return { valid: true as const, data: result.data, errors: {} as ForgotPasswordFieldErrors }
  }
  return {
    valid: false as const,
    errors: extractZodErrors<'email'>(result.error.issues),
  }
}

export function validateResetPasswordInput(input: {
  token: string
  password: string
  confirmPassword: string
}) {
  const result = resetPasswordFormSchema.safeParse(input)
  if (result.success) {
    return { valid: true as const, data: result.data, errors: {} as ResetPasswordFieldErrors }
  }
  return {
    valid: false as const,
    errors: extractZodErrors<'token' | 'password' | 'confirmPassword'>(result.error.issues),
  }
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email hoặc mật khẩu không chính xác.',
  email_not_verified: 'Email chưa được xác thực. Vui lòng kiểm tra hộp thư của bạn.',
  account_locked: 'Tài khoản đã bị khóa bởi quản trị viên.',
  email_taken: 'Email này đã được đăng ký.',
  invalid_token: 'Liên kết hoặc mã xác thực không hợp lệ hoặc đã hết hạn.',
  invalid_google_token: 'Mã xác thực Google không hợp lệ hoặc đã hết hạn.',
  google_email_unverified: 'Tài khoản Google chưa xác thực email.',
  google_unavailable: 'Đăng nhập Google hiện chưa khả dụng.',
  rate_limited: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
  validation_error: 'Thông tin nhập vào chưa hợp lệ.',
  request_timeout: 'Kết nối máy chủ bị quá thời gian. Vui lòng thử lại.',
  network_error: 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng.',
  config_error: 'Ứng dụng chưa được cấu hình API URL.',
}

export function mapAuthErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return AUTH_ERROR_MESSAGES[error.code] ?? error.message ?? fallback
  }
  if (
    error instanceof Error &&
    error.name === 'GoogleSignInError' &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return AUTH_ERROR_MESSAGES[error.code] ?? error.message ?? fallback
  }
  return fallback
}
