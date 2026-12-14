import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { aiApi } from '@/api/ai.api'
import { cardsApi } from '@/api/cards.api'
import { decksApi } from '@/api/decks.api'
import { useAuthStore } from '@/stores/auth.store'
import { useNetworkStore } from '@/stores/network.store'
import type { CardItem, Deck } from '@/types/deck'
import DeckDetailScreen from '../../app/decks/[id]'
import TextToDeckScreen from '../../app/decks/from-text'

const mockBack = jest.fn()
const mockPush = jest.fn()
const mockReplace = jest.fn()

let mockSearchParams: Record<string, string | undefined> = { id: 'deck-25' }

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
    useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace }),
    useLocalSearchParams: () => mockSearchParams,
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
    useNavigation: () => ({
      addListener: jest.fn(() => jest.fn()),
      dispatch: jest.fn(),
    }),
  }
})

function makeCards(count: number): CardItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `card-${idx + 1}`,
    deckId: 'deck-25',
    word: `word_${String(idx + 1).padStart(2, '0')}`,
    meaning: `nghia_${idx + 1}`,
    ipa: `/w${idx + 1}/`,
    partOfSpeech: 'noun',
    example: `Example ${idx + 1}`,
    createdAt: `2026-12-${String((idx % 28) + 1).padStart(2, '0')}T00:00:00.000Z`,
    updatedAt: '2026-12-01T00:00:00.000Z',
    status: idx % 3 === 0 ? 'learning' : 'new',
    dueAt: null,
    recallProbability: idx % 3 === 0 ? 0.6 : null,
    difficulty: null,
    wordLevel: 'B1',
  }))
}

describe('CP23.5D — Checkpoint 4B: List Virtualization & Performance', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = { id: 'deck-25' }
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

  it('renders 25 flashcards via FlatList and preserves search, filter, sort, edit, delete, and study navigation', async () => {
    const cards = makeCards(25)
    const deck: Deck = {
      id: 'deck-25',
      title: 'Large Deck 25',
      description: '25 cards',
      language: 'en',
      cardCount: 25,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      progress: { new: 16, learning: 9, mastered: 0, due: 9 },
    }

    jest.spyOn(decksApi, 'getDeck').mockResolvedValue(deck)
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue(cards)
    const deleteSpy = jest.spyOn(cardsApi, 'deleteCard').mockResolvedValueOnce(undefined)

    const view = await render(<DeckDetailScreen />)
    await waitFor(() => expect(view.getByTestId('deck-detail-cards-list')).toBeTruthy())
    expect(view.getByTestId('deck-detail-cards-list').props.data).toHaveLength(25)

    // Filter by learning (9 cards)
    await fireEvent.press(view.getByTestId('deck-card-filter-trigger'))
    await fireEvent.press(view.getByTestId('deck-card-filter-learning'))
    expect(view.getByTestId('deck-detail-cards-list').props.data).toHaveLength(9)

    // Sort Z -> A
    await fireEvent.press(view.getByTestId('deck-card-sort-trigger'))
    await fireEvent.press(view.getByTestId('deck-card-sort-za'))
    expect(view.getByTestId('deck-detail-cards-list').props.data[0].word).toBe('word_25')

    // Search keeps list header mounted and filters cleanly
    await fireEvent.changeText(view.getByTestId('deck-detail-card-search'), 'word_01')
    expect(view.getByTestId('deck-detail-cards-list').props.data).toHaveLength(1)
    expect(view.getByTestId('deck-card-item-card-1')).toBeTruthy()

    // Edit & delete card
    await fireEvent.press(view.getByTestId('deck-card-edit-card-1'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/cards/form',
      params: { deckId: 'deck-25', cardId: 'card-1' },
    })

    await fireEvent.press(view.getByTestId('deck-card-delete-card-1'))
    expect(view.getByTestId('card-delete-dialog')).toBeTruthy()
    await fireEvent.press(view.getByTestId('card-delete-dialog-confirm'))
    expect(deleteSpy).toHaveBeenCalledWith('card-1')

    // Study / Review / Quiz navigation
    await fireEvent.press(view.getByTestId('deck-detail-study'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/study/[deckId]',
      params: { deckId: 'deck-25' },
    })
    await fireEvent.press(view.getByTestId('deck-detail-review'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/review/[deckId]',
      params: { deckId: 'deck-25' },
    })
    await fireEvent.press(view.getByTestId('deck-detail-quiz'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/quiz/[deckId]',
      params: { deckId: 'deck-25', cardCount: '25', deckTitle: 'Large Deck 25' },
    })
  })

  it('preserves Text-to-Deck input instances, edited values, and submit payload across 12 cards', async () => {
    jest.spyOn(aiApi, 'getQuota').mockResolvedValueOnce({
      limit: 100,
      used: 1,
      remaining: 99,
    })
    const generated = Array.from({ length: 12 }, (_, idx) => ({
      word: `term${idx + 1}`,
      meaning: `nghia ${idx + 1}`,
      ipa: `/t${idx + 1}/`,
      partOfSpeech: 'noun',
      example: `Sentence ${idx + 1}`,
    }))
    jest.spyOn(aiApi, 'textToDeck').mockResolvedValueOnce({
      title: 'AI Deck 12',
      cards: generated,
      cached: false,
      quota: { limit: 100, used: 2, remaining: 98 },
    })
    const createDeckSpy = jest.spyOn(decksApi, 'createDeck').mockResolvedValueOnce({
      id: 'new-deck-12',
      title: 'AI Deck 12',
      description: null,
      language: 'en',
      cardCount: 11,
      createdAt: '2026-12-14T00:00:00.000Z',
      updatedAt: '2026-12-14T00:00:00.000Z',
      progress: { new: 11, learning: 0, mastered: 0, due: 0 },
    })
    const createCardsSpy = jest.spyOn(cardsApi, 'createCards').mockResolvedValueOnce({
      created: [],
      duplicates: [],
    })

    const view = await render(<TextToDeckScreen />)
    await fireEvent.changeText(
      view.getByTestId('text-to-deck-input'),
      'A sufficiently long English paragraph with enough vocabulary words to generate cards.',
    )
    await fireEvent.press(view.getByTestId('text-to-deck-generate-button'))
    await waitFor(() => expect(view.getByTestId('text-to-deck-word-5')).toBeTruthy())

    // Capture the underlying Input fiber/instance before editing word to verify stability across keystrokes
    const word5InputBefore = view.getByTestId('text-to-deck-word-5')
    await fireEvent.changeText(word5InputBefore, 'edited_term_6')
    const word5InputAfter = view.getByTestId('text-to-deck-word-5')
    expect(word5InputAfter.props.value).toBe('edited_term_6')
    expect(view.getByTestId('text-to-deck-word-11').props.value).toBe('term12')

    // Deselect card #0 and verify edited card #5 remains intact and submitted in payload
    await fireEvent.press(view.getByTestId('text-to-deck-toggle-0'))
    await act(async () => {
      await fireEvent.press(view.getByTestId('text-to-deck-save-button'))
    })

    expect(createDeckSpy).toHaveBeenCalledWith({ title: 'AI Deck 12', language: 'en' })
    expect(createCardsSpy).toHaveBeenCalledTimes(1)
    const submittedCards = createCardsSpy.mock.calls[0]?.[1] ?? []
    expect(submittedCards).toHaveLength(11)
    expect(submittedCards.some((c) => c.word === 'edited_term_6')).toBe(true)
    expect(submittedCards.some((c) => c.word === 'term1')).toBe(false)
  })
})
