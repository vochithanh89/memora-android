import * as Linking from 'expo-linking'
import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Crown,
  XCircle,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { profileApi } from '@/api/profile.api'
import {
  Button,
  Card,
  ErrorState,
  IconButton,
  LoadingState,
  ScreenContainer,
} from '@/components/ui'
import {
  buildBillingCallbackKey,
  createUrlDeduplicator,
  extractVnpayParamsFromSearchParams,
  hasRequiredVnpayParams,
  parseBillingReturnParams,
} from '@/features/billing/deep-link'
import { formatVietnameseDate, formatVndPrice } from '@/features/profile/constants'
import { pendingBillingStorage } from '@/services/pending-billing'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeColors } from '@/theme'
import type { BillingPaymentItem } from '@/types/profile'

type ReturnUiState =
  | { kind: 'processing' }
  | { kind: 'paid'; payment: BillingPaymentItem }
  | { kind: 'cancelled'; payment: BillingPaymentItem }
  | { kind: 'failed'; payment: BillingPaymentItem }
  | { kind: 'pending'; txnRef: string; payment?: BillingPaymentItem }
  | { kind: 'invalid'; message: string }
  | { kind: 'error'; message: string; txnRef?: string; vnpParams?: Record<string, string> }

export default function BillingReturnScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const searchParams = useLocalSearchParams<Record<string, string | string[] | undefined>>()
  const setUser = useAuthStore((s) => s.setUser)

  const [uiState, setUiState] = useState<ReturnUiState>({ kind: 'processing' })
  const [isRetrying, setIsRetrying] = useState(false)

  const mountedRef = useRef(true)
  const inFlightRef = useRef(false)
  const deduplicator = useMemo(() => createUrlDeduplicator(), [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const syncAccountAndPlan = useCallback(async () => {
    const [meResult] = await Promise.allSettled([
      profileApi.getMe(),
      profileApi.getBillingPlan(),
    ])
    if (!mountedRef.current) return
    if (meResult.status === 'fulfilled') {
      setUser(meResult.value.user)
    }
  }, [setUser])

  // Never trust deep-link query params alone; always query backend status to confirm entitlement.
  const applyAuthoritativePayment = useCallback(
    async (payment: BillingPaymentItem) => {
      await syncAccountAndPlan()
      if (!mountedRef.current) return

      if (payment.status === 'paid') {
        await pendingBillingStorage.clearPendingTxnRef()
        if (!mountedRef.current) return
        setUiState({ kind: 'paid', payment })
        return
      }

      if (payment.status === 'failed') {
        await pendingBillingStorage.clearPendingTxnRef()
        if (!mountedRef.current) return
        if (payment.responseCode === '24') {
          setUiState({ kind: 'cancelled', payment })
        } else {
          setUiState({ kind: 'failed', payment })
        }
        return
      }

      setUiState({ kind: 'pending', txnRef: payment.txnRef, payment })
    },
    [syncAccountAndPlan],
  )

  const verifyWithParams = useCallback(
    async (vnpParams: Record<string, string>, options?: { force?: boolean }) => {
      const callbackKey = buildBillingCallbackKey(vnpParams)
      if (!options?.force && !deduplicator.markIfNew(callbackKey)) {
        return
      }
      if (inFlightRef.current) return
      inFlightRef.current = true

      if (mountedRef.current) {
        setUiState({ kind: 'processing' })
      }

      try {
        const res = await profileApi.verifyVnpayReturn(vnpParams)
        if (!mountedRef.current) return
        await applyAuthoritativePayment(res.payment)
      } catch (err) {
        if (!mountedRef.current) return
        if (err instanceof ApiError && err.status === 404) {
          setUiState({
            kind: 'invalid',
            message:
              'Không thể xác thực chữ ký hoặc không tìm thấy giao dịch. Nếu bạn vừa thanh toán, hãy kiểm tra lại trạng thái trong Tài khoản.',
          })
        } else {
          setUiState({
            kind: 'error',
            message:
              err instanceof ApiError
                ? err.message
                : 'Không thể kết nối máy chủ để xác nhận thanh toán. Vui lòng thử lại.',
            vnpParams,
            txnRef: vnpParams.vnp_TxnRef,
          })
        }
      } finally {
        inFlightRef.current = false
        if (mountedRef.current) setIsRetrying(false)
      }
    },
    [applyAuthoritativePayment, deduplicator],
  )

  const checkPendingStatus = useCallback(
    async (txnRef: string) => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      if (mountedRef.current) {
        setUiState({ kind: 'processing' })
      }

      try {
        const res = await profileApi.getPaymentStatus(txnRef)
        if (!mountedRef.current) return
        await applyAuthoritativePayment(res.payment)
      } catch (err) {
        if (!mountedRef.current) return
        setUiState({
          kind: 'error',
          message:
            err instanceof ApiError
              ? err.message
              : 'Không thể kiểm tra trạng thái giao dịch. Vui lòng thử lại.',
          txnRef,
        })
      } finally {
        inFlightRef.current = false
        if (mountedRef.current) setIsRetrying(false)
      }
    },
    [applyAuthoritativePayment],
  )

  useEffect(() => {
    let cancelled = false

    async function resolveEntry() {
      const fromRouter = extractVnpayParamsFromSearchParams(searchParams)
      if (hasRequiredVnpayParams(fromRouter)) {
        await verifyWithParams(fromRouter)
        return
      }

      const initialUrl = await Linking.getInitialURL()
      if (cancelled) return
      const fromInitial = parseBillingReturnParams(initialUrl)
      if (fromInitial && hasRequiredVnpayParams(fromInitial)) {
        await verifyWithParams(fromInitial)
        return
      }

      const pendingTxnRef = await pendingBillingStorage.getPendingTxnRef()
      if (cancelled) return
      if (pendingTxnRef) {
        await checkPendingStatus(pendingTxnRef)
        return
      }

      setUiState({
        kind: 'invalid',
        message: 'Thiếu thông tin xác thực giao dịch VNPay từ đường dẫn trở về.',
      })
    }

    void resolveEntry()

    return () => {
      cancelled = true
    }
  }, [checkPendingStatus, searchParams, verifyWithParams])

  const handleRetry = () => {
    if (isRetrying || inFlightRef.current) return
    setIsRetrying(true)
    if (uiState.kind === 'error' && uiState.vnpParams) {
      void verifyWithParams(uiState.vnpParams, { force: true })
      return
    }
    if (uiState.kind === 'pending') {
      void checkPendingStatus(uiState.txnRef)
      return
    }
    if (uiState.kind === 'error' && uiState.txnRef) {
      void checkPendingStatus(uiState.txnRef)
      return
    }
    setIsRetrying(false)
  }

  return (
    <ScreenContainer scrollable>
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="billing-return-back-button"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.replace('/(tabs)/profile')}
        />
        <View className="flex-1">
          <Text className="text-xl font-bold text-foreground">Kết quả thanh toán</Text>
          <Text className="text-xs text-muted">Xác thực giao dịch VNPay từ máy chủ MEMORA</Text>
        </View>
      </View>

      {uiState.kind === 'processing' ? (
        <LoadingState
          testID="billing-return-processing"
          variant="spinner"
          message="Đang xác thực giao dịch VNPay..."
        />
      ) : uiState.kind === 'paid' ? (
        <Card testID="billing-return-paid" variant="elevated" className="gap-4">
          <View className="items-center gap-3 pt-2">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-soft">
              <CheckCircle2 size={28} color={colors.success} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Thanh toán thành công!
            </Text>
            <Text className="text-center text-sm leading-5 text-muted">
              Tài khoản MEMORA Premium của bạn đã được kích hoạt thêm {uiState.payment.days} ngày.
            </Text>
          </View>

          <View className="gap-2 rounded-xl border border-border bg-background p-3.5">
            <DetailRow label="Mã giao dịch" value={uiState.payment.txnRef} />
            <DetailRow label="Số tiền" value={formatVndPrice(uiState.payment.amount)} />
            <DetailRow label="Thời hạn" value={`${uiState.payment.days} ngày`} />
            {uiState.payment.paidAt ? (
              <DetailRow
                label="Thanh toán lúc"
                value={formatVietnameseDate(uiState.payment.paidAt) ?? uiState.payment.paidAt}
              />
            ) : null}
          </View>

          <Button
            testID="billing-return-profile-button"
            title="Quay về Tài khoản"
            leftIcon={<Crown size={18} color={colors.primaryForeground} strokeWidth={2} />}
            onPress={() => router.replace('/(tabs)/profile')}
          />
        </Card>
      ) : uiState.kind === 'cancelled' ? (
        <Card testID="billing-return-cancelled" variant="outlined" className="gap-4">
          <View className="items-center gap-3 pt-2">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-soft">
              <XCircle size={28} color={colors.warning} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Giao dịch đã bị hủy
            </Text>
            <Text className="text-center text-sm leading-5 text-muted">
              Bạn đã hủy thanh toán trên cổng VNPay. Tài khoản của bạn chưa bị trừ tiền và gói hiện
              tại không thay đổi.
            </Text>
          </View>

          <View className="gap-2 rounded-xl border border-border bg-background p-3.5">
            <DetailRow label="Mã giao dịch" value={uiState.payment.txnRef} />
            <DetailRow label="Mã phản hồi" value={uiState.payment.responseCode ?? '24'} />
          </View>

          <Button
            testID="billing-return-profile-button"
            title="Quay về Tài khoản"
            variant="outline"
            onPress={() => router.replace('/(tabs)/profile')}
          />
        </Card>
      ) : uiState.kind === 'failed' ? (
        <Card testID="billing-return-failed" variant="outlined" className="gap-4">
          <View className="items-center gap-3 pt-2">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-soft">
              <AlertCircle size={28} color={colors.destructive} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Thanh toán không thành công
            </Text>
            <Text className="text-center text-sm leading-5 text-muted">
              Giao dịch VNPay không thành công. Quyền lợi Premium của bạn không thay đổi.
            </Text>
          </View>

          <View className="gap-2 rounded-xl border border-border bg-background p-3.5">
            <DetailRow label="Mã giao dịch" value={uiState.payment.txnRef} />
            {uiState.payment.responseCode ? (
              <DetailRow label="Mã phản hồi" value={uiState.payment.responseCode} />
            ) : null}
          </View>

          <Button
            testID="billing-return-profile-button"
            title="Quay về Tài khoản"
            variant="outline"
            onPress={() => router.replace('/(tabs)/profile')}
          />
        </Card>
      ) : uiState.kind === 'pending' ? (
        <Card testID="billing-return-pending" variant="outlined" className="gap-4">
          <View className="items-center gap-3 pt-2">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-soft">
              <Clock size={28} color={colors.warning} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Giao dịch đang chờ xác nhận
            </Text>
            <Text className="text-center text-sm leading-5 text-muted">
              Hệ thống chưa nhận được xác nhận cuối cùng từ VNPay cho mã đơn {uiState.txnRef}. Vui
              lòng kiểm tra lại sau giây lát.
            </Text>
          </View>

          <View className="gap-2">
            <Button
              testID="billing-return-retry-button"
              title="Kiểm tra lại trạng thái"
              loading={isRetrying}
              disabled={isRetrying}
              onPress={handleRetry}
            />
            <Button
              testID="billing-return-profile-button"
              title="Quay về Tài khoản"
              variant="outline"
              onPress={() => router.replace('/(tabs)/profile')}
            />
          </View>
        </Card>
      ) : uiState.kind === 'invalid' ? (
        <Card testID="billing-return-invalid" variant="outlined" className="gap-4">
          <View className="items-center gap-3 pt-2">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-soft">
              <AlertCircle size={28} color={colors.destructive} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Không thể xác thực liên kết
            </Text>
            <Text className="text-center text-sm leading-5 text-muted">{uiState.message}</Text>
          </View>

          <Button
            testID="billing-return-profile-button"
            title="Quay về Tài khoản"
            variant="outline"
            onPress={() => router.replace('/(tabs)/profile')}
          />
        </Card>
      ) : (
        <View className="gap-3">
          <ErrorState
            testID="billing-return-error"
            retryTestID="billing-return-retry-button"
            title="Không thể xác nhận thanh toán"
            message={uiState.message}
            onRetry={handleRetry}
          />
          <Button
            testID="billing-return-profile-button"
            title="Quay về Tài khoản"
            variant="outline"
            onPress={() => router.replace('/(tabs)/profile')}
          />
        </View>
      )}
    </ScreenContainer>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-2">
      <Text className="text-xs text-muted">{label}</Text>
      <Text className="text-xs font-semibold text-foreground">{value}</Text>
    </View>
  )
}
