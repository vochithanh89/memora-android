import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { Alert } from 'react-native'
import { decksApi } from '@/api/decks.api'
import { ApiError } from '@/api/errors'
import {
  computeStudySummary,
  createInitialStudySession,
  finishStudySession,
  flipStudyCard,
  formatStudyDuration,
  goToNextStudyCard,
  goToPreviousStudyCard,
  isValidDeckIdParam,
} from '@/features/study/session'
import type { CardItem, Deck } from '@/types/deck'
import StudySessionScreen from '../../app/study/[deckId]'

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

const sampleDeck: Deck = {
  id: 'deck-1',
  title: 'IELTS Core',
  description: 'Academic vocabulary',
  language: 'en',
  cardCount: 3,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  progress: { new: 2, learning: 1, mastered: 0, due: 1 },
}

const sampleCards: CardItem[] = [
  {
    id: 'card-1',
    deckId: 'deck-1',
    word: 'ubiquitous',
    meaning: 'có mặt ở khắp nơi',
    ipa: '/juːˈbɪk.wɪ.təs/',
    partOfSpeech: 'adjective',
    example: 'Smartphones are ubiquitous.',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    status: 'new',
    dueAt: '2026-12-10T00:00:00.000Z',
    recallProbability: 0.45,
    difficulty: 6,
    wordLevel: 'C1',
  },
  {
    id: 'card-2',
    deckId: 'deck-1',
    word: 'mitigate',
    meaning: 'giảm nhẹ',
    ipa: null,
    partOfSpeech: null,
    example: null,
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    status: 'learning',
    dueAt: null,
    recallProbability: null,
    difficulty: null,
    wordLevel: null,
  },
  {
    id: 'card-3',
    deckId: 'deck-1',
    word: 'resilient',
    meaning: 'kiên cường',
    ipa: '/rɪˈzɪl.i.ənt/',
    partOfSpeech: 'adjective',
    example: 'She is resilient.',
    createdAt: '2026-12-03T00:00:00.000Z',
    updatedAt: '2026-12-03T00:00:00.000Z',
    status: 'mastered',
    dueAt: null,
    recallProbability: 0.95,
    difficulty: 4,
    wordLevel: 'B2',
  },
]

describe('Study Session — Pure State & Helpers', () => {
  it('validates deckId param and formats duration', () => {
    expect(isValidDeckIdParam('deck-1')).toBe(true)
    expect(isValidDeckIdParam('   ')).toBe(false)
    expect(isValidDeckIdParam(undefined)).toBe(false)
    expect(formatStudyDuration(0)).toBe('00:00')
    expect(formatStudyDuration(75)).toBe('01:15')
  })

  it('tracks viewed, revealed, flip reset, completion percentage, and leaves SRS fields untouched', () => {
    const snapshot = JSON.stringify(sampleCards)
    let state = createInitialStudySession(sampleCards, 1_000)

    expect(state.currentIndex).toBe(0)
    expect(state.isFlipped).toBe(false)
    expect(state.viewedCardIds.size).toBe(1)
    expect(state.revealedCardIds.size).toBe(0)

    // Flip front -> back -> front
    state = flipStudyCard(state)
    expect(state.isFlipped).toBe(true)
    expect(state.revealedCardIds.has('card-1')).toBe(true)
    state = flipStudyCard(state)
    expect(state.isFlipped).toBe(false)

    // Navigate to card 2 without flipping -> viewed=2, revealed still 1
    state = flipStudyCard(state)
    state = goToNextStudyCard(state)
    expect(state.currentIndex).toBe(1)
    expect(state.isFlipped).toBe(false)
    expect(state.viewedCardIds.size).toBe(2)
    expect(state.revealedCardIds.size).toBe(1)

    // Go back -> still stays 2 viewed
    state = goToPreviousStudyCard(state)
    expect(state.currentIndex).toBe(0)
    expect(state.viewedCardIds.size).toBe(2)

    state = finishStudySession(state, 46_000)
    const summary = computeStudySummary(state, 'IELTS Core', 46_000)
    expect(summary).toEqual({
      deckTitle: 'IELTS Core',
      totalCards: 3,
      viewedCount: 2,
      revealedCount: 1,
      durationSeconds: 45,
      completionPercent: 67,
    })

    // Restart resets session state
    const restarted = createInitialStudySession(sampleCards, 50_000)
    expect(restarted.currentIndex).toBe(0)
    expect(restarted.isFlipped).toBe(false)
    expect(restarted.viewedCardIds.size).toBe(1)
    expect(restarted.revealedCardIds.size).toBe(0)
    expect(restarted.isFinished).toBe(false)

    // No modification to SRS-related card fields
    expect(JSON.stringify(sampleCards)).toBe(snapshot)
  })
})

describe('StudySessionScreen — UI & Edge Cases', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = { deckId: 'deck-1' }
  })

  it('shows error for invalid/missing deckId and on API failure with retry', async () => {
    mockSearchParams = { deckId: '   ' }
    const invalidView = await render(React.createElement(StudySessionScreen))
    await waitFor(() => expect(invalidView.getByTestId('study-error')).toBeTruthy())

    mockSearchParams = { deckId: 'deck-1' }
    const getDeckSpy = jest
      .spyOn(decksApi, 'getDeck')
      .mockRejectedValueOnce(
        new ApiError({
          code: 'NOT_FOUND',
          message: 'Not found',
          status: 404,
          isNetworkError: false,
          isTimeout: false,
        }),
      )
      .mockResolvedValueOnce(sampleDeck)
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue(sampleCards)

    const errorView = await render(React.createElement(StudySessionScreen))
    await waitFor(() => expect(errorView.getByTestId('study-error')).toBeTruthy())

    await fireEvent.press(errorView.getByTestId('study-retry-button'))
    await waitFor(() => expect(errorView.getByTestId('study-card-word')).toBeTruthy())
    expect(getDeckSpy).toHaveBeenCalledTimes(2)
  })

  it('shows empty state for empty deck', async () => {
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue({ ...sampleDeck, cardCount: 0 })
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue([])

    const view = await render(React.createElement(StudySessionScreen))
    await waitFor(() => expect(view.getByTestId('study-empty')).toBeTruthy())
  })

  it('supports flipping, optional fields, navigation, double-tap guard, finish summary, restart, and exit confirmation', async () => {
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue(sampleDeck)
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue(sampleCards)
    const alertSpy = jest.spyOn(Alert, 'alert')

    const view = await render(React.createElement(StudySessionScreen))
    await waitFor(() => expect(view.getByTestId('study-card-word')).toBeTruthy())

    // Starts at first card with optional IPA & meaning hidden
    expect(view.getByTestId('study-progress-text').props.children).toEqual([1, ' / ', 3])
    expect(view.getByTestId('study-card-word').props.children).toBe('ubiquitous')
    expect(view.getByTestId('study-card-ipa')).toBeTruthy()
    expect(view.queryByTestId('study-card-meaning')).toBeNull()

    // Flip front -> back -> front
    await fireEvent.press(view.getByTestId('study-flashcard'))
    expect(view.getByTestId('study-card-meaning')).toBeTruthy()
    expect(view.getByTestId('study-card-example')).toBeTruthy()

    await fireEvent.press(view.getByTestId('study-flashcard'))
    expect(view.queryByTestId('study-card-meaning')).toBeNull()

    // Prevent double navigation when pressed synchronously twice
    await act(async () => {
      void fireEvent.press(view.getByTestId('study-next-button'))
      void fireEvent.press(view.getByTestId('study-next-button'))
    })
    await waitFor(() =>
      expect(view.getByTestId('study-progress-text').props.children).toEqual([2, ' / ', 3]),
    )
    expect(view.getByTestId('study-card-word').props.children).toBe('mitigate')
    // Card 2 has null optional fields -> not rendered
    expect(view.queryByTestId('study-card-ipa')).toBeNull()
    await fireEvent.press(view.getByTestId('study-flashcard'))
    expect(view.getByTestId('study-card-meaning')).toBeTruthy()
    expect(view.queryByTestId('study-card-example')).toBeNull()

    // Exit confirmation while unfinished
    await fireEvent.press(view.getByTestId('study-exit-button'))
    expect(alertSpy).toHaveBeenCalledTimes(1)
    const stayBtn = (
      alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[]
    ).find((b) => b.text === 'Ở lại')
    stayBtn?.onPress?.()
    expect(mockBack).not.toHaveBeenCalled()

    // Finish session -> summary shows 2 viewed, 2 revealed, 67%
    await fireEvent.press(view.getByTestId('study-finish-button'))
    expect(view.getByTestId('study-summary-card')).toBeTruthy()
    expect(view.getByTestId('study-summary-total').props.children).toBe(3)
    expect(view.getByTestId('study-summary-viewed').props.children).toBe(2)
    expect(view.getByTestId('study-summary-revealed').props.children).toBe(2)
    expect(view.getByTestId('study-summary-completion').props.children).toEqual([67, '%'])

    // Restart resets session
    await fireEvent.press(view.getByTestId('study-restart-button'))
    expect(view.getByTestId('study-progress-text').props.children).toEqual([1, ' / ', 3])
    expect(view.getByTestId('study-card-word').props.children).toBe('ubiquitous')

    // Confirm exit navigates back
    await fireEvent.press(view.getByTestId('study-exit-button'))
    const exitBtn = (
      alertSpy.mock.calls[1]?.[2] as { text: string; onPress?: () => void }[]
    ).find((b) => b.text === 'Thoát')
    exitBtn?.onPress?.()
    expect(mockBack).toHaveBeenCalledTimes(1)
  })
})
