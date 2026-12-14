import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import { createQuizApi, quizApi } from '@/api/quiz.api'
import { reviewsApi } from '@/api/reviews.api'
import {
  advanceQuizQuestion,
  computeQuizSummary,
  confirmQuizReviewSuccess,
  createQuizSession,
  getQuizAccuracy,
  getWrongQuestions,
  reshuffleWrongQuestions,
  selectQuizAnswer,
} from '@/features/quiz/session'
import { getAvailableQuizCounts, mapQuizError } from '@/features/quiz/validation'
import { useNetworkStore } from '@/stores/network.store'
import type { QuizQuestion, QuizResponse } from '@/types/quiz'
import QuizScreen from '../../app/quiz/[deckId]'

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

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockSearchParams,
}))

const sampleQuestions: QuizQuestion[] = [
  {
    cardId: 'c1',
    prompt: 'ubiquitous',
    options: ['có mặt ở khắp nơi', 'hiếm hoi', 'ngắn ngủi', 'kiên cường'],
    answerIndex: 0,
    word: 'ubiquitous',
    meaning: 'có mặt ở khắp nơi',
    ipa: '/juːˈbɪk.wɪ.təs/',
    partOfSpeech: 'adjective',
  },
  {
    cardId: 'c2',
    prompt: 'mitigate',
    options: ['tăng thêm', 'giảm nhẹ', 'bỏ qua', 'phát minh'],
    answerIndex: 1,
    word: 'mitigate',
    meaning: 'giảm nhẹ',
    ipa: null,
    partOfSpeech: 'verb',
  },
]

const sampleQuizResponse: QuizResponse = {
  deck: { id: 'deck-1', title: 'IELTS Core', language: 'en' },
  direction: 'word_to_meaning',
  questions: sampleQuestions,
}

describe('Quiz Premium — API & Validation', () => {
  it('calls GET /v1/decks/:id/quiz with exact count and direction, and validates params', async () => {
    const get = jest.fn().mockResolvedValueOnce(sampleQuizResponse)
    const api = createQuizApi({ get } as unknown as ApiClient)

    const res = await api.getDeckQuiz('deck-1', { count: 20, direction: 'meaning_to_word' })
    expect(res.questions).toHaveLength(2)
    expect(get).toHaveBeenCalledWith('/v1/decks/deck-1/quiz?count=20&direction=meaning_to_word')

    await expect(api.getDeckQuiz('deck-1', { count: 60 })).rejects.toMatchObject({ status: 400 })
    await expect(api.getDeckQuiz('  ', { count: 10 })).rejects.toMatchObject({ status: 400 })
    expect(getAvailableQuizCounts(1)).toEqual([])
    expect(getAvailableQuizCounts(6)).toEqual([6])
    expect(getAvailableQuizCounts(25)).toEqual([10, 20])
    expect(getAvailableQuizCounts(55)).toEqual([10, 20, 50])
  })

  it('maps 402, 400, 401, 404, and network/timeout errors accurately', () => {
    expect(
      mapQuizError(
        new ApiError({ code: 'premium_required', message: 'Premium', status: 402 }),
      ).kind,
    ).toBe('premium_required')
    expect(
      mapQuizError(
        new ApiError({ code: 'quiz_not_enough_cards', message: 'Min 2', status: 400 }),
      ).kind,
    ).toBe('not_enough_cards')
    expect(
      mapQuizError(
        new ApiError({ code: 'UNAUTHORIZED', message: 'Unauth', status: 401 }),
      ).kind,
    ).toBe('unauthorized')
    expect(
      mapQuizError(
        new ApiError({ code: 'NOT_FOUND', message: 'Not found', status: 404 }),
      ).kind,
    ).toBe('not_found')
    expect(
      mapQuizError(
        new ApiError({
          code: 'TIMEOUT',
          message: 'Timeout',
          status: 0,
          isTimeout: true,
        }),
      ).kind,
    ).toBe('network')
  })
})

describe('Quiz Premium — Session Unit Logic', () => {
  it('handles single answer selection, scoring, accuracy, duration, wrong questions, and reshuffle', () => {
    let state = createQuizSession({
      deckId: 'deck-1',
      deckTitle: 'IELTS Core',
      direction: 'word_to_meaning',
      questions: sampleQuestions,
      nowMs: 1_000,
    })

    // Answer Q1 correctly at t=3500ms -> responseMs = 2500
    state = selectQuizAnswer(state, 0, 3_500, 'uuid-1')
    expect(state.pendingAnswer).toMatchObject({
      cardId: 'c1',
      chosenIndex: 0,
      correct: true,
      responseMs: 2500,
      clientReviewId: 'uuid-1',
    })
    // Score NOT counted before Backend confirms
    expect(Object.keys(state.answers)).toHaveLength(0)

    // Cannot select a second answer while pending
    const unchanged = selectQuizAnswer(state, 1, 4_000, 'uuid-x')
    expect(unchanged).toBe(state)

    // Confirm Q1 -> advance resets questionShownAtMs to 4000
    state = confirmQuizReviewSuccess(state)
    expect(state.answers['c1']?.correct).toBe(true)
    state = advanceQuizQuestion(state, 4_000)
    expect(state.currentIndex).toBe(1)
    expect(state.questionShownAtMs).toBe(4_000)

    // Answer Q2 wrongly at t=7000ms -> responseMs = 3000 (not inherited from Q1!)
    state = selectQuizAnswer(state, 0, 7_000, 'uuid-2')
    expect(state.pendingAnswer?.responseMs).toBe(3_000)
    expect(state.pendingAnswer?.correct).toBe(false)
    state = confirmQuizReviewSuccess(state)
    state = advanceQuizQuestion(state, 11_000)

    expect(state.isFinished).toBe(true)
    const summary = computeQuizSummary(state, 11_000)
    expect(summary.totalQuestions).toBe(2)
    expect(summary.correctCount).toBe(1)
    expect(summary.wrongCount).toBe(1)
    expect(summary.accuracyPercent).toBe(50)
    expect(summary.durationSeconds).toBe(10)
    expect(getWrongQuestions(state).map((q) => q.cardId)).toEqual(['c2'])
    expect(getQuizAccuracy(0, 0)).toBe(0)

    // Reshuffle keeps exact correct option text aligned with answerIndex
    const reshuffled = reshuffleWrongQuestions(summary.wrongQuestions)
    expect(reshuffled).toHaveLength(1)
    expect(reshuffled[0]?.options[reshuffled[0].answerIndex]).toBe('giảm nhẹ')
  })
})

describe('QuizScreen — UI, Review Submission & Premium Handling', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useNetworkStore.setState({ connectivity: 'online' })
    mockSearchParams = { deckId: 'deck-1', cardCount: '25', deckTitle: 'IELTS Core' }
  })

  it('handles deck with < 2 cards and Premium 402 error without crashing', async () => {
    mockSearchParams = { deckId: 'deck-1', cardCount: '1', deckTitle: 'Tiny Deck' }
    const tinyView = await render(React.createElement(QuizScreen))
    expect(tinyView.getByTestId('quiz-not-enough-cards')).toBeTruthy()

    mockSearchParams = { deckId: 'deck-1', cardCount: '10', deckTitle: 'IELTS Core' }
    jest.spyOn(quizApi, 'getDeckQuiz').mockRejectedValueOnce(
      new ApiError({
        code: 'premium_required',
        message: 'Premium required',
        status: 402,
      }),
    )

    const premiumView = await render(React.createElement(QuizScreen))
    await fireEvent.press(premiumView.getByTestId('quiz-start-button'))
    await waitFor(() => expect(premiumView.getByTestId('quiz-premium-required')).toBeTruthy())
  })

  it('handles network error on load and offline setup state', async () => {
    useNetworkStore.setState({ connectivity: 'offline' })
    const offlineView = await render(React.createElement(QuizScreen))
    expect(offlineView.getByTestId('quiz-start-button').props.accessibilityState?.disabled).toBe(
      true,
    )

    useNetworkStore.setState({ connectivity: 'online' })
    jest.spyOn(quizApi, 'getDeckQuiz').mockRejectedValueOnce(
      new ApiError({
        code: 'NETWORK_ERROR',
        message: 'Net',
        status: 0,
        isNetworkError: true,
      }),
    )
    const netView = await render(React.createElement(QuizScreen))
    await fireEvent.press(netView.getByTestId('quiz-start-button'))
    await waitFor(() => expect(netView.getByTestId('quiz-load-error')).toBeTruthy())
  })

  it('completes setup, submits reviews with source=quiz & UUID retry reuse, shows result, and retries wrong questions locally without SRS duplicate', async () => {
    const getQuizSpy = jest.spyOn(quizApi, 'getDeckQuiz').mockResolvedValue(sampleQuizResponse)
    const submitSpy = jest
      .spyOn(reviewsApi, 'submitReview')
      .mockRejectedValueOnce(
        new ApiError({
          code: 'NETWORK_ERROR',
          message: 'Network',
          status: 0,
          isNetworkError: true,
        }),
      )
      .mockResolvedValueOnce({
        duplicate: false,
        progress: {
          cardId: 'c1',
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
          cardId: 'c2',
          status: 'learning',
          dueAt: '2026-12-09T19:00:00.000Z',
          intervalDays: 0,
          streak: 0,
          reviewCount: 1,
        },
      })

    const view = await render(React.createElement(QuizScreen))
    expect(view.getByTestId('quiz-setup')).toBeTruthy()

    // Select 20 questions and meaning_to_word direction
    await fireEvent.press(view.getByTestId('quiz-count-20'))
    await fireEvent.press(view.getByTestId('quiz-direction-meaning_to_word'))
    await fireEvent.press(view.getByTestId('quiz-start-button'))

    await waitFor(() => expect(view.getByTestId('quiz-question-prompt')).toBeTruthy())
    expect(getQuizSpy).toHaveBeenCalledWith('deck-1', {
      count: 20,
      direction: 'meaning_to_word',
    })

    // Q1: select option 0 (correct), first submit fails -> stays on Q1
    await fireEvent.press(view.getByTestId('quiz-option-0'))
    await waitFor(() => expect(view.getByTestId('quiz-submit-error')).toBeTruthy())
    expect(view.queryByTestId('quiz-next-button')).toBeNull()

    // Retry submit -> reuses same clientReviewId & responseMs, succeeds
    await act(async () => {
      void fireEvent.press(view.getByTestId('quiz-retry-submit'))
      void fireEvent.press(view.getByTestId('quiz-retry-submit'))
    })
    await waitFor(() => expect(view.getByTestId('quiz-next-button')).toBeTruthy())
    expect(submitSpy).toHaveBeenCalledTimes(2)
    expect(submitSpy.mock.calls[0]?.[0]).toEqual(submitSpy.mock.calls[1]?.[0])
    expect(submitSpy.mock.calls[0]?.[0].source).toBe('quiz')
    expect(submitSpy.mock.calls[0]?.[0].recalled).toBe(true)

    // Advance to Q2
    await fireEvent.press(view.getByTestId('quiz-next-button'))
    expect(view.getByTestId('quiz-question-prompt').props.children).toBe('mitigate')

    // Q2: select option 0 (wrong, answerIndex is 1)
    await fireEvent.press(view.getByTestId('quiz-option-0'))
    await waitFor(() => expect(view.getByTestId('quiz-next-button')).toBeTruthy())
    expect(submitSpy).toHaveBeenCalledTimes(3)
    expect(submitSpy.mock.calls[2]?.[0].recalled).toBe(false)
    expect(submitSpy.mock.calls[2]?.[0].clientReviewId).not.toBe(
      submitSpy.mock.calls[0]?.[0].clientReviewId,
    )

    // View result
    await fireEvent.press(view.getByTestId('quiz-next-button'))
    expect(view.getByTestId('quiz-result')).toBeTruthy()
    expect(view.getByTestId('quiz-result-accuracy').props.children).toEqual([50, '%'])
    expect(view.getByTestId('quiz-wrong-list')).toBeTruthy()

    // Retry wrong questions locally -> must NOT submit any additional SRS review
    await fireEvent.press(view.getByTestId('quiz-retry-wrong-button'))
    expect(view.getByTestId('quiz-question-prompt').props.children).toBe('mitigate')
    await fireEvent.press(view.getByTestId('quiz-option-0'))
    expect(view.getByTestId('quiz-next-button')).toBeTruthy()
    expect(submitSpy).toHaveBeenCalledTimes(3)
  })
})
