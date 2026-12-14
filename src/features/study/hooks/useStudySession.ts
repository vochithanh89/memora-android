import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated } from 'react-native'
import { decksApi } from '@/api/decks.api'
import { mapDeckErrorMessage } from '@/features/decks/validation'
import {
  computeStudySummary,
  createInitialStudySession,
  finishStudySession,
  flipStudyCard,
  goToNextStudyCard,
  goToPreviousStudyCard,
  isValidDeckIdParam,
  type StudySessionState,
} from '@/features/study/session'
import { offlineCache } from '@/services/offline-cache'
import { useAuthStore } from '@/stores/auth.store'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import type { Deck } from '@/types/deck'

export function useStudySession(deckId: string | undefined) {
  const userId = useAuthStore((s) => s.user?.id ?? '')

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

  return {
    deck,
    session,
    isLoading,
    error,
    isOfflineMode,
    flipScale,
    summary,
    currentCard,
    totalCards,
    isFirstCard,
    isLastCard,
    handleRetry,
    handleFlip,
    handlePrev,
    handleNext,
    handleFinish,
    handleRestart,
  }
}
