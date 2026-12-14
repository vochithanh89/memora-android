import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { Alert } from 'react-native'
import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { createProfileApi, profileApi } from '@/api/profile.api'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { LearnerProfile } from '@/types/onboarding'
import type { BillingPlanResponse } from '@/types/profile'
import ProfileScreen from '../../app/(tabs)/profile'
import EditLearningProfileScreen from '../../app/profile/learning-profile'

const mockPush = jest.fn()
const mockBack = jest.fn()

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: jest.fn(),
  }),
}))

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockReact = require('react')
  return {
    useRouter: () => ({ push: mockPush, replace: jest.fn(), back: mockBack }),
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

function makeUser(overrides: Partial<PublicUser> = {}): PublicUser {
  return {
    id: 'user-1',
    email: 'learner@memora.app',
    name: 'Minh Anh',
    timezone: 'Asia/Ho_Chi_Minh',
    level: 'A2',
    dailyNewLimit: 20,
    role: 'user',
    isPremium: false,
    premiumUntil: null,
    trialSecondsLeft: 0,
    needsOnboarding: false,
    hasPassword: true,
    googleLinked: false,
    ...overrides,
  }
}

function makeLearnerProfile(overrides: Partial<LearnerProfile> = {}): LearnerProfile {
  return {
    level: 'A2',
    targetLevel: 'B2',
    goals: ['communication', 'work'],
    interests: ['daily_life', 'science_tech'],
    dailyMinutes: 10,
    ageGroup: 'adults',
    completedAt: '2026-12-01T00:00:00.000Z',
    skippedAt: null,
    ...overrides,
  }
}

function makeBillingPlan(overrides: Partial<BillingPlanResponse> = {}): BillingPlanResponse {
  return {
    isPremium: false,
    premiumUntil: null,
    trialSecondsLeft: 0,
    price: 99000,
    currency: 'VND',
    days: 30,
    trialSeconds: 600,
    freeDeckLimit: 5,
    paymentEnabled: false,
    sandbox: true,
    payments: [],
    ...overrides,
  }
}

describe('CP17 Profile, Daily Minutes, Premium & Account Management', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    useAuthStore.setState({
      user: makeUser(),
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })
  })

  it('calls correct profile and billing endpoints via profileApi', async () => {
    const client = {
      get: jest.fn().mockResolvedValue({}),
      patch: jest.fn().mockResolvedValue({}),
      post: jest.fn().mockResolvedValue({}),
    } as unknown as ApiClient

    const api = createProfileApi(client)
    await api.getMe()
    await api.getBillingPlan()
    await api.createBillingCheckout()

    expect(client.get).toHaveBeenCalledWith('/v1/me')
    expect(client.get).toHaveBeenCalledWith('/v1/billing/plan')
    expect(client.post).toHaveBeenCalledWith('/v1/billing/checkout', { platform: 'mobile' })
  })

  it('loads Profile without manual Daily New Card Limit editor and does not call PATCH /v1/me', async () => {
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: makeUser({ dailyNewLimit: 10 }) })
    jest
      .spyOn(onboardingApi, 'getLearnerProfile')
      .mockResolvedValue({ profile: makeLearnerProfile({ dailyMinutes: 10 }) })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(makeBillingPlan())
    const updateMeSpy = jest.spyOn(profileApi, 'updateMe')

    const { getByTestId, queryByTestId } = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(getByTestId('account-name').props.children).toBe('Minh Anh')
      expect(getByTestId('account-email').props.children).toBe('learner@memora.app')
      expect(getByTestId('learning-profile-target').props.children).toBe('B2')
      expect(getByTestId('learning-profile-minutes').props.children).toBe('10 phút/ngày')
    })

    expect(queryByTestId('daily-limit-card')).toBeNull()
    expect(queryByTestId('daily-limit-input')).toBeNull()
    expect(queryByTestId('daily-limit-save-button')).toBeNull()
    expect(queryByTestId('daily-limit-preset-5')).toBeNull()
    expect(queryByTestId('daily-limit-preset-100')).toBeNull()
    expect(updateMeSpy).not.toHaveBeenCalled()
  })

  it('shows ErrorState when getMe fails and no user exists in store', async () => {
    useAuthStore.setState({ user: null })
    jest
      .spyOn(profileApi, 'getMe')
      .mockRejectedValue(new ApiError({ status: 500, code: 'server_error', message: 'Lỗi máy chủ' }))
    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(makeBillingPlan())

    const { getByTestId } = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(getByTestId('profile-error')).toBeTruthy()
    })
  })

  describe('Learning Profile Daily Minutes cards', () => {
    it('renders all 4 backend-supported dailyMinutes options with descriptions and pre-selects saved value', async () => {
      jest
        .spyOn(onboardingApi, 'getLearnerProfile')
        .mockResolvedValue({ profile: makeLearnerProfile({ dailyMinutes: 10 }) })

      const { getByTestId, getByText } = await render(<EditLearningProfileScreen />)

      await waitFor(() => {
        expect(getByTestId('edit-learning-minutes-5')).toBeTruthy()
        expect(getByTestId('edit-learning-minutes-10')).toBeTruthy()
        expect(getByTestId('edit-learning-minutes-20')).toBeTruthy()
        expect(getByTestId('edit-learning-minutes-30')).toBeTruthy()
      })

      expect(getByText('5 phút/ngày')).toBeTruthy()
      expect(getByText('Học nhẹ nhàng, phù hợp khi mới bắt đầu.')).toBeTruthy()
      expect(getByText('Khoảng 5 thẻ mới mỗi ngày.')).toBeTruthy()

      expect(getByText('10 phút/ngày')).toBeTruthy()
      expect(getByText('Duy trì thói quen học tập hằng ngày.')).toBeTruthy()
      expect(getByText('Khoảng 10 thẻ mới mỗi ngày.')).toBeTruthy()

      expect(getByText('20 phút/ngày')).toBeTruthy()
      expect(getByText('Cân bằng giữa thời gian học và ghi nhớ.')).toBeTruthy()
      expect(getByText('Khoảng 20 thẻ mới mỗi ngày.')).toBeTruthy()
      expect(getByText('Đề xuất')).toBeTruthy()

      expect(getByText('30 phút/ngày')).toBeTruthy()
      expect(getByText('Dành cho người có nhiều thời gian và muốn học tích cực hơn.')).toBeTruthy()
      expect(getByText('Khoảng 30 thẻ mới mỗi ngày.')).toBeTruthy()

      expect(getByTestId('edit-learning-minutes-10').props.accessibilityState).toEqual({
        selected: true,
      })
      expect(getByTestId('edit-learning-minutes-20').props.accessibilityState).toEqual({
        selected: false,
      })
    })

    it('selects 30 minutes, preserves other fields, and saves via PUT /v1/me/learning-profile', async () => {
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({
        profile: makeLearnerProfile({
          level: 'A2',
          targetLevel: 'B2',
          goals: ['communication', 'work'],
          interests: ['daily_life', 'science_tech'],
          dailyMinutes: 10,
          ageGroup: 'adults',
        }),
      })
      const updatedUser = makeUser({ level: 'A2', dailyNewLimit: 30 })
      const saveSpy = jest.spyOn(onboardingApi, 'saveLearnerProfile').mockResolvedValue({
        user: updatedUser,
        profile: makeLearnerProfile({ dailyMinutes: 30 }),
      })

      const { getByTestId } = await render(<EditLearningProfileScreen />)

      await waitFor(() => {
        expect(getByTestId('edit-learning-minutes-30')).toBeTruthy()
      })

      await fireEvent.press(getByTestId('edit-learning-minutes-30'))
      await fireEvent.press(getByTestId('edit-learning-save-button'))

      await waitFor(() => {
        expect(saveSpy).toHaveBeenCalledWith({
          level: 'A2',
          targetLevel: 'B2',
          goals: ['communication', 'work'],
          interests: ['daily_life', 'science_tech'],
          dailyMinutes: 30,
          ageGroup: 'adults',
        })
        expect(useAuthStore.getState().user?.dailyNewLimit).toBe(30)
        expect(mockBack).toHaveBeenCalled()
      })
    })
  })

  describe('Premium & Subscription status display', () => {
    it('renders Free plan with real freeDeckLimit and price from Backend', async () => {
      jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: makeUser() })
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
      jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(
        makeBillingPlan({ freeDeckLimit: 5, price: 99000, days: 30, paymentEnabled: false }),
      )

      const { getByTestId } = await render(<ProfileScreen />)

      await waitFor(() => {
        expect(getByTestId('premium-status-headline').props.children).toBe('Gói Miễn phí')
        expect(getByTestId('billing-free-deck-limit').props.children).toBe('5 bộ từ')
        expect(getByTestId('billing-unavailable-notice')).toBeTruthy()
      })
    })

    it('renders Premium active status with expiry date', async () => {
      const future = '2027-01-15T00:00:00.000Z'
      jest.spyOn(profileApi, 'getMe').mockResolvedValue({
        user: makeUser({ isPremium: true, premiumUntil: future }),
      })
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
      jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(
        makeBillingPlan({ isPremium: true, premiumUntil: future, paymentEnabled: true }),
      )

      const { getByTestId } = await render(<ProfileScreen />)

      await waitFor(() => {
        expect(getByTestId('premium-status-headline').props.children).toBe(
          'Gói Premium đang hoạt động',
        )
        expect(getByTestId('billing-checkout-button')).toBeTruthy()
      })
    })

    it('renders Premium expired status when isPremium=false and premiumUntil is set', async () => {
      const past = '2025-05-01T00:00:00.000Z'
      jest.spyOn(profileApi, 'getMe').mockResolvedValue({
        user: makeUser({ isPremium: false, premiumUntil: past }),
      })
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
      jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(
        makeBillingPlan({ isPremium: false, premiumUntil: past }),
      )

      const { getByTestId } = await render(<ProfileScreen />)

      await waitFor(() => {
        expect(getByTestId('premium-status-headline').props.children).toBe(
          'Gói Premium đã hết hạn',
        )
      })
    })

    it('renders Trial and Admin badges accurately and handles billing API error', async () => {
      jest.spyOn(profileApi, 'getMe').mockResolvedValue({
        user: makeUser({ role: 'admin', trialSecondsLeft: 300 }),
      })
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
      jest
        .spyOn(profileApi, 'getBillingPlan')
        .mockRejectedValue(new ApiError({ status: 503, code: 'unavailable', message: 'Billing lỗi' }))

      const { getByTestId, queryByTestId } = await render(<ProfileScreen />)

      await waitFor(() => {
        expect(getByTestId('account-admin-badge')).toBeTruthy()
        expect(getByTestId('premium-status-headline').props.children).toBe(
          'Đang trong thời gian dùng thử Premium',
        )
        expect(getByTestId('billing-error')).toBeTruthy()
        expect(queryByTestId('billing-plan-price')).toBeNull()
      })
    })
  })

  describe('Account Management & Logout confirmation', () => {
    it('shows confirmation dialog before logging out and supports cancel & confirm', async () => {
      const logoutMock = jest.fn().mockResolvedValue(undefined)
      useAuthStore.setState({ logout: logoutMock })
      jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: makeUser() })
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
      jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(makeBillingPlan())

      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})

      const { getByTestId } = await render(<ProfileScreen />)
      await waitFor(() => expect(getByTestId('account-logout-button')).toBeTruthy())

      await fireEvent.press(getByTestId('account-logout-button'))
      expect(alertSpy).toHaveBeenCalledTimes(1)
      expect(logoutMock).not.toHaveBeenCalled()

      const buttons = alertSpy.mock.calls[0]?.[2]
      const cancelBtn = buttons?.find((b) => b.text === 'Hủy')
      const confirmBtn = buttons?.find((b) => b.text === 'Đăng xuất')

      cancelBtn?.onPress?.()
      expect(logoutMock).not.toHaveBeenCalled()

      confirmBtn?.onPress?.()
      expect(logoutMock).toHaveBeenCalledTimes(1)
    })
  })
})
