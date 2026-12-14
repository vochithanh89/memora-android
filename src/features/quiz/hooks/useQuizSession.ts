import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { decksApi } from '@/api/decks.api'
import { quizApi } from '@/api/quiz.api'
import { reviewsApi } from '@/api/reviews.api'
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
import { isValidDeckIdParam } from '@/features/study/session'
import { useNetworkStore } from '@/stores/network.store'
import type { QuizAnswerRecord, QuizDirection, QuizSessionState } from '@/types/quiz'

export function useQuizSession({
  deckId,
  rawCardCount,
  rawDeckTitle,
}: {
  deckId: string
  rawCardCount?: string
  rawDeckTitle?: string
}) {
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
      setSubmitError(
        mapReviewErrorMessage(err, 'Không thể lưu kết quả câu trả lời. Vui lòng thử lại.'),
      )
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

  function resetSession() {
    setSession(null)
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

  return {
    deckTitle,
    deckLanguage,
    cardCount,
    isLoadingMeta,
    metaError,
    availableCounts,
    selectedCount,
    setSelectedCount,
    selectedDirection,
    setSelectedDirection,
    isStarting,
    loadError,
    session,
    isSubmittingReview,
    submitError,
    currentQuestion,
    activeRecord,
    isConfirmed,
    summary,
    loadDeckMeta,
    handleStartQuiz,
    handleSelectOption,
    handleRetrySubmit,
    handleNextQuestion,
    handleRetryWrong,
    resetSession,
  }
}
