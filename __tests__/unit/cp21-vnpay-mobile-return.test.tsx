import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as Linking from 'expo-linking'
import React from 'react'
import { AppState, Linking as RNLinking } from 'react-native'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { profileApi } from '@/api/profile.api'
import {
  buildBillingCallbackKey,
  createUrlDeduplicator,
  parseBillingReturnParams,
} from '@/features/billing/deep-link'
import type { OfflineStorageAdapter } from '@/services/offline-cache'
import {
  createPendingBillingStorage,
  pendingBillingStorage,
} from '@/services/pending-billing'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { BillingPaymentItem, BillingPlanResponse } from '@/types/profile'
import ProfileScreen from '../../app/(tabs)/profile'
import BillingReturnScreen from '../../app/billing/return'

const mockReplace = jest.fn()
const mockPush = jest.fn()
let mockSearchParams: Record<string, string | string[] | undefined> = {}
let mockColorScheme: 'light' | 'dark' = 'light'

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: mockColorScheme,
    toggleColorScheme: jest.fn(),
  }),
}))

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockReact = require('react')
  return {
    useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
    useLocalSearchParams: () => mockSearchParams,
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn().mockResolvedValue(null),
  parse: jest.fn((raw: string) => {
    const parsed = new URL(raw)
    return {
      hostname: parsed.hostname,
      path: parsed.pathname.replace(/^\//, ''),
      queryParams: Object.fromEntries(parsed.searchParams),
    }
  }),
}))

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
    txnRef: 'MEM123456',
    amount: 99000,
    months: 1,
    days: 30,
    status: 'paid',
    responseCode: '00',
    bankCode: 'NCB',
    createdAt: '2026-12-12T10:00:00Z',
    paidAt: '2026-12-12T10:01:00Z',
    ...overrides,
  }
}

describe('CP21 Phase 1 — VNPay Mobile Return', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockReplace.mockReset()
    mockPush.mockReset()
    mockSearchParams = {}
    mockColorScheme = 'light'
    ;(Linking.getInitialURL as jest.Mock).mockResolvedValue(null)
    useAuthStore.setState({
      user: baseUser,
      isAuthenticated: true,
      isInitialized: true,
      sessionStatus: 'verified',
    })
  })

  it('2 & 3. Parses memora://billing/return deep link and deduplicates duplicate callbacks', () => {
    const url =
      'memora://billing/return?vnp_TxnRef=MEM123456&vnp_Amount=9900000&vnp_ResponseCode=00&vnp_SecureHash=abc123'
    const parsed = parseBillingReturnParams(url)
    expect(parsed).toEqual({
      vnp_TxnRef: 'MEM123456',
      vnp_Amount: '9900000',
      vnp_ResponseCode: '00',
      vnp_SecureHash: 'abc123',
    })
    expect(parseBillingReturnParams('memora://verify-email?token=abc')).toBeNull()

    const dedup = createUrlDeduplicator()
    const key = buildBillingCallbackKey(parsed!)
    expect(dedup.markIfNew(key)).toBe(true)
    expect(dedup.markIfNew(key)).toBe(false)
  })

  it('13. Persists pending txnRef across app termination without storing VNPay signatures', async () => {
    const store = new Map<string, string>()
    const adapter: OfflineStorageAdapter = {
      read: async (k) => store.get(k) ?? null,
      write: async (k, v) => {
        store.set(k, v)
      },
      remove: async (k) => {
        store.delete(k)
      },
    }

    const storage1 = createPendingBillingStorage(adapter)
    await storage1.savePendingTxnRef('MEM999')

    // Simulate fresh app process with same backing adapter
    const storage2 = createPendingBillingStorage(adapter)
    expect(await storage2.getPendingTxnRef()).toBe('MEM999')
    expect(Array.from(store.values())[0]).not.toContain('vnp_SecureHash')

    await storage2.clearPendingTxnRef()
    expect(await storage2.getPendingTxnRef()).toBeNull()
  })

  it('1. Mobile checkout sends platform: "mobile", persists txnRef, and opens external browser', async () => {
    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({
      profile: {
        level: 'B1',
        targetLevel: 'B2',
        goals: [],
        dailyMinutes: 10,
        interests: [],
        ageGroup: null,
        completedAt: null,
        skippedAt: null,
      },
    })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: baseUser })
    const checkoutSpy = jest.spyOn(profileApi, 'createBillingCheckout').mockResolvedValue({
      paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=MEM123456',
      txnRef: 'MEM123456',
    })
    const saveSpy = jest.spyOn(pendingBillingStorage, 'savePendingTxnRef').mockResolvedValue()
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue(null)
    const openUrlSpy = jest.spyOn(RNLinking, 'openURL').mockResolvedValue()

    const { getByTestId } = await render(<ProfileScreen />)
    await waitFor(() => expect(getByTestId('billing-checkout-button')).toBeTruthy())

    fireEvent.press(getByTestId('billing-checkout-button'))

    await waitFor(() => {
      expect(checkoutSpy).toHaveBeenCalledWith({ platform: 'mobile' })
      expect(saveSpy).toHaveBeenCalledWith('MEM123456')
      expect(openUrlSpy).toHaveBeenCalledWith(
        'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=MEM123456',
      )
    })
  })

  it('4 & 6 & 14. Cold-start callback verifies with Backend once, syncs Premium, and clears pending txnRef', async () => {
    ;(Linking.getInitialURL as jest.Mock).mockResolvedValue(
      'memora://billing/return?vnp_TxnRef=MEM123456&vnp_SecureHash=sig123&vnp_ResponseCode=00',
    )

    const verifySpy = jest.spyOn(profileApi, 'verifyVnpayReturn').mockResolvedValue({
      payment: makePayment({ status: 'paid' }),
      access: {
        isPremium: true,
        premiumUntil: '2027-01-11T10:01:00Z',
        trialSecondsLeft: 0,
      },
    })
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({
      user: { ...baseUser, isPremium: true, premiumUntil: '2027-01-11T10:01:00Z' },
    })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue({
      ...basePlan,
      isPremium: true,
      premiumUntil: '2027-01-11T10:01:00Z',
    })
    const clearSpy = jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef').mockResolvedValue()

    const { getByTestId, rerender } = await render(<BillingReturnScreen />)

    await waitFor(() => {
      expect(getByTestId('billing-return-paid')).toBeTruthy()
    })
    expect(verifySpy).toHaveBeenCalledTimes(1)
    expect(clearSpy).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().user?.isPremium).toBe(true)

    // Re-render with identical callback does not duplicate verification
    await rerender(<BillingReturnScreen />)
    expect(verifySpy).toHaveBeenCalledTimes(1)
  })

  it('5 & 8. Warm-start callback with responseCode=24 shows Cancelled state and clears pending txnRef', async () => {
    mockSearchParams = {
      vnp_TxnRef: 'MEM123456',
      vnp_SecureHash: 'sig24',
      vnp_ResponseCode: '24',
    }
    jest.spyOn(profileApi, 'verifyVnpayReturn').mockResolvedValue({
      payment: makePayment({ status: 'failed', responseCode: '24', paidAt: null }),
      access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
    })
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: baseUser })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    const clearSpy = jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef').mockResolvedValue()

    const { getByTestId } = await render(<BillingReturnScreen />)
    await waitFor(() => expect(getByTestId('billing-return-cancelled')).toBeTruthy())
    expect(clearSpy).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().user?.isPremium).toBe(false)
  })

  it('7. Failed payment shows Failed state without granting Premium', async () => {
    mockSearchParams = {
      vnp_TxnRef: 'MEM123456',
      vnp_SecureHash: 'sig99',
      vnp_ResponseCode: '12',
    }
    jest.spyOn(profileApi, 'verifyVnpayReturn').mockResolvedValue({
      payment: makePayment({ status: 'failed', responseCode: '12', paidAt: null }),
      access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
    })
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: baseUser })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef').mockResolvedValue()

    const { getByTestId } = await render(<BillingReturnScreen />)
    await waitFor(() => expect(getByTestId('billing-return-failed')).toBeTruthy())
    expect(useAuthStore.getState().user?.isPremium).toBe(false)
  })

  it('9. Pending payment keeps pending txnRef and Retry queries getPaymentStatus until paid', async () => {
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue('MEMPENDING1')
    const statusSpy = jest
      .spyOn(profileApi, 'getPaymentStatus')
      .mockResolvedValueOnce({
        payment: makePayment({ txnRef: 'MEMPENDING1', status: 'pending', responseCode: null, paidAt: null }),
        access: { isPremium: false, premiumUntil: null, trialSecondsLeft: 0 },
      })
      .mockResolvedValueOnce({
        payment: makePayment({ txnRef: 'MEMPENDING1', status: 'paid' }),
        access: { isPremium: true, premiumUntil: '2027-01-11T10:01:00Z', trialSecondsLeft: 0 },
      })
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({
      user: { ...baseUser, isPremium: true, premiumUntil: '2027-01-11T10:01:00Z' },
    })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    const clearSpy = jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef').mockResolvedValue()

    const { getByTestId } = await render(<BillingReturnScreen />)
    await waitFor(() => expect(getByTestId('billing-return-pending')).toBeTruthy())
    expect(clearSpy).not.toHaveBeenCalled()

    fireEvent.press(getByTestId('billing-return-retry-button'))
    await waitFor(() => expect(getByTestId('billing-return-paid')).toBeTruthy())
    expect(statusSpy).toHaveBeenCalledTimes(2)
    expect(clearSpy).toHaveBeenCalledTimes(1)
  })

  it('10. Missing/invalid callback parameters without pending txnRef shows invalid state', async () => {
    jest.spyOn(pendingBillingStorage, 'getPendingTxnRef').mockResolvedValue(null)
    const { getByTestId } = await render(<BillingReturnScreen />)
    await waitFor(() => expect(getByTestId('billing-return-invalid')).toBeTruthy())
  })

  it('11. Network failure preserves authenticated session and supports Retry', async () => {
    mockSearchParams = { vnp_TxnRef: 'MEMNET1', vnp_SecureHash: 'signet' }
    const netErr = new ApiError({
      status: 0,
      code: 'network_error',
      message: 'Mất kết nối mạng.',
      isNetworkError: true,
    })

    jest
      .spyOn(profileApi, 'verifyVnpayReturn')
      .mockRejectedValueOnce(netErr)
      .mockResolvedValueOnce({
        payment: makePayment({ txnRef: 'MEMNET1', status: 'paid' }),
        access: { isPremium: true, premiumUntil: '2027-01-11T10:01:00Z', trialSecondsLeft: 0 },
      })
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({
      user: { ...baseUser, isPremium: true },
    })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef').mockResolvedValue()

    const { getByTestId } = await render(<BillingReturnScreen />)
    await waitFor(() => expect(getByTestId('billing-return-error')).toBeTruthy())

    // Authenticated session must remain intact
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
    expect(useAuthStore.getState().sessionStatus).toBe('verified')

    fireEvent.press(getByTestId('billing-return-retry-button'))
    await waitFor(() => expect(getByTestId('billing-return-paid')).toBeTruthy())
  })

  it('12. Manual return from browser via AppState active checks pending txnRef without creating checkout', async () => {
    const listeners: ((state: string) => void)[] = []
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
      listeners.push(cb as (state: string) => void)
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>
    })

    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({
      profile: {
        level: 'B1',
        targetLevel: 'B2',
        goals: [],
        dailyMinutes: 10,
        interests: [],
        ageGroup: null,
        completedAt: null,
        skippedAt: null,
      },
    })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: baseUser })
    const checkoutSpy = jest.spyOn(profileApi, 'createBillingCheckout')
    jest
      .spyOn(pendingBillingStorage, 'getPendingTxnRef')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('MEMMANUAL1')
    const statusSpy = jest.spyOn(profileApi, 'getPaymentStatus').mockResolvedValue({
      payment: makePayment({ txnRef: 'MEMMANUAL1', status: 'paid' }),
      access: { isPremium: true, premiumUntil: '2027-01-11T10:01:00Z', trialSecondsLeft: 0 },
    })
    jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef').mockResolvedValue()

    const { getByTestId } = await render(<ProfileScreen />)
    await waitFor(() => expect(getByTestId('billing-checkout-button')).toBeTruthy())

    listeners.forEach((cb) => cb('active'))

    await waitFor(() => {
      expect(statusSpy).toHaveBeenCalledWith('MEMMANUAL1')
      expect(getByTestId('billing-pending-banner')).toBeTruthy()
    })
    expect(checkoutSpy).not.toHaveBeenCalled()
  })

  it('15. Renders BillingReturnScreen cleanly in both Light and Dark Mode', async () => {
    mockSearchParams = { vnp_TxnRef: 'MEMTHEME', vnp_SecureHash: 'sigtheme' }
    jest.spyOn(profileApi, 'verifyVnpayReturn').mockResolvedValue({
      payment: makePayment({ txnRef: 'MEMTHEME', status: 'paid' }),
      access: { isPremium: true, premiumUntil: '2027-01-11T10:01:00Z', trialSecondsLeft: 0 },
    })
    jest.spyOn(profileApi, 'getMe').mockResolvedValue({ user: { ...baseUser, isPremium: true } })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(basePlan)
    jest.spyOn(pendingBillingStorage, 'clearPendingTxnRef').mockResolvedValue()

    mockColorScheme = 'light'
    const light = await render(<BillingReturnScreen />)
    await waitFor(() => expect(light.getByTestId('billing-return-paid')).toBeTruthy())

    mockColorScheme = 'dark'
    const dark = await render(<BillingReturnScreen />)
    await waitFor(() => expect(dark.getByTestId('billing-return-paid')).toBeTruthy())
  })
})
