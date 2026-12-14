import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  CheckCircle2,
  Crown,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import { decksApi } from '@/api/decks.api'
import { quizApi } from '@/api/quiz.api'
import { reviewsApi } from '@/api/reviews.api'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  IconButton,
  LoadingState,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui'
import { clearCachedDeckCards } from '@/features/cards/card-cache'
import {
  advanceQuizQuestion,
  computeQuizSummary,
  confirmQuizReviewSuccess,
  createQuizSession,
  reshuffleWrongQuestions,
  selectQuizAnswer,
} from '@/features/quiz/session'
import {
  getAvailableQuizCounts,
  getDefaultQuizCount,
  mapQuizError,
  type MappedQuizError,
} from '@/features/quiz/validation'
import { mapReviewErrorMessage } from '@/features/review/session'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { formatStudyDuration, isValidDeckIdParam } from '@/features/study/session'
import { useNetworkStore } from '@/stores/network.store'
import { useThemeColors } from '@/theme'
import type { QuizAnswerRecord, QuizDirection, QuizSessionState } from '@/types/quiz'

const DIRECTIONS: { value: QuizDirection; label: string; hint: string }[] = [
  { value: 'word_to_meaning', label: 'Từ → Nghĩa', hint: 'Xem từ vựng, chọn nghĩa đúng' },
  { value: 'meaning_to_word', label: 'Nghĩa → Từ', hint: 'Xem nghĩa, chọn từ vựng đúng' },
]

export default function QuizScreen() {
  const router = useRouter()
  const colors = useThemeColors()
  const connectivity = useNetworkStore((s) => s.connectivity)
  const params = useLocalSearchParams<{
    deckId?: string | string[]
    cardCount?: string | string[]
    deckTitle?: string | string[]
  }>()

  const rawDeckId = Array.isArray(params.deckId) ? params.deckId[0] : params.deckId
  const deckId = rawDeckId?.trim() ?? ''
  const rawCardCount = Array.isArray(params.cardCount) ? params.cardCount[0] : params.cardCount
  const rawDeckTitle = Array.isArray(params.deckTitle) ? params.deckTitle[0] : params.deckTitle

  const parsedParamCount = rawCardCount ? Number(rawCardCount) : NaN
  const hasParamCount = Number.isFinite(parsedParamCount) && parsedParamCount >= 0

  const [deckTitle, setDeckTitle] = useState(rawDeckTitle ?? 'Trắc nghiệm')
  const [deckLanguage, setDeckLanguage] = useState('en')
  const [cardCount, setCardCount] = useState<number>(hasParamCount ? parsedParamCount : 0)
  const [isLoadingMeta, setIsLoadingMeta] = useState(!hasParamCount)
  const [metaError, setMetaError] = useState<MappedQuizError | null>(null)

  const [selectedCount, setSelectedCount] = useState<number>(
    getDefaultQuizCount(hasParamCount ? parsedParamCount : 10),
  )
  const [selectedDirection, setSelectedDirection] = useState<QuizDirection>('word_to_meaning')

  const [isStarting, setIsStarting] = useState(false)
  const [loadError, setLoadError] = useState<MappedQuizError | null>(null)
  const [session, setSession] = useState<QuizSessionState | null>(null)

  const [isSubmittingReview, setIsSubmittingReview] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadDeckMeta = useCallback(async () => {
    if (!isValidDeckIdParam(deckId)) {
      setMetaError({ kind: 'not_found', message: 'Mã bộ từ không hợp lệ.' })
      setIsLoadingMeta(false)
      return
    }
    if (hasParamCount) {
      setIsLoadingMeta(false)
      return
    }

    setIsLoadingMeta(true)
    setMetaError(null)
    try {
      const deck = await decksApi.getDeck(deckId)
      if (!mountedRef.current) return
      setDeckTitle(deck.title)
      setCardCount(deck.cardCount)
      setSelectedCount(getDefaultQuizCount(deck.cardCount))
    } catch (err) {
      if (!mountedRef.current) return
      setMetaError(mapQuizError(err))
    } finally {
      if (mountedRef.current) {
        setIsLoadingMeta(false)
      }
    }
  }, [deckId, hasParamCount])

  useEffect(() => {
    void loadDeckMeta()
  }, [loadDeckMeta])

  const availableCounts = useMemo(() => getAvailableQuizCounts(cardCount), [cardCount])

  async function handleStartQuiz() {
    if (isStarting || cardCount < 2) return
    setIsStarting(true)
    setLoadError(null)
    setSubmitError(null)

    try {
      const res = await quizApi.getDeckQuiz(deckId, {
        count: selectedCount,
        direction: selectedDirection,
      })
      if (!mountedRef.current) return
      useNetworkStore.getState().markOnline()
      setDeckTitle(res.deck.title)
      setDeckLanguage(res.deck.language)
      setSession(
        createQuizSession({
          deckId: res.deck.id,
          deckTitle: res.deck.title,
          direction: res.direction,
          questions: res.questions,
        }),
      )
    } catch (err) {
      if (!mountedRef.current) return
      setLoadError(mapQuizError(err))
    } finally {
      if (mountedRef.current) {
        setIsStarting(false)
      }
    }
  }

  async function submitPendingToBackend(record: QuizAnswerRecord) {
    if (submitLockRef.current || isSubmittingReview) return

    submitLockRef.current = true
    setIsSubmittingReview(true)
    setSubmitError(null)

    try {
      await reviewsApi.submitReview({
        cardId: record.cardId,
        recalled: record.correct,
        responseMs: record.responseMs,
        clientReviewId: record.clientReviewId,
        source: 'quiz',
      })
      clearCachedDeckCards(deckId)
      if (!mountedRef.current) return
      setSession((prev) => (prev ? confirmQuizReviewSuccess(prev) : prev))
    } catch (err) {
      if (!mountedRef.current) return
      setSubmitError(mapReviewErrorMessage(err, 'Không thể lưu kết quả câu trả lời. Vui lòng thử lại.'))
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setIsSubmittingReview(false)
      }
    }
  }

  function handleSelectOption(chosenIndex: number) {
    if (!session || session.isFinished || isSubmittingReview || submitLockRef.current) return
    const currentQuestion = session.questions[session.currentIndex]
    if (!currentQuestion) return
    if (session.answers[currentQuestion.cardId] || session.pendingAnswer) return

    const nextState = selectQuizAnswer(session, chosenIndex)
    setSession(nextState)

    if (!nextState.isPracticeRetry && nextState.pendingAnswer) {
      void submitPendingToBackend(nextState.pendingAnswer)
    }
  }

  function handleRetrySubmit() {
    if (!session?.pendingAnswer) return
    void submitPendingToBackend(session.pendingAnswer)
  }

  function handleNextQuestion() {
    setSubmitError(null)
    setSession((prev) => (prev ? advanceQuizQuestion(prev) : prev))
  }

  function handleRetryWrong() {
    if (!session) return
    const summary = computeQuizSummary(session)
    if (summary.wrongQuestions.length === 0) return

    const reshuffled = reshuffleWrongQuestions(summary.wrongQuestions)
    setSubmitError(null)
    setSession(
      createQuizSession({
        deckId: session.deckId,
        deckTitle: session.deckTitle,
        direction: session.direction,
        questions: reshuffled,
        isPracticeRetry: true,
      }),
    )
  }

  function handleExit() {
    if (session && !session.isFinished && Object.keys(session.answers).length > 0) {
      Alert.alert(
        'Thoát bài trắc nghiệm?',
        'Các câu đã trả lời đã được lưu tiến độ ôn tập. Bạn có muốn thoát?',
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

  const currentQuestion = session ? session.questions[session.currentIndex] : undefined
  const activeRecord: QuizAnswerRecord | undefined = currentQuestion
    ? (session?.answers[currentQuestion.cardId] ??
      (session?.pendingAnswer?.cardId === currentQuestion.cardId
        ? session.pendingAnswer
        : undefined))
    : undefined
  const isConfirmed = Boolean(currentQuestion && session?.answers[currentQuestion.cardId])
  const summary = useMemo(
    () => (session && session.isFinished ? computeQuizSummary(session) : null),
    [session],
  )

  return (
    <ScreenContainer scrollable={!session || session.isFinished}>
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text testID="quiz-deck-title" numberOfLines={1} className="text-lg font-bold text-foreground">
              {deckTitle}
            </Text>
            <Badge label="Premium" variant="primary" />
          </View>
          {session && !session.isFinished ? (
            <Text testID="quiz-progress-text" className="text-xs font-medium text-muted">
              Câu {session.currentIndex + 1} / {session.questions.length}
              {session.isPracticeRetry ? ' (Luyện lại câu sai)' : ''}
            </Text>
          ) : null}
        </View>

        <IconButton
          testID="quiz-exit-button"
          accessibilityLabel="Thoát trắc nghiệm"
          icon={<X size={20} color={colors.foreground} strokeWidth={2} />}
          onPress={handleExit}
        />
      </View>

      {isLoadingMeta || isStarting ? (
        <LoadingState testID="quiz-loading" variant="skeleton" />
      ) : metaError ? (
        <ErrorState
          testID="quiz-meta-error"
          retryTestID="quiz-meta-retry"
          title="Không thể tải bộ từ"
          message={metaError.message}
          onRetry={() => void loadDeckMeta()}
        />
      ) : loadError?.kind === 'premium_required' ? (
        <Card testID="quiz-premium-required" variant="elevated" className="gap-4">
          <View className="items-center gap-3 pt-2">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-soft">
              <Crown size={24} color={colors.primary} strokeWidth={2} />
            </View>
            <Text className="text-center text-xl font-bold text-foreground">
              Tính năng MEMORA Premium
            </Text>
            <Text className="text-center text-sm leading-5 text-muted">
              {loadError.message}
            </Text>
          </View>
          <Button
            testID="quiz-premium-back"
            title="Quay về bộ từ"
            variant="outline"
            onPress={() => router.back()}
          />
        </Card>
      ) : loadError ? (
        <ErrorState
          testID="quiz-load-error"
          retryTestID="quiz-load-retry"
          title="Không thể tạo bài trắc nghiệm"
          message={loadError.message}
          onRetry={() => void handleStartQuiz()}
        />
      ) : !session ? (
        <View testID="quiz-setup" className="gap-5">
          {cardCount < 2 ? (
            <Card testID="quiz-not-enough-cards" variant="outlined" className="gap-3">
              <Text className="text-base font-bold text-foreground">Chưa đủ thẻ để làm Quiz</Text>
              <Text className="text-sm text-muted">
                Bộ từ cần có ít nhất 2 thẻ để tạo câu hỏi trắc nghiệm 4 đáp án.
              </Text>
              <Button
                title="Quay về bộ từ"
                variant="outline"
                onPress={() => router.back()}
              />
            </Card>
          ) : (
            <>
              <Card variant="outlined" className="gap-3">
                <Text className="text-sm font-semibold text-foreground">Số lượng câu hỏi</Text>
                <View className="flex-row flex-wrap gap-2">
                  {availableCounts.map((cnt) => {
                    const active = selectedCount === cnt
                    return (
                      <Pressable
                        key={cnt}
                        testID={`quiz-count-${cnt}`}
                        onPress={() => setSelectedCount(cnt)}
                        className={`rounded-xl border px-4 py-2.5 ${
                          active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                        }`}
                      >
                        <Text
                          className={`text-sm font-semibold ${
                            active ? 'text-primary' : 'text-foreground'
                          }`}
                        >
                          {cnt} câu
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>
              </Card>

              <Card variant="outlined" className="gap-3">
                <Text className="text-sm font-semibold text-foreground">Chiều câu hỏi</Text>
                <View className="gap-2">
                  {DIRECTIONS.map((dir) => {
                    const active = selectedDirection === dir.value
                    return (
                      <Pressable
                        key={dir.value}
                        testID={`quiz-direction-${dir.value}`}
                        onPress={() => setSelectedDirection(dir.value)}
                        className={`gap-0.5 rounded-xl border p-3.5 ${
                          active ? 'border-primary bg-primary-soft' : 'border-border bg-background'
                        }`}
                      >
                        <Text
                          className={`text-sm font-semibold ${
                            active ? 'text-primary' : 'text-foreground'
                          }`}
                        >
                          {dir.label}
                        </Text>
                        <Text className="text-xs text-muted">{dir.hint}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              </Card>

              {connectivity === 'offline' ? (
                <View className="rounded-xl border border-warning/30 bg-warning/10 p-3.5">
                  <Text className="text-sm font-medium text-warning">
                    Trắc nghiệm cần kết nối Internet để lấy câu hỏi và đồng bộ tiến độ.
                  </Text>
                </View>
              ) : null}

              <Button
                testID="quiz-start-button"
                title="Bắt đầu Quiz"
                disabled={connectivity === 'offline'}
                leftIcon={<Sparkles size={18} color={colors.primaryForeground} strokeWidth={2} />}
                onPress={() => void handleStartQuiz()}
              />
            </>
          )}
        </View>
      ) : session.isFinished && summary ? (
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
                onPress={handleRetryWrong}
              />
            ) : null}
            <Button
              testID="quiz-new-button"
              title="Làm bài mới"
              variant="secondary"
              onPress={() => setSession(null)}
            />
            <Button
              testID="quiz-back-deck-button"
              title="Quay về bộ từ"
              variant="outline"
              onPress={() => router.back()}
            />
          </View>
        </View>
      ) : currentQuestion ? (
        <View className="flex-1 justify-between gap-4">
          <ProgressBar
            total={session.questions.length}
            segments={[{ value: session.currentIndex + 1, colorClass: 'bg-primary' }]}
          />

          <Card testID="quiz-question-card" variant="elevated" className="gap-2 py-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-medium text-muted">
                {session.direction === 'word_to_meaning' ? 'Chọn nghĩa đúng' : 'Chọn từ đúng'}
              </Text>
              <View className="flex-row items-center gap-2">
                {currentQuestion.partOfSpeech ? (
                  <Badge label={currentQuestion.partOfSpeech} variant="neutral" />
                ) : null}
                {session.direction === 'word_to_meaning' || activeRecord ? (
                  <SpeakButton
                    testID="quiz-speak-button"
                    text={currentQuestion.word}
                    language={deckLanguage}
                  />
                ) : null}
              </View>
            </View>
            <Text testID="quiz-question-prompt" className="text-2xl font-bold text-foreground">
              {currentQuestion.prompt}
            </Text>
            {session.direction === 'word_to_meaning' && currentQuestion.ipa ? (
              <Text className="text-sm text-muted">{currentQuestion.ipa}</Text>
            ) : null}
          </Card>

          <View className="gap-2.5">
            {currentQuestion.options.map((optionText, idx) => {
              const isChosen = activeRecord?.chosenIndex === idx
              const isCorrectOption = idx === currentQuestion.answerIndex

              let optionStyle = 'border-border bg-surface'
              let textStyle = 'text-foreground'
              if (activeRecord) {
                if (isCorrectOption) {
                  optionStyle = 'border-success bg-success/10'
                  textStyle = 'text-success font-semibold'
                } else if (isChosen && !activeRecord.correct) {
                  optionStyle = 'border-destructive bg-destructive/10'
                  textStyle = 'text-destructive font-semibold'
                }
              }

              return (
                <Pressable
                  key={`${currentQuestion.cardId}-${idx}`}
                  testID={`quiz-option-${idx}`}
                  disabled={Boolean(activeRecord) || isSubmittingReview}
                  onPress={() => handleSelectOption(idx)}
                  className={`flex-row items-center justify-between rounded-xl border px-4 py-3.5 ${optionStyle}`}
                >
                  <Text className={`flex-1 text-base ${textStyle}`}>{optionText}</Text>
                  {activeRecord && isCorrectOption ? (
                    <CheckCircle2 size={18} color={colors.success} strokeWidth={2} />
                  ) : activeRecord && isChosen && !activeRecord.correct ? (
                    <XCircle size={18} color={colors.destructive} strokeWidth={2} />
                  ) : null}
                </Pressable>
              )
            })}
          </View>

          {submitError ? (
            <View
              testID="quiz-submit-error"
              className="gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5"
            >
              <Text className="text-sm font-medium text-destructive">{submitError}</Text>
              <Button
                testID="quiz-retry-submit"
                title="Thử lại"
                size="sm"
                variant="outline"
                loading={isSubmittingReview}
                onPress={handleRetrySubmit}
              />
            </View>
          ) : null}

          {isConfirmed ? (
            <View className="gap-2.5">
              <Text
                testID="quiz-feedback-text"
                className={`text-center text-sm font-semibold ${
                  activeRecord?.correct ? 'text-success' : 'text-destructive'
                }`}
              >
                {activeRecord?.correct ? 'Chính xác!' : 'Chưa chính xác'}
              </Text>
              <Button
                testID="quiz-next-button"
                title={
                  session.currentIndex >= session.questions.length - 1
                    ? 'Xem kết quả'
                    : 'Câu tiếp theo'
                }
                onPress={handleNextQuestion}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </ScreenContainer>
  )
}
