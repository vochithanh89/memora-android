import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { decksApi } from '@/api/decks.api'
import { ApiError } from '@/api/errors'
import { profileApi } from '@/api/profile.api'
import { reviewsApi } from '@/api/reviews.api'
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar'
import { offlineCache } from '@/services/offline-cache'
import { useAuthStore } from '@/stores/auth.store'
import { createReviewBadgeStore, useReviewBadgeStore } from '@/stores/review-badge.store'
import type { PublicUser } from '@/types/auth'
import type { Deck } from '@/types/deck'
import type { BillingPlanResponse } from '@/types/profile'
import DecksScreen from '../../app/(tabs)/decks'
import ReviewTabScreen from '../../app/(tabs)/review'
import ReviewSessionScreen from '../../app/review/[deckId]'

const mockPush = jest.fn()
const mockBack = jest.fn()
let mockSearchParams: Record<string, string | undefined> = {}

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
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
  trialSecondsLeft: 0,
  needsOnboarding: false,
  hasPassword: true,
  googleLinked: false,
  ...overrides,
})

const makePlan = (overrides: Partial<BillingPlanResponse> = {}): BillingPlanResponse => ({
  isPremium: false,
  premiumUntil: null,
  trialSecondsLeft: 0,
  price: 99000,
  currency: 'VND',
  days: 30,
  trialSeconds: 600,
  freeDeckLimit: 3,
  paymentEnabled: false,
  sandbox: true,
  payments: [],
  ...overrides,
})

const sampleDecks: Deck[] = [
  {
    id: 'd1',
    title: 'Deck 1',
    description: 'Desc 1',
    language: 'en',
    cardCount: 5,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-08T00:00:00Z',
    progress: { new: 2, learning: 2, mastered: 1, due: 1 },
  },
  {
    id: 'd2',
    title: 'Deck 2',
    description: 'Desc 2',
    language: 'en',
    cardCount: 8,
    createdAt: '2026-12-02T00:00:00Z',
    updatedAt: '2026-12-09T00:00:00Z',
    progress: { new: 3, learning: 3, mastered: 2, due: 2 },
  },
]

const tabBarState = {
  index: 0,
  routes: [
    { key: 'index', name: 'index' },
    { key: 'decks', name: 'decks' },
    { key: 'review', name: 'review' },
    { key: 'library', name: 'library' },
    { key: 'profile', name: 'profile' },
  ],
}

describe('CP22.2A — Review Due Badge (W-21) & Free Deck Limit Banner (W-15)', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockPush.mockClear()
    mockBack.mockClear()
    mockSearchParams = {}
    useReviewBadgeStore.getState().resetDueCount()
    useAuthStore.setState({
      user: makeUser(),
      isAuthenticated: true,
      sessionStatus: 'verified',
      isLoading: false,
      isInitialized: true,
    })
  })

  describe('W-21: FloatingTabBar & ReviewBadgeStore', () => {
    it('renders no badge for 0, exact count for 5, and 99+ for 120', async () => {
      const zeroView = await render(
        <FloatingTabBar state={tabBarState} descriptors={{}} dueCount={0} />,
      )
      expect(zeroView.queryByTestId('tab-badge-review')).toBeNull()
      await zeroView.unmount()

      const fiveView = await render(
        <FloatingTabBar state={tabBarState} descriptors={{}} dueCount={5} />,
      )
      expect(fiveView.getByTestId('tab-badge-review')).toBeTruthy()
      expect(fiveView.getByText('5')).toBeTruthy()
      await fiveView.unmount()

      const overflowView = await render(
        <FloatingTabBar state={tabBarState} descriptors={{}} dueCount={120} />,
      )
      expect(overflowView.getByText('99+')).toBeTruthy()
      await overflowView.unmount()
    })

    it('throttles repeated refreshes, preserves previous count on error, and resets on logout', async () => {
      const fetchDueCount = jest
        .fn()
        .mockResolvedValueOnce({ count: 7 })
        .mockRejectedValueOnce(new Error('Network down'))
        .mockResolvedValueOnce({ count: 4 })

      const store = createReviewBadgeStore({ fetchDueCount, cooldownMs: 20_000 })

      // Initial fetch succeeds
      await store.getState().refreshDueCount({ nowMs: 100_000 })
      expect(store.getState().dueCount).toBe(7)
      expect(fetchDueCount).toHaveBeenCalledTimes(1)

      // Within cooldown: skipped
      await store.getState().refreshDueCount({ nowMs: 105_000 })
      expect(fetchDueCount).toHaveBeenCalledTimes(1)

      // Forced fetch fails: preserves previous count (7)
      await store.getState().refreshDueCount({ force: true, nowMs: 106_000 })
      expect(store.getState().dueCount).toBe(7)
      expect(fetchDueCount).toHaveBeenCalledTimes(2)

      // Forced fetch succeeds: updates to 4
      await store.getState().refreshDueCount({ force: true, nowMs: 107_000 })
      expect(store.getState().dueCount).toBe(4)

      // Reset clears dueCount to 0
      store.getState().resetDueCount()
      expect(store.getState().dueCount).toBe(0)

      // Auth store logout resets global review badge store
      useReviewBadgeStore.getState().setDueCount(9)
      expect(useReviewBadgeStore.getState().dueCount).toBe(9)
      useAuthStore.getState().forceUnauthenticated()
      expect(useReviewBadgeStore.getState().dueCount).toBe(0)
    })

    it('syncs dueCount from ReviewTabScreen and refreshes after SRS review submission', async () => {
      jest.spyOn(reviewsApi, 'getDueCount').mockResolvedValue({ count: 11 })

      const reviewTab = await render(<ReviewTabScreen />)
      await waitFor(() => {
        expect(useReviewBadgeStore.getState().dueCount).toBe(11)
      })
      await reviewTab.unmount()

      // Completing a review refreshes dueCount via API
      mockSearchParams = { deckId: 'deck-1' }
      jest.spyOn(reviewsApi, 'getDeckStudyQueue').mockResolvedValue({
        deck: { id: 'deck-1', title: 'Core', language: 'en' },
        cards: [
          {
            id: 'c1',
            deckId: 'deck-1',
            word: 'alpha',
            meaning: 'an pha',
            ipa: null,
            partOfSpeech: null,
            example: null,
            status: 'new',
            recallProbability: null,
          },
        ],
        newRemaining: 1,
      })
      jest.spyOn(reviewsApi, 'submitReview').mockResolvedValue({
        duplicate: false,
        progress: {
          cardId: 'c1',
          status: 'learning',
          streak: 1,
          intervalDays: 1,
          reviewCount: 1,
          dueAt: '2026-12-14T00:00:00Z',
        },
      })
      jest.spyOn(reviewsApi, 'getDueCount').mockResolvedValue({ count: 10 })

      const sessionView = await render(<ReviewSessionScreen />)
      await waitFor(() => {
        expect(sessionView.getByTestId('review-reveal-button')).toBeTruthy()
      })
      await fireEvent.press(sessionView.getByTestId('review-reveal-button'))
      await fireEvent.press(sessionView.getByTestId('review-rate-recalled'))

      await waitFor(() => {
        expect(useReviewBadgeStore.getState().dueCount).toBe(10)
      })
      await sessionView.unmount()
    })
  })

  describe('W-15: Free Deck Limit Banner on DecksScreen', () => {
    it('shows Free deck limit banner (2/3) and navigates to Profile without VNPay checkout', async () => {
      jest.spyOn(decksApi, 'listDecks').mockResolvedValue({
        items: sampleDecks,
        total: 2,
        page: 1,
        limit: 12,
      })
      jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(makePlan({ freeDeckLimit: 3 }))
      const checkoutSpy = jest.spyOn(profileApi, 'createBillingCheckout')

      const { getByTestId, getByText, unmount } = await render(<DecksScreen />)

      await waitFor(() => {
        expect(getByTestId('decks-free-limit-banner')).toBeTruthy()
      })
      expect(getByText('Gói miễn phí: đã dùng 2/3 bộ từ.')).toBeTruthy()

      await fireEvent.press(getByTestId('decks-free-limit-upgrade-button'))
      expect(mockPush).toHaveBeenCalledWith('/(tabs)/profile')
      expect(checkoutSpy).not.toHaveBeenCalled()

      await unmount()
    })

    it('clamps displayed count to freeDeckLimit when total >= freeDeckLimit and hides when searching', async () => {
      jest.spyOn(decksApi, 'listDecks').mockResolvedValue({
        items: sampleDecks,
        total: 5,
        page: 1,
        limit: 12,
      })
      jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue(makePlan({ freeDeckLimit: 3 }))

      const { getByTestId, getByText, queryByTestId, unmount } = await render(<DecksScreen />)

      await waitFor(() => {
        expect(getByText('Gói miễn phí: đã dùng 3/3 bộ từ.')).toBeTruthy()
      })

      await fireEvent.changeText(getByTestId('decks-search-input'), 'Deck')
      expect(queryByTestId('decks-free-limit-banner')).toBeNull()

      await unmount()
    })

    it('hides banner for Premium, Trial, Offline/cache, and billing API failure without breaking deck list', async () => {
      jest.spyOn(decksApi, 'listDecks').mockResolvedValue({
        items: sampleDecks,
        total: 2,
        page: 1,
        limit: 12,
      })

      // 1. Premium user
      useAuthStore.setState({ user: makeUser({ isPremium: true }) })
      const planSpy = jest
        .spyOn(profileApi, 'getBillingPlan')
        .mockResolvedValue(makePlan({ isPremium: true }))
      const premView = await render(<DecksScreen />)
      await waitFor(() => expect(premView.getByText('Deck 1')).toBeTruthy())
      expect(premView.queryByTestId('decks-free-limit-banner')).toBeNull()
      await premView.unmount()

      // 2. Active trial user
      useAuthStore.setState({ user: makeUser({ isPremium: false, trialSecondsLeft: 300 }) })
      const trialView = await render(<DecksScreen />)
      await waitFor(() => expect(trialView.getByText('Deck 1')).toBeTruthy())
      expect(trialView.queryByTestId('decks-free-limit-banner')).toBeNull()
      await trialView.unmount()

      // 3. Billing API failure on Free user -> deck list still works
      useAuthStore.setState({ user: makeUser({ isPremium: false, trialSecondsLeft: 0 }) })
      planSpy.mockRejectedValueOnce(
        new ApiError({ status: 500, code: 'server_error', message: 'Boom' }),
      )
      const errView = await render(<DecksScreen />)
      await waitFor(() => expect(errView.getByText('Deck 1')).toBeTruthy())
      expect(errView.queryByTestId('decks-free-limit-banner')).toBeNull()
      await errView.unmount()

      // 4. Offline / cached decks -> hides banner
      jest
        .spyOn(decksApi, 'listDecks')
        .mockRejectedValueOnce(
          new ApiError({
            status: 0,
            code: 'network_error',
            message: 'Offline',
            isNetworkError: true,
          }),
        )
      jest.spyOn(offlineCache, 'getDecks').mockResolvedValue({
        decks: sampleDecks,
        syncedAt: '2026-12-13T00:00:00Z',
      })
      planSpy.mockResolvedValueOnce(makePlan({ freeDeckLimit: 3 }))

      const offlineView = await render(<DecksScreen />)
      await waitFor(() => expect(offlineView.getByText('Deck 1')).toBeTruthy())
      expect(offlineView.queryByTestId('decks-free-limit-banner')).toBeNull()
      await offlineView.unmount()
    })
  })
})
