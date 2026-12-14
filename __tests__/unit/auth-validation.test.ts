import { createAuthApi } from '@/api/auth.api'
import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import {
  mapAuthErrorMessage,
  validateLoginInput,
  validateRegisterInput,
} from '@/features/auth/validation'

describe('Auth Validation & Register API Service', () => {
  it('validates register input and rejects invalid email, short password, and mismatched confirmPassword', () => {
    const invalid = validateRegisterInput({
      name: '   ',
      email: 'bad-email',
      password: '123',
      confirmPassword: '456',
    })
    expect(invalid.valid).toBe(false)
    if (!invalid.valid) {
      expect(invalid.errors.name).toBeDefined()
      expect(invalid.errors.email).toBeDefined()
      expect(invalid.errors.password).toBeDefined()
      expect(invalid.errors.confirmPassword).toBe('Mật khẩu xác nhận không khớp')
    }

    const mismatch = validateRegisterInput({
      name: 'Minh',
      email: 'minh@example.com',
      password: 'password123',
      confirmPassword: 'password456',
    })
    expect(mismatch.valid).toBe(false)
    if (!mismatch.valid) {
      expect(mismatch.errors.confirmPassword).toBe('Mật khẩu xác nhận không khớp')
    }

    const valid = validateRegisterInput({
      name: ' Minh ',
      email: ' minh@example.com ',
      password: 'password123',
      confirmPassword: 'password123',
    })
    expect(valid.valid).toBe(true)
    if (valid.valid) {
      expect(valid.data.name).toBe('Minh')
      expect(valid.data.email).toBe('minh@example.com')
    }
  })

  it('validates login input', () => {
    const invalid = validateLoginInput({ email: 'not-email', password: '' })
    expect(invalid.valid).toBe(false)
    if (!invalid.valid) {
      expect(invalid.errors.email).toBeDefined()
      expect(invalid.errors.password).toBeDefined()
    }
  })

  it('calls POST /v1/auth/register and POST /v1/auth/resend-verification with skipAuth', async () => {
    const post = jest.fn(async () => ({
      user: { id: 'u1', email: 'minh@example.com', name: 'Minh' },
    }))
    const mockClient = { post, get: jest.fn() } as unknown as ApiClient
    const api = createAuthApi(mockClient)

    const res = await api.register({
      name: 'Minh',
      email: 'minh@example.com',
      password: 'password123',
      timezone: 'Asia/Ho_Chi_Minh',
      platform: 'mobile',
    })

    expect(res.user.email).toBe('minh@example.com')
    expect(post).toHaveBeenCalledWith(
      '/v1/auth/register',
      {
        name: 'Minh',
        email: 'minh@example.com',
        password: 'password123',
        timezone: 'Asia/Ho_Chi_Minh',
        platform: 'mobile',
      },
      { skipAuth: true },
    )

    await api.resendVerification({ email: 'minh@example.com', platform: 'mobile' })
    expect(post).toHaveBeenCalledWith(
      '/v1/auth/resend-verification',
      { email: 'minh@example.com', platform: 'mobile' },
      { skipAuth: true },
    )

    await api.verifyEmail({ token: 'verify-tok' })
    expect(post).toHaveBeenCalledWith(
      '/v1/auth/verify-email',
      { token: 'verify-tok' },
      { skipAuth: true },
    )
  })

  it('maps backend error codes to Vietnamese messages', () => {
    const taken = new ApiError({ status: 409, code: 'email_taken', message: 'Email exists' })
    expect(mapAuthErrorMessage(taken, 'Fallback')).toBe('Email này đã được đăng ký.')

    const unverified = new ApiError({
      status: 403,
      code: 'email_not_verified',
      message: 'Verify email',
    })
    expect(mapAuthErrorMessage(unverified, 'Fallback')).toContain('chưa được xác thực')
  })
})
