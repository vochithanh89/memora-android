import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { dashboardApi } from '@/api/dashboard.api'
import { decksApi } from '@/api/decks.api'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { profileApi } from '@/api/profile.api'
import { reviewsApi } from '@/api/reviews.api'
import { RecallMeter } from '@/features/cards/CardMetricsBadges'
import { validateDailyNewLimit } from '@/features/profile/constants'
import {
  canGoNextReviewCard,
  canGoPreviousReviewCard,
  createReviewSession,
  flipReviewCard,
  goToNextReviewCard,
  goToPreviousReviewCard,
  recordReviewSuccess,
  shuffleRemainingReviewCards,
} from '@/features/review/session'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { DashboardData } from '@/types/dashboard'
import type { LearnerProfile } from '@/types/onboarding'
import type { StudyCard } from '@/types/review'
import HomeDashboardScreen from '../../app/(tabs)/index'
import EditLearningProfileScreen from '../../app/profile/learning-profile'
import ReviewSessionScreen from '../../app/review/[deckId]'
import StudySessionScreen from '../../app/study/[deckId]'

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

const makeUser = (overrides: Partial<PublicUser> = {}): PublicUser => ({
  id: '00000000-0000-0000-0000-000000000001',
  email: 'learner@example.com',
  name: 'Learner',
  timezone: 'Asia/Ho_Chi_Minh',
  level: 'B1',
  dailyNewLimit: 20,
  role: 'user',
  isPremium: false,
  premiumUntil: null,
  trialSecondsLeft: 600,
  needsOnboarding: false,
  hasPassword: true,
  googleLinked: false,
  ...overrides,
})

const sampleDashboard: DashboardData = {
  stats: {
    deckCount: 1,
    totalCards: 10,
    learned: 5,
    mastered: 2,
    new: 5,
    due: 3,
    totalReviews: 12,
    reviewsToday: 4,
    accuracy: 0.8,
    streakDays: 2,
  },
  recentDecks: [
    {
      id: 'personal-deck-1',
      title: 'Personal Deck',
      description: 'My words',
      language: 'en',
      cardCount: 10,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-08T00:00:00Z',
      progress: { new: 5, learning: 3, mastered: 2, due: 3 },
    },
  ],
  recommendedDecks: [
    {
      id: 'library-deck-99',
      slug: 'ielts-99',
      title: 'Recommended Library Deck',
      description: 'Library words',
      level: 'B1',
      topic: 'General',
      language: 'en',
      interests: ['daily_life'],
      ageGroups: ['adults'],
      cardCount: 25,
      addedDeckId: null,
    },
  ],
  announcement: null,
}

const sampleProfile: LearnerProfile = {
  level: 'B1',
  targetLevel: 'B2',
  goals: ['communication'],
  interests: ['daily_life'],
  dailyMinutes: 20,
  ageGroup: 'adults',
  completedAt: '2026-12-01T00:00:00Z',
  skippedAt: null,
}

const threeCards: StudyCard[] = [
  {
    id: 'card-1',
    deckId: 'deck-1',
    word: 'alpha',
    meaning: 'an pha',
    ipa: null,
    partOfSpeech: null,
    example: null,
    status: 'new',
    recallProbability: null,
  },
  {
    id: 'card-2',
    deckId: 'deck-1',
    word: 'beta',
    meaning: 'be ta',
    ipa: null,
    partOfSpeech: null,
    example: null,
    status: 'learning',
    recallProbability: 0.6,
  },
  {
    id: 'card-3',
    deckId: 'deck-1',
    word: 'gamma',
    meaning: 'gam ma',
    ipa: null,
    partOfSpeech: null,
    example: null,
    status: 'learning',
    recallProbability: 0.4,
  },
]

describe('CP22.1 — Core UX & Settings Parity', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockPush.mockClear()
    mockBack.mockClear()
    mockSearchParams = {}
    useAuthStore.setState({
      user: makeUser(),
      isAuthenticated: true,
      sessionStatus: 'verified',
      isLoading: false,
      isInitialized: true,
    })
  })

  describe('W-11: Dashboard card navigation', () => {
    it('navigates recent personal deck to /decks/[id] and recommended deck to /library/[id] with distinct IDs', async () => {
      jest.spyOn(dashboardApi, 'fetchDashboard').mockResolvedValue(sampleDashboard)

      const { getByText } = await render(<HomeDashboardScreen />)

      await waitFor(() => {
        expect(getByText('Personal Deck')).toBeTruthy()
        expect(getByText('Recommended Library Deck')).toBeTruthy()
      })

      await fireEvent.press(getByText('Personal Deck'))
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/decks/[id]',
        params: { id: 'personal-deck-1' },
      })

      await fireEvent.press(getByText('Recommended Library Deck'))
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/library/[id]',
        params: { id: 'library-deck-99' },
      })
    })
  })

  describe('W-28: dailyNewLimit validation & persistence', () => {
    it('validates boundary values 1 and 200 and rejects 0, 201, decimals, and empty input', () => {
      expect(validateDailyNewLimit('1')).toEqual({ valid: true, value: 1 })
      expect(validateDailyNewLimit('200')).toEqual({ valid: true, value: 200 })

      for (const bad of ['', '   ', '0', '201', '12.5', '-5', 'abc']) {
        expect(validateDailyNewLimit(bad).valid).toBe(false)
      }
    })

    it('blocks invalid dailyNewLimit submit and updates auth store on valid save', async () => {
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: sampleProfile })
      const saveProfileSpy = jest
        .spyOn(onboardingApi, 'saveLearnerProfile')
        .mockResolvedValue({ user: makeUser({ dailyNewLimit: 20 }), profile: sampleProfile })
      const updateMeSpy = jest
        .spyOn(profileApi, 'updateMe')
        .mockResolvedValue({ user: makeUser({ dailyNewLimit: 45 }) })

      const { getByTestId } = await render(<EditLearningProfileScreen />)

      await waitFor(() => {
        expect(getByTestId('edit-learning-daily-new-limit-input').props.value).toBe('20')
      })

      await fireEvent.changeText(getByTestId('edit-learning-daily-new-limit-input'), '0')
      await fireEvent.press(getByTestId('edit-learning-save-button'))
      expect(saveProfileSpy).not.toHaveBeenCalled()
      expect(updateMeSpy).not.toHaveBeenCalled()

      await fireEvent.changeText(getByTestId('edit-learning-daily-new-limit-input'), '45')
      await fireEvent.press(getByTestId('edit-learning-save-button'))

      await waitFor(() => {
        expect(saveProfileSpy).toHaveBeenCalledTimes(1)
        expect(updateMeSpy).toHaveBeenCalledWith({ dailyNewLimit: 45 })
        expect(useAuthStore.getState().user?.dailyNewLimit).toBe(45)
        expect(mockBack).toHaveBeenCalledTimes(1)
      })
    })

    it('does not falsely report success or mutate auth store when PATCH /v1/me fails', async () => {
      jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: sampleProfile })
      jest
        .spyOn(onboardingApi, 'saveLearnerProfile')
        .mockResolvedValue({ user: makeUser({ dailyNewLimit: 20 }), profile: sampleProfile })
      jest.spyOn(profileApi, 'updateMe').mockRejectedValue(
        new ApiError({ status: 400, code: 'validation_error', message: 'Invalid limit' }),
      )

      const { getByTestId, queryByTestId } = await render(<EditLearningProfileScreen />)

      await waitFor(() => {
        expect(getByTestId('edit-learning-daily-new-limit-input')).toBeTruthy()
      })

      await fireEvent.changeText(getByTestId('edit-learning-daily-new-limit-input'), '100')
      await fireEvent.press(getByTestId('edit-learning-save-button'))

      await waitFor(() => {
        expect(getByTestId('edit-learning-submit-error')).toBeTruthy()
      })
      expect(queryByTestId('edit-learning-submit-success')).toBeNull()
      expect(useAuthStore.getState().user?.dailyNewLimit).toBe(20)
      expect(mockBack).not.toHaveBeenCalled()
    })
  })

  describe('W-20: Review Session Shuffle, Prev/Next & Voice Settings', () => {
    it('navigates Prev/Next within unreviewed bounds, preserves flip state & clientReviewIds, and shuffles only remaining cards', () => {
      let state = createReviewSession(threeCards, 1000, 'rev-card-1')
      expect(canGoPreviousReviewCard(state)).toBe(false)
      expect(canGoNextReviewCard(state)).toBe(true)

      // Flip card 1, move to card 2, move back to card 1 -> flip & reviewId preserved
      state = flipReviewCard(state)
      expect(state.isFlipped).toBe(true)

      state = goToNextReviewCard(state, 1500)
      expect(state.currentIndex).toBe(1)
      expect(state.cards[state.currentIndex]!.id).toBe('card-2')
      expect(state.isFlipped).toBe(false)
      const card2ReviewId = state.pendingClientReviewId

      state = goToPreviousReviewCard(state, 2000)
      expect(state.currentIndex).toBe(0)
      expect(state.isFlipped).toBe(true)
      expect(state.pendingClientReviewId).toBe('rev-card-1')

      // Submit card 2 by navigating to it and recording success
      state = goToNextReviewCard(state, 2500)
      expect(state.pendingClientReviewId).toBe(card2ReviewId)
      state = recordReviewSuccess(state, true, null, 3000, 'rev-next')

      // card-2 is now at index 0 (reviewed), remaining unreviewed are at indices 1..2
      expect(state.reviewedCount).toBe(1)
      expect(state.cards[0]!.id).toBe('card-2')
      expect(canGoPreviousReviewCard(state)).toBe(false)

      const shuffled = shuffleRemainingReviewCards(state, () => 0, 3500)
      expect(shuffled.cards[0]!.id).toBe('card-2') // already reviewed card untouched
      expect(shuffled.cards.slice(1).map((c) => c.id).sort()).toEqual(['card-1', 'card-3'])
      expect(shuffled.reviewedCount).toBe(1)
    })

    it('supports Shuffle and Prev/Next without submitting reviews, with one SpeakButton and no Voice Settings button', async () => {
      mockSearchParams = { deckId: 'deck-1' }
      jest.spyOn(reviewsApi, 'getDeckStudyQueue').mockResolvedValue({
        deck: { id: 'deck-1', title: 'Core', language: 'en' },
        cards: threeCards,
        newRemaining: 1,
      })
      const submitSpy = jest.spyOn(reviewsApi, 'submitReview').mockResolvedValue({
        duplicate: false,
        progress: {
          cardId: 'card-1',
          status: 'learning',
          streak: 1,
          intervalDays: 1,
          reviewCount: 1,
          dueAt: '2026-12-14T00:00:00Z',
        },
      })

      const { getByTestId, queryByTestId, getAllByTestId, unmount } = await render(
        <ReviewSessionScreen />,
      )

      await waitFor(() => {
        expect(getByTestId('review-card-word').props.children).toBe('alpha')
      })

      expect(getAllByTestId('review-speak-button')).toHaveLength(1)
      expect(queryByTestId('review-voice-settings-button')).toBeNull()

      // Prev disabled on first card; Next moves to beta without calling submitReview
      expect(getByTestId('review-prev-button').props.accessibilityState?.disabled).toBe(true)
      await fireEvent.press(getByTestId('review-next-button'))
      expect(getByTestId('review-card-word').props.children).toBe('beta')
      expect(submitSpy).not.toHaveBeenCalled()

      // Prev returns to alpha without calling submitReview
      await fireEvent.press(getByTestId('review-prev-button'))
      expect(getByTestId('review-card-word').props.children).toBe('alpha')
      expect(submitSpy).not.toHaveBeenCalled()

      // Shuffle keeps all 3 cards and does not submit
      await fireEvent.press(getByTestId('review-shuffle-button'))
      expect(getByTestId('review-progress-text')).toBeTruthy()
      expect(submitSpy).not.toHaveBeenCalled()

      await unmount()
    })

    it('keeps Free Study (StudySessionScreen) free of RecallMeter and Voice Settings button with one SpeakButton', async () => {
      mockSearchParams = { deckId: 'deck-1' }
      jest.spyOn(decksApi, 'getDeck').mockResolvedValue({
        id: 'deck-1',
        title: 'Core',
        description: null,
        language: 'en',
        cardCount: 1,
        createdAt: '2026-12-13T00:00:00Z',
        updatedAt: '2026-12-13T00:00:00Z',
        progress: { new: 0, learning: 1, mastered: 0, due: 1 },
      })
      jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue([
        {
          id: 'card-2',
          deckId: 'deck-1',
          word: 'beta',
          meaning: 'be ta',
          ipa: null,
          partOfSpeech: 'verb',
          example: null,
          difficulty: 4,
          wordLevel: 'B1',
          status: 'learning',
          recallProbability: 0.65,
          dueAt: '2026-12-13T00:00:00Z',
          createdAt: '2026-12-13T00:00:00Z',
          updatedAt: '2026-12-13T00:00:00Z',
        },
      ])

      const { getByTestId, getAllByTestId, queryByTestId, queryByText, unmount } = await render(
        <StudySessionScreen />,
      )

      await waitFor(() => {
        expect(getByTestId('study-card-word').props.children).toBe('beta')
      })

      expect(getAllByTestId('study-speak-button')).toHaveLength(1)
      expect(queryByTestId('review-card-recall')).toBeNull()
      expect(queryByTestId('review-voice-settings-button')).toBeNull()
      expect(queryByText('65%')).toBeNull()
      expect(queryByText('Khả năng nhớ')).toBeNull()

      await unmount()
    })

    it('renders compact RecallMeter in card header without "Khả năng nhớ" label and hides it when null', async () => {
      const emptyCompact = await render(<RecallMeter recallProbability={null} compact />)
      expect(emptyCompact.toJSON()).toBeNull()

      const high = await render(<RecallMeter testID="compact-high" recallProbability={0.82} compact />)
      expect(high.getByText('82%')).toBeTruthy()
      expect(high.getByText('82%').props.className).toContain('text-success')
      expect(high.queryByText('Khả năng nhớ')).toBeNull()
      await high.unmount()

      const mid = await render(<RecallMeter testID="compact-mid" recallProbability={0.55} compact />)
      expect(mid.getByText('55%').props.className).toContain('text-warning')
      await mid.unmount()

      const low = await render(<RecallMeter testID="compact-low" recallProbability={0.3} compact />)
      expect(low.getByText('30%').props.className).toContain('text-destructive')
      await low.unmount()

      mockSearchParams = { deckId: 'deck-1' }
      jest.spyOn(reviewsApi, 'getDeckStudyQueue').mockResolvedValue({
        deck: { id: 'deck-1', title: 'Core', language: 'en' },
        cards: [
          { ...threeCards[0]!, partOfSpeech: 'noun', recallProbability: null },
          { ...threeCards[1]!, partOfSpeech: 'verb', recallProbability: 0.6 },
        ],
        newRemaining: 1,
      })

      const { getByTestId, queryByTestId, getByText, queryByText, unmount } = await render(
        <ReviewSessionScreen />,
      )
      await waitFor(() => {
        expect(getByTestId('review-card-word').props.children).toBe('alpha')
      })
      expect(getByTestId('review-card-pos').props.children).toBe('noun')
      expect(getByTestId('review-card-pos').props.className).toContain('text-muted')
      expect(queryByTestId('review-card-recall')).toBeNull()

      await fireEvent.press(getByTestId('review-next-button'))
      expect(getByTestId('review-card-word').props.children).toBe('beta')
      expect(getByTestId('review-card-pos').props.children).toBe('verb')
      expect(getByTestId('review-card-recall')).toBeTruthy()
      expect(getByText('60%')).toBeTruthy()
      expect(queryByText('Khả năng nhớ')).toBeNull()

      await unmount()
    })
  })
})
