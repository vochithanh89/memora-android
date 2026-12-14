import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { createProfileApi, profileApi } from '@/api/profile.api'
import { tokenStorage } from '@/services/token-storage'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { BillingPlanResponse } from '@/types/profile'
import ProfileScreen from '../../app/(tabs)/profile'
import ChangePasswordScreen from '../../app/profile/change-password'
import EditAccountScreen from '../../app/profile/edit-account'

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
    level: 'B1',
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

describe('CP20 Phase 1 — Edit Account, Change Password & Transaction History', () => {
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

  it('calls POST /v1/me/password via profileApi.changePassword', async () => {
    const client = {
      get: jest.fn(),
      patch: jest.fn(),
      post: jest.fn().mockResolvedValue(undefined),
    } as unknown as ApiClient
    const api = createProfileApi(client)

    await api.changePassword({
      currentPassword: 'oldpassword123',
      newPassword: 'newpassword123',
      refreshToken: 'rt-1',
    })

    expect(client.post).toHaveBeenCalledWith('/v1/me/password', {
      currentPassword: 'oldpassword123',
      newPassword: 'newpassword123',
      refreshToken: 'rt-1',
    })
  })

  describe('Feature A — Edit Account', () => {
    it('displays current name and timezone and updates both without overwriting other fields', async () => {
      const updatedUser = makeUser({ name: 'Lan Anh', timezone: 'Asia/Tokyo', level: 'B1', dailyNewLimit: 20 })
      const updateSpy = jest
        .spyOn(profileApi, 'updateMe')
        .mockResolvedValue({ user: updatedUser })

      const { getByTestId } = await render(<EditAccountScreen />)

      expect(getByTestId('edit-account-name-input').props.value).toBe('Minh Anh')
      expect(getByTestId('edit-account-timezone-input').props.value).toBe('Asia/Ho_Chi_Minh')
      expect(getByTestId('edit-account-current-timezone').props.children).toContain('Asia/Ho_Chi_Minh')

      await fireEvent.changeText(getByTestId('edit-account-name-input'), '  Lan Anh  ')
      await fireEvent.changeText(getByTestId('edit-account-timezone-input'), 'Asia/Tokyo')
      await fireEvent.press(getByTestId('edit-account-save-button'))

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith({
          name: 'Lan Anh',
          timezone: 'Asia/Tokyo',
        })
        expect(useAuthStore.getState().user?.name).toBe('Lan Anh')
        expect(useAuthStore.getState().user?.timezone).toBe('Asia/Tokyo')
        expect(useAuthStore.getState().user?.level).toBe('B1')
        expect(useAuthStore.getState().user?.dailyNewLimit).toBe(20)
        expect(getByTestId('edit-account-submit-success')).toBeTruthy()
      })
    })

    it('validates empty/too-long name and invalid IANA timezone without calling API', async () => {
      const updateSpy = jest.spyOn(profileApi, 'updateMe')
      const { getByTestId, getByText } = await render(<EditAccountScreen />)

      await fireEvent.changeText(getByTestId('edit-account-name-input'), '   ')
      await fireEvent.changeText(getByTestId('edit-account-timezone-input'), 'Invalid/Timezone')
      await fireEvent.press(getByTestId('edit-account-save-button'))

      expect(getByText('Vui lòng nhập tên hiển thị.')).toBeTruthy()
      expect(getByText('Múi giờ IANA không hợp lệ (ví dụ: Asia/Ho_Chi_Minh).')).toBeTruthy()

      await fireEvent.changeText(getByTestId('edit-account-name-input'), 'a'.repeat(101))
      await fireEvent.changeText(getByTestId('edit-account-timezone-input'), 'Asia/Ho_Chi_Minh')
      await fireEvent.press(getByTestId('edit-account-save-button'))

      expect(getByText('Tên hiển thị tối đa 100 ký tự.')).toBeTruthy()
      expect(updateSpy).not.toHaveBeenCalled()
    })

    it('preserves entered form data when PATCH /v1/me fails', async () => {
      jest
        .spyOn(profileApi, 'updateMe')
        .mockRejectedValueOnce(new ApiError({ status: 500, code: 'server_error', message: 'Lỗi máy chủ' }))

      const { getByTestId, getByText } = await render(<EditAccountScreen />)
      await fireEvent.changeText(getByTestId('edit-account-name-input'), 'Tên mới')
      await fireEvent.changeText(getByTestId('edit-account-timezone-input'), 'Europe/London')
      await fireEvent.press(getByTestId('edit-account-save-button'))

      await waitFor(() => {
        expect(getByTestId('edit-account-submit-error')).toBeTruthy()
        expect(getByText('Lỗi máy chủ')).toBeTruthy()
      })
      expect(getByTestId('edit-account-name-input').props.value).toBe('Tên mới')
      expect(getByTestId('edit-account-timezone-input').props.value).toBe('Europe/London')
      expect(useAuthStore.getState().user?.name).toBe('Minh Anh')
    })
  })

  describe('Feature B — Change Password', () => {
    it('sends currentPassword and refreshToken from tokenStorage, clears inputs, and preserves session', async () => {
      jest.spyOn(tokenStorage, 'getRefreshToken').mockResolvedValue('refresh-token-device-1')
      const clearSpy = jest.spyOn(tokenStorage, 'clearTokens')
      const logoutSpy = jest.fn()
      useAuthStore.setState({ logout: logoutSpy })

      const changeSpy = jest.spyOn(profileApi, 'changePassword').mockResolvedValue(undefined)

      const { getByTestId } = await render(<ChangePasswordScreen />)
      await fireEvent.changeText(getByTestId('change-password-current-input'), 'oldpass123')
      await fireEvent.changeText(getByTestId('change-password-new-input'), 'newpass123')
      await fireEvent.changeText(getByTestId('change-password-confirm-input'), 'newpass123')
      await fireEvent.press(getByTestId('change-password-submit-button'))

      await waitFor(() => {
        expect(changeSpy).toHaveBeenCalledWith({
          currentPassword: 'oldpass123',
          newPassword: 'newpass123',
          refreshToken: 'refresh-token-device-1',
        })
        expect(getByTestId('change-password-submit-success')).toBeTruthy()
      })

      expect(getByTestId('change-password-current-input').props.value).toBe('')
      expect(getByTestId('change-password-new-input').props.value).toBe('')
      expect(getByTestId('change-password-confirm-input').props.value).toBe('')
      expect(clearSpy).not.toHaveBeenCalled()
      expect(logoutSpy).not.toHaveBeenCalled()
      expect(useAuthStore.getState().isAuthenticated).toBe(true)
    })

    it('supports first-time password setup when hasPassword is false', async () => {
      useAuthStore.setState({ user: makeUser({ hasPassword: false, googleLinked: true }) })
      jest.spyOn(tokenStorage, 'getRefreshToken').mockResolvedValue('rt-google-1')
      const changeSpy = jest.spyOn(profileApi, 'changePassword').mockResolvedValue(undefined)

      const { getByTestId, queryByTestId } = await render(<ChangePasswordScreen />)
      expect(queryByTestId('change-password-current-input')).toBeNull()

      await fireEvent.changeText(getByTestId('change-password-new-input'), 'firstpass123')
      await fireEvent.changeText(getByTestId('change-password-confirm-input'), 'firstpass123')
      await fireEvent.press(getByTestId('change-password-submit-button'))

      await waitFor(() => {
        expect(changeSpy).toHaveBeenCalledWith({
          newPassword: 'firstpass123',
          refreshToken: 'rt-google-1',
        })
        expect(getByTestId('change-password-submit-success')).toBeTruthy()
      })
    })

    it('validates password length (8..128) and confirmation match', async () => {
      const changeSpy = jest.spyOn(profileApi, 'changePassword')
      const { getByTestId, getByText } = await render(<ChangePasswordScreen />)

      await fireEvent.changeText(getByTestId('change-password-current-input'), 'oldpass123')
      await fireEvent.changeText(getByTestId('change-password-new-input'), 'short')
      await fireEvent.changeText(getByTestId('change-password-confirm-input'), 'mismatch')
      await fireEvent.press(getByTestId('change-password-submit-button'))

      expect(getByText('Mật khẩu mới phải có ít nhất 8 ký tự.')).toBeTruthy()
      expect(getByText('Mật khẩu xác nhận không khớp.')).toBeTruthy()

      await fireEvent.changeText(getByTestId('change-password-new-input'), 'a'.repeat(129))
      await fireEvent.changeText(getByTestId('change-password-confirm-input'), 'a'.repeat(129))
      await fireEvent.press(getByTestId('change-password-submit-button'))

      expect(getByText('Mật khẩu mới tối đa 128 ký tự.')).toBeTruthy()
      expect(changeSpy).not.toHaveBeenCalled()
    })

    it('handles 400 invalid_current_password and network/timeout without logging out', async () => {
      jest.spyOn(tokenStorage, 'getRefreshToken').mockResolvedValue('rt-1')
      jest
        .spyOn(profileApi, 'changePassword')
        .mockRejectedValueOnce(
          new ApiError({
            status: 400,
            code: 'invalid_current_password',
            message: 'Current password is incorrect',
          }),
        )
        .mockRejectedValueOnce(
          new ApiError({
            status: 0,
            code: 'TIMEOUT',
            message: 'Timed out',
            isTimeout: true,
          }),
        )

      const { getByTestId, getByText } = await render(<ChangePasswordScreen />)
      await fireEvent.changeText(getByTestId('change-password-current-input'), 'wrongpass')
      await fireEvent.changeText(getByTestId('change-password-new-input'), 'newpass123')
      await fireEvent.changeText(getByTestId('change-password-confirm-input'), 'newpass123')
      await fireEvent.press(getByTestId('change-password-submit-button'))

      await waitFor(() => {
        expect(getByText('Mật khẩu hiện tại không đúng.')).toBeTruthy()
      })
      expect(useAuthStore.getState().isAuthenticated).toBe(true)

      await fireEvent.press(getByTestId('change-password-submit-button'))
      await waitFor(() => {
        expect(getByText(/kết nối Internet ổn định/)).toBeTruthy()
      })
      expect(getByTestId('change-password-new-input').props.value).toBe('newpass123')
    })

    it('prevents double-submit when changePassword request is in flight', async () => {
      jest.spyOn(tokenStorage, 'getRefreshToken').mockResolvedValue('rt-1')
      let resolveReq!: () => void
      const changeSpy = jest.spyOn(profileApi, 'changePassword').mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolveReq = resolve
          }),
      )

      const { getByTestId } = await render(<ChangePasswordScreen />)
      await fireEvent.changeText(getByTestId('change-password-current-input'), 'oldpass123')
      await fireEvent.changeText(getByTestId('change-password-new-input'), 'newpass123')
      await fireEvent.changeText(getByTestId('change-password-confirm-input'), 'newpass123')

      await fireEvent.press(getByTestId('change-password-submit-button'))
      await fireEvent.press(getByTestId('change-password-submit-button'))
      expect(changeSpy).toHaveBeenCalledTimes(1)

      resolveReq()
      await waitFor(() => expect(getByTestId('change-password-submit-success')).toBeTruthy())
    })
  })

  describe('Feature C — Transaction History in ProfileScreen', () => {
    it('renders EmptyState when user has no payments', async () => {
      jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: makeUser() })
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
      jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(makeBillingPlan({ payments: [] }))

      const { getByTestId } = await render(<ProfileScreen />)
      await waitFor(() => expect(getByTestId('billing-history-empty')).toBeTruthy())
    })

    it('renders payment list with VND amount, dates, status badges, and nullable optional fields', async () => {
      jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: makeUser() })
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })
      jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(
        makeBillingPlan({
          payments: [
            {
              id: 'pay-1',
              txnRef: 'MEM123456',
              amount: 99000,
              months: 1,
              days: 30,
              status: 'paid',
              responseCode: '00',
              bankCode: 'NCB',
              createdAt: '2026-12-01T10:00:00.000Z',
              paidAt: '2026-12-01T10:02:00.000Z',
            },
            {
              id: 'pay-2',
              txnRef: 'MEM999999',
              amount: 99000,
              months: 1,
              days: 30,
              status: 'failed',
              responseCode: null,
              bankCode: null,
              createdAt: '2026-11-20T08:00:00.000Z',
              paidAt: null,
            },
          ],
        }),
      )

      const { getByTestId, getByText, getAllByText } = await render(<ProfileScreen />)
      await waitFor(() => {
        expect(getByTestId('billing-payment-item-pay-1')).toBeTruthy()
        expect(getByTestId('billing-payment-item-pay-2')).toBeTruthy()
      })

      expect(getByText('MEM123456')).toBeTruthy()
      expect(getByText('MEM999999')).toBeTruthy()
      expect(getByText('Thành công')).toBeTruthy()
      expect(getByText('Thất bại')).toBeTruthy()
      expect(getByText('NCB')).toBeTruthy()
      expect(getAllByText('99.000 đ')).toHaveLength(2)
    })
  })
})
