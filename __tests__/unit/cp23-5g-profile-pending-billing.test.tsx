import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { profileApi } from '@/api/profile.api'
import { pendingBillingStorage } from '@/services/pending-billing'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { BillingPaymentItem, BillingPlanResponse } from '@/types/profile'
import ProfileScreen from '../../app/(tabs)/profile'

const mockPush = jest.fn()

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
    useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

const baseUser: PublicUser = {
  id: 'user-1',
  email: 'learner@example.com',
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
}

const basePlan: BillingPlanResponse = {
  isPremium: false,
  premiumUntil: null,
  trialSecondsLeft: 0,
  price: 99000,
  currency: 'VND',
  days: 30,
  trialSeconds: 600,
  freeDeckLimit: 3,
  paymentEnabled: true,
  sandbox: true,
  payments: [],
}

function makePayment(overrides: Partial<BillingPaymentItem> = {}): BillingPaymentItem {
  return {
    id: 'pay-1',
    txnRef: 'MEMORA123456',
    amount: 99000,
    months: 1,
    days: 30,
    status: 'pending',
    responseCode: null,
    bankCode: null,
    createdAt: '2026-04-01T10:00:00.000Z',
    paidAt: null,
    ...overrides,
  }
}

describe('CP23.5G – Profile UX Cleanup & Pending Billing Recovery', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useAuthStore.setState({
      user: baseUser,
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
    })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({
      profile: {
        ageGroup: 'adult_23_plus',
        level: 'B1',
        targetLevel: 'B2',
        goals: ['work'],
        interests: ['technology'],
        dailyMinutes: 15,
        completedAt: '2026-04-01T10:00:00.000Z',
        skippedAt: null,
      },
    })
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue(null)
    jest.spyOn(pendingBillingStorage, 'savePendingTxnRef').mockResolvedValue(undefined)
    jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef').mockResolvedValue(undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('1. removes duplicate edit buttons in Account Info and Learning Profile cards', async () => {
    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('profile-edit-account-button')).toBeTruthy()
      expect(screen.getByTestId('profile-edit-learning-button')).toBeTruthy()
    })

    expect(screen.getAllByText('Chỉnh sửa')).toHaveLength(2)
    expect(screen.queryByText('Chỉnh sửa tên & múi giờ')).toBeNull()
    expect(screen.queryByText('Chỉnh sửa hồ sơ học tập')).toBeNull()
  })

  it('2. remaining edit CTAs navigate to /profile/edit-account and /profile/learning-profile', async () => {
    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('profile-edit-account-button')).toBeTruthy()
      expect(screen.getByTestId('profile-edit-learning-button')).toBeTruthy()
    })

    await fireEvent.press(screen.getByTestId('profile-edit-account-button'))
    expect(mockPush).toHaveBeenCalledWith('/profile/edit-account')

    await fireEvent.press(screen.getByTestId('profile-edit-learning-button'))
    expect(mockPush).toHaveBeenCalledWith('/profile/learning-profile')
  })

  it('3. tapping "Kiểm tra lại trạng thái" calls profileApi.getPaymentStatus with pending txnRef', async () => {
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue('MEMORA123456')
    const getStatusSpy = jest
      .spyOn(profileApi, 'getPaymentStatus')
      .mockResolvedValueOnce({
        payment: makePayment({ status: 'pending' }),
        access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
      })
      .mockResolvedValueOnce({
        payment: makePayment({ status: 'pending' }),
        access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
      })

    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('billing-pending-retry-button')).toBeTruthy()
    })

    await fireEvent.press(screen.getByTestId('billing-pending-retry-button'))

    await waitFor(() => {
      expect(getStatusSpy).toHaveBeenCalledTimes(2)
      expect(getStatusSpy).toHaveBeenLastCalledWith('MEMORA123456')
    })
  })

  it('4. disables retry button and blocks double taps while checkPendingPayment is in-flight', async () => {
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue('MEMORA123456')
    let resolveSecondCall!: (value: {
      payment: BillingPaymentItem
      access: { isPremium: boolean; premiumUntil: string | null; trialSecondsLeft: number }
    }) => void
    const secondCallPromise = new Promise<{
      payment: BillingPaymentItem
      access: { isPremium: boolean; premiumUntil: string | null; trialSecondsLeft: number }
    }>((resolve) => {
      resolveSecondCall = resolve
    })

    const getStatusSpy = jest
      .spyOn(profileApi, 'getPaymentStatus')
      .mockResolvedValueOnce({
        payment: makePayment({ status: 'pending' }),
        access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
      })
      .mockImplementationOnce(() => secondCallPromise)

    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('billing-pending-retry-button')).toBeTruthy()
    })

    await fireEvent.press(screen.getByTestId('billing-pending-retry-button'))

    await waitFor(() => {
      const btn = screen.getByTestId('billing-pending-retry-button')
      expect(btn.props.accessibilityState).toMatchObject({ disabled: true, busy: true })
    })

    await fireEvent.press(screen.getByTestId('billing-pending-retry-button'))
    expect(getStatusSpy).toHaveBeenCalledTimes(2)

    await act(async () => {
      resolveSecondCall({
        payment: makePayment({ status: 'pending' }),
        access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
      })
    })

    await waitFor(() => {
      const btn = screen.getByTestId('billing-pending-retry-button')
      expect(btn.props.accessibilityState).toMatchObject({ disabled: false, busy: false })
    })
  })

  it('5. keeps txnRef and updates checked-at feedback when backend still returns pending', async () => {
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue('MEMORA123456')
    const clearSpy = jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef')
    jest.spyOn(profileApi, 'getPaymentStatus').mockResolvedValue({
      payment: makePayment({ status: 'pending' }),
      access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
    })

    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('billing-pending-retry-button')).toBeTruthy()
      expect(screen.getByTestId('billing-pending-checked-at')).toBeTruthy()
    })

    expect(clearSpy).not.toHaveBeenCalled()
    expect(screen.getByTestId('billing-pending-checked-at').props.children).toContain(
      'Kiểm tra gần nhất lúc',
    )
  })

  it('6. clears pending storage, updates Premium access, and hides retry button when backend returns paid', async () => {
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue('MEMORA123456')
    const clearSpy = jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef')
    const getPlanSpy = jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    jest
      .spyOn(profileApi, 'getPaymentStatus')
      .mockResolvedValueOnce({
        payment: makePayment({ status: 'pending' }),
        access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
      })
      .mockResolvedValueOnce({
        payment: makePayment({ status: 'paid', paidAt: '2026-04-01T10:02:00.000Z' }),
        access: {
          isPremium: true,
          premiumUntil: '2026-05-01T10:02:00.000Z',
          trialSecondsLeft: 0,
        },
      })

    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('billing-pending-retry-button')).toBeTruthy()
    })

    await fireEvent.press(screen.getByTestId('billing-pending-retry-button'))

    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalledTimes(1)
      expect(useAuthStore.getState().user?.isPremium).toBe(true)
      expect(screen.queryByTestId('billing-pending-retry-button')).toBeNull()
      expect(screen.getByTestId('billing-pending-message').props.children).toContain('thành công')
    })

    expect(getPlanSpy.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it.each([
    { status: 'expired' as const, responseCode: null, expectedSnippet: 'hết hạn' },
    { status: 'failed' as const, responseCode: '99', expectedSnippet: 'không thành công' },
    { status: 'cancelled' as const, responseCode: '24', expectedSnippet: 'đã bị hủy' },
  ])(
    '7. clears pending storage and hides retry button when backend returns $status',
    async ({ status, responseCode, expectedSnippet }) => {
      jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue('MEMORA123456')
      const clearSpy = jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef')
      jest.spyOn(profileApi, 'getPaymentStatus').mockResolvedValueOnce({
        payment: makePayment({ status, responseCode }),
        access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
      })

      const screen = await render(<ProfileScreen />)

      await waitFor(() => {
        expect(clearSpy).toHaveBeenCalledTimes(1)
        expect(screen.queryByTestId('billing-pending-retry-button')).toBeNull()
        expect(screen.getByTestId('billing-pending-message').props.children).toContain(
          expectedSnippet,
        )
      })
    },
  )

  it('8. shows error banner on network failure and allows subsequent retry to succeed', async () => {
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue('MEMORA123456')
    const clearSpy = jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef')
    jest
      .spyOn(profileApi, 'getPaymentStatus')
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: 'NETWORK_ERROR',
          message: 'Mất kết nối mạng',
          isNetworkError: true,
        }),
      )
      .mockResolvedValueOnce({
        payment: makePayment({ status: 'paid' }),
        access: {
          isPremium: true,
          premiumUntil: '2026-05-01T10:02:00.000Z',
          trialSecondsLeft: 0,
        },
      })

    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('billing-pending-retry-button')).toBeTruthy()
      expect(screen.getByTestId('billing-pending-message').props.children).toContain(
        'Không thể kết nối tới máy chủ',
      )
    })

    expect(clearSpy).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByTestId('billing-pending-retry-button'))

    await waitFor(() => {
      expect(clearSpy).toHaveBeenCalledTimes(1)
      expect(screen.queryByTestId('billing-pending-retry-button')).toBeNull()
    })
  })

  it('9. clears stale pending banner and hides retry button when storage has no pending txnRef', async () => {
    const getPendingSpy = jest
      .spyOn(pendingBillingStorage, 'getPendingTxnRef')
      .mockResolvedValueOnce('MEMORA123456')
      .mockResolvedValueOnce(null)

    jest.spyOn(profileApi, 'getPaymentStatus').mockResolvedValueOnce({
      payment: makePayment({ status: 'pending' }),
      access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
    })

    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('billing-pending-retry-button')).toBeTruthy()
    })

    await fireEvent.press(screen.getByTestId('billing-pending-retry-button'))

    await waitFor(() => {
      expect(getPendingSpy).toHaveBeenCalledTimes(2)
      expect(screen.queryByTestId('billing-pending-retry-button')).toBeNull()
      expect(screen.queryByTestId('billing-pending-banner')).toBeNull()
    })
  })

  it('10. preserves ProfileScreen MM:SS trial countdown display', async () => {
    useAuthStore.setState({
      user: { ...baseUser, trialSecondsLeft: 582 },
    })

    const screen = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(screen.getByTestId('premium-status-detail')).toBeTruthy()
    })

    expect(screen.getByTestId('premium-status-detail').props.children).toContain('09:42')
  })
})
