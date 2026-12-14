import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Repeat,
  RotateCcw,
  RotateCw,
  Shuffle,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Animated, Pressable, Text, View } from 'react-native'
import { reviewsApi } from '@/api/reviews.api'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { clearCachedDeckCards } from '@/features/cards/card-cache'
import { RecallMeter } from '@/features/cards/CardMetricsBadges'
import {
  canGoNextReviewCard,
  canGoPreviousReviewCard,
  computeResponseMs,
  computeReviewSummary,
  createRestudyForgottenSession,
  createReviewSession,
  flipReviewCard,
  goToNextReviewCard,
  goToPreviousReviewCard,
  mapReviewErrorMessage,
  recordReviewSuccess,
  shuffleRemainingReviewCards,
  type ReviewQueueCard,
  type ReviewSessionState,
} from '@/features/review/session'
import { formatStudyDuration, isValidDeckIdParam } from '@/features/study/session'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { useReviewBadgeStore } from '@/stores/review-badge.store'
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
  const isGlobal = deckId === 'all'

  const [sessionTitle, setSessionTitle] = useState('Ôn tập SRS')
  const [sessionLanguage, setSessionLanguage] = useState<string>('en')
  const [newRemaining, setNewRemaining] = useState<number | null>(null)
  const [session, setSession] = useState<ReviewSessionState | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)
  const flipScale = useRef(new Animated.Value(1)).current

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadQueue = useCallback(
    async (isCancelled: () => boolean) => {
      if (!isValidDeckIdParam(deckId)) {
        if (!isCancelled()) {
          setSession(null)
          setError('Mã bộ từ không hợp lệ.')
          setIsLoading(false)
        }
        return
      }

      setIsLoading(true)
      setError(null)
      setSubmitError(null)
      setSession(null)

      try {
        let cards: ReviewQueueCard[] = []
        if (isGlobal) {
          const res = await reviewsApi.getDueReviews()
          if (isCancelled()) return
          cards = res.cards
          setSessionTitle('Ôn tập hôm nay')
          setSessionLanguage('en')
          setNewRemaining(null)
        } else {
          const res = await reviewsApi.getDeckStudyQueue(deckId, { mode: 'due' })
          if (isCancelled()) return
          cards = res.cards
          setSessionTitle(res.deck.title)
          setSessionLanguage(res.deck.language)
          setNewRemaining(res.newRemaining)
        }
        setSession(createReviewSession(cards))
      } catch (err) {
        if (isCancelled()) return
        setError(mapReviewErrorMessage(err, 'Không thể tải hàng đợi ôn tập.'))
      } finally {
        if (!isCancelled()) {
          setIsLoading(false)
        }
      }
    },
    [deckId, isGlobal],
  )

  useEffect(() => {
    let cancelled = false
    void loadQueue(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadQueue])

  function handleRetry() {
    void loadQueue(() => false)
  }

  function handleExit() {
    if (session && session.cards.length > 0 && !session.isFinished && session.reviewedCount > 0) {
      Alert.alert(
        'Thoát phiên ôn tập?',
        'Các thẻ bạn đã chấm điểm đã được lưu. Các thẻ còn lại sẽ giữ trong hàng đợi.',
        [
          { text: 'Ở lại', style: 'cancel' },
          {
            text: 'Thoát',
            style: 'destructive',
            onPress: () => router.back(),
          },
        ],
      )
      return
    }
    router.back()
  }

  function handleFlip() {
    if (!session || session.isFinished || isSubmitting) return
    Animated.sequence([
      Animated.timing(flipScale, {
        toValue: 0.97,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.spring(flipScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 24,
        bounciness: 6,
      }),
    ]).start()
    setSession((prev) => (prev ? flipReviewCard(prev) : prev))
  }

  function handlePrevious() {
    if (!session || isSubmitting || !canGoPreviousReviewCard(session)) return
    setSubmitError(null)
    setSession((prev) => (prev ? goToPreviousReviewCard(prev) : prev))
  }

  function handleNext() {
    if (!session || isSubmitting || !canGoNextReviewCard(session)) return
    setSubmitError(null)
    setSession((prev) => (prev ? goToNextReviewCard(prev) : prev))
  }

  function handleShuffle() {
    if (!session || isSubmitting || session.isFinished) return
    setSubmitError(null)
    setSession((prev) => (prev ? shuffleRemainingReviewCards(prev) : prev))
  }

  async function handleRate(recalled: boolean) {
    if (submitLockRef.current || isSubmitting || !session || session.isFinished) return
    const currentCard = session.cards[session.currentIndex]
    if (!currentCard || !session.isFlipped) return

    submitLockRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)

    const nowMs = Date.now()
    const responseMs = computeResponseMs(session, nowMs)

    try {
      const res = await reviewsApi.submitReview({
        cardId: currentCard.id,
        recalled,
        responseMs,
        clientReviewId: session.pendingClientReviewId,
        source: 'flashcard',
      })

      clearCachedDeckCards(currentCard.deckId)
      void useReviewBadgeStore.getState().refreshDueCount({ force: true })

      if (!mountedRef.current) return
      setSession((prev) =>
        prev ? recordReviewSuccess(prev, recalled, res.progress, Date.now()) : prev,
      )
    } catch (err) {
      if (!mountedRef.current) return
      setSubmitError(mapReviewErrorMessage(err, 'Không thể lưu kết quả ôn tập. Vui lòng thử lại.'))
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setIsSubmitting(false)
      }
    }
  }

  const summary = useMemo(() => {
    if (!session || !session.isFinished) return null
    return computeReviewSummary(session, sessionTitle)
  }, [session, sessionTitle])

  const currentCard = session ? session.cards[session.currentIndex] : undefined
  const totalCards = session?.cards.length ?? 0
  const remainingCards = session ? Math.max(0, totalCards - session.reviewedCount) : 0
  const canGoPrevious = session ? canGoPreviousReviewCard(session) : false
  const canGoNext = session ? canGoNextReviewCard(session) : false
  const canShuffle = Boolean(session && !session.isFinished && remainingCards > 1 && !isSubmitting)
  const headerTitle = currentCard?.deckTitle ?? sessionTitle

  return (
    <ScreenContainer scrollable={session?.isFinished ?? false}>
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1 gap-0.5">
          <Text
            testID="review-deck-title"
            numberOfLines={1}
            className="text-lg font-bold text-foreground"
          >
            {headerTitle}
          </Text>
          {session && totalCards > 0 && !session.isFinished ? (
            <Text testID="review-progress-text" className="text-xs font-medium text-muted">
              {session.currentIndex + 1} / {totalCards} (còn {remainingCards} thẻ)
            </Text>
          ) : null}
        </View>

        <View className="flex-row items-center gap-2">
          {session && totalCards > 0 && !session.isFinished ? (
            <IconButton
              testID="review-shuffle-button"
              accessibilityLabel="Trộn thẻ còn lại"
              disabled={!canShuffle}
              icon={
                <Shuffle
                  size={18}
                  color={canShuffle ? colors.foreground : colors.muted}
                  strokeWidth={2}
                />
              }
              onPress={handleShuffle}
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

      {isLoading ? (
        <LoadingState testID="review-loading" variant="skeleton" />
      ) : error || !session ? (
        <ErrorState
          testID="review-error"
          retryTestID="review-retry-button"
          title="Không thể mở phiên ôn tập"
          message={error ?? 'Đã xảy ra lỗi.'}
          onRetry={handleRetry}
        />
      ) : totalCards === 0 ? (
        <View className="flex-1 justify-center">
          <EmptyState
            testID="review-empty"
            icon={<Repeat size={24} color={colors.primary} strokeWidth={2} />}
            title="Không có thẻ cần ôn lúc này"
            description={
              newRemaining === 0
                ? 'Bạn đã dùng hết giới hạn thẻ mới hôm nay và hiện chưa có thẻ nào đến hạn ôn.'
                : 'Tất cả thẻ đến hạn trong bộ từ này đã được ôn xong.'
            }
            actionLabel="Quay lại"
            onActionPress={() => router.back()}
          />
        </View>
      ) : session.isFinished && summary ? (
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

            {session.lastProgress ? (
              <View className="rounded-xl border border-border bg-background p-3">
                <Text testID="review-summary-last-status" className="text-xs text-muted">
                  Trạng thái thẻ cuối: {STATUS_LABELS[session.lastProgress.status]} (chuỗi nhớ:{' '}
                  {session.lastProgress.streak})
                </Text>
              </View>
            ) : null}
          </Card>

          <View className="gap-3">
            {session.forgottenCards.length > 0 ? (
              <Button
                testID="review-restudy-forgotten-button"
                title={`Ôn lại ${session.forgottenCards.length} thẻ chưa nhớ`}
                variant="primary"
                leftIcon={<RotateCcw size={18} color={colors.primaryForeground} strokeWidth={2} />}
                onPress={() => {
                  setSubmitError(null)
                  setSession((prev) => (prev ? createRestudyForgottenSession(prev) : prev))
                }}
              />
            ) : null}
            <Button
              testID="review-continue-button"
              title="Kiểm tra thẻ tiếp theo"
              variant={session.forgottenCards.length > 0 ? 'secondary' : 'primary'}
              leftIcon={
                <RotateCcw
                  size={18}
                  color={
                    session.forgottenCards.length > 0 ? colors.primary : colors.primaryForeground
                  }
                  strokeWidth={2}
                />
              }
              onPress={() => void loadQueue(() => false)}
            />
            <Button
              testID="review-back-button"
              title="Quay lại"
              variant="outline"
              onPress={() => router.back()}
            />
          </View>
        </View>
      ) : currentCard ? (
        <View className="flex-1 justify-between gap-4">
          <ProgressBar
            total={totalCards}
            segments={[{ value: session.reviewedCount, colorClass: 'bg-success' }]}
          />

          <Animated.View style={{ flex: 1, transform: [{ scale: flipScale }] }}>
            <Pressable
              testID="review-flashcard"
              onPress={handleFlip}
              disabled={isSubmitting}
              accessibilityRole="button"
              accessibilityLabel={
                session.isFlipped
                  ? 'Đang ở mặt sau, hãy chọn mức độ ghi nhớ'
                  : 'Đang ở mặt trước, chạm để xem nghĩa'
              }
              className="flex-1 justify-between rounded-3xl border border-border bg-surface p-6"
            >
              <View className="gap-2">
                <View className="flex-row items-center justify-between gap-3">
                  <Badge label={STATUS_LABELS[currentCard.status]} variant="neutral" />
                  <SpeakButton
                    testID="review-speak-button"
                    text={currentCard.word}
                    language={currentCard.deckLanguage ?? sessionLanguage}
                  />
                </View>

                {currentCard.partOfSpeech || currentCard.recallProbability !== null ? (
                  <View className="flex-row items-center justify-between gap-3">
                    <View className="flex-1">
                      {currentCard.partOfSpeech ? (
                        <Text
                          testID="review-card-pos"
                          numberOfLines={1}
                          className="text-xs font-medium text-muted"
                        >
                          {currentCard.partOfSpeech}
                        </Text>
                      ) : null}
                    </View>
                    {currentCard.recallProbability !== null ? (
                      <RecallMeter
                        testID="review-card-recall"
                        recallProbability={currentCard.recallProbability}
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
                  {currentCard.word}
                </Text>

                {currentCard.ipa ? (
                  <Text testID="review-card-ipa" className="text-center text-base text-muted">
                    {currentCard.ipa}
                  </Text>
                ) : null}

                {session.isFlipped ? (
                  <View className="mt-3 w-full items-center gap-3 border-t border-border pt-4">
                    <Text
                      testID="review-card-meaning"
                      className="text-center text-xl font-semibold text-primary"
                    >
                      {currentCard.meaning}
                    </Text>
                    {currentCard.example ? (
                      <Text
                        testID="review-card-example"
                        className="text-center text-sm italic leading-5 text-muted"
                      >
                        {currentCard.example}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>

              <View className="flex-row items-center justify-center gap-2">
                <RotateCw size={15} color={colors.muted} strokeWidth={2} />
                <Text testID="review-flip-hint" className="text-xs font-medium text-muted">
                  {session.isFlipped
                    ? 'Đánh giá mức độ ghi nhớ bên dưới'
                    : 'Chạm vào thẻ để xem nghĩa'}
                </Text>
              </View>
            </Pressable>
          </Animated.View>

          {submitError ? (
            <View
              testID="review-submit-error"
              className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
            >
              <Text className="text-sm font-medium text-destructive">{submitError}</Text>
            </View>
          ) : null}

          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <Button
                testID="review-prev-button"
                title="Thẻ trước"
                variant="outline"
                size="sm"
                disabled={!canGoPrevious || isSubmitting}
                leftIcon={
                  <ChevronLeft
                    size={16}
                    color={canGoPrevious && !isSubmitting ? colors.foreground : colors.muted}
                    strokeWidth={2}
                  />
                }
                onPress={handlePrevious}
              />
            </View>
            <View className="flex-1">
              <Button
                testID="review-next-button"
                title="Thẻ sau"
                variant="outline"
                size="sm"
                disabled={!canGoNext || isSubmitting}
                leftIcon={
                  <ChevronRight
                    size={16}
                    color={canGoNext && !isSubmitting ? colors.foreground : colors.muted}
                    strokeWidth={2}
                  />
                }
                onPress={handleNext}
              />
            </View>
          </View>

          {session.isFlipped ? (
            <View testID="review-rating-actions" className="flex-row gap-3">
              <View className="flex-1">
                <Button
                  testID="review-rate-forgot"
                  title="Chưa nhớ"
                  variant="outline"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                  leftIcon={<ThumbsDown size={18} color={colors.destructive} strokeWidth={2} />}
                  onPress={() => void handleRate(false)}
                />
              </View>
              <View className="flex-1">
                <Button
                  testID="review-rate-recalled"
                  title="Đã nhớ"
                  variant="primary"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                  leftIcon={
                    <ThumbsUp size={18} color={colors.primaryForeground} strokeWidth={2} />
                  }
                  onPress={() => void handleRate(true)}
                />
              </View>
            </View>
          ) : (
            <Button
              testID="review-reveal-button"
              title="Hiện đáp án"
              variant="secondary"
              onPress={handleFlip}
            />
          )}
        </View>
      ) : null}
    </ScreenContainer>
  )
}
