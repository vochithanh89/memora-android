import { CheckCircle2, RotateCcw } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Button, Card } from '@/components/ui'
import type { ReviewSessionSummary } from '@/features/review/session'
import { formatStudyDuration } from '@/features/study/session'
import { useThemeColors } from '@/theme'
import type { ReviewProgress, StudyCard } from '@/types/review'

const STATUS_LABELS: Record<'new' | 'learning' | 'mastered', string> = {
  new: 'Mới',
  learning: 'Đang học',
  mastered: 'Thành thạo',
}

export function ReviewSummaryView({
  summary,
  lastProgress,
  forgottenCards,
  onRestudyForgotten,
  onContinue,
  onBack,
}: {
  summary: ReviewSessionSummary
  lastProgress: ReviewProgress | null
  forgottenCards: StudyCard[]
  onRestudyForgotten: () => void
  onContinue: () => void
  onBack: () => void
}) {
  const colors = useThemeColors()

  return (
    <View className="gap-5">
      <Card testID="review-summary-card" variant="elevated" className="gap-4">
        <View className="items-center gap-2 pt-2">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-success/15">
            <CheckCircle2 size={26} color={colors.success} strokeWidth={2} />
          </View>
          <Text className="text-center text-2xl font-bold text-foreground">
            Hoàn thành ôn tập
          </Text>
          <Text className="text-center text-sm text-muted">{summary.title}</Text>
        </View>

        <View className="flex-row flex-wrap gap-3">
          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Đã chấm điểm</Text>
            <Text
              testID="review-summary-reviewed"
              className="text-lg font-bold text-foreground"
            >
              {summary.reviewedCount}
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Đã nhớ</Text>
            <Text
              testID="review-summary-recalled"
              className="text-lg font-bold text-success"
            >
              {summary.recalledCount}
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Chưa nhớ</Text>
            <Text
              testID="review-summary-forgotten"
              className="text-lg font-bold text-warning"
            >
              {summary.forgottenCount}
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Thời gian</Text>
            <Text
              testID="review-summary-duration"
              className="text-lg font-bold text-foreground"
            >
              {formatStudyDuration(summary.durationSeconds)}
            </Text>
          </View>
        </View>

        {lastProgress ? (
          <View className="rounded-xl border border-border bg-background p-3">
            <Text testID="review-summary-last-status" className="text-xs text-muted">
              Trạng thái thẻ cuối: {STATUS_LABELS[lastProgress.status]} (chuỗi nhớ:{' '}
              {lastProgress.streak})
            </Text>
          </View>
        ) : null}
      </Card>

      <View className="gap-3">
        {forgottenCards.length > 0 ? (
          <Button
            testID="review-restudy-forgotten-button"
            title={`Ôn lại ${forgottenCards.length} thẻ chưa nhớ`}
            variant="primary"
            leftIcon={<RotateCcw size={18} color={colors.primaryForeground} strokeWidth={2} />}
            onPress={onRestudyForgotten}
          />
        ) : null}
        <Button
          testID="review-continue-button"
          title="Kiểm tra thẻ tiếp theo"
          variant={forgottenCards.length > 0 ? 'secondary' : 'primary'}
          leftIcon={
            <RotateCcw
              size={18}
              color={forgottenCards.length > 0 ? colors.primary : colors.primaryForeground}
              strokeWidth={2}
            />
          }
          onPress={onContinue}
        />
        <Button
          testID="review-back-button"
          title="Quay lại"
          variant="outline"
          onPress={onBack}
        />
      </View>
    </View>
  )
}
