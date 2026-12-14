import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  ChevronLeft,
  ChevronRight,
  Repeat,
  RotateCw,
  Shuffle,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react-native'
import { Animated, Pressable, Text, View } from 'react-native'
import {
  AppBanner,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { RecallMeter } from '@/features/cards/CardMetricsBadges'
import { ReviewSummaryView } from '@/features/review/components/ReviewSummaryView'
import { useReviewSession } from '@/features/review/hooks/useReviewSession'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { useThemeColors } from '@/theme'

const STATUS_LABELS: Record<'new' | 'learning' | 'mastered', string> = {
  new: 'Mới',
  learning: 'Đang học',
  mastered: 'Thành thạo',
}

export default function ReviewSessionScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const params = useLocalSearchParams<{ deckId?: string | string[] }>()
  const rawDeckId = Array.isArray(params.deckId) ? params.deckId[0] : params.deckId
  const deckId = rawDeckId?.trim()

  const review = useReviewSession(deckId)

  const hasActiveProgress = Boolean(
    review.session &&
      review.session.cards.length > 0 &&
      !review.session.isFinished &&
      review.session.reviewedCount > 0,
  )
  const exitGuard = useUnsavedChangesGuard({
    isDirty: hasActiveProgress,
    isSaving: review.isSubmitting,
  })

  function handleExit() {
    exitGuard.handleBackPress(() => router.back())
  }

  return (
    <ScreenContainer scrollable={review.session?.isFinished ?? false}>
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1 gap-0.5">
          <Text
            testID="review-deck-title"
            numberOfLines={1}
            className="text-lg font-bold text-foreground"
          >
            {review.headerTitle}
          </Text>
          {review.session && review.totalCards > 0 && !review.session.isFinished ? (
            <Text testID="review-progress-text" className="text-xs font-medium text-muted">
              {review.session.currentIndex + 1} / {review.totalCards} (còn {review.remainingCards}{' '}
              thẻ)
            </Text>
          ) : null}
        </View>

        <View className="flex-row items-center gap-2">
          {review.session && review.totalCards > 0 && !review.session.isFinished ? (
            <IconButton
              testID="review-shuffle-button"
              accessibilityLabel="Trộn thẻ còn lại"
              disabled={!review.canShuffle}
              icon={
                <Shuffle
                  size={18}
                  color={review.canShuffle ? colors.foreground : colors.muted}
                  strokeWidth={2}
                />
              }
              onPress={review.handleShuffle}
            />
          ) : null}
          <IconButton
            testID="review-exit-button"
            accessibilityLabel="Thoát phiên ôn tập"
            icon={<X size={20} color={colors.foreground} strokeWidth={2} />}
            onPress={handleExit}
          />
        </View>
      </View>

      {review.isLoading ? (
        <LoadingState testID="review-loading" variant="skeleton" />
      ) : review.error || !review.session ? (
        <ErrorState
          testID="review-error"
          retryTestID="review-retry-button"
          title="Không thể mở phiên ôn tập"
          message={review.error ?? 'Đã xảy ra lỗi.'}
          onRetry={review.handleRetry}
        />
      ) : review.totalCards === 0 ? (
        <View className="flex-1 justify-center">
          <EmptyState
            testID="review-empty"
            icon={<Repeat size={24} color={colors.primary} strokeWidth={2} />}
            title="Không có thẻ cần ôn lúc này"
            description={
              review.newRemaining === 0
                ? 'Bạn đã dùng hết giới hạn thẻ mới hôm nay và hiện chưa có thẻ nào đến hạn ôn.'
                : 'Tất cả thẻ đến hạn trong bộ từ này đã được ôn xong.'
            }
            actionLabel="Quay lại"
            onActionPress={() => router.back()}
          />
        </View>
      ) : review.session.isFinished && review.summary ? (
        <ReviewSummaryView
          summary={review.summary}
          lastProgress={review.session.lastProgress}
          forgottenCards={review.session.forgottenCards}
          onRestudyForgotten={review.handleRestudyForgotten}
          onContinue={review.handleRetry}
          onBack={() => router.back()}
        />
      ) : review.currentCard ? (
        <View className="flex-1 justify-between gap-4">
          <ProgressBar
            total={review.totalCards}
            segments={[{ value: review.session.reviewedCount, colorClass: 'bg-success' }]}
          />

          <Animated.View style={{ flex: 1, transform: [{ scale: review.flipScale }] }}>
            <Pressable
              testID="review-flashcard"
              onPress={review.handleFlip}
              disabled={review.isSubmitting}
              accessibilityRole="button"
              accessibilityLabel={
                review.session.isFlipped
                  ? 'Đang ở mặt sau, hãy chọn mức độ ghi nhớ'
                  : 'Đang ở mặt trước, chạm để xem nghĩa'
              }
              className="flex-1 justify-between rounded-3xl border border-border bg-surface p-6"
            >
              <View className="gap-2">
                <View className="flex-row items-center justify-between gap-3">
                  <Badge label={STATUS_LABELS[review.currentCard.status]} variant="neutral" />
                  <SpeakButton
                    testID="review-speak-button"
                    text={review.currentCard.word}
                    language={review.currentCard.deckLanguage ?? review.sessionLanguage}
                  />
                </View>

                {review.currentCard.partOfSpeech ||
                review.currentCard.recallProbability !== null ? (
                  <View className="flex-row items-center justify-between gap-3">
                    <View className="flex-1">
                      {review.currentCard.partOfSpeech ? (
                        <Text
                          testID="review-card-pos"
                          numberOfLines={1}
                          className="text-xs font-medium text-muted"
                        >
                          {review.currentCard.partOfSpeech}
                        </Text>
                      ) : null}
                    </View>
                    {review.currentCard.recallProbability !== null ? (
                      <RecallMeter
                        testID="review-card-recall"
                        recallProbability={review.currentCard.recallProbability}
                        compact
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>

              <View className="items-center gap-3 py-6">
                <Text
                  testID="review-card-word"
                  className="text-center text-3xl font-bold text-foreground"
                >
                  {review.currentCard.word}
                </Text>

                {review.currentCard.ipa ? (
                  <Text testID="review-card-ipa" className="text-center text-base text-muted">
                    {review.currentCard.ipa}
                  </Text>
                ) : null}

                {review.session.isFlipped ? (
                  <View className="mt-3 w-full items-center gap-3 border-t border-border pt-4">
                    <Text
                      testID="review-card-meaning"
                      className="text-center text-xl font-semibold text-primary"
                    >
                      {review.currentCard.meaning}
                    </Text>
                    {review.currentCard.example ? (
                      <Text
                        testID="review-card-example"
                        className="text-center text-sm italic leading-5 text-muted"
                      >
                        {review.currentCard.example}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>

              <View className="flex-row items-center justify-center gap-2">
                <RotateCw size={15} color={colors.muted} strokeWidth={2} />
                <Text testID="review-flip-hint" className="text-xs font-medium text-muted">
                  {review.session.isFlipped
                    ? 'Đánh giá mức độ ghi nhớ bên dưới'
                    : 'Chạm vào thẻ để xem nghĩa'}
                </Text>
              </View>
            </Pressable>
          </Animated.View>

          {review.submitError ? (
            <AppBanner testID="review-submit-error" variant="error" message={review.submitError} />
          ) : null}

          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <Button
                testID="review-prev-button"
                title="Thẻ trước"
                variant="outline"
                size="sm"
                disabled={!review.canGoPrevious || review.isSubmitting}
                leftIcon={
                  <ChevronLeft
                    size={16}
                    color={
                      review.canGoPrevious && !review.isSubmitting
                        ? colors.foreground
                        : colors.muted
                    }
                    strokeWidth={2}
                  />
                }
                onPress={review.handlePrevious}
              />
            </View>
            <View className="flex-1">
              <Button
                testID="review-next-button"
                title="Thẻ sau"
                variant="outline"
                size="sm"
                disabled={!review.canGoNext || review.isSubmitting}
                leftIcon={
                  <ChevronRight
                    size={16}
                    color={
                      review.canGoNext && !review.isSubmitting ? colors.foreground : colors.muted
                    }
                    strokeWidth={2}
                  />
                }
                onPress={review.handleNext}
              />
            </View>
          </View>

          {review.session.isFlipped ? (
            <View testID="review-rating-actions" className="flex-row gap-3">
              <View className="flex-1">
                <Button
                  testID="review-rate-forgot"
                  title="Chưa nhớ"
                  variant="outline"
                  loading={review.isSubmitting}
                  disabled={review.isSubmitting}
                  leftIcon={<ThumbsDown size={18} color={colors.destructive} strokeWidth={2} />}
                  onPress={() => void review.handleRate(false)}
                />
              </View>
              <View className="flex-1">
                <Button
                  testID="review-rate-recalled"
                  title="Đã nhớ"
                  variant="primary"
                  loading={review.isSubmitting}
                  disabled={review.isSubmitting}
                  leftIcon={
                    <ThumbsUp size={18} color={colors.primaryForeground} strokeWidth={2} />
                  }
                  onPress={() => void review.handleRate(true)}
                />
              </View>
            </View>
          ) : (
            <Button
              testID="review-reveal-button"
              title="Hiện đáp án"
              variant="secondary"
              onPress={review.handleFlip}
            />
          )}
        </View>
      ) : null}
      <ConfirmDialog
        visible={exitGuard.showDialog}
        testID="review-exit-dialog"
        confirmTestID="review-exit-confirm"
        cancelTestID="review-exit-cancel"
        title="Thoát phiên ôn tập?"
        message="Các thẻ bạn đã chấm điểm đã được lưu. Các thẻ còn lại sẽ giữ trong hàng đợi."
        confirmText="Thoát"
        cancelText="Ở lại"
        variant="destructive"
        onConfirm={() => exitGuard.confirmDiscard(() => router.back())}
        onCancel={exitGuard.stay}
      />
    </ScreenContainer>
  )
}
