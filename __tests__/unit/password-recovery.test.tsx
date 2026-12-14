import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as Linking from 'expo-linking'
import React from 'react'
import { authApi } from '@/api/auth.api'
import { ApiError } from '@/api/errors'
import { parseResetPasswordToken } from '@/features/auth/deep-link'
import {
  validateForgotPasswordInput,
  validateResetPasswordInput,
} from '@/features/auth/validation'
import { tokenStorage } from '@/services/token-storage'
import ForgotPasswordScreen from '../../app/(auth)/forgot-password'
import ResetPasswordScreen from '../../app/(auth)/reset-password'

const mockReplace = jest.fn()
const mockPush = jest.fn()
let mockSearchParams: { token?: string } = {}
let urlListener: ((event: { url: string }) => void) | null = null

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  useLocalSearchParams: () => mockSearchParams,
  Link: 'Text',
}))

describe('Forgot Password & Reset Password', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockReplace.mockClear()
    mockPush.mockClear()
    mockSearchParams = {}
    urlListener = null
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null)
    jest.spyOn(Linking, 'addEventListener').mockImplementation((_type, cb) => {
      urlListener = cb as (event: { url: string }) => void
      return { remove: jest.fn() } as never
    })
  })

  it('validates Forgot Password email input', () => {
    const invalid = validateForgotPasswordInput({ email: 'not-an-email' })
    expect(invalid.valid).toBe(false)
    if (!invalid.valid) {
      expect(invalid.errors.email).toBeDefined()
    }

    const valid = validateForgotPasswordInput({ email: ' learner@example.com ' })
    expect(valid.valid).toBe(true)
    if (valid.valid) {
      expect(valid.data.email).toBe('learner@example.com')
    }
  })

  it('submits ForgotPasswordScreen once, prevents double submit, and shows unified success banner', async () => {
    let resolveForgot!: () => void
    const forgotSpy = jest.spyOn(authApi, 'forgotPassword').mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveForgot = resolve
        }),
    )

    const { getByTestId } = await render(React.createElement(ForgotPasswordScreen))
    await fireEvent.changeText(getByTestId('forgot-email-input'), 'learner@example.com')

    await fireEvent.press(getByTestId('forgot-submit-button'))
    await fireEvent.press(getByTestId('forgot-submit-button'))
    expect(forgotSpy).toHaveBeenCalledTimes(1)
    expect(forgotSpy).toHaveBeenCalledWith({ email: 'learner@example.com', platform: 'mobile' })

    resolveForgot()
    await waitFor(() => {
      expect(getByTestId('forgot-success-banner')).toBeTruthy()
    })
  })

  it('validates Reset Password token, length, and confirmPassword match', () => {
    const invalid = validateResetPasswordInput({
      token: '',
      password: '123',
      confirmPassword: '456',
    })
    expect(invalid.valid).toBe(false)
    if (!invalid.valid) {
      expect(invalid.errors.token).toBeDefined()
      expect(invalid.errors.password).toBeDefined()
      expect(invalid.errors.confirmPassword).toBe('Mật khẩu xác nhận không khớp')
    }

    const valid = validateResetPasswordInput({
      token: 'reset-tok-123',
      password: 'newpassword123',
      confirmPassword: 'newpassword123',
    })
    expect(valid.valid).toBe(true)
  })

  it('parses reset token from deep link (memora:// and https://) and populates ResetPasswordScreen', async () => {
    expect(parseResetPasswordToken('memora://reset-password?token=rtok-1')).toBe('rtok-1')
    expect(parseResetPasswordToken('https://memora.example.com/reset-password?token=rtok-2')).toBe(
      'rtok-2',
    )

    jest.spyOn(Linking, 'getInitialURL').mockResolvedValueOnce('memora://reset-password?token=cold-rtok')
    const { getByTestId } = await render(React.createElement(ResetPasswordScreen))

    await waitFor(() => {
      expect(getByTestId('reset-token-input').props.value).toBe('cold-rtok')
    })

    // Warm start event updates token once; duplicate event for same token is ignored
    urlListener?.({ url: 'memora://reset-password?token=warm-rtok' })
    await waitFor(() => {
      expect(getByTestId('reset-token-input').props.value).toBe('warm-rtok')
    })
  })

  it('shows error banner when reset token is expired or invalid', async () => {
    mockSearchParams = { token: 'expired-tok' }
    jest.spyOn(authApi, 'resetPassword').mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: 'invalid_token',
        message: 'This link is invalid or has expired',
      }),
    )

    const { getByTestId } = await render(React.createElement(ResetPasswordScreen))
    await fireEvent.changeText(getByTestId('reset-password-input'), 'newpassword123')
    await fireEvent.changeText(getByTestId('reset-confirm-password-input'), 'newpassword123')
    await fireEvent.press(getByTestId('reset-submit-button'))

    await waitFor(() => {
      expect(getByTestId('reset-error-banner')).toBeTruthy()
    })
  })

  it('resets password without auto-login and navigates to Login', async () => {
    mockSearchParams = { token: 'valid-rtok' }
    const saveTokensSpy = jest.spyOn(tokenStorage, 'saveTokens')
    const resetSpy = jest.spyOn(authApi, 'resetPassword').mockResolvedValueOnce(undefined)

    const { getByTestId } = await render(React.createElement(ResetPasswordScreen))
    await fireEvent.changeText(getByTestId('reset-password-input'), 'newpassword123')
    await fireEvent.changeText(getByTestId('reset-confirm-password-input'), 'newpassword123')
    await fireEvent.press(getByTestId('reset-submit-button'))

    await waitFor(() => {
      expect(resetSpy).toHaveBeenCalledWith({
        token: 'valid-rtok',
        password: 'newpassword123',
      })
      expect(getByTestId('reset-success-title')).toBeTruthy()
    })

    expect(saveTokensSpy).not.toHaveBeenCalled()
    await fireEvent.press(getByTestId('reset-go-login-button'))
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/login')
  })
})
