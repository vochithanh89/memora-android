import type { CardItem } from '@/types/deck'

export type StudySessionState = {
  cards: CardItem[]
  currentIndex: number
  isFlipped: boolean
  viewedCardIds: Set<string>
  revealedCardIds: Set<string>
  startedAtMs: number
  finishedAtMs: number | null
  isFinished: boolean
}

export type StudySessionSummary = {
  deckTitle: string
  totalCards: number
  viewedCount: number
  revealedCount: number
  durationSeconds: number
  completionPercent: number
}

export function isValidDeckIdParam(deckId: string | undefined): deckId is string {
  return typeof deckId === 'string' && deckId.trim().length > 0
}

export function createInitialStudySession(
  cards: CardItem[],
  nowMs: number = Date.now(),
): StudySessionState {
  const viewedCardIds = new Set<string>()
  const firstCard = cards[0]
  if (firstCard) {
    viewedCardIds.add(firstCard.id)
  }

  return {
    cards,
    currentIndex: 0,
    isFlipped: false,
    viewedCardIds,
    revealedCardIds: new Set<string>(),
    startedAtMs: nowMs,
    finishedAtMs: null,
    isFinished: false,
  }
}

export function flipStudyCard(state: StudySessionState): StudySessionState {
  if (state.isFinished || state.cards.length === 0) return state

  const nextFlipped = !state.isFlipped
  const currentCard = state.cards[state.currentIndex]
  if (!currentCard) return state

  if (!nextFlipped) {
    return {
      ...state,
      isFlipped: false,
    }
  }

  const nextRevealed = new Set(state.revealedCardIds)
  nextRevealed.add(currentCard.id)

  return {
    ...state,
    isFlipped: true,
    revealedCardIds: nextRevealed,
  }
}

export function goToNextStudyCard(state: StudySessionState): StudySessionState {
  if (state.isFinished || state.currentIndex >= state.cards.length - 1) {
    return state
  }

  const nextIndex = state.currentIndex + 1
  const nextCard = state.cards[nextIndex]
  const nextViewed = new Set(state.viewedCardIds)
  if (nextCard) {
    nextViewed.add(nextCard.id)
  }

  return {
    ...state,
    currentIndex: nextIndex,
    isFlipped: false,
    viewedCardIds: nextViewed,
  }
}

export function goToPreviousStudyCard(state: StudySessionState): StudySessionState {
  if (state.isFinished || state.currentIndex <= 0) {
    return state
  }

  const prevIndex = state.currentIndex - 1
  const prevCard = state.cards[prevIndex]
  const nextViewed = new Set(state.viewedCardIds)
  if (prevCard) {
    nextViewed.add(prevCard.id)
  }

  return {
    ...state,
    currentIndex: prevIndex,
    isFlipped: false,
    viewedCardIds: nextViewed,
  }
}

export function finishStudySession(
  state: StudySessionState,
  nowMs: number = Date.now(),
): StudySessionState {
  if (state.isFinished) return state
  return {
    ...state,
    finishedAtMs: nowMs,
    isFinished: true,
  }
}

export function computeStudySummary(
  state: StudySessionState,
  deckTitle: string,
  nowMs: number = Date.now(),
): StudySessionSummary {
  const totalCards = state.cards.length
  const viewedCount = state.viewedCardIds.size
  const revealedCount = state.revealedCardIds.size
  const endMs = state.finishedAtMs ?? nowMs
  const durationSeconds = Math.max(0, Math.round((endMs - state.startedAtMs) / 1000))
  const completionPercent =
    totalCards > 0 ? Math.min(100, Math.round((viewedCount / totalCards) * 100)) : 0

  return {
    deckTitle,
    totalCards,
    viewedCount,
    revealedCount,
    durationSeconds,
    completionPercent,
  }
}

export function formatStudyDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safeSeconds / 60)
  const seconds = safeSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
