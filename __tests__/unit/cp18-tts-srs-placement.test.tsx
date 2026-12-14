import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { quizApi } from '@/api/quiz.api'
import { reviewsApi } from '@/api/reviews.api'
import { placementApi } from '@/api/placement.api'
import { profileApi } from '@/api/profile.api'
import { DifficultyBadge, RecallMeter } from '@/features/cards/CardMetricsBadges'
import { filterAndSortCards } from '@/features/cards/filter-sort'
import {
  createRestudyForgottenSession,
  createReviewSession,
  recordReviewSuccess,
} from '@/features/review/session'
import { createTtsService, ttsService, type PreferencesStorageAdapter } from '@/services/tts'
import { offlineCache } from '@/services/offline-cache'
import { useAuthStore } from '@/stores/auth.store'
import { useNetworkStore } from '@/stores/network.store'
import type { PublicUser } from '@/types/auth'
import type { CardItem } from '@/types/deck'
import PlacementTestScreen from '../../app/placement/index'
import VoiceSettingsScreen from '../../app/profile/voice-settings'
import QuizScreen from '../../app/quiz/[deckId]'
import ReviewSessionScreen from '../../app/review/[deckId]'

const mockPush = jest.fn()
const mockReplace = jest.fn()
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
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
  useLocalSearchParams: () => mockSearchParams,
}))

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn().mockResolvedValue(undefined),
  getAvailableVoicesAsync: jest.fn().mockResolvedValue([
    { identifier: 'en-us-x-sfg', name: 'English US', language: 'en-US' },
    { identifier: 'en-gb-x-rjs', name: 'English UK', language: 'en-GB' },
  ]),
}))

function makeMemoryPrefsStorage(initial: string | null = null): PreferencesStorageAdapter {
  let value = initial
  return {
    read: jest.fn(async () => value),
    write: jest.fn(async (next: string) => {
      value = next
    }),
  }
}

function makeUser(overrides: Partial<PublicUser> = {}): PublicUser {
  return {
    id: 'user-1',
    email: 'learner@memora.app',
    name: 'Minh Anh',
    timezone: 'Asia/Ho_Chi_Minh',
    level: 'A2',
    dailyNewLimit: 20,
    role: 'user',
    isPremium: false,
    premiumUntil: null,
    trialSecondsLeft: 600,
    needsOnboarding: false,
    hasPassword: true,
    googleLinked: false,
    ...overrides,
  }
}

function makeCard(overrides: Partial<CardItem> = {}): CardItem {
  return {
    id: 'card-1',
    deckId: 'deck-1',
    word: 'resilient',
    meaning: 'kiên cường',
    ipa: '/rɪˈzɪliənt/',
    partOfSpeech: 'adjective',
    example: 'She is resilient.',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    status: 'new',
    dueAt: null,
    recallProbability: null,
    difficulty: null,
    wordLevel: null,
    ...overrides,
  }
}

describe('CP18 TTS, Difficulty/Recall, SRS Re-study & Placement Save', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    mockSearchParams = {}
    ttsService.resetMemoryCache()
    useNetworkStore.setState({ connectivity: 'online' })
    useAuthStore.setState({
      user: makeUser(),
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })
  })

  describe('1. TTS Service resilience & independent storage', () => {
    it('handles missing TTS engine gracefully without crashing', async () => {
      const storage = makeMemoryPrefsStorage()
      const service = createTtsService({
        storage,
        speech: {
          speak: jest.fn(),
          stop: jest.fn(),
          getAvailableVoicesAsync: jest.fn().mockRejectedValue(new Error('No TTS engine')),
        },
      })

      const res = await service.speak('hello')
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error).toContain('TTS Engine')
      }
    })

    it('handles empty English voices list gracefully', async () => {
      const storage = makeMemoryPrefsStorage()
      const service = createTtsService({
        storage,
        speech: {
          speak: jest.fn(),
          stop: jest.fn(),
          getAvailableVoicesAsync: jest.fn().mockResolvedValue([
            { identifier: 'vi-vn-1', name: 'Vietnamese', language: 'vi-VN' },
          ]),
        },
      })

      const res = await service.speak('hello')
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error).toContain('offline')
      }
    })

    it('falls back to available English voice when saved voiceIdentifier no longer exists', async () => {
      const storage = makeMemoryPrefsStorage(
        JSON.stringify({ rate: 1.0, language: 'en-GB', voiceIdentifier: 'removed-voice-id' }),
      )
      const speakMock = jest.fn()
      const service = createTtsService({
        storage,
        speech: {
          speak: speakMock,
          stop: jest.fn().mockResolvedValue(undefined),
          getAvailableVoicesAsync: jest.fn().mockResolvedValue([
            { identifier: 'en-gb-live', name: 'UK Live', language: 'en-GB' },
            { identifier: 'en-us-live', name: 'US Live', language: 'en-US' },
          ]),
        },
      })

      const init = await service.initialize()
      expect(init.usedFallbackVoice).toBe(true)
      expect(init.resolvedVoice?.identifier).toBe('en-gb-live')

      const speakRes = await service.speak('colour')
      expect(speakRes).toEqual({ ok: true, usedFallbackVoice: true })
      expect(speakMock).toHaveBeenCalledWith(
        'colour',
        expect.objectContaining({ voice: 'en-gb-live', rate: 1.0 }),
      )
    })

    it('keeps Voice Settings intact when offline learning cache is cleared', async () => {
      await ttsService.saveSettings({ rate: 1.15, language: 'en-GB', voiceIdentifier: null })
      await offlineCache.clearLastActiveUser()
      ttsService.resetMemoryCache()
      const reloaded = await ttsService.loadSettings()
      expect(reloaded.rate).toBe(1.15)
      expect(reloaded.language).toBe('en-GB')
    })

    it('renders VoiceSettingsScreen and shows fallback/rate controls', async () => {
      const { getByTestId } = await render(<VoiceSettingsScreen />)
      await waitFor(() => expect(getByTestId('voice-rate-1.15')).toBeTruthy())

      await fireEvent.press(getByTestId('voice-rate-1.15'))
      await waitFor(() => expect(getByTestId('voice-settings-status')).toBeTruthy())
    })
  })

  describe('2. Quiz TTS anti-leak behavior', () => {
    it('hides SpeakButton before answering in meaning_to_word and reveals it after answering', async () => {
      mockSearchParams = { deckId: 'deck-1', cardCount: '2', deckTitle: 'Quiz Deck' }
      jest.spyOn(quizApi, 'getDeckQuiz').mockResolvedValue({
        deck: { id: 'deck-1', title: 'Quiz Deck', language: 'en-US' },
        direction: 'meaning_to_word',
        questions: [
          {
            cardId: 'c1',
            prompt: 'kiên cường',
            options: ['resilient', 'fragile', 'quiet', 'brief'],
            answerIndex: 0,
            word: 'resilient',
            meaning: 'kiên cường',
            ipa: '/rɪˈzɪliənt/',
            partOfSpeech: 'adjective',
          },
          {
            cardId: 'c2',
            prompt: 'ngắn gọn',
            options: ['brief', 'tall', 'cold', 'fast'],
            answerIndex: 0,
            word: 'brief',
            meaning: 'ngắn gọn',
            ipa: '/briːf/',
            partOfSpeech: 'adjective',
          },
        ],
      })
      jest.spyOn(reviewsApi, 'submitReview').mockResolvedValue({
        duplicate: false,
        progress: {
          cardId: 'c1',
          status: 'mastered',
          dueAt: '2026-12-13T00:00:00.000Z',
          intervalDays: 1,
          streak: 1,
          reviewCount: 1,
        },
      })

      const { getByTestId, queryByTestId } = await render(<QuizScreen />)
      await fireEvent.press(getByTestId('quiz-direction-meaning_to_word'))
      await fireEvent.press(getByTestId('quiz-start-button'))

      await waitFor(() => expect(getByTestId('quiz-question-card')).toBeTruthy())
      expect(queryByTestId('quiz-speak-button')).toBeNull()

      await fireEvent.press(getByTestId('quiz-option-0'))
      await waitFor(() => expect(getByTestId('quiz-speak-button')).toBeTruthy())
    })
  })

  describe('3. DifficultyBadge, RecallMeter & Filter/Sort', () => {
    it('filters by wordLevel and sorts by difficulty (easy/hard) with nulls last', () => {
      const cards: CardItem[] = [
        makeCard({ id: 'c-null', word: 'offline', difficulty: null, wordLevel: null }),
        makeCard({ id: 'c-hard', word: 'ubiquitous', difficulty: 8, wordLevel: 'C1' }),
        makeCard({ id: 'c-easy', word: 'book', difficulty: 2, wordLevel: 'A1' }),
        makeCard({ id: 'c-med', word: 'benefit', difficulty: 5, wordLevel: 'B1' }),
      ]

      const filtered = filterAndSortCards(cards, {
        query: '',
        status: 'all',
        wordLevel: 'B1',
        sort: 'default',
      })
      expect(filtered.map((c) => c.id)).toEqual(['c-med'])

      const easy = filterAndSortCards(cards, { query: '', status: 'all', sort: 'easy' })
      expect(easy.map((c) => c.id)).toEqual(['c-easy', 'c-med', 'c-hard', 'c-null'])

      const hard = filterAndSortCards(cards, { query: '', status: 'all', sort: 'hard' })
      expect(hard.map((c) => c.id)).toEqual(['c-hard', 'c-med', 'c-easy', 'c-null'])
    })

    it('renders DifficultyBadge & RecallMeter safely for null and non-null values', async () => {
      const emptyDiff = await render(<DifficultyBadge difficulty={null} wordLevel={null} />)
      expect(emptyDiff.toJSON()).toBeNull()

      const emptyRecall = await render(<RecallMeter recallProbability={null} />)
      expect(emptyRecall.toJSON()).toBeNull()

      const withData = await render(
        <>
          <DifficultyBadge difficulty={8} wordLevel="C1" />
          <RecallMeter testID="recall-meter" recallProbability={0.82} />
        </>,
      )
      expect(withData.getByText('Khó (8/10)')).toBeTruthy()
      expect(withData.getByText('C1')).toBeTruthy()
      expect(withData.getByText('82%')).toBeTruthy()
    })
  })

  describe('4. SRS Forgotten Re-study full lifecycle', () => {
    it('tracks forgottenCards and creates a fresh session with new clientReviewId and reset stats', () => {
      const c1 = makeCard({ id: 'c1', word: 'alpha', recallProbability: 0.4 })
      const c2 = makeCard({ id: 'c2', word: 'beta', recallProbability: 0.9 })
      let session = createReviewSession([c1, c2], 1000, 'rev-round1-1')
      session = recordReviewSuccess(session, false, null, 2000, 'rev-round1-2')
      session = recordReviewSuccess(session, true, null, 3000, 'rev-round1-3')

      expect(session.isFinished).toBe(true)
      expect(session.forgottenCards.map((c) => c.id)).toEqual(['c1'])

      const restudy = createRestudyForgottenSession(session, 5000, 'rev-round2-1')
      expect(restudy.cards.map((c) => c.id)).toEqual(['c1'])
      expect(restudy.pendingClientReviewId).toBe('rev-round2-1')
      expect(restudy.reviewedCount).toBe(0)
      expect(restudy.forgottenCount).toBe(0)
      expect(restudy.recalledCount).toBe(0)
      expect(restudy.isFinished).toBe(false)
    })

    it('submits POST /v1/reviews with fresh clientReviewId when re-studying forgotten cards in ReviewSessionScreen', async () => {
      mockSearchParams = { deckId: 'deck-1' }
      jest.spyOn(reviewsApi, 'getDeckStudyQueue').mockResolvedValue({
        deck: { id: 'deck-1', title: 'SRS Deck', language: 'en-US' },
        cards: [
          makeCard({ id: 'c1', word: 'alpha', recallProbability: 0.45 }),
          makeCard({ id: 'c2', word: 'beta', recallProbability: 0.9 }),
        ],
        newRemaining: 10,
      })

      const submitSpy = jest.spyOn(reviewsApi, 'submitReview').mockResolvedValue({
        duplicate: false,
        progress: {
          cardId: 'c1',
          status: 'learning',
          dueAt: '2026-12-12T10:10:00.000Z',
          intervalDays: 0,
          streak: 0,
          reviewCount: 1,
        },
      })

      const { getByTestId } = await render(<ReviewSessionScreen />)
      await waitFor(() => expect(getByTestId('review-card-word')).toBeTruthy())
      expect(getByTestId('review-card-recall')).toBeTruthy()

      // Card 1: Chưa nhớ
      await fireEvent.press(getByTestId('review-flashcard'))
      await fireEvent.press(getByTestId('review-rate-forgot'))
      await waitFor(() => expect(getByTestId('review-card-word').props.children).toBe('beta'))

      // Card 2: Đã nhớ
      await fireEvent.press(getByTestId('review-flashcard'))
      await fireEvent.press(getByTestId('review-rate-recalled'))
      await waitFor(() => expect(getByTestId('review-summary-card')).toBeTruthy())

      expect(getByTestId('review-summary-forgotten').props.children).toBe(1)
      expect(getByTestId('review-restudy-forgotten-button')).toBeTruthy()

      const firstRoundC1ReviewId = submitSpy.mock.calls[0]?.[0].clientReviewId

      // Re-study forgotten cards
      await fireEvent.press(getByTestId('review-restudy-forgotten-button'))
      await waitFor(() => expect(getByTestId('review-card-word').props.children).toBe('alpha'))

      await fireEvent.press(getByTestId('review-flashcard'))
      await fireEvent.press(getByTestId('review-rate-recalled'))
      await waitFor(() => expect(getByTestId('review-summary-card')).toBeTruthy())

      expect(submitSpy).toHaveBeenCalledTimes(3)
      const restudyCall = submitSpy.mock.calls[2]?.[0]
      expect(restudyCall?.cardId).toBe('c1')
      expect(restudyCall?.recalled).toBe(true)
      expect(restudyCall?.source).toBe('flashcard')
      expect(restudyCall?.clientReviewId).not.toBe(firstRoundC1ReviewId)
      expect(getByTestId('review-summary-recalled').props.children).toBe(1)
      expect(getByTestId('review-summary-forgotten').props.children).toBe(0)
    })
  })

  describe('5. Placement direct save to profile', () => {
    it('saves CEFR level directly via PATCH /v1/me and updates auth store without altering dailyNewLimit', async () => {
      jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValue({
        perLevel: 1,
        passMark: 1,
        questions: [
          {
            id: 'q1',
            word: 'ubiquitous',
            ipa: '/juːˈbɪk.wɪ.təs/',
            level: 'C1',
            options: ['có mặt khắp nơi', 'hiếm gặp', 'nhỏ bé', 'tức giận'],
          },
        ],
      })
      jest.spyOn(placementApi, 'submitPlacementTest').mockResolvedValue({
        level: 'B2',
        correct: 1,
        total: 1,
        byLevel: [{ level: 'B2', correct: 1, total: 1 }],
      })
      const updateSpy = jest
        .spyOn(profileApi, 'updateMe')
        .mockResolvedValue({ user: makeUser({ level: 'B2', dailyNewLimit: 20 }) })

      const { getByTestId } = await render(<PlacementTestScreen />)
      await fireEvent.press(getByTestId('placement-start-button'))
      await waitFor(() => expect(getByTestId('placement-option-0')).toBeTruthy())

      await fireEvent.press(getByTestId('placement-option-0'))
      await fireEvent.press(getByTestId('placement-submit-button'))
      await waitFor(() => expect(getByTestId('placement-save-level-button')).toBeTruthy())

      await fireEvent.press(getByTestId('placement-save-level-button'))
      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith({ level: 'B2' })
        expect(useAuthStore.getState().user?.level).toBe('B2')
        expect(useAuthStore.getState().user?.dailyNewLimit).toBe(20)
        expect(getByTestId('placement-save-level-success')).toBeTruthy()
      })
    })
  })
})
