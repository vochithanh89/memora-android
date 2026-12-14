import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Animated, Pressable, Text, View } from 'react-native'
import { decksApi } from '@/api/decks.api'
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
import { mapDeckErrorMessage } from '@/features/decks/validation'
import {
  computeStudySummary,
  createInitialStudySession,
  finishStudySession,
  flipStudyCard,
  formatStudyDuration,
  goToNextStudyCard,
  goToPreviousStudyCard,
  isValidDeckIdParam,
  type StudySessionState,
} from '@/features/study/session'
import { offlineCache } from '@/services/offline-cache'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { useAuthStore } from '@/stores/auth.store'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import { useThemeColors } from '@/theme'
import type { Deck } from '@/types/deck'

export default function StudySessionScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const params = useLocalSearchParams<{ deckId?: string | string[] }>()
  const rawDeckId = Array.isArray(params.deckId) ? params.deckId[0] : params.deckId
  const deckId = rawDeckId?.trim()

  const [deck, setDeck] = useState<Deck | null>(null)
  const [session, setSession] = useState<StudySessionState | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isOfflineMode, setIsOfflineMode] = useState(false)

  const navLockRef = useRef(false)
  const flipScale = useRef(new Animated.Value(1)).current

  const loadStudySession = useCallback(
    async (isCancelled: () => boolean) => {
      if (!isValidDeckIdParam(deckId)) {
        if (!isCancelled()) {
          setDeck(null)
          setSession(null)
          setError('Mã bộ từ không hợp lệ.')
          setIsLoading(false)
        }
        return
      }

      setIsLoading(true)
      setError(null)
      setDeck(null)
      setSession(null)
      setIsOfflineMode(false)

      try {
        const [deckRes, cardsRes] = await Promise.all([
          decksApi.getDeck(deckId),
          decksApi.listDeckCards(deckId),
        ])
        if (isCancelled()) return
        useNetworkStore.getState().markOnline()
        setDeck(deckRes)
        setSession(createInitialStudySession(cardsRes))
        if (userId) {
          await offlineCache.saveDeckDetail(userId, deckRes, cardsRes)
        }
      } catch (err) {
        if (isCancelled()) return
        if (isOfflineOrNetworkError(err)) {
          useNetworkStore.getState().markError(err)
          if (userId) {
            const cached = await offlineCache.getDeckDetail(userId, deckId)
            if (isCancelled()) return
            if (cached) {
              setIsOfflineMode(true)
              setDeck(cached.deck)
              setSession(createInitialStudySession(cached.cards))
              return
            }
          }
          setError('Cần kết nối Internet để tải bộ từ lần đầu.')
          return
        }
        setError(mapDeckErrorMessage(err, 'Không thể tải phiên học.'))
      } finally {
        if (!isCancelled()) {
          setIsLoading(false)
        }
      }
    },
    [deckId, userId],
  )

  useEffect(() => {
    let cancelled = false
    void loadStudySession(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadStudySession])

  function handleRetry() {
    void loadStudySession(() => false)
  }

  function handleExit() {
    if (session && session.cards.length > 0 && !session.isFinished) {
      Alert.alert(
        'Thoát phiên học?',
        'Tiến độ phiên học hiện tại sẽ không được lưu.',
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
    if (!session || session.isFinished) return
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
    setSession((prev) => (prev ? flipStudyCard(prev) : prev))
  }

  function runWithNavLock(updater: (prev: StudySessionState) => StudySessionState) {
    if (navLockRef.current) return
    navLockRef.current = true
    setSession((prev) => (prev ? updater(prev) : prev))
    void Promise.resolve().then(() => {
      navLockRef.current = false
    })
  }

  function handlePrev() {
    runWithNavLock(goToPreviousStudyCard)
  }

  function handleNext() {
    runWithNavLock(goToNextStudyCard)
  }

  function handleFinish() {
    runWithNavLock((prev) => finishStudySession(prev))
  }

  function handleRestart() {
    if (!session) return
    setSession(createInitialStudySession(session.cards))
  }

  const summary = useMemo(() => {
    if (!session || !deck || !session.isFinished) return null
    return computeStudySummary(session, deck.title)
  }, [deck, session])

  const currentCard = session ? session.cards[session.currentIndex] : undefined
  const totalCards = session?.cards.length ?? 0
  const isFirstCard = (session?.currentIndex ?? 0) === 0
  const isLastCard = totalCards > 0 && (session?.currentIndex ?? 0) >= totalCards - 1

  return (
    <ScreenContainer scrollable={session?.isFinished ?? false}>
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-0.5">
          <Text
            testID="study-deck-title"
            numberOfLines={1}
            className="text-lg font-bold text-foreground"
          >
            {deck?.title ?? 'Phiên học'}
          </Text>
          {session && totalCards > 0 && !session.isFinished ? (
            <View className="flex-row items-center gap-2">
              <Text testID="study-progress-text" className="text-xs font-medium text-muted">
                {session.currentIndex + 1} / {totalCards}
              </Text>
              {isOfflineMode ? <Badge label="Ngoại tuyến" variant="warning" /> : null}
            </View>
          ) : null}
        </View>

        <IconButton
          testID="study-exit-button"
          accessibilityLabel="Thoát phiên học"
          icon={<X size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={handleExit}
        />
      </View>

      {isLoading ? (
        <LoadingState testID="study-loading" variant="skeleton" />
      ) : error || !deck || !session ? (
        <ErrorState
          testID="study-error"
          retryTestID="study-retry-button"
          title="Không thể mở phiên học"
          message={error ?? 'Không tìm thấy bộ từ.'}
          onRetry={handleRetry}
        />
      ) : totalCards === 0 ? (
        <View className="flex-1 justify-center">
          <EmptyState
            testID="study-empty"
            icon={<BookOpen size={24} color={colors.primary} strokeWidth={2} />}
            title="Bộ từ chưa có thẻ để học"
            description="Hãy thêm ít nhất 1 flashcard vào bộ từ trước khi bắt đầu phiên học."
            actionLabel="Quay về bộ từ"
            onActionPress={() => router.back()}
          />
        </View>
      ) : session.isFinished && summary ? (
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
              onPress={handleRestart}
            />
            <Button
              testID="study-back-deck-button"
              title="Quay về bộ từ"
              variant="outline"
              onPress={() => router.back()}
            />
          </View>
        </View>
      ) : currentCard ? (
        <View className="flex-1 justify-between gap-5">
          <ProgressBar
            total={totalCards}
            segments={[{ value: session.currentIndex + 1, colorClass: 'bg-primary' }]}
          />

          <Animated.View style={{ flex: 1, transform: [{ scale: flipScale }] }}>
            <Pressable
              testID="study-flashcard"
              onPress={handleFlip}
              accessibilityRole="button"
              accessibilityLabel={
                session.isFlipped
                  ? 'Đang ở mặt sau, chạm để lật lại mặt trước'
                  : 'Đang ở mặt trước, chạm để xem nghĩa'
              }
              className="flex-1 justify-between rounded-3xl border border-border bg-surface p-6"
            >
              <View className="flex-row items-center justify-between">
                <Badge
                  label={session.isFlipped ? 'Mặt sau' : 'Mặt trước'}
                  variant={session.isFlipped ? 'primary' : 'neutral'}
                />
                <View className="flex-row items-center gap-2">
                  {!session.isFlipped && currentCard.partOfSpeech ? (
                    <Badge label={currentCard.partOfSpeech} variant="neutral" />
                  ) : null}
                  <SpeakButton
                    testID="study-speak-button"
                    text={currentCard.word}
                    language={deck.language}
                  />
                </View>
              </View>

              <View className="items-center gap-3 py-6">
                <Text
                  testID="study-card-word"
                  className="text-center text-3xl font-bold text-foreground"
                >
                  {currentCard.word}
                </Text>

                {currentCard.ipa ? (
                  <Text testID="study-card-ipa" className="text-center text-base text-muted">
                    {currentCard.ipa}
                  </Text>
                ) : null}

                {session.isFlipped ? (
                  <View className="mt-3 w-full items-center gap-3 border-t border-border pt-4">
                    <Text
                      testID="study-card-meaning"
                      className="text-center text-xl font-semibold text-primary"
                    >
                      {currentCard.meaning}
                    </Text>
                    {currentCard.example ? (
                      <Text
                        testID="study-card-example"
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
                <Text testID="study-flip-hint" className="text-xs font-medium text-muted">
                  {session.isFlipped
                    ? 'Chạm để lật lại mặt trước'
                    : 'Chạm vào thẻ để xem nghĩa'}
                </Text>
              </View>
            </Pressable>
          </Animated.View>

          <View className="gap-3">
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Button
                  testID="study-prev-button"
                  title="Trước"
                  variant="outline"
                  disabled={isFirstCard}
                  leftIcon={
                    <ChevronLeft
                      size={18}
                      color={isFirstCard ? colors.muted : colors.foreground}
                      strokeWidth={2}
                    />
                  }
                  onPress={handlePrev}
                />
              </View>
              <View className="flex-1">
                <Button
                  testID="study-next-button"
                  title="Tiếp"
                  variant="secondary"
                  disabled={isLastCard}
                  leftIcon={
                    <ChevronRight
                      size={18}
                      color={isLastCard ? colors.muted : colors.foreground}
                      strokeWidth={2}
                    />
                  }
                  onPress={handleNext}
                />
              </View>
            </View>

            <Button
              testID="study-finish-button"
              title="Hoàn thành"
              leftIcon={<CheckCircle2 size={18} color={colors.primaryForeground} strokeWidth={2} />}
              onPress={handleFinish}
            />
          </View>
        </View>
      ) : null}
    </ScreenContainer>
  )
}
