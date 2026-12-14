import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import { createReviewsApi, reviewsApi } from '@/api/reviews.api'
import { getCachedDeckCard, setCachedDeckCards } from '@/features/cards/card-cache'
import {
  computeResponseMs,
  computeReviewSummary,
  createReviewSession,
  flipReviewCard,
  mapReviewErrorMessage,
  recordReviewSuccess,
} from '@/features/review/session'
import type { CardItem } from '@/types/deck'
import type { DueReviewCard, StudyCard } from '@/types/review'
import ReviewTabScreen from '../../app/(tabs)/review'
import ReviewSessionScreen from '../../app/review/[deckId]'

const mockPush = jest.fn()
const mockBack = jest.fn()
let mockSearchParams: Record<string, string | undefined> = {}

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: jest.fn(),
  }),
}))

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockReact = require('react')
  return {
    useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
    useLocalSearchParams: () => mockSearchParams,
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

const studyCards: StudyCard[] = [
  {
    id: 'card-1',
    deckId: 'deck-1',
    word: 'ubiquitous',
    meaning: 'có mặt ở khắp nơi',
    ipa: '/juːˈbɪk.wɪ.təs/',
    partOfSpeech: 'adjective',
    example: 'Smartphones are ubiquitous.',
    status: 'new',
    recallProbability: null,
  },
  {
    id: 'card-2',
    deckId: 'deck-1',
    word: 'mitigate',
    meaning: 'giảm nhẹ',
    ipa: null,
    partOfSpeech: null,
    example: null,
    status: 'learning',
    recallProbability: 0.4,
  },
]

const dueCards: DueReviewCard[] = [
  {
    ...studyCards[0]!,
    deckTitle: 'IELTS Core',
    deckLanguage: 'en',
  },
]

describe('SRS Review — API & Pure Session State', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = {}
  })

  it('calls verified SRS endpoints with exact query params and payloads', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce({
        deck: { id: 'deck-1', title: 'IELTS Core', language: 'en' },
        cards: studyCards,
        newRemaining: 10,
      })
      .mockResolvedValueOnce({ cards: dueCards })
      .mockResolvedValueOnce({ count: 3 })
    const post = jest.fn().mockResolvedValueOnce({
      duplicate: false,
      progress: {
        cardId: 'card-1',
        status: 'mastered',
        dueAt: '2026-12-10T00:00:00.000Z',
        intervalDays: 1,
        streak: 1,
        reviewCount: 1,
      },
    })

    const api = createReviewsApi({ get, post } as unknown as ApiClient)

    const queue = await api.getDeckStudyQueue('deck-1', { mode: 'due', limit: 50 })
    expect(queue.cards).toHaveLength(2)
    expect(get).toHaveBeenNthCalledWith(1, '/v1/decks/deck-1/study?mode=due&limit=50')

    const due = await api.getDueReviews(25)
    expect(due.cards).toHaveLength(1)
    expect(get).toHaveBeenNthCalledWith(2, '/v1/reviews/due?limit=25')

    const count = await api.getDueCount()
    expect(count.count).toBe(3)
    expect(get).toHaveBeenNthCalledWith(3, '/v1/reviews/due/count')

    const submitted = await api.submitReview({
      cardId: 'card-1',
      recalled: true,
      responseMs: 2400,
      clientReviewId: 'uuid-1234',
    })
    expect(submitted.duplicate).toBe(false)
    expect(submitted.progress?.status).toBe('mastered')
    expect(post).toHaveBeenCalledWith('/v1/reviews', {
      cardId: 'card-1',
      recalled: true,
      responseMs: 2400,
      clientReviewId: 'uuid-1234',
      source: 'flashcard',
    })
  })

  it('maps network, timeout, 401, and 404 review errors safely', () => {
    expect(
      mapReviewErrorMessage(
        new ApiError({
          code: 'NETWORK_ERROR',
          message: 'net',
          status: 0,
          isNetworkError: true,
          isTimeout: false,
        }),
        'fallback',
      ),
    ).toContain('kết nối Internet')

    expect(
      mapReviewErrorMessage(
        new ApiError({
          code: 'TIMEOUT',
          message: 'timeout',
          status: 0,
          isNetworkError: false,
          isTimeout: true,
        }),
        'fallback',
      ),
    ).toContain('quá thời gian')

    expect(
      mapReviewErrorMessage(
        new ApiError({
          code: 'UNAUTHORIZED',
          message: 'unauth',
          status: 401,
          isNetworkError: false,
          isTimeout: false,
        }),
        'fallback',
      ),
    ).toContain('hết hạn')

    expect(
      mapReviewErrorMessage(
        new ApiError({
          code: 'NOT_FOUND',
          message: 'not found',
          status: 404,
          isNetworkError: false,
          isTimeout: false,
        }),
        'fallback',
      ),
    ).toContain('Không tìm thấy')
  })

  it('tracks flip, responseMs, recalled/forgotten counts, and completion summary', () => {
    let state = createReviewSession(studyCards, 1_000, 'rev-1')
    expect(state.isFlipped).toBe(false)
    expect(state.pendingClientReviewId).toBe('rev-1')

    state = flipReviewCard(state)
    expect(state.isFlipped).toBe(true)
    expect(computeResponseMs(state, 3_500)).toBe(2_500)

    state = recordReviewSuccess(
      state,
      true,
      {
        cardId: 'card-1',
        status: 'mastered',
        dueAt: '2026-12-10T00:00:00.000Z',
        intervalDays: 1,
        streak: 1,
        reviewCount: 1,
      },
      3_500,
      'rev-2',
    )
    expect(state.currentIndex).toBe(1)
    expect(state.isFlipped).toBe(false)
    expect(state.pendingClientReviewId).toBe('rev-2')
    expect(state.reviewedCount).toBe(1)
    expect(state.recalledCount).toBe(1)

    state = flipReviewCard(state)
    state = recordReviewSuccess(
      state,
      false,
      {
        cardId: 'card-2',
        status: 'learning',
        dueAt: '2026-12-09T10:10:00.000Z',
        intervalDays: 0,
        streak: 0,
        reviewCount: 2,
      },
      11_000,
      'rev-3',
    )
    expect(state.isFinished).toBe(true)

    const summary = computeReviewSummary(state, 'IELTS Core', 11_000)
    expect(summary).toEqual({
      title: 'IELTS Core',
      totalCards: 2,
      reviewedCount: 2,
      recalledCount: 1,
      forgottenCount: 1,
      durationSeconds: 10,
    })
  })
})

describe('ReviewTabScreen & ReviewSessionScreen — UI & Reliability', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = {}
  })

  it('renders ReviewTabScreen due count, empty state, error retry, and global review navigation', async () => {
    const countSpy = jest
      .spyOn(reviewsApi, 'getDueCount')
      .mockRejectedValueOnce(
        new ApiError({
          code: 'NETWORK_ERROR',
          message: 'net',
          status: 0,
          isNetworkError: true,
          isTimeout: false,
        }),
      )
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 4 })

    const view = await render(React.createElement(ReviewTabScreen))
    await waitFor(() => expect(view.getByTestId('review-tab-error')).toBeTruthy())

    await fireEvent.press(view.getByTestId('review-tab-retry'))
    await waitFor(() => expect(view.getByTestId('review-empty-state')).toBeTruthy())

    // Re-render simulates returning to tab with 4 due cards
    const secondView = await render(React.createElement(ReviewTabScreen))
    await waitFor(() => expect(secondView.getByTestId('review-due-count')).toBeTruthy())
    expect(secondView.getByTestId('review-due-count').props.children).toBe(4)

    await fireEvent.press(secondView.getByTestId('review-start-global-button'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/review/[deckId]',
      params: { deckId: 'all' },
    })
    expect(countSpy).toHaveBeenCalledTimes(3)
  })

  it('shows empty queue message when daily new limit is reached', async () => {
    mockSearchParams = { deckId: 'deck-1' }
    jest.spyOn(reviewsApi, 'getDeckStudyQueue').mockResolvedValue({
      deck: { id: 'deck-1', title: 'IELTS Core', language: 'en' },
      cards: [],
      newRemaining: 0,
    })

    const view = await render(React.createElement(ReviewSessionScreen))
    await waitFor(() => expect(view.getByTestId('review-empty')).toBeTruthy())
  })

  it('requires reveal before rating, prevents duplicate submit, preserves card on failure, invalidates cache, and restarts fresh', async () => {
    mockSearchParams = { deckId: 'deck-1' }
    setCachedDeckCards('deck-1', [
      {
        ...(studyCards[0] as CardItem),
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        dueAt: null,
        difficulty: null,
        wordLevel: null,
      },
    ])

    const queueSpy = jest
      .spyOn(reviewsApi, 'getDeckStudyQueue')
      .mockResolvedValueOnce({
        deck: { id: 'deck-1', title: 'IELTS Core', language: 'en' },
        cards: studyCards,
        newRemaining: 5,
      })
      .mockResolvedValueOnce({
        deck: { id: 'deck-1', title: 'IELTS Core', language: 'en' },
        cards: [],
        newRemaining: 3,
      })

    const submitSpy = jest
      .spyOn(reviewsApi, 'submitReview')
      .mockRejectedValueOnce(
        new ApiError({
          code: 'NETWORK_ERROR',
          message: 'Network',
          status: 0,
          isNetworkError: true,
          isTimeout: false,
        }),
      )
      .mockResolvedValueOnce({
        duplicate: false,
        progress: {
          cardId: 'card-1',
          status: 'mastered',
          dueAt: '2026-12-10T00:00:00.000Z',
          intervalDays: 1,
          streak: 1,
          reviewCount: 1,
        },
      })
      .mockResolvedValueOnce({
        duplicate: false,
        progress: {
          cardId: 'card-2',
          status: 'learning',
          dueAt: '2026-12-09T10:10:00.000Z',
          intervalDays: 0,
          streak: 0,
          reviewCount: 1,
        },
      })

    const view = await render(React.createElement(ReviewSessionScreen))
    await waitFor(() => expect(view.getByTestId('review-card-word')).toBeTruthy())

    // Rating buttons hidden before reveal
    expect(view.queryByTestId('review-rating-actions')).toBeNull()
    expect(view.getByTestId('review-reveal-button')).toBeTruthy()

    // Reveal answer
    await fireEvent.press(view.getByTestId('review-flashcard'))
    expect(view.getByTestId('review-rating-actions')).toBeTruthy()
    expect(view.getByTestId('review-card-meaning')).toBeTruthy()

    // Failed submission preserves current card and shows error
    await fireEvent.press(view.getByTestId('review-rate-recalled'))
    await waitFor(() => expect(view.getByTestId('review-submit-error')).toBeTruthy())
    expect(view.getByTestId('review-card-word').props.children).toBe('ubiquitous')

    // Rapid double tap -> only 1 additional request, reuses same clientReviewId on retry
    await act(async () => {
      void fireEvent.press(view.getByTestId('review-rate-recalled'))
      void fireEvent.press(view.getByTestId('review-rate-recalled'))
    })
    await waitFor(() => expect(view.getByTestId('review-card-word').props.children).toBe('mitigate'))
    expect(submitSpy).toHaveBeenCalledTimes(2)
    expect(submitSpy.mock.calls[0]?.[0].clientReviewId).toBe(
      submitSpy.mock.calls[1]?.[0].clientReviewId,
    )
    // Cache invalidated on successful review
    expect(getCachedDeckCard('deck-1', 'card-1')).toBeUndefined()

    // Card 2: reveal and rate forgotten (recalled: false)
    await fireEvent.press(view.getByTestId('review-reveal-button'))
    await fireEvent.press(view.getByTestId('review-rate-forgot'))

    await waitFor(() => expect(view.getByTestId('review-summary-card')).toBeTruthy())
    expect(view.getByTestId('review-summary-reviewed').props.children).toBe(2)
    expect(view.getByTestId('review-summary-recalled').props.children).toBe(1)
    expect(view.getByTestId('review-summary-forgotten').props.children).toBe(1)

    // Continue reviewing fetches a fresh queue from Backend
    await fireEvent.press(view.getByTestId('review-continue-button'))
    await waitFor(() => expect(queueSpy).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(view.getByTestId('review-empty')).toBeTruthy())
  })
})
