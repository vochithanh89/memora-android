import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated } from 'react-native'
import { reviewsApi } from '@/api/reviews.api'
import { clearCachedDeckCards } from '@/features/cards/card-cache'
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
import { isValidDeckIdParam } from '@/features/study/session'
import { useReviewBadgeStore } from '@/stores/review-badge.store'

export function useReviewSession(deckId: string | undefined) {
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

  function handleRestudyForgotten() {
    setSubmitError(null)
    setSession((prev) => (prev ? createRestudyForgottenSession(prev) : prev))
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

  return {
    isGlobal,
    sessionLanguage,
    newRemaining,
    session,
    isLoading,
    error,
    isSubmitting,
    submitError,
    flipScale,
    summary,
    currentCard,
    totalCards,
    remainingCards,
    canGoPrevious,
    canGoNext,
    canShuffle,
    headerTitle,
    handleRetry,
    handleFlip,
    handlePrevious,
    handleNext,
    handleShuffle,
    handleRestudyForgotten,
    handleRate,
  }
}
