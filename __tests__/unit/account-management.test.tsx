import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { Alert } from 'react-native'
import { authApi } from '@/api/auth.api'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { profileApi } from '@/api/profile.api'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import LoginScreen from '../../app/(auth)/login'
import AccountHomeScreen from '../../app/(tabs)/profile'

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
  isSuccessResponse: jest.fn(() => false),
  isCancelledResponse: jest.fn(() => false),
  isErrorWithCode: jest.fn(() => false),
}))

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockReact = require('react')
  return {
    useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
    Link: 'Text',
  }
})

const mockUser: PublicUser = {
  id: '00000000-0000-0000-0000-000000000010',
  email: 'learner@example.com',
  name: 'Minh Learner',
  timezone: 'Asia/Ho_Chi_Minh',
  level: 'B1',
  dailyNewLimit: 20,
  role: 'user',
  isPremium: false,
  premiumUntil: null,
  trialSecondsLeft: 600,
  needsOnboarding: false,
  hasPassword: true,
  googleLinked: false,
}

describe('Resend Verification Cooldown & Account Status', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      isInitialized: true,
    })
  })

  it('enforces resend verification cooldown on LoginScreen after email_not_verified', async () => {
    useAuthStore.setState({
      login: jest.fn().mockRejectedValueOnce(
        new ApiError({
          status: 403,
          code: 'email_not_verified',
          message: 'Please verify your email',
        }),
      ),
    })

    let resolveResend!: () => void
    const resendSpy = jest.spyOn(authApi, 'resendVerification').mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveResend = resolve
        }),
    )

    const { getByTestId } = await render(React.createElement(LoginScreen))
    await fireEvent.changeText(getByTestId('login-email-input'), 'unverified@example.com')
    await fireEvent.changeText(getByTestId('login-password-input'), 'password123')
    await fireEvent.press(getByTestId('login-submit-button'))

    await waitFor(() => {
      expect(getByTestId('login-resend-verification')).toBeTruthy()
    })

    await fireEvent.press(getByTestId('login-resend-verification'))
    await fireEvent.press(getByTestId('login-resend-verification'))
    expect(resendSpy).toHaveBeenCalledTimes(1)
    expect(resendSpy).toHaveBeenCalledWith({
      email: 'unverified@example.com',
      platform: 'mobile',
    })

    resolveResend()
    await waitFor(() => {
      expect(getByTestId('login-status-banner')).toBeTruthy()
    })
  })

  it('displays Account Status from /v1/me without fabricating emailVerifiedAt', async () => {
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: mockUser })
    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue({
      isPremium: false,
      premiumUntil: null,
      trialSecondsLeft: 600,
      price: 99000,
      currency: 'VND',
      days: 30,
      trialSeconds: 600,
      freeDeckLimit: 5,
      paymentEnabled: false,
      sandbox: true,
      payments: [],
    })

    useAuthStore.setState({
      user: mockUser,
      isAuthenticated: true,
      isInitialized: true,
    })

    const { getByTestId, queryByTestId } = await render(React.createElement(AccountHomeScreen))

    await waitFor(() => {
      expect(getByTestId('account-name').props.children).toBe('Minh Learner')
      expect(getByTestId('account-email').props.children).toBe('learner@example.com')
      expect(getByTestId('account-role').props.children).toBe('Học viên')
      expect(queryByTestId('account-email-verification')).toBeNull()
    })
  })

  it('triggers logout from AccountHomeScreen after confirmation', async () => {
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: mockUser })
    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue({
      isPremium: false,
      premiumUntil: null,
      trialSecondsLeft: 600,
      price: 99000,
      currency: 'VND',
      days: 30,
      trialSeconds: 600,
      freeDeckLimit: 5,
      paymentEnabled: false,
      sandbox: true,
      payments: [],
    })
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})

    const logoutSpy = jest.fn().mockResolvedValue(undefined)
    useAuthStore.setState({
      user: mockUser,
      isAuthenticated: true,
      isInitialized: true,
      logout: logoutSpy,
    })

    const { getByTestId } = await render(React.createElement(AccountHomeScreen))
    await fireEvent.press(getByTestId('account-logout-button'))
    expect(alertSpy).toHaveBeenCalledTimes(1)
    const buttons = alertSpy.mock.calls[0]?.[2]
    buttons?.find((b) => b.text === 'Đăng xuất')?.onPress?.()
    expect(logoutSpy).toHaveBeenCalledTimes(1)
  })
})
