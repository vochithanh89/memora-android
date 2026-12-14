import { ApiError, formatApiError } from '@/api/errors'
import type { ReviewProgress, StudyCard } from '@/types/review'

export type ReviewQueueCard = StudyCard & {
  deckTitle?: string
  deckLanguage?: string
}

export type ReviewSessionState = {
  cards: ReviewQueueCard[]
  currentIndex: number
  isFlipped: boolean
  flippedCardIds: Record<string, boolean>
  cardShownAtMs: number
  pendingClientReviewId: string
  cardClientReviewIds: Record<string, string>
  reviewedCount: number
  recalledCount: number
  forgottenCount: number
  forgottenCards: ReviewQueueCard[]
  lastProgress: ReviewProgress | null
  startedAtMs: number
  finishedAtMs: number | null
  isFinished: boolean
}

export type ReviewSessionSummary = {
  title: string
  totalCards: number
  reviewedCount: number
  recalledCount: number
  forgottenCount: number
  durationSeconds: number
}

export function generateClientReviewId(): string {
  const cryptoObj = globalThis.crypto as { randomUUID?: () => string } | undefined
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16)
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function createReviewSession(
  cards: ReviewQueueCard[],
  nowMs: number = Date.now(),
  initialReviewId: string = generateClientReviewId(),
): ReviewSessionState {
  const firstCard = cards[0]
  return {
    cards,
    currentIndex: 0,
    isFlipped: false,
    flippedCardIds: {},
    cardShownAtMs: nowMs,
    pendingClientReviewId: initialReviewId,
    cardClientReviewIds: firstCard ? { [firstCard.id]: initialReviewId } : {},
    reviewedCount: 0,
    recalledCount: 0,
    forgottenCount: 0,
    forgottenCards: [],
    lastProgress: null,
    startedAtMs: nowMs,
    finishedAtMs: null,
    isFinished: false,
  }
}

export function flipReviewCard(state: ReviewSessionState): ReviewSessionState {
  if (state.isFinished || state.cards.length === 0) return state
  const currentCard = state.cards[state.currentIndex]
  const nextFlipped = !state.isFlipped
  return {
    ...state,
    isFlipped: nextFlipped,
    flippedCardIds: currentCard
      ? { ...state.flippedCardIds, [currentCard.id]: nextFlipped }
      : state.flippedCardIds,
  }
}

export function canGoPreviousReviewCard(state: ReviewSessionState): boolean {
  return !state.isFinished && state.currentIndex > state.reviewedCount
}

export function canGoNextReviewCard(state: ReviewSessionState): boolean {
  return !state.isFinished && state.currentIndex < state.cards.length - 1
}

function moveReviewCursor(
  state: ReviewSessionState,
  targetIndex: number,
  nowMs: number,
): ReviewSessionState {
  const targetCard = state.cards[targetIndex]
  if (!targetCard) return state

  const existingReviewId = state.cardClientReviewIds[targetCard.id]
  const reviewId = existingReviewId ?? generateClientReviewId()

  return {
    ...state,
    currentIndex: targetIndex,
    isFlipped: Boolean(state.flippedCardIds[targetCard.id]),
    cardShownAtMs: nowMs,
    pendingClientReviewId: reviewId,
    cardClientReviewIds: existingReviewId
      ? state.cardClientReviewIds
      : { ...state.cardClientReviewIds, [targetCard.id]: reviewId },
  }
}

export function goToPreviousReviewCard(
  state: ReviewSessionState,
  nowMs: number = Date.now(),
): ReviewSessionState {
  if (!canGoPreviousReviewCard(state)) return state
  return moveReviewCursor(state, state.currentIndex - 1, nowMs)
}

export function goToNextReviewCard(
  state: ReviewSessionState,
  nowMs: number = Date.now(),
): ReviewSessionState {
  if (!canGoNextReviewCard(state)) return state
  return moveReviewCursor(state, state.currentIndex + 1, nowMs)
}

export function shuffleRemainingReviewCards(
  state: ReviewSessionState,
  randomFn: () => number = Math.random,
  nowMs: number = Date.now(),
): ReviewSessionState {
  if (state.isFinished) return state
  // Keep already-reviewed cards fixed at the front and only shuffle remaining unrated cards.
  const reviewed = state.cards.slice(0, state.reviewedCount)
  const remaining = state.cards.slice(state.reviewedCount)
  if (remaining.length <= 1) return state

  for (let i = remaining.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1))
    const tmp = remaining[i]!
    remaining[i] = remaining[j]!
    remaining[j] = tmp
  }

  const nextCards = [...reviewed, ...remaining]
  const nextIndex = state.reviewedCount
  const firstRemaining = nextCards[nextIndex]!
  const existingReviewId = state.cardClientReviewIds[firstRemaining.id]
  const reviewId = existingReviewId ?? generateClientReviewId()

  return {
    ...state,
    cards: nextCards,
    currentIndex: nextIndex,
    isFlipped: Boolean(state.flippedCardIds[firstRemaining.id]),
    cardShownAtMs: nowMs,
    pendingClientReviewId: reviewId,
    cardClientReviewIds: existingReviewId
      ? state.cardClientReviewIds
      : { ...state.cardClientReviewIds, [firstRemaining.id]: reviewId },
  }
}

export function computeResponseMs(state: ReviewSessionState, nowMs: number = Date.now()): number {
  return Math.max(0, Math.round(nowMs - state.cardShownAtMs))
}

export function recordReviewSuccess(
  state: ReviewSessionState,
  recalled: boolean,
  progress: ReviewProgress | null,
  nowMs: number = Date.now(),
  nextReviewId: string = generateClientReviewId(),
): ReviewSessionState {
  if (state.isFinished) return state

  const reviewedCount = state.reviewedCount + 1
  const recalledCount = state.recalledCount + (recalled ? 1 : 0)
  const forgottenCount = state.forgottenCount + (recalled ? 0 : 1)
  const currentCard = state.cards[state.currentIndex]
  const forgottenCards =
    !recalled && currentCard ? [...state.forgottenCards, currentCard] : state.forgottenCards

  // Partition completed cards contiguously at [0..reviewedCount) so Prev/Next and Shuffle boundaries stay valid.
  let nextCards = state.cards
  if (state.currentIndex !== state.reviewedCount) {
    nextCards = [...state.cards]
    const tmp = nextCards[state.reviewedCount]!
    nextCards[state.reviewedCount] = nextCards[state.currentIndex]!
    nextCards[state.currentIndex] = tmp
  }

  const nextIndex = reviewedCount
  const hasMore = nextIndex < nextCards.length

  if (!hasMore) {
    return {
      ...state,
      cards: nextCards,
      isFlipped: false,
      reviewedCount,
      recalledCount,
      forgottenCount,
      forgottenCards,
      lastProgress: progress,
      finishedAtMs: nowMs,
      isFinished: true,
    }
  }

  const nextCard = nextCards[nextIndex]!
  const existingNextId = state.cardClientReviewIds[nextCard.id]
  const resolvedNextReviewId = existingNextId ?? nextReviewId

  return {
    ...state,
    cards: nextCards,
    currentIndex: nextIndex,
    isFlipped: Boolean(state.flippedCardIds[nextCard.id]),
    cardShownAtMs: nowMs,
    pendingClientReviewId: resolvedNextReviewId,
    cardClientReviewIds: existingNextId
      ? state.cardClientReviewIds
      : { ...state.cardClientReviewIds, [nextCard.id]: resolvedNextReviewId },
    reviewedCount,
    recalledCount,
    forgottenCount,
    forgottenCards,
    lastProgress: progress,
  }
}

export function createRestudyForgottenSession(
  state: ReviewSessionState,
  nowMs: number = Date.now(),
  initialReviewId: string = generateClientReviewId(),
): ReviewSessionState {
  return createReviewSession([...state.forgottenCards], nowMs, initialReviewId)
}

export function computeReviewSummary(
  state: ReviewSessionState,
  title: string,
  nowMs: number = Date.now(),
): ReviewSessionSummary {
  const endMs = state.finishedAtMs ?? nowMs
  const durationSeconds = Math.max(0, Math.round((endMs - state.startedAtMs) / 1000))

  return {
    title,
    totalCards: state.cards.length,
    reviewedCount: state.reviewedCount,
    recalledCount: state.recalledCount,
    forgottenCount: state.forgottenCount,
    durationSeconds,
  }
}

export function mapReviewErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status === 404) {
    return 'Không tìm thấy thẻ hoặc bộ từ để ôn tập.'
  }

  return formatApiError(err, fallback, {
    timeoutMessage:
      'Ôn tập SRS cần kết nối Internet ổn định (kết nối quá thời gian). Vui lòng thử lại.',
    networkMessage: 'Ôn tập SRS cần kết nối Internet để đồng bộ lịch học với máy chủ.',
  })
}
