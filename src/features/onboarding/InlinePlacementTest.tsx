import { Award, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  ProgressBar,
} from '@/components/ui'
import { usePlacementTest } from '@/features/placement/usePlacementTest'
import { useThemeColors } from '@/theme'
import type { CefrLevel } from '@/types/auth'
import type { PlacementResultResponse } from '@/types/placement'

export type InlinePlacementTestProps = {
  onComplete: (level: CefrLevel, result: PlacementResultResponse) => void
  onCancel: () => void
}

export function InlinePlacementTest({ onComplete, onCancel }: InlinePlacementTestProps) {
  const colors = useThemeColors()
  const {
    questions,
    currentIndex,
    isLoading,
    isSubmitting,
    error,
    result,
    currentQuestion,
    selectedAnswer,
    isAnswered,
    isLast,
    loadTest,
    selectAnswer,
    goToPrevious,
    goToNext,
    submitTest,
  } = usePlacementTest({ autoLoad: true })

  if (isLoading) {
    return <LoadingState testID="inline-placement-loading" variant="skeleton" />
  }

  if (error && !questions) {
    return (
      <View className="gap-3">
        <ErrorState
          testID="inline-placement-error"
          retryTestID="inline-placement-retry-button"
          title="Không thể mở bài kiểm tra"
          message={error}
          onRetry={() => void loadTest()}
        />
        <Button
          testID="inline-placement-cancel-button"
          title="Quay lại chọn trình độ"
          variant="outline"
          onPress={onCancel}
        />
      </View>
    )
  }

  if (result) {
    return (
      <View testID="inline-placement-result-card" className="gap-4">
        <Card variant="elevated" className="gap-4">
          <View className="items-center gap-2 pt-2">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-soft">
              <Award size={26} color={colors.primary} strokeWidth={2} />
            </View>
            <Text className="text-sm font-medium text-muted">Trình độ ước tính của bạn</Text>
            <Text testID="inline-placement-result-level" className="text-4xl font-bold text-primary">
              {result.level}
            </Text>
            <Text testID="inline-placement-result-score" className="text-sm text-foreground">
              Đúng {result.correct} / {result.total} câu
            </Text>
          </View>

          {result.byLevel.length > 0 ? (
            <View className="gap-2 border-t border-border pt-3">
              <Text className="text-xs font-semibold text-muted">Chi tiết theo cấp độ CEFR</Text>
              <View className="flex-row flex-wrap gap-2">
                {result.byLevel.map((item) => (
                  <View
                    key={item.level}
                    className="min-w-[30%] flex-1 rounded-xl border border-border bg-background p-2.5"
                  >
                    <Text className="text-xs font-bold text-foreground">{item.level}</Text>
                    <Text className="text-xs text-muted">
                      {item.correct}/{item.total}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </Card>

        <Button
          testID="inline-placement-apply-button"
          title={`Dùng trình độ ${result.level} & Tiếp tục`}
          onPress={() => onComplete(result.level, result)}
        />
        <Button
          testID="inline-placement-cancel-button"
          title="Chọn trình độ thủ công"
          variant="outline"
          onPress={onCancel}
        />
      </View>
    )
  }

  if (!questions || questions.length === 0 || !currentQuestion) {
    return (
      <EmptyState
        testID="inline-placement-empty"
        title="Chưa có câu hỏi kiểm tra"
        description="Hiện chưa có đủ dữ liệu thư viện để tạo bài kiểm tra trình độ."
        actionLabel="Quay lại chọn trình độ"
        onActionPress={onCancel}
      />
    )
  }

  return (
    <View testID="inline-placement-container" className="gap-4">
      <View className="flex-row items-center justify-between gap-2">
        <View className="gap-0.5">
          <Text className="text-base font-bold text-foreground">Kiểm tra trình độ</Text>
          <Text testID="inline-placement-progress-text" className="text-xs text-muted">
            Câu {currentIndex + 1} / {questions.length}
          </Text>
        </View>
        <Button
          testID="inline-placement-cancel-button"
          title="Hủy"
          size="sm"
          variant="ghost"
          disabled={isSubmitting}
          onPress={onCancel}
        />
      </View>

      <ProgressBar
        total={questions.length}
        segments={[{ value: currentIndex + 1, colorClass: 'bg-primary' }]}
      />

      <Card variant="elevated" className="gap-2 py-5">
        <View className="flex-row items-center justify-between">
          <Text className="text-xs font-medium text-muted">Chọn nghĩa đúng</Text>
          <Badge label={currentQuestion.level} variant="primary" />
        </View>
        <Text testID="inline-placement-word" className="text-2xl font-bold text-foreground">
          {currentQuestion.word}
        </Text>
        {currentQuestion.ipa ? (
          <Text className="text-sm text-muted">{currentQuestion.ipa}</Text>
        ) : null}
      </Card>

      <View className="gap-2.5">
        {currentQuestion.options.map((opt, idx) => {
          const selected = isAnswered && selectedAnswer === opt
          return (
            <Pressable
              key={`${currentQuestion.id}-${idx}`}
              testID={`inline-placement-option-${idx}`}
              disabled={isSubmitting}
              onPress={() => selectAnswer(currentQuestion.id, opt)}
              className={`flex-row items-center justify-between rounded-xl border px-4 py-3.5 ${
                selected ? 'border-primary bg-primary-soft' : 'border-border bg-surface'
              }`}
            >
              <Text
                className={`flex-1 text-base ${
                  selected ? 'font-semibold text-primary' : 'text-foreground'
                }`}
              >
                {opt}
              </Text>
              {selected ? (
                <CheckCircle2 size={18} color={colors.primary} strokeWidth={2} />
              ) : null}
            </Pressable>
          )
        })}

        <Pressable
          testID="inline-placement-idk-button"
          disabled={isSubmitting}
          onPress={() => selectAnswer(currentQuestion.id, null)}
          className={`rounded-xl border px-4 py-3 ${
            isAnswered && selectedAnswer === null
              ? 'border-primary bg-primary-soft'
              : 'border-border bg-background'
          }`}
        >
          <Text
            className={`text-center text-sm font-medium ${
              isAnswered && selectedAnswer === null ? 'text-primary' : 'text-muted'
            }`}
          >
            Tôi không biết
          </Text>
        </Pressable>
      </View>

      {error ? (
        <View
          testID="inline-placement-submit-error"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-3"
        >
          <Text className="text-xs font-medium text-destructive">{error}</Text>
        </View>
      ) : null}

      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button
            testID="inline-placement-prev-button"
            title="Trước"
            variant="outline"
            disabled={currentIndex === 0 || isSubmitting}
            leftIcon={<ChevronLeft size={18} color={colors.foreground} strokeWidth={2} />}
            onPress={goToPrevious}
          />
        </View>
        <View className="flex-1">
          {isLast ? (
            <Button
              testID="inline-placement-submit-button"
              title="Nộp bài"
              loading={isSubmitting}
              disabled={isSubmitting}
              onPress={() => void submitTest()}
            />
          ) : (
            <Button
              testID="inline-placement-next-button"
              title="Tiếp"
              disabled={!isAnswered}
              leftIcon={
                <ChevronRight size={18} color={colors.primaryForeground} strokeWidth={2} />
              }
              onPress={goToNext}
            />
          )}
        </View>
      </View>
    </View>
  )
}
