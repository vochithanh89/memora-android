import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Linking } from 'react-native'
import { ApiError, formatApiError } from '@/api/errors'
import { profileApi } from '@/api/profile.api'
import { pendingBillingStorage } from '@/services/pending-billing'
import { useAuthStore } from '@/stores/auth.store'

export type PendingBillingBanner = {
  kind: 'pending' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'error'
  txnRef: string
  message: string
  checkedLabel?: string
}

function formatCheckTime(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `Kiểm tra gần nhất lúc ${hh}:${mm}:${ss}`
}

export function usePendingBilling(onSettledRefresh: () => Promise<void> | void) {
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)

  const [isStartingCheckout, setIsStartingCheckout] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [pendingBanner, setPendingBanner] = useState<PendingBillingBanner | null>(null)
  const [isCheckingPending, setIsCheckingPending] = useState(false)

  const mountedRef = useRef(true)
  const checkoutLockRef = useRef(false)
  const pendingCheckLockRef = useRef(false)
  const refreshRef = useRef(onSettledRefresh)
  refreshRef.current = onSettledRefresh

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!user) {
      setPendingBanner(null)
      setCheckoutError(null)
    }
  }, [user])

  const checkPendingPayment = useCallback(async () => {
    if (pendingCheckLockRef.current) return
    pendingCheckLockRef.current = true
    setIsCheckingPending(true)

    try {
      const txnRef = await pendingBillingStorage.getPendingTxnRef()
      if (!mountedRef.current) return

      // Clear any stale pending/error banner when storage no longer holds a valid pending txnRef
      // (for example after deep-link return already settled and cleared storage).
      if (!txnRef) {
        setPendingBanner((prev) =>
          prev && (prev.kind === 'pending' || prev.kind === 'error') ? null : prev,
        )
        return
      }

      const res = await profileApi.getPaymentStatus(txnRef)
      if (!mountedRef.current) return

      const currentUser = useAuthStore.getState().user
      if (currentUser) {
        setUser({
          ...currentUser,
          isPremium: res.access.isPremium,
          premiumUntil: res.access.premiumUntil,
          trialSecondsLeft: res.access.trialSecondsLeft,
        })
      }

      const status = res.payment.status.toLowerCase()

      if (status === 'paid') {
        await pendingBillingStorage.clearPendingTxnRef()
        if (!mountedRef.current) return
        setPendingBanner({
          kind: 'paid',
          txnRef,
          message: `Giao dịch ${txnRef} đã thanh toán thành công!`,
        })
        void refreshRef.current()
      } else if (status === 'expired') {
        await pendingBillingStorage.clearPendingTxnRef()
        if (!mountedRef.current) return
        setPendingBanner({
          kind: 'expired',
          txnRef,
          message: `Giao dịch ${txnRef} đã hết hạn thanh toán. Vui lòng tạo giao dịch mới nếu cần.`,
        })
        void refreshRef.current()
      } else if (status === 'failed' || status === 'cancelled') {
        await pendingBillingStorage.clearPendingTxnRef()
        if (!mountedRef.current) return
        if (status === 'cancelled' || res.payment.responseCode === '24') {
          setPendingBanner({
            kind: 'cancelled',
            txnRef,
            message: `Giao dịch ${txnRef} đã bị hủy trên VNPay.`,
          })
        } else {
          setPendingBanner({
            kind: 'failed',
            txnRef,
            message: `Giao dịch ${txnRef} không thành công.`,
          })
        }
        void refreshRef.current()
      } else {
        setPendingBanner({
          kind: 'pending',
          txnRef,
          message: `Giao dịch ${txnRef} đang chờ xác nhận từ VNPay.`,
          checkedLabel: formatCheckTime(),
        })
      }
    } catch (err) {
      if (!mountedRef.current) return
      const txnRef = await pendingBillingStorage.getPendingTxnRef().catch(() => null)
      if (!mountedRef.current) return

      if (!txnRef) {
        setPendingBanner(null)
        return
      }

      if (err instanceof ApiError && err.status === 404) {
        await pendingBillingStorage.clearPendingTxnRef().catch(() => undefined)
        if (!mountedRef.current) return
        setPendingBanner({
          kind: 'expired',
          txnRef,
          message: `Giao dịch ${txnRef} không còn tồn tại hoặc đã hết hạn.`,
        })
        return
      }

      setPendingBanner({
        kind: 'error',
        txnRef,
        message: formatApiError(
          err,
          'Không thể kiểm tra trạng thái giao dịch. Vui lòng thử lại.',
        ),
        checkedLabel: formatCheckTime(),
      })
    } finally {
      pendingCheckLockRef.current = false
      if (mountedRef.current) {
        setIsCheckingPending(false)
      }
    }
  }, [setUser])

  useFocusEffect(
    useCallback(() => {
      void checkPendingPayment()
    }, [checkPendingPayment]),
  )

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkPendingPayment()
      }
    })
    return () => {
      subscription.remove()
    }
  }, [checkPendingPayment])

  const handleStartCheckout = useCallback(async () => {
    if (checkoutLockRef.current || isStartingCheckout) return
    checkoutLockRef.current = true
    setIsStartingCheckout(true)
    setCheckoutError(null)
    setPendingBanner(null)

    try {
      const res = await profileApi.createBillingCheckout({ platform: 'mobile' })
      await pendingBillingStorage.savePendingTxnRef(res.txnRef)
      if (!mountedRef.current) return
      await Linking.openURL(res.paymentUrl)
    } catch (err) {
      if (!mountedRef.current) return
      setCheckoutError(
        err instanceof ApiError
          ? err.message
          : 'Không thể khởi tạo thanh toán. Vui lòng thử lại sau.',
      )
    } finally {
      checkoutLockRef.current = false
      if (mountedRef.current) {
        setIsStartingCheckout(false)
      }
    }
  }, [isStartingCheckout])

  return {
    isStartingCheckout,
    checkoutError,
    pendingBanner,
    isCheckingPending,
    checkPendingPayment,
    handleStartCheckout,
  }
}
