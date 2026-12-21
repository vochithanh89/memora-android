import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { BackHandler } from 'react-native'
import { authApi } from '@/api/auth.api'
import { cardsApi } from '@/api/cards.api'
import { decksApi } from '@/api/decks.api'
import { ApiError } from '@/api/errors'
import { placementApi } from '@/api/placement.api'
import { quizApi } from '@/api/quiz.api'
import { reviewsApi } from '@/api/reviews.api'
import { ttsService } from '@/services/tts'
import { useAuthStore } from '@/stores/auth.store'
import { useNetworkStore } from '@/stores/network.store'
import RegisterScreen from '../../app/(auth)/register'
import DeckDetailScreen from '../../app/decks/[id]'
import PlacementTestScreen from '../../app/placement/index'
import VoiceSettingsScreen from '../../app/profile/voice-settings'
import QuizScreen from '../../app/quiz/[deckId]'
import ReviewSessionScreen from '../../app/review/[deckId]'
import StudySessionScreen from '../../app/study/[deckId]'

const mockBack = jest.fn()
const mockPush = jest.fn()
const mockReplace = jest.fn()
const mockDispatch = jest.fn()
const mockRemoveListener = jest.fn()

let mockSearchParams: Record<string, string | undefined> = { deckId: 'deck-1', id: 'deck-1' }
let beforeRemoveCallback: ((event: { data: { action: unknown }; preventDefault: () => void }) => void) | null =
  null

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
  useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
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
    Link: ({ children }: { children: React.ReactNode }) => children,
    useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace }),
    useLocalSearchParams: () => mockSearchParams,
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
    useNavigation: () => ({
      addListener: jest.fn((event: string, cb: any) => {
        if (event === 'beforeRemove') {
          beforeRemoveCallback = cb
        }
        return mockRemoveListener
      }),
      dispatch: mockDispatch,
    }),
  }
})

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function captureHardwareBackListeners() {
  const listeners: (() => boolean)[] = []
  const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_event, cb) => {
    listeners.push(cb as () => boolean)
    return {
      remove: () => {
        const idx = listeners.indexOf(cb as () => boolean)
        if (idx >= 0) listeners.splice(idx, 1)
      },
    }
  }) as typeof BackHandler.addEventListener)
  return {
    spy,
    triggerLatest: () => {
      const latest = listeners[listeners.length - 1]
      return latest ? latest() : false
    },
  }
}

describe('CP23.5D — Checkpoint 2: Navigation Guard, Keyboard & Double-Tap Hardening', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = { deckId: 'deck-1', id: 'deck-1' }
    beforeRemoveCallback = null
    useNetworkStore.setState({ connectivity: 'online' })
    useAuthStore.setState({
      user: {
        id: 'user-1',
        name: 'Memora User',
        email: 'user@example.com',
        role: 'user',
        level: 'B1',
        dailyNewLimit: 20,
        timezone: 'Asia/Ho_Chi_Minh',
        isPremium: true,
        premiumUntil: '2099-01-01T00:00:00.000Z',
        trialSecondsLeft: 0,
        needsOnboarding: false,
        hasPassword: true,
        googleLinked: false,
      },
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('shows exit confirm dialog on Hardware Back and Gesture Back in Review when progress exists', async () => {
    const hwBack = captureHardwareBackListeners()
    jest.spyOn(reviewsApi, 'getDeckStudyQueue').mockResolvedValueOnce({
      deck: { id: 'deck-1', title: 'IELTS Core', language: 'en' },
      cards: [
        {
          id: 'card-1',
          deckId: 'deck-1',
          word: 'resilient',
          meaning: 'kiên cường',
          ipa: null,
          partOfSpeech: 'adjective',
          example: null,
          status: 'learning',
          recallProbability: 0.7,
        },
        {
          id: 'card-2',
          deckId: 'deck-1',
          word: 'lucid',
          meaning: 'minh bạch',
          ipa: null,
          partOfSpeech: 'adjective',
          example: null,
          status: 'new',
          recallProbability: null,
        },
      ],
      newRemaining: 1,
    })
    jest.spyOn(reviewsApi, 'submitReview').mockResolvedValueOnce({
      duplicate: false,
      progress: {
        cardId: 'card-1',
        status: 'learning',
        dueAt: '2026-12-15T00:00:00.000Z',
        intervalDays: 1,
        streak: 1,
        reviewCount: 1,
      },
    })

    const view = await render(<ReviewSessionScreen />)
    await waitFor(() => expect(view.getByTestId('review-reveal-button')).toBeTruthy())

    // Before rating any card, hardware back is not intercepted
    expect(hwBack.triggerLatest()).toBe(false)

    // Flip and rate first card
    await fireEvent.press(view.getByTestId('review-reveal-button'))
    await waitFor(() => expect(view.getByTestId('review-rate-recalled')).toBeTruthy())
    await fireEvent.press(view.getByTestId('review-rate-recalled'))

    // Hardware back now opens ConfirmDialog
    await act(async () => {
      expect(hwBack.triggerLatest()).toBe(true)
    })
    expect(view.getByTestId('review-exit-dialog')).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()

    // Dismiss and test gesture back (beforeRemove)
    await fireEvent.press(view.getByTestId('review-exit-cancel'))
    const preventDefault = jest.fn()
    const gestureAction = { type: 'POP' }
    await act(async () => {
      beforeRemoveCallback?.({ data: { action: gestureAction }, preventDefault })
    })
    expect(preventDefault).toHaveBeenCalledTimes(1)
    expect(view.getByTestId('review-exit-dialog')).toBeTruthy()

    await fireEvent.press(view.getByTestId('review-exit-confirm'))
    expect(mockDispatch).toHaveBeenCalledWith(gestureAction)
  })

  it('shows exit confirm dialog on Hardware Back in Study when session has active progress', async () => {
    const hwBack = captureHardwareBackListeners()
    jest.spyOn(decksApi, 'getDeck').mockResolvedValueOnce({
      id: 'deck-1',
      title: 'IELTS Core',
      description: 'Core words',
      language: 'en',
      cardCount: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      progress: { new: 1, learning: 0, mastered: 0, due: 1 },
    })
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValueOnce([
      {
        id: 'card-1',
        deckId: 'deck-1',
        word: 'ubiquitous',
        meaning: 'có mặt khắp nơi',
        ipa: null,
        partOfSpeech: 'adjective',
        example: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        status: 'new',
        dueAt: null,
        recallProbability: null,
        difficulty: null,
        wordLevel: 'C1',
      },
    ])

    const view = await render(<StudySessionScreen />)
    await waitFor(() => expect(view.getByTestId('study-finish-button')).toBeTruthy())

    await act(async () => {
      expect(hwBack.triggerLatest()).toBe(true)
    })
    expect(view.getByTestId('study-exit-dialog')).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()

    await fireEvent.press(view.getByTestId('study-exit-confirm'))
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('shows exit confirm dialog on Hardware Back in Quiz when at least one answer is recorded', async () => {
    const hwBack = captureHardwareBackListeners()
    jest.spyOn(decksApi, 'getDeck').mockResolvedValueOnce({
      id: 'deck-1',
      title: 'Quiz Deck',
      description: null,
      language: 'en',
      cardCount: 5,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      progress: { new: 5, learning: 0, mastered: 0, due: 0 },
    })
    jest.spyOn(quizApi, 'getDeckQuiz').mockResolvedValueOnce({
      deck: { id: 'deck-1', title: 'Quiz Deck', language: 'en' },
      direction: 'word_to_meaning',
      questions: [
        {
          cardId: 'card-1',
          prompt: 'apple',
          word: 'apple',
          meaning: 'táo',
          ipa: null,
          partOfSpeech: 'noun',
          options: ['táo', 'cam', 'chuối', 'xoài'],
          answerIndex: 0,
        },
        {
          cardId: 'card-2',
          prompt: 'book',
          word: 'book',
          meaning: 'sách',
          ipa: null,
          partOfSpeech: 'noun',
          options: ['sách', 'bút', 'bàn', 'ghế'],
          answerIndex: 0,
        },
      ],
    })
    jest.spyOn(reviewsApi, 'submitReview').mockResolvedValueOnce({
      duplicate: false,
      progress: {
        cardId: 'card-1',
        status: 'learning',
        dueAt: '2026-12-15T00:00:00.000Z',
        intervalDays: 1,
        streak: 1,
        reviewCount: 1,
      },
    })

    const view = await render(<QuizScreen />)
    await waitFor(() => expect(view.getByTestId('quiz-start-button')).toBeTruthy())

    await fireEvent.press(view.getByTestId('quiz-start-button'))
    await waitFor(() => expect(view.getByTestId('quiz-option-0')).toBeTruthy())

    // Answer first question
    await fireEvent.press(view.getByTestId('quiz-option-0'))

    await act(async () => {
      expect(hwBack.triggerLatest()).toBe(true)
    })
    expect(view.getByTestId('quiz-exit-dialog')).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()

    await fireEvent.press(view.getByTestId('quiz-exit-confirm'))
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('shows exit confirm dialog on Placement Back during test and skips dialog before start', async () => {
    const hwBack = captureHardwareBackListeners()
    jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValueOnce({
      questions: [
        {
          id: 'q-1',
          word: 'ephemeral',
          ipa: null,
          level: 'C1',
          options: ['ngắn ngủi', 'vĩnh cửu', 'mạnh mẽ', 'rộng lớn'],
        },
      ],
      perLevel: 1,
      passMark: 1,
    })

    const view = await render(<PlacementTestScreen />)
    await waitFor(() => expect(view.getByTestId('placement-start-button')).toBeTruthy())

    // Before start, back navigates directly without dialog
    await fireEvent.press(view.getByTestId('placement-back-button'))
    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(view.queryByTestId('placement-exit-dialog')).toBeNull()

    // Start placement test
    await fireEvent.press(view.getByTestId('placement-start-button'))
    await waitFor(() => expect(view.getByTestId('placement-option-0')).toBeTruthy())

    // Hardware back during active test triggers confirm dialog
    await act(async () => {
      expect(hwBack.triggerLatest()).toBe(true)
    })
    expect(view.getByTestId('placement-exit-dialog')).toBeTruthy()

    await fireEvent.press(view.getByTestId('placement-exit-confirm'))
    expect(mockBack).toHaveBeenCalledTimes(2)
  })

  it('keeps ConfirmDialog open with loading while deleting deck and keeps dialog open on API failure', async () => {
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue({
      id: 'deck-1',
      title: 'IELTS Core',
      description: 'Core',
      language: 'en',
      cardCount: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      progress: { new: 1, learning: 0, mastered: 0, due: 1 },
    })
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue([])

    const firstAttempt = deferred<void>()
    const deleteDeckSpy = jest
      .spyOn(decksApi, 'deleteDeck')
      .mockImplementationOnce(() => firstAttempt.promise)

    const view = await render(<DeckDetailScreen />)
    await waitFor(() => expect(view.getByTestId('deck-detail-delete')).toBeTruthy())

    await fireEvent.press(view.getByTestId('deck-detail-delete'))
    expect(view.getByTestId('deck-delete-dialog')).toBeTruthy()

    // Tap confirm twice while in-flight
    await fireEvent.press(view.getByTestId('deck-delete-dialog-confirm'))
    await fireEvent.press(view.getByTestId('deck-delete-dialog-confirm'))

    expect(deleteDeckSpy).toHaveBeenCalledTimes(1)
    // Dialog stays open in loading state
    expect(view.getByTestId('deck-delete-dialog')).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()

    // Fail the first attempt: dialog must remain visible and display error
    await act(async () => {
      firstAttempt.reject(
        new ApiError({ code: 'SERVER_ERROR', message: 'Máy chủ đang bận', status: 500 }),
      )
    })
    expect(view.getByTestId('deck-delete-dialog')).toBeTruthy()
    expect(view.getByTestId('deck-delete-dialog-message').props.children).toContain(
      'Máy chủ đang bận',
    )
    expect(mockBack).not.toHaveBeenCalled()

    // Retry succeeds -> closes dialog and navigates back
    deleteDeckSpy.mockResolvedValueOnce(undefined)
    await fireEvent.press(view.getByTestId('deck-delete-dialog-confirm'))
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('keeps ConfirmDialog open with loading while deleting card and retains dialog on API failure', async () => {
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue({
      id: 'deck-1',
      title: 'IELTS Core',
      description: 'Core',
      language: 'en',
      cardCount: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      progress: { new: 1, learning: 0, mastered: 0, due: 1 },
    })
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue([
      {
        id: 'card-1',
        deckId: 'deck-1',
        word: 'ubiquitous',
        meaning: 'có mặt khắp nơi',
        ipa: null,
        partOfSpeech: 'adjective',
        example: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        status: 'new',
        dueAt: null,
        recallProbability: null,
        difficulty: null,
        wordLevel: 'C1',
      },
    ])

    const pendingDelete = deferred<void>()
    const deleteCardSpy = jest
      .spyOn(cardsApi, 'deleteCard')
      .mockImplementationOnce(() => pendingDelete.promise)

    const view = await render(<DeckDetailScreen />)
    await waitFor(() => expect(view.getByTestId('deck-card-delete-card-1')).toBeTruthy())

    await fireEvent.press(view.getByTestId('deck-card-delete-card-1'))
    expect(view.getByTestId('card-delete-dialog')).toBeTruthy()

    await fireEvent.press(view.getByTestId('card-delete-dialog-confirm'))
    await fireEvent.press(view.getByTestId('card-delete-dialog-confirm'))
    expect(deleteCardSpy).toHaveBeenCalledTimes(1)
    expect(view.getByTestId('card-delete-dialog')).toBeTruthy()

    await act(async () => {
      pendingDelete.reject(
        new ApiError({ code: 'NETWORK_ERROR', message: 'Mất kết nối mạng', status: 0 }),
      )
    })
    expect(view.getByTestId('card-delete-dialog')).toBeTruthy()
    expect(view.getByTestId('card-delete-dialog-message').props.children).toContain(
      'Mất kết nối mạng',
    )

    deleteCardSpy.mockResolvedValueOnce(undefined)
    await fireEvent.press(view.getByTestId('card-delete-dialog-confirm'))
    await waitFor(() => expect(view.queryByTestId('card-delete-dialog')).toBeNull())
  })

  it('prevents double-submit on resend verification and unlocks after API failure', async () => {
    jest.useFakeTimers()
    try {
      jest.spyOn(authApi, 'register').mockResolvedValueOnce({
        user: useAuthStore.getState().user!,
      })
      const pendingResend = deferred<void>()
      const resendSpy = jest
        .spyOn(authApi, 'resendVerification')
        .mockImplementationOnce(() => pendingResend.promise)

      const view = await render(<RegisterScreen />)
      await fireEvent.changeText(view.getByTestId('register-name-input'), 'Memora User')
      await fireEvent.changeText(view.getByTestId('register-email-input'), 'user@example.com')
      await fireEvent.changeText(view.getByTestId('register-password-input'), 'Password123!')
      await fireEvent.changeText(
        view.getByTestId('register-confirm-password-input'),
        'Password123!',
      )

      await fireEvent.press(view.getByTestId('register-submit-button'))
      await waitFor(() => expect(view.getByTestId('register-resend-button')).toBeTruthy())

      for (let i = 0; i < 60; i += 1) {
        await act(async () => {
          jest.advanceTimersByTime(1000)
        })
      }

      await fireEvent.press(view.getByTestId('register-resend-button'))
      await fireEvent.press(view.getByTestId('register-resend-button'))
      expect(resendSpy).toHaveBeenCalledTimes(1)

      await act(async () => {
        pendingResend.reject(
          new ApiError({ code: 'RATE_LIMITED', message: 'Thử lại sau', status: 429 }),
        )
      })

      // Unlocks after failure so user can retry
      resendSpy.mockResolvedValueOnce(undefined)
      await fireEvent.press(view.getByTestId('register-resend-button'))
      expect(resendSpy).toHaveBeenCalledTimes(2)
    } finally {
      jest.useRealTimers()
    }
  })

  it('prevents double-submit in VoiceSettings and unlocks after save failure', async () => {
    jest.spyOn(ttsService, 'initialize').mockResolvedValueOnce({
      settings: { language: 'en-US', rate: 1.0, voiceIdentifier: null },
      voices: [],
      totalVoiceCount: 0,
      resolvedVoice: null,
      engineAvailable: true,
      engineError: null,
      availabilityStatus: 'empty_voices',
      usedFallbackVoice: false,
    })

    const pendingSave = deferred<{ language: 'en-US'; rate: number; voiceIdentifier: null }>()
    const saveSpy = jest
      .spyOn(ttsService, 'saveSettings')
      .mockImplementationOnce(() => pendingSave.promise)

    const view = await render(<VoiceSettingsScreen />)
    await waitFor(() => expect(view.getByTestId('voice-rate-0.9')).toBeTruthy())

    await fireEvent.press(view.getByTestId('voice-rate-0.9'))
    await fireEvent.press(view.getByTestId('voice-rate-1.15'))
    expect(saveSpy).toHaveBeenCalledTimes(1)

    await act(async () => {
      pendingSave.reject(new Error('Storage error'))
    })
    expect(view.getByTestId('voice-settings-error')).toBeTruthy()

    saveSpy.mockResolvedValueOnce({ language: 'en-US', rate: 1.15, voiceIdentifier: null })
    await fireEvent.press(view.getByTestId('voice-rate-1.15'))
    expect(saveSpy).toHaveBeenCalledTimes(2)
  })
})
