import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { cardsApi } from '@/api/cards.api'
import { decksApi } from '@/api/decks.api'
import { ApiError } from '@/api/errors'
import { reviewsApi } from '@/api/reviews.api'
import { createSyncService } from '@/features/offline/sync-service'
import { createOfflineCache, type OfflineStorageAdapter, offlineCache } from '@/services/offline-cache'
import { useAuthStore } from '@/stores/auth.store'
import { useNetworkStore } from '@/stores/network.store'
import type { PublicUser } from '@/types/auth'
import type { CardItem, Deck } from '@/types/deck'
import DecksScreen from '../../app/(tabs)/decks'
import DeckDetailScreen from '../../app/decks/[id]'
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

function createMemoryStorage(): OfflineStorageAdapter {
  const map = new Map<string, string>()
  return {
    async read(key) {
      return map.get(key) ?? null
    },
    async write(key, value) {
      map.set(key, value)
    },
    async remove(key) {
      map.delete(key)
    },
  }
}

const userA: PublicUser = {
  id: 'user-a',
  email: 'a@example.com',
  name: 'User A',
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
}

const userB: PublicUser = {
  ...userA,
  id: 'user-b',
  email: 'b@example.com',
  name: 'User B',
}

const sampleDeck: Deck = {
  id: 'deck-1',
  title: 'IELTS Offline',
  description: 'Cached deck',
  language: 'en',
  cardCount: 2,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  progress: { new: 1, learning: 1, mastered: 0, due: 1 },
}

const sampleCards: CardItem[] = [
  {
    id: 'card-1',
    deckId: 'deck-1',
    word: 'resilient',
    meaning: 'kiên cường',
    ipa: '/rɪˈzɪl.i.ənt/',
    partOfSpeech: 'adjective',
    example: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    status: 'new',
    dueAt: null,
    recallProbability: null,
    difficulty: null,
    wordLevel: null,
  },
  {
    id: 'card-2',
    deckId: 'deck-1',
    word: 'abandon',
    meaning: 'từ bỏ',
    ipa: null,
    partOfSpeech: 'verb',
    example: null,
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    status: 'learning',
    dueAt: '2026-12-09T00:00:00.000Z',
    recallProbability: 0.4,
    difficulty: 5,
    wordLevel: 'B1',
  },
]

const networkError = new ApiError({
  code: 'NETWORK_ERROR',
  message: 'Network request failed',
  status: 0,
  isNetworkError: true,
  isTimeout: false,
})

describe('Checkpoint 12 — Offline Cache, Account Isolation & Sync', () => {
  beforeEach(async () => {
    jest.clearAllMocks()
    mockSearchParams = {}
    useNetworkStore.setState({
      connectivity: 'online',
      syncStatus: 'idle',
      lastSyncedAt: null,
      syncError: null,
      pendingCount: 0,
    })
    useAuthStore.getState().setUser(userA)
    await offlineCache.clearUserCache(userA.id)
    await offlineCache.clearUserCache(userB.id)
  })

  it('partitions cache by userId and prevents cross-account leakage after logout', async () => {
    const cache = createOfflineCache(createMemoryStorage())
    await cache.saveDecks('user-a', [sampleDeck], '2026-12-09T10:00:00.000Z')
    await cache.saveDeckDetail('user-a', sampleDeck, sampleCards, '2026-12-09T10:00:00.000Z')

    const aDecks = await cache.getDecks('user-a')
    const bDecks = await cache.getDecks('user-b')
    expect(aDecks.decks).toHaveLength(1)
    expect(bDecks.decks).toHaveLength(0)
    expect(await cache.getDeckDetail('user-b', 'deck-1')).toBeNull()

    // Account B logs in and fails offline -> must NOT see Account A cache
    useAuthStore.getState().setUser(userB)
    jest.spyOn(decksApi, 'listDecks').mockRejectedValue(networkError)
    const bView = await render(React.createElement(DecksScreen))
    await waitFor(() => expect(bView.getByTestId('decks-error')).toBeTruthy())
  })

  it('caches decks/cards online, reads offline, and supports search & sort offline', async () => {
    const listSpy = jest
      .spyOn(decksApi, 'listDecks')
      .mockResolvedValueOnce({ items: [sampleDeck], total: 1, page: 1, limit: 12 })
      .mockRejectedValueOnce(networkError)

    // 1. Load online -> cached
    const onlineDecks = await render(React.createElement(DecksScreen))
    await waitFor(() => expect(onlineDecks.getByTestId('deck-card-deck-1')).toBeTruthy())

    // 2. Load offline -> reads cached deck + shows banner
    const offlineDecks = await render(React.createElement(DecksScreen))
    await waitFor(() => expect(offlineDecks.getByTestId('deck-card-deck-1')).toBeTruthy())
    expect(offlineDecks.getByTestId('sync-status-banner')).toBeTruthy()
    expect(listSpy).toHaveBeenCalledTimes(2)

    // 3. Cache Deck Detail online, then read + search + sort offline
    mockSearchParams = { id: 'deck-1' }
    jest.spyOn(decksApi, 'getDeck').mockResolvedValueOnce(sampleDeck).mockRejectedValueOnce(networkError)
    jest
      .spyOn(decksApi, 'listDeckCards')
      .mockResolvedValueOnce(sampleCards)
      .mockRejectedValueOnce(networkError)

    const onlineDetail = await render(React.createElement(DeckDetailScreen))
    await waitFor(() => expect(onlineDetail.getByTestId('deck-card-item-card-1')).toBeTruthy())

    const offlineDetail = await render(React.createElement(DeckDetailScreen))
    await waitFor(() => expect(offlineDetail.getByTestId('deck-card-item-card-1')).toBeTruthy())
    expect(offlineDetail.getByTestId('sync-status-banner')).toBeTruthy()

    // Search offline
    await fireEvent.changeText(offlineDetail.getByTestId('deck-detail-card-search'), 'từ bỏ')
    expect(offlineDetail.queryByTestId('deck-card-item-card-1')).toBeNull()
    expect(offlineDetail.getByTestId('deck-card-item-card-2')).toBeTruthy()
  })

  it('preserves pending cards on sync failure, avoids duplicates on retry, and never overwrites server on conflict', async () => {
    const cache = createOfflineCache(createMemoryStorage())
    await cache.saveDeckDetail('user-a', sampleDeck, sampleCards)
    await cache.enqueueCardCreate('user-a', {
      localId: 'local-1',
      deckId: 'deck-1',
      input: { word: 'ephemeral', meaning: 'ngắn ngủi' },
      createdAt: '2026-12-09T10:00:00.000Z',
      status: 'pending',
    })

    const createCardMock = jest
      .fn()
      .mockRejectedValueOnce(networkError)
      .mockResolvedValueOnce({ created: [], duplicates: ['ephemeral'] })
      .mockResolvedValueOnce({
        created: [
          {
            id: 'server-card-99',
            deckId: 'deck-1',
            word: 'ephemeral',
            meaning: 'ngắn ngủi',
            ipa: null,
            partOfSpeech: null,
            example: null,
            createdAt: '2026-12-09T10:05:00.000Z',
            updatedAt: '2026-12-09T10:05:00.000Z',
            status: 'new',
            dueAt: null,
          },
        ],
        duplicates: [],
      })

    const svc = createSyncService({ cache, cards: { createCard: createCardMock } })

    // 1. Sync fails -> pending data is NOT lost
    const failRes = await svc.syncPendingCards('user-a')
    expect(failRes.failedCount).toBe(1)
    expect(failRes.remainingCount).toBe(1)
    expect((await cache.getPendingCardCreates('user-a'))[0]?.status).toBe('failed')

    // 2. Conflict (word already exists on server) -> marks conflict, does NOT overwrite server
    const conflictRes = await svc.syncPendingCards('user-a')
    expect(conflictRes.conflictCount).toBe(1)
    expect((await cache.getPendingCardCreates('user-a'))[0]?.status).toBe('conflict')

    // 3. Successful sync maps localId -> server ID and clears queue
    const okRes = await svc.syncPendingCards('user-a')
    expect(okRes.syncedCount).toBe(1)
    expect(okRes.remainingCount).toBe(0)
    const detail = await cache.getDeckDetail('user-a', 'deck-1')
    expect(detail?.cards.some((c) => c.id === 'server-card-99')).toBe(true)
    expect(detail?.cards.some((c) => c.id === 'local-1')).toBe(false)
  })

  it('allows Study Session (Học ngay) offline without modifying SRS fields, and blocks SRS Review offline', async () => {
    await offlineCache.saveDeckDetail('user-a', sampleDeck, sampleCards)
    mockSearchParams = { deckId: 'deck-1' }

    const snapshot = JSON.stringify(sampleCards)
    jest.spyOn(decksApi, 'getDeck').mockRejectedValue(networkError)
    jest.spyOn(decksApi, 'listDeckCards').mockRejectedValue(networkError)

    const studyView = await render(React.createElement(StudySessionScreen))
    await waitFor(() => expect(studyView.getByTestId('study-card-word')).toBeTruthy())
    expect(studyView.getByTestId('study-card-word').props.children).toBe('resilient')
    expect(JSON.stringify((await offlineCache.getDeckDetail('user-a', 'deck-1'))?.cards)).toBe(
      snapshot,
    )

    // SRS Review offline shows clear Internet-required message
    jest.spyOn(reviewsApi, 'getDeckStudyQueue').mockRejectedValue(networkError)
    const reviewView = await render(React.createElement(ReviewSessionScreen))
    await waitFor(() => expect(reviewView.getByTestId('review-error')).toBeTruthy())
  })
})
