import { Crown, Sparkles } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Badge, Button, Card, SectionHeader } from '@/components/ui'
import { formatVndPrice, type PremiumSummary } from '@/features/profile/constants'
import type { PendingBillingBanner } from '@/features/profile/hooks/usePendingBilling'
import { useThemeColors } from '@/theme'
import type { BillingPlanResponse } from '@/types/profile'
import { ProfileStatusRow } from './ProfileStatusRow'

export function PremiumSubscriptionCard({
  premiumSummary,
  billingPlan,
  billingError,
  pendingBanner,
  isCheckingPending,
  checkoutError,
  isStartingCheckout,
  onRetryBilling,
  onCheckPending,
  onStartCheckout,
}: {
  premiumSummary: PremiumSummary
  billingPlan: BillingPlanResponse | null
  billingError: string | null
  pendingBanner: PendingBillingBanner | null
  isCheckingPending: boolean
  checkoutError: string | null
  isStartingCheckout: boolean
  onRetryBilling: () => void
  onCheckPending: () => void
  onStartCheckout: () => void
}) {
  const colors = useThemeColors()

  return (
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
              onPress={onRetryBilling}
            />
          </View>
        ) : billingPlan ? (
          <View className="gap-2 rounded-xl border border-border bg-background p-3">
            <ProfileStatusRow
              testID="billing-plan-price"
              label="Gói Premium"
              value={`${formatVndPrice(billingPlan.price)} / ${billingPlan.days} ngày`}
            />
            <ProfileStatusRow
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
                  : pendingBanner.kind === 'failed' ||
                      pendingBanner.kind === 'error' ||
                      pendingBanner.kind === 'expired'
                    ? 'text-destructive'
                    : 'text-warning'
              }`}
            >
              {pendingBanner.message}
            </Text>
            {pendingBanner.checkedLabel ? (
              <Text testID="billing-pending-checked-at" className="text-[11px] text-muted">
                {pendingBanner.checkedLabel}
              </Text>
            ) : null}
            {pendingBanner.kind === 'pending' || pendingBanner.kind === 'error' ? (
              <Button
                testID="billing-pending-retry-button"
                title="Kiểm tra lại trạng thái"
                variant="outline"
                size="sm"
                loading={isCheckingPending}
                disabled={isCheckingPending}
                onPress={onCheckPending}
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
              onPress={onStartCheckout}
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
  )
}
