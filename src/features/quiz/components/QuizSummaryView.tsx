import { CheckCircle2, RotateCcw } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Button, Card } from '@/components/ui'
import { formatStudyDuration } from '@/features/study/session'
import { useThemeColors } from '@/theme'
import type { QuizSummary } from '@/types/quiz'

export function QuizSummaryView({
  summary,
  onRetryWrong,
  onNewQuiz,
  onBack,
}: {
  summary: QuizSummary
  onRetryWrong: () => void
  onNewQuiz: () => void
  onBack: () => void
}) {
  const colors = useThemeColors()

  return (
    <View testID="quiz-result" className="gap-5">
      <Card variant="elevated" className="gap-4">
        <View className="items-center gap-2 pt-2">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-success/15">
            <CheckCircle2 size={26} color={colors.success} strokeWidth={2} />
          </View>
          <Text className="text-center text-2xl font-bold text-foreground">
            Kết quả Trắc nghiệm
          </Text>
          <Text className="text-center text-sm text-muted">{summary.deckTitle}</Text>
        </View>

        <View className="flex-row flex-wrap gap-3">
          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Độ chính xác</Text>
            <Text testID="quiz-result-accuracy" className="text-lg font-bold text-primary">
              {summary.accuracyPercent}%
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Thời gian</Text>
            <Text testID="quiz-result-duration" className="text-lg font-bold text-foreground">
              {formatStudyDuration(summary.durationSeconds)}
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Câu đúng</Text>
            <Text testID="quiz-result-correct" className="text-lg font-bold text-success">
              {summary.correctCount} / {summary.totalQuestions}
            </Text>
          </View>

          <View className="min-w-[45%] flex-1 rounded-xl border border-border bg-background p-3">
            <Text className="text-xs text-muted">Câu sai</Text>
            <Text testID="quiz-result-wrong" className="text-lg font-bold text-destructive">
              {summary.wrongCount}
            </Text>
          </View>
        </View>
      </Card>

      {summary.wrongQuestions.length > 0 ? (
        <View testID="quiz-wrong-list" className="gap-2.5">
          <Text className="text-base font-bold text-foreground">
            Các câu cần xem lại ({summary.wrongQuestions.length})
          </Text>
          {summary.wrongQuestions.map((q) => (
            <Card key={q.cardId} variant="outlined" className="gap-1">
              <Text className="text-sm font-bold text-foreground">{q.word}</Text>
              <Text className="text-xs text-success">Đáp án đúng: {q.meaning}</Text>
            </Card>
          ))}
        </View>
      ) : null}

      <View className="gap-3">
        {summary.wrongQuestions.length > 0 ? (
          <Button
            testID="quiz-retry-wrong-button"
            title="Làm lại câu sai"
            leftIcon={<RotateCcw size={18} color={colors.primaryForeground} strokeWidth={2} />}
            onPress={onRetryWrong}
          />
        ) : null}
        <Button
          testID="quiz-new-button"
          title="Làm bài mới"
          variant="secondary"
          onPress={onNewQuiz}
        />
        <Button
          testID="quiz-back-deck-button"
          title="Quay về bộ từ"
          variant="outline"
          onPress={onBack}
        />
      </View>
    </View>
  )
}
