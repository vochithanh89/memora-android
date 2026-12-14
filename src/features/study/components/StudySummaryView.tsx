import { CheckCircle2, RotateCcw } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Button, Card, ProgressBar } from '@/components/ui'
import { formatStudyDuration, type StudySessionSummary } from '@/features/study/session'
import { useThemeColors } from '@/theme'

export function StudySummaryView({
  summary,
  onRestart,
  onBack,
}: {
  summary: StudySessionSummary
  onRestart: () => void
  onBack: () => void
}) {
  const colors = useThemeColors()

  return (
    <View className="gap-5">
      <Card testID="study-summary-card" variant="elevated" className="gap-4">
        <View className="items-center gap-2 pt-2">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-success/15">
            <CheckCircle2 size={26} color={colors.success} strokeWidth={2} />
          </View>
          <Text className="text-center text-2xl font-bold text-foreground">
            Hoàn thành phiên học
          </Text>
          <Text className="text-center text-sm text-muted">{summary.deckTitle}</Text>
        </View>

        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-medium text-muted">Tỷ lệ hoàn thành</Text>
            <Text
              testID="study-summary-completion"
              className="text-sm font-bold text-primary"
            >
              {summary.completionPercent}%
            </Text>
          </View>
          <ProgressBar
            total={summary.totalCards}
            segments={[{ value: summary.viewedCount, colorClass: 'bg-primary' }]}
          />
        </View>

        <View className="flex-row flex-wrap gap-3">
          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Tổng số thẻ</Text>
            <Text testID="study-summary-total" className="text-lg font-bold text-foreground">
              {summary.totalCards}
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Thẻ đã xem</Text>
            <Text testID="study-summary-viewed" className="text-lg font-bold text-foreground">
              {summary.viewedCount}
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Đã lật xem nghĩa</Text>
            <Text
              testID="study-summary-revealed"
              className="text-lg font-bold text-foreground"
            >
              {summary.revealedCount}
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Thời gian học</Text>
            <Text
              testID="study-summary-duration"
              className="text-lg font-bold text-foreground"
            >
              {formatStudyDuration(summary.durationSeconds)}
            </Text>
          </View>
        </View>
      </Card>

      <View className="gap-3">
        <Button
          testID="study-restart-button"
          title="Học lại"
          leftIcon={<RotateCcw size={18} color={colors.primaryForeground} strokeWidth={2} />}
          onPress={onRestart}
        />
        <Button
          testID="study-back-deck-button"
          title="Quay về bộ từ"
          variant="outline"
          onPress={onBack}
        />
      </View>
    </View>
  )
}
