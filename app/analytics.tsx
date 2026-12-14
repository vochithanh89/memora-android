import { useRouter } from 'expo-router'
import { ArrowLeft, BarChart3, Crown, Flame, Sparkles, Table2 } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, RefreshControl, Text, View } from 'react-native'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui'
import { AnalyticsRawDataTables } from '@/features/analytics/AnalyticsRawDataTables'
import { ForgettingCurveChart } from '@/features/analytics/ForgettingCurveChart'
import { TimelineChart } from '@/features/analytics/TimelineChart'
import { useLearningAnalytics } from '@/features/analytics/useLearningAnalytics'
import { useThemeColors } from '@/theme'
import type { OverviewStats, StatsRangeDays } from '@/types/stats'

const RANGE_OPTIONS: readonly StatsRangeDays[] = [7, 30, 90]

export default function AnalyticsScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const [showRawData, setShowRawData] = useState(false)
  const {
    days,
    overview,
    timeline,
    forgettingCurve,
    overviewLoading,
    chartsLoading,
    overviewError,
    chartsError,
    isPremiumRequired,
    refreshing,
    setDays,
    retryOverview,
    retryCharts,
    refresh,
  } = useLearningAnalytics(30)

  const totalTimelineReviews =
    timeline?.reduce((sum, item) => sum + Math.max(0, item.reviews), 0) ?? 0
  const hasForgettingData =
    forgettingCurve?.some((bucket) => bucket.recallRate !== null) ?? false
  const isChartsEmpty =
    !chartsLoading &&
    !isPremiumRequired &&
    !chartsError &&
    timeline !== null &&
    totalTimelineReviews === 0 &&
    !hasForgettingData

  return (
    <ScreenContainer
      scrollable
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
      }
    >
      {/* Header */}
      <View className="flex-row items-center gap-3">
        <IconButton
          testID="analytics-back-button"
          accessibilityLabel="Quay lại"
          icon={<ArrowLeft size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={() => router.back()}
        />
        <View className="flex-1">
          <Text className="text-xl font-bold text-foreground">Thống kê học tập</Text>
          <Text className="text-xs text-muted">
            Theo dõi tiến độ, lượt ôn và đường cong quên
          </Text>
        </View>
      </View>

      {/* Overview (Free) */}
      <View className="gap-3">
        <SectionHeader title="Tổng quan" />

        {overviewLoading && !overview ? (
          <LoadingState testID="analytics-overview-loading" variant="skeleton" />
        ) : overviewError && !overview ? (
          <ErrorState
            testID="analytics-overview-error"
            retryTestID="analytics-overview-retry"
            title="Không thể tải tổng quan"
            message={overviewError}
            onRetry={retryOverview}
          />
        ) : overview ? (
          <>
            {overviewError ? (
              <Card variant="soft" className="flex-row items-center justify-between gap-3">
                <Text className="flex-1 text-xs font-medium text-warning">
                  {overviewError}
                </Text>
                <Button
                  title="Thử lại"
                  size="sm"
                  variant="ghost"
                  onPress={retryOverview}
                />
              </Card>
            ) : null}
            <AnalyticsOverviewGrid stats={overview} />
          </>
        ) : null}
      </View>

      {/* Range Selector */}
      <View className="gap-3">
        <SectionHeader title="Biểu đồ tiến độ" />
        <View
          testID="analytics-range-selector"
          className="flex-row gap-2"
          accessibilityRole="tablist"
        >
          {RANGE_OPTIONS.map((option) => {
            const active = days === option
            return (
              <Pressable
                key={option}
                testID={`analytics-range-${option}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Xem thống kê ${option} ngày`}
                onPress={() => setDays(option)}
                className={`min-h-[44px] flex-1 items-center justify-center rounded-xl border px-3 py-2 ${
                  active
                    ? 'border-primary bg-primary'
                    : 'border-border bg-surface'
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    active ? 'text-primary-foreground' : 'text-foreground'
                  }`}
                >
                  {option} ngày
                </Text>
              </Pressable>
            )
          })}
        </View>

        {/* Charts Content */}
        {chartsLoading ? (
          <LoadingState testID="analytics-charts-loading" variant="skeleton" />
        ) : isPremiumRequired ? (
          <Card testID="analytics-premium-gate" variant="elevated" className="gap-4">
            <View className="items-center gap-3 pt-2">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-soft">
                <Crown size={24} color={colors.primary} strokeWidth={2} />
              </View>
              <Text className="text-center text-lg font-bold text-foreground">
                Biểu đồ chuyên sâu MEMORA Premium
              </Text>
              <Text className="text-center text-sm leading-5 text-muted">
                Biểu đồ lượt ôn theo ngày và đường cong quên là tính năng thuộc gói
                MEMORA Premium. Bạn vẫn có thể xem số liệu tổng quan miễn phí bất kỳ
                lúc nào.
              </Text>
            </View>
            <View className="gap-2">
              <Button
                testID="analytics-upgrade-button"
                title="Nâng cấp Premium"
                leftIcon={
                  <Sparkles size={18} color={colors.primaryForeground} strokeWidth={2} />
                }
                onPress={() => router.push('/(tabs)/profile')}
              />
              <Button
                testID="analytics-premium-back"
                title="Quay lại"
                variant="outline"
                onPress={() => router.back()}
              />
            </View>
          </Card>
        ) : chartsError && !timeline && !forgettingCurve ? (
          <ErrorState
            testID="analytics-charts-error"
            retryTestID="analytics-charts-retry"
            title="Không thể tải biểu đồ"
            message={chartsError}
            onRetry={retryCharts}
          />
        ) : isChartsEmpty ? (
          <EmptyState
            testID="analytics-charts-empty"
            icon={<BarChart3 size={28} color={colors.muted} strokeWidth={2} />}
            title="Chưa có dữ liệu biểu đồ"
            description={`Chưa có lượt ôn tập nào trong ${days} ngày qua. Hãy bắt đầu ôn tập flashcard để theo dõi tiến độ của bạn.`}
            actionLabel="Ôn tập ngay"
            onActionPress={() => router.push('/(tabs)/review')}
          />
        ) : (
          <View className="gap-4">
            {chartsError ? (
              <Card
                testID="analytics-charts-partial-error"
                variant="soft"
                className="flex-row items-center justify-between gap-3"
              >
                <Text className="flex-1 text-xs font-medium text-warning">
                  {chartsError}
                </Text>
                <Button
                  testID="analytics-charts-partial-retry"
                  title="Thử lại"
                  size="sm"
                  variant="ghost"
                  onPress={retryCharts}
                />
              </Card>
            ) : null}

            {timeline ? <TimelineChart days={timeline} /> : null}
            {forgettingCurve ? (
              <ForgettingCurveChart buckets={forgettingCurve} />
            ) : null}

            {(timeline && timeline.length > 0) ||
            (forgettingCurve && forgettingCurve.length > 0) ? (
              <View className="gap-3">
                <Button
                  testID="analytics-raw-toggle"
                  title={showRawData ? 'Ẩn bảng số liệu' : 'Xem bảng số liệu'}
                  variant="outline"
                  size="sm"
                  leftIcon={<Table2 size={16} color={colors.foreground} strokeWidth={2} />}
                  onPress={() => setShowRawData((v) => !v)}
                />
                {showRawData ? (
                  <AnalyticsRawDataTables
                    timeline={timeline ?? []}
                    forgettingCurve={forgettingCurve ?? []}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        )}
      </View>
    </ScreenContainer>
  )
}

function AnalyticsOverviewGrid({ stats }: { stats: OverviewStats }) {
  const colors = useThemeColors()
  const accuracyLabel =
    stats.accuracy === null ? 'Chưa có dữ liệu' : `${Math.round(stats.accuracy * 100)}%`

  const items: Array<{
    testID: string
    label: string
    value: string
    highlight?: 'primary' | 'success' | 'warning'
  }> = [
    { testID: 'analytics-overview-decks', label: 'Số bộ từ', value: String(stats.deckCount) },
    { testID: 'analytics-overview-cards', label: 'Tổng số thẻ', value: String(stats.totalCards) },
    { testID: 'analytics-overview-learned', label: 'Đã học', value: String(stats.learned), highlight: 'primary' },
    { testID: 'analytics-overview-mastered', label: 'Đã thành thạo', value: String(stats.mastered), highlight: 'success' },
    { testID: 'analytics-overview-new', label: 'Thẻ mới', value: String(stats.new) },
    { testID: 'analytics-overview-due', label: 'Cần ôn tập', value: String(stats.due), highlight: 'warning' },
    { testID: 'analytics-overview-today', label: 'Lượt ôn hôm nay', value: String(stats.reviewsToday) },
    { testID: 'analytics-overview-accuracy', label: 'Độ chính xác', value: accuracyLabel },
  ]

  return (
    <View testID="analytics-overview-grid" className="gap-3">
      <View className="flex-row flex-wrap gap-3">
        {items.map((item) => (
          <Card key={item.testID} variant="outlined" className="min-w-[46%] flex-1 gap-1 p-3.5">
            <Text className="text-xs text-muted">{item.label}</Text>
            <Text
              testID={item.testID}
              className={`text-lg font-bold ${
                item.highlight === 'primary'
                  ? 'text-primary'
                  : item.highlight === 'success'
                    ? 'text-success'
                    : item.highlight === 'warning'
                      ? 'text-warning'
                      : 'text-foreground'
              }`}
            >
              {item.value}
            </Text>
          </Card>
        ))}

        <Card variant="outlined" className="min-w-[46%] flex-1 gap-1 p-3.5">
          <Text className="text-xs text-muted">Chuỗi ngày học</Text>
          <View className="flex-row items-center gap-1.5">
            <Flame size={18} color={colors.warning} strokeWidth={2} />
            <Text testID="analytics-overview-streak" className="text-lg font-bold text-foreground">
              {stats.streakDays} ngày
            </Text>
          </View>
        </Card>
      </View>
    </View>
  )
}
