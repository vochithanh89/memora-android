import { ScrollView, Text, View } from 'react-native'
import { Card } from '@/components/ui'
import type { ForgettingBucket, TimelineDay } from '@/types/stats'

export type AnalyticsRawDataTablesProps = {
  timeline: TimelineDay[]
  forgettingCurve: ForgettingBucket[]
}

function formatDateDdMm(isoDate: string): string {
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  const [, month, day] = parts
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`
}

function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`
}

export function AnalyticsRawDataTables({
  timeline,
  forgettingCurve,
}: AnalyticsRawDataTablesProps) {
  const studiedDays = [...timeline].reverse().filter((d) => d.reviews > 0)

  return (
    <View testID="analytics-raw-data-tables" className="gap-4">
      <Card testID="analytics-raw-timeline-card" variant="outlined" className="gap-3">
        <Text className="text-sm font-bold text-foreground">Lượt ôn theo ngày</Text>

        {studiedDays.length === 0 ? (
          <Text testID="analytics-raw-timeline-empty" className="text-xs text-muted">
            Chưa có lượt ôn tập nào trong khoảng thời gian này.
          </Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="min-w-[320px] flex-1">
              <View className="flex-row border-b border-border pb-2">
                <Text className="w-16 text-xs font-semibold text-muted">Ngày</Text>
                <Text className="w-16 text-right text-xs font-semibold text-muted">Lượt ôn</Text>
                <Text className="w-16 text-right text-xs font-semibold text-muted">Đã nhớ</Text>
                <Text className="w-16 text-right text-xs font-semibold text-muted">Từ mới</Text>
                <Text className="w-14 text-right text-xs font-semibold text-muted">Tỉ lệ</Text>
              </View>
              {studiedDays.map((day, idx) => {
                const isLast = idx === studiedDays.length - 1
                const rate = formatPercent(day.recalled / day.reviews)
                return (
                  <View
                    key={day.date}
                    testID={`analytics-raw-timeline-row-${day.date}`}
                    className={`flex-row py-2 ${isLast ? '' : 'border-b border-border/60'}`}
                  >
                    <Text className="w-16 text-xs font-medium text-foreground">
                      {formatDateDdMm(day.date)}
                    </Text>
                    <Text className="w-16 text-right text-xs text-foreground">{day.reviews}</Text>
                    <Text className="w-16 text-right text-xs text-foreground">{day.recalled}</Text>
                    <Text className="w-16 text-right text-xs text-foreground">{day.newCards}</Text>
                    <Text className="w-14 text-right text-xs font-semibold text-primary">
                      {rate}
                    </Text>
                  </View>
                )
              })}
            </View>
          </ScrollView>
        )}
      </Card>

      <Card testID="analytics-raw-forgetting-card" variant="outlined" className="gap-3">
        <Text className="text-sm font-bold text-foreground">Đường cong quên</Text>

        {forgettingCurve.length === 0 ? (
          <Text testID="analytics-raw-forgetting-empty" className="text-xs text-muted">
            Chưa có dữ liệu đường cong quên.
          </Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="min-w-[300px] flex-1">
              <View className="flex-row border-b border-border pb-2">
                <Text className="flex-1 pr-3 text-xs font-semibold text-muted">
                  Khoảng thời gian
                </Text>
                <Text className="w-16 text-right text-xs font-semibold text-muted">Lượt ôn</Text>
                <Text className="w-20 text-right text-xs font-semibold text-muted">Nhớ đúng</Text>
              </View>
              {forgettingCurve.map((bucket, idx) => {
                const isLast = idx === forgettingCurve.length - 1
                const rateText = bucket.recallRate === null ? '—' : formatPercent(bucket.recallRate)
                return (
                  <View
                    key={bucket.label}
                    testID={`analytics-raw-forgetting-row-${idx}`}
                    className={`flex-row py-2 ${isLast ? '' : 'border-b border-border/60'}`}
                  >
                    <Text className="flex-1 pr-3 text-xs font-medium text-foreground">
                      {bucket.label}
                    </Text>
                    <Text className="w-16 text-right text-xs text-foreground">
                      {bucket.reviews}
                    </Text>
                    <Text className="w-20 text-right text-xs font-semibold text-primary">
                      {rateText}
                    </Text>
                  </View>
                )
              })}
            </View>
          </ScrollView>
        )}
      </Card>
    </View>
  )
}
