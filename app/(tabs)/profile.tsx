import { useRouter } from 'expo-router'
import {
  BookOpen,
  GraduationCap,
  KeyRound,
  LogOut,
  RefreshCw,
  Volume2,
} from 'lucide-react-native'
import { useState } from 'react'
import { RefreshControl, Text, View } from 'react-native'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  LoadingState,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui'
import { BillingHistorySection } from '@/features/profile/components/BillingHistorySection'
import { LearningProfileSummaryCard } from '@/features/profile/components/LearningProfileSummaryCard'
import { PremiumSubscriptionCard } from '@/features/profile/components/PremiumSubscriptionCard'
import { ProfileAccountCard } from '@/features/profile/components/ProfileAccountCard'
import { resolvePremiumSummary } from '@/features/profile/constants'
import { usePendingBilling } from '@/features/profile/hooks/usePendingBilling'
import { useProfileAccountData } from '@/features/profile/hooks/useProfileAccountData'
import { useTrialCountdown } from '@/hooks/useTrialCountdown'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeColors } from '@/theme'

export default function ProfileScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)

  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false)

  const {
    learnerProfile,
    billingPlan,
    isLoading,
    isRefreshing,
    loadError,
    billingError,
    profileError,
    loadAccountData,
  } = useProfileAccountData()

  const {
    isStartingCheckout,
    checkoutError,
    pendingBanner,
    isCheckingPending,
    checkPendingPayment,
    handleStartCheckout,
  } = usePendingBilling(() => loadAccountData('refresh'))

  const trialCountdown = useTrialCountdown()
  const premiumSummary = resolvePremiumSummary(
    user,
    billingPlan,
    user && !user.isPremium ? trialCountdown.secondsLeft : undefined,
  )
  const effectiveLevel = learnerProfile?.level ?? user?.level ?? null

  const logoutDialog = (
    <ConfirmDialog
      visible={logoutDialogVisible}
      testID="profile-logout-dialog"
      confirmTestID="profile-logout-confirm"
      cancelTestID="profile-logout-cancel"
      title="Đăng xuất?"
      message="Bạn có chắc chắn muốn đăng xuất khỏi tài khoản hiện tại?"
      confirmText="Đăng xuất"
      cancelText="Hủy"
      variant="destructive"
      onConfirm={() => {
        setLogoutDialogVisible(false)
        void logout()
      }}
      onCancel={() => setLogoutDialogVisible(false)}
    />
  )

  if (isLoading && !user) {
    return (
      <ScreenContainer withTabBarPadding>
        <LoadingState testID="profile-loading" variant="skeleton" />
        {logoutDialog}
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
        {logoutDialog}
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

      <ProfileAccountCard
        user={user}
        effectiveLevel={effectiveLevel}
        onEditAccount={() => router.push('/profile/edit-account')}
      />

      <LearningProfileSummaryCard
        learnerProfile={learnerProfile}
        userLevel={user?.level}
        profileError={profileError}
        onEditLearningProfile={() => router.push('/profile/learning-profile')}
        onOpenAnalytics={() => router.push('/analytics')}
      />

      <PremiumSubscriptionCard
        premiumSummary={premiumSummary}
        billingPlan={billingPlan}
        billingError={billingError}
        pendingBanner={pendingBanner}
        isCheckingPending={isCheckingPending}
        checkoutError={checkoutError}
        isStartingCheckout={isStartingCheckout}
        onRetryBilling={() => void loadAccountData('refresh')}
        onCheckPending={() => void checkPendingPayment()}
        onStartCheckout={() => void handleStartCheckout()}
      />

      {billingPlan ? <BillingHistorySection billingPlan={billingPlan} /> : null}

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
          onPress={() => setLogoutDialogVisible(true)}
        />
      </View>

      {logoutDialog}
    </ScreenContainer>
  )
}
