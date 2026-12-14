import { useFocusEffect, useRouter } from 'expo-router'
import {
  BarChart3,
  BookOpen,
  Crown,
  GraduationCap,
  KeyRound,
  LogOut,
  Pencil,
  Receipt,
  RefreshCw,
  Sparkles,
  UserRound,
  Volume2,
} from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, AppState, Linking, RefreshControl, Text, View } from 'react-native'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { profileApi } from '@/api/profile.api'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui'
import {
  formatAgeGroupLabel,
  formatGoalLabels,
  formatInterestLabels,
  formatVietnameseDate,
  formatVndPrice,
  resolvePaymentStatusMeta,
  resolvePremiumSummary,
} from '@/features/profile/constants'
import { useTrialCountdown } from '@/hooks/useTrialCountdown'
import { pendingBillingStorage } from '@/services/pending-billing'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeColors } from '@/theme'
import type { LearnerProfile } from '@/types/onboarding'
import type { BillingPlanResponse } from '@/types/profile'

export default function ProfileScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const logout = useAuthStore((s) => s.logout)

  const [learnerProfile, setLearnerProfile] = useState<LearnerProfile | null>(null)
  const [billingPlan, setBillingPlan] = useState<BillingPlanResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [billingError, setBillingError] = useState<string | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)

  const [isStartingCheckout, setIsStartingCheckout] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [pendingBanner, setPendingBanner] = useState<{
    kind: 'pending' | 'paid' | 'failed' | 'cancelled' | 'error'
    txnRef: string
    message: string
  } | null>(null)
  const [isCheckingPending, setIsCheckingPending] = useState(false)

  const hasLoadedRef = useRef(false)
  const mountedRef = useRef(true)
  const checkoutLockRef = useRef(false)
  const pendingCheckLockRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadAccountData = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (mode === 'initial') {
        setIsLoading(true)
      } else {
        setIsRefreshing(true)
      }
      setLoadError(null)
      setBillingError(null)
      setProfileError(null)

      const [meResult, lpResult, planResult] = await Promise.allSettled([
        profileApi.getMe(),
        onboardingApi.getLearnerProfile(),
        profileApi.getBillingPlan(),
      ])

      if (!mountedRef.current) return

      if (meResult.status === 'fulfilled') {
        setUser(meResult.value.user)
      } else {
        const err = meResult.reason
        setLoadError(
          err instanceof ApiError
            ? err.message
            : 'Không thể tải thông tin tài khoản từ máy chủ.',
        )
      }

      if (lpResult.status === 'fulfilled') {
        setLearnerProfile(lpResult.value.profile)
      } else {
        const err = lpResult.reason
        setProfileError(
          err instanceof ApiError ? err.message : 'Không thể tải hồ sơ học tập.',
        )
      }

      if (planResult.status === 'fulfilled') {
        setBillingPlan(planResult.value)
      } else {
        const err = planResult.reason
        setBillingError(
          err instanceof ApiError ? err.message : 'Không thể tải thông tin gói dịch vụ.',
        )
      }

      hasLoadedRef.current = true
      setIsLoading(false)
      setIsRefreshing(false)
    },
    [setUser],
  )

  const checkPendingPayment = useCallback(async () => {
    if (pendingCheckLockRef.current) return
    const txnRef = await pendingBillingStorage.getPendingTxnRef()
    if (!txnRef || !mountedRef.current) return

    pendingCheckLockRef.current = true
    setIsCheckingPending(true)

    try {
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

      if (res.payment.status === 'paid') {
        await pendingBillingStorage.clearPendingTxnRef()
        if (!mountedRef.current) return
        setPendingBanner({
          kind: 'paid',
          txnRef,
          message: `Giao dịch ${txnRef} đã thanh toán thành công!`,
        })
        void loadAccountData('refresh')
      } else if (res.payment.status === 'failed') {
        await pendingBillingStorage.clearPendingTxnRef()
        if (!mountedRef.current) return
        if (res.payment.responseCode === '24') {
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
        void loadAccountData('refresh')
      } else {
        setPendingBanner({
          kind: 'pending',
          txnRef,
          message: `Giao dịch ${txnRef} đang chờ xác nhận từ VNPay.`,
        })
      }
    } catch (err) {
      if (!mountedRef.current) return
      setPendingBanner({
        kind: 'error',
        txnRef,
        message:
          err instanceof ApiError
            ? err.message
            : 'Không thể kiểm tra trạng thái giao dịch. Vui lòng thử lại.',
      })
    } finally {
      pendingCheckLockRef.current = false
      if (mountedRef.current) {
        setIsCheckingPending(false)
      }
    }
  }, [loadAccountData, setUser])

  useFocusEffect(
    useCallback(() => {
      void loadAccountData(hasLoadedRef.current ? 'refresh' : 'initial')
      void checkPendingPayment()
    }, [checkPendingPayment, loadAccountData]),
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

  async function handleStartCheckout() {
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
  }

  function confirmLogout() {
    Alert.alert('Đăng xuất?', 'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản hiện tại?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: () => void logout(),
      },
    ])
  }

  const trialCountdown = useTrialCountdown()
  const premiumSummary = resolvePremiumSummary(
    user,
    billingPlan,
    user && !user.isPremium ? trialCountdown.secondsLeft : undefined
  )
  const effectiveLevel = learnerProfile?.level ?? user?.level ?? null

  if (isLoading && !user) {
    return (
      <ScreenContainer withTabBarPadding>
        <LoadingState testID="profile-loading" variant="skeleton" />
      </ScreenContainer>
    )
  }

  if (loadError && !user) {
    return (
      <ScreenContainer withTabBarPadding>
        <ErrorState
          testID="profile-error"
          retryTestID="profile-retry-button"
          title="Không thể tải trang Cá nhân"
          message={loadError}
          onRetry={() => void loadAccountData('initial')}
        />
      </ScreenContainer>
    )
  }

  return (
    <ScreenContainer
      withTabBarPadding
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void loadAccountData('refresh')}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-2xl font-bold text-foreground">Cá nhân</Text>
          <Text className="text-sm text-muted">
            Quản lý tài khoản, mục tiêu học tập và gói dịch vụ
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          {user?.role === 'admin' ? (
            <Badge testID="account-admin-badge" label="Admin" variant="primary" />
          ) : null}
          <Badge
            testID="profile-plan-badge"
            label={premiumSummary.badgeLabel}
            variant={premiumSummary.badgeVariant}
          />
        </View>
      </View>

      {loadError ? (
        <Card testID="profile-sync-error" variant="soft" className="border-destructive gap-2">
          <Text className="text-sm text-destructive">{loadError}</Text>
          <Button
            testID="profile-sync-retry"
            title="Thử đồng bộ lại"
            variant="outline"
            size="sm"
            onPress={() => void loadAccountData('refresh')}
          />
        </Card>
      ) : null}

      {/* Account Info */}
      <View className="gap-3">
        <SectionHeader
          title="Thông tin tài khoản"
          actionLabel="Chỉnh sửa"
          onActionPress={() => router.push('/profile/edit-account')}
        />
        <Card testID="account-status-card" className="gap-3">
          <View className="flex-row items-center gap-3 pb-1">
            <View className="h-11 w-11 items-center justify-center rounded-full bg-primary-soft">
              <UserRound size={22} color={colors.primary} strokeWidth={2} />
            </View>
            <View className="flex-1">
              <Text testID="account-name" className="text-base font-bold text-foreground">
                {user?.name ?? '—'}
              </Text>
              <Text testID="account-email" className="text-sm text-muted">
                {user?.email ?? '—'}
              </Text>
            </View>
          </View>
          <View className="h-px bg-border" />
          <StatusRow
            testID="account-role"
            label="Vai trò"
            value={user?.role === 'admin' ? 'Quản trị viên (Admin)' : 'Học viên'}
          />
          <StatusRow
            testID="account-level"
            label="Trình độ CEFR"
            value={effectiveLevel ?? 'Chưa xác định'}
          />
          <StatusRow
            testID="account-timezone"
            label="Múi giờ"
            value={user?.timezone ?? '—'}
          />
          <Button
            testID="profile-edit-account-button"
            title="Chỉnh sửa tên & múi giờ"
            variant="outline"
            size="sm"
            leftIcon={<Pencil size={15} color={colors.foreground} strokeWidth={2} />}
            onPress={() => router.push('/profile/edit-account')}
          />
        </Card>
      </View>

      {/* Learning Preferences */}
      <View className="gap-3">
        <SectionHeader
          title="Hồ sơ học tập"
          actionLabel="Chỉnh sửa"
          onActionPress={() => router.push('/profile/learning-profile')}
        />
        <Card testID="learning-profile-card" className="gap-3">
          {profileError ? (
            <Text testID="learning-profile-error" className="text-sm text-destructive">
              {profileError}
            </Text>
          ) : (
            <>
              <StatusRow
                testID="learning-profile-level"
                label="Trình độ hiện tại"
                value={learnerProfile?.level ?? user?.level ?? 'Chưa thiết lập'}
              />
              <StatusRow
                testID="learning-profile-target"
                label="Trình độ mục tiêu"
                value={learnerProfile?.targetLevel ?? 'Chưa thiết lập'}
              />
              <StatusRow
                testID="learning-profile-goals"
                label="Mục tiêu học tập"
                value={formatGoalLabels(learnerProfile?.goals ?? [])}
              />
              <StatusRow
                testID="learning-profile-minutes"
                label="Thời gian mỗi ngày"
                value={
                  learnerProfile?.dailyMinutes
                    ? `${learnerProfile.dailyMinutes} phút/ngày`
                    : 'Chưa thiết lập'
                }
              />
              <StatusRow
                testID="learning-profile-interests"
                label="Chủ đề quan tâm"
                value={formatInterestLabels(learnerProfile?.interests ?? [])}
              />
              <StatusRow
                testID="learning-profile-age"
                label="Nhóm tuổi"
                value={formatAgeGroupLabel(learnerProfile?.ageGroup ?? null)}
              />
            </>
          )}
          <Button
            testID="profile-edit-learning-button"
            title="Chỉnh sửa hồ sơ học tập"
            variant="outline"
            size="sm"
            leftIcon={<GraduationCap size={16} color={colors.foreground} strokeWidth={2} />}
            onPress={() => router.push('/profile/learning-profile')}
          />
          <Button
            testID="profile-analytics-button"
            title="Thống kê học tập"
            variant="outline"
            size="sm"
            leftIcon={<BarChart3 size={16} color={colors.foreground} strokeWidth={2} />}
            onPress={() => router.push('/analytics')}
          />
        </Card>
      </View>

      {/* Premium & Subscription */}
      <View className="gap-3">
        <SectionHeader title="Gói dịch vụ & Premium" />
        <Card testID="premium-card" className="gap-3">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Crown size={18} color={colors.warning} strokeWidth={2} />
              <Text testID="premium-status-headline" className="text-base font-bold text-foreground">
                {premiumSummary.headline}
              </Text>
            </View>
            <Badge label={premiumSummary.badgeLabel} variant={premiumSummary.badgeVariant} />
          </View>

          <Text testID="premium-status-detail" className="text-sm text-muted">
            {premiumSummary.detail}
          </Text>

          {billingError ? (
            <View testID="billing-error" className="gap-2 rounded-xl border border-destructive p-3">
              <Text className="text-sm text-destructive">{billingError}</Text>
              <Button
                testID="billing-retry-button"
                title="Thử tải lại gói dịch vụ"
                variant="outline"
                size="sm"
                onPress={() => void loadAccountData('refresh')}
              />
            </View>
          ) : billingPlan ? (
            <View className="gap-2 rounded-xl border border-border bg-background p-3">
              <StatusRow
                testID="billing-plan-price"
                label="Gói Premium"
                value={`${formatVndPrice(billingPlan.price)} / ${billingPlan.days} ngày`}
              />
              <StatusRow
                testID="billing-free-deck-limit"
                label="Giới hạn bộ từ miễn phí"
                value={`${billingPlan.freeDeckLimit} bộ từ`}
              />
              <View className="h-px bg-border" />
              <Text className="text-xs font-semibold text-foreground">Quyền lợi Premium:</Text>
              <Text className="text-xs leading-5 text-muted">
                • Tạo không giới hạn bộ từ vựng{'\n'}• Thêm bộ từ mẫu từ Thư viện{'\n'}• Luyện tập
                Trắc nghiệm (Quiz){'\n'}• Tính năng AI & thống kê học tập
              </Text>
            </View>
          ) : null}

          {pendingBanner ? (
            <Card testID="billing-pending-banner" variant="soft" className="gap-2 p-3">
              <Text
                testID="billing-pending-message"
                className={`text-xs font-medium ${
                  pendingBanner.kind === 'paid'
                    ? 'text-success'
                    : pendingBanner.kind === 'failed' || pendingBanner.kind === 'error'
                      ? 'text-destructive'
                      : 'text-warning'
                }`}
              >
                {pendingBanner.message}
              </Text>
              {pendingBanner.kind === 'pending' || pendingBanner.kind === 'error' ? (
                <Button
                  testID="billing-pending-retry-button"
                  title="Kiểm tra lại trạng thái"
                  variant="outline"
                  size="sm"
                  loading={isCheckingPending}
                  disabled={isCheckingPending}
                  onPress={() => void checkPendingPayment()}
                />
              ) : null}
            </Card>
          ) : null}

          {checkoutError ? (
            <Text testID="billing-checkout-error" className="text-sm text-destructive">
              {checkoutError}
            </Text>
          ) : null}

          {billingPlan ? (
            billingPlan.paymentEnabled ? (
              <Button
                testID="billing-checkout-button"
                title={
                  premiumSummary.kind === 'premium_active'
                    ? 'Gia hạn Premium'
                    : 'Nâng cấp Premium'
                }
                variant="primary"
                loading={isStartingCheckout}
                disabled={isStartingCheckout}
                leftIcon={<Sparkles size={18} color={colors.primaryForeground} strokeWidth={2} />}
                onPress={() => void handleStartCheckout()}
              />
            ) : (
              <Card testID="billing-unavailable-notice" variant="soft" className="p-3">
                <Text className="text-xs text-muted">
                  Thanh toán trực tuyến chưa được kích hoạt trên máy chủ.
                </Text>
              </Card>
            )
          ) : null}
        </Card>
      </View>

      {/* Transaction History */}
      {billingPlan ? (
        <View testID="billing-history-section" className="gap-3">
          <SectionHeader title="Lịch sử giao dịch" />
          {billingPlan.payments.length === 0 ? (
            <EmptyState
              testID="billing-history-empty"
              icon={<Receipt size={24} color={colors.muted} strokeWidth={2} />}
              title="Chưa có giao dịch nào"
              description="Lịch sử thanh toán gói Premium sẽ hiển thị tại đây."
            />
          ) : (
            <View className="gap-2.5">
              {billingPlan.payments.map((payment) => {
                const statusMeta = resolvePaymentStatusMeta(payment.status)
                const createdLabel = formatVietnameseDate(payment.createdAt) ?? '—'
                const paidLabel = formatVietnameseDate(payment.paidAt)
                return (
                  <Card
                    key={payment.id}
                    testID={`billing-payment-item-${payment.id}`}
                    variant="outlined"
                    className="gap-2"
                  >
                    <View className="flex-row items-center justify-between gap-2">
                      <Text className="text-sm font-bold text-foreground">
                        {formatVndPrice(payment.amount)}
                      </Text>
                      <Badge label={statusMeta.label} variant={statusMeta.variant} />
                    </View>
                    <StatusRow label="Mã giao dịch" value={payment.txnRef} />
                    <StatusRow
                      label="Gói Premium"
                      value={`${payment.months} tháng (${payment.days} ngày)`}
                    />
                    <StatusRow label="Ngày tạo" value={createdLabel} />
                    {paidLabel ? <StatusRow label="Ngày thanh toán" value={paidLabel} /> : null}
                    {payment.bankCode ? (
                      <StatusRow label="Ngân hàng" value={payment.bankCode} />
                    ) : null}
                  </Card>
                )
              })}
            </View>
          )}
        </View>
      ) : null}

      {/* Account Management & Learning Links */}
      <View className="gap-3">
        <SectionHeader title="Tài khoản & Lộ trình" />
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Button
              testID="profile-placement-button"
              title="Kiểm tra trình độ"
              variant="secondary"
              leftIcon={<GraduationCap size={18} color={colors.primary} strokeWidth={2} />}
              onPress={() => router.push('/placement')}
            />
          </View>
          <View className="flex-1">
            <Button
              testID="profile-onboarding-button"
              title="Hướng dẫn mới"
              variant="outline"
              leftIcon={<BookOpen size={18} color={colors.foreground} strokeWidth={2} />}
              onPress={() =>
                router.push({ pathname: '/onboarding', params: { mode: 'redo' } })
              }
            />
          </View>
        </View>

        <Button
          testID="profile-change-password-button"
          title={user?.hasPassword === false ? 'Đặt mật khẩu' : 'Đổi mật khẩu'}
          variant="outline"
          leftIcon={<KeyRound size={18} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.push('/profile/change-password')}
        />

        <Button
          testID="profile-voice-settings-button"
          title="Cài đặt giọng đọc (TTS)"
          variant="outline"
          leftIcon={<Volume2 size={18} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.push('/profile/voice-settings')}
        />

        <Button
          testID="account-sync-button"
          title="Đồng bộ dữ liệu tài khoản"
          variant="outline"
          loading={isRefreshing}
          disabled={isRefreshing}
          leftIcon={<RefreshCw size={18} color={colors.foreground} strokeWidth={2} />}
          onPress={() => void loadAccountData('refresh')}
        />

        <Button
          testID="account-logout-button"
          title="Đăng xuất"
          variant="destructive"
          leftIcon={<LogOut size={18} color={colors.primaryForeground} strokeWidth={2} />}
          onPress={confirmLogout}
        />
      </View>
    </ScreenContainer>
  )
}

function StatusRow({
  label,
  value,
  testID,
}: {
  label: string
  value: string
  testID?: string
}) {
  return (
    <View className="flex-row items-start justify-between gap-4">
      <Text className="text-sm text-muted">{label}</Text>
      <Text testID={testID} className="shrink text-right text-sm font-medium text-foreground">
        {value}
      </Text>
    </View>
  )
}
