import { Receipt } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Badge, Card, EmptyState, SectionHeader } from '@/components/ui'
import {
  formatVietnameseDate,
  formatVndPrice,
  resolvePaymentStatusMeta,
} from '@/features/profile/constants'
import { useThemeColors } from '@/theme'
import type { BillingPlanResponse } from '@/types/profile'
import { ProfileStatusRow } from './ProfileStatusRow'

export function BillingHistorySection({ billingPlan }: { billingPlan: BillingPlanResponse }) {
  const colors = useThemeColors()

  return (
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
                <ProfileStatusRow label="Mã giao dịch" value={payment.txnRef} />
                <ProfileStatusRow
                  label="Gói Premium"
                  value={`${payment.months} tháng (${payment.days} ngày)`}
                />
                <ProfileStatusRow label="Ngày tạo" value={createdLabel} />
                {paidLabel ? <ProfileStatusRow label="Ngày thanh toán" value={paidLabel} /> : null}
                {payment.bankCode ? (
                  <ProfileStatusRow label="Ngân hàng" value={payment.bankCode} />
                ) : null}
              </Card>
            )
          })}
        </View>
      )}
    </View>
  )
}
