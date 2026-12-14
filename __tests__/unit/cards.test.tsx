import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { Alert } from 'react-native'
import { cardsApi, createCardsApi } from '@/api/cards.api'
import type { ApiClient } from '@/api/client'
import { decksApi } from '@/api/decks.api'
import { ApiError } from '@/api/errors'
import { clearCachedDeckCards, setCachedDeckCards } from '@/features/cards/card-cache'
import { filterAndSortCards } from '@/features/cards/filter-sort'
import {
  mapCardErrorMessage,
  normalizeCardWord,
  validateCardForm,
} from '@/features/cards/validation'
import type { CardItem, Deck } from '@/types/deck'
import CardFormScreen from '../../app/cards/form'
import DeckDetailScreen from '../../app/decks/[id]'

const mockPush = jest.fn()
const mockBack = jest.fn()
let mockSearchParams: Record<string, string | undefined> = {}
let mockColorScheme: 'light' | 'dark' = 'light'

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: mockColorScheme,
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

const sampleDeck: Deck = {
  id: 'deck-1',
  title: 'IELTS Core',
  description: 'Từ vựng học thuật',
  language: 'en',
  cardCount: 5,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  progress: { new: 3, learning: 1, mastered: 1, due: 1 },
}

function makeCard(index: number, overrides: Partial<CardItem> = {}): CardItem {
  return {
    id: `card-${index}`,
    deckId: 'deck-1',
    word: `word-${index}`,
    meaning: `nghĩa ${index}`,
    ipa: null,
    partOfSpeech: 'noun',
    example: null,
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

describe('Flashcard Management — API, Validation & Screens', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    clearCachedDeckCards()
    mockSearchParams = {}
    mockColorScheme = 'light'
  })

  it('calls real card endpoints for create, duplicates, update, 409 duplicate, and delete 204', async () => {
    const post = jest
      .fn()
      .mockResolvedValueOnce({ created: [makeCard(1)], duplicates: [] })
      .mockResolvedValueOnce({ created: [], duplicates: ['ubiquitous'] })
    const patch = jest
      .fn()
      .mockResolvedValueOnce({ card: makeCard(1, { word: 'ubiquitous' }) })
      .mockRejectedValueOnce(
        new ApiError({
          code: 'card_duplicate',
          message: '"ubiquitous" already exists in this deck',
          status: 409,
          isNetworkError: false,
          isTimeout: false,
        }),
      )
    const del = jest.fn().mockResolvedValueOnce(undefined)

    const api = createCardsApi({ post, patch, delete: del } as unknown as ApiClient)

    const createdRes = await api.createCard('deck-1', {
      word: 'resilient',
      meaning: 'kiên cường',
    })
    expect(createdRes.created).toHaveLength(1)
    expect(post).toHaveBeenNthCalledWith(1, '/v1/decks/deck-1/cards', {
      word: 'resilient',
      meaning: 'kiên cường',
    })

    const dupRes = await api.createCard('deck-1', {
      word: 'ubiquitous',
      meaning: 'phổ biến',
    })
    expect(dupRes.duplicates).toEqual(['ubiquitous'])

    const updated = await api.updateCard('card-1', { word: 'ubiquitous' })
    expect(updated.word).toBe('ubiquitous')
    expect(patch).toHaveBeenNthCalledWith(1, '/v1/cards/card-1', { word: 'ubiquitous' })

    await expect(api.updateCard('card-1', { word: 'ubiquitous' })).rejects.toMatchObject({
      status: 409,
      code: 'card_duplicate',
    })

    await expect(api.deleteCard('card-1')).resolves.toBeUndefined()
    expect(del).toHaveBeenCalledWith('/v1/cards/card-1')
  })

  it('validates card fields, normalizes optional values and word matching', () => {
    expect(normalizeCardWord('  Take   Care  ')).toBe('take care')

    const empty = validateCardForm({
      word: '  ',
      meaning: '',
      ipa: '',
      partOfSpeech: '',
      example: '',
    })
    expect(empty.valid).toBe(false)
    if (!empty.valid) {
      expect(empty.errors.word).toBeTruthy()
      expect(empty.errors.meaning).toBeTruthy()
    }

    const tooLong = validateCardForm({
      word: 'a'.repeat(101),
      meaning: 'b'.repeat(501),
      ipa: 'c'.repeat(101),
      partOfSpeech: 'd'.repeat(41),
      example: 'e'.repeat(501),
    })
    expect(tooLong.valid).toBe(false)
    if (!tooLong.valid) {
      expect(tooLong.errors.word).toBeTruthy()
      expect(tooLong.errors.meaning).toBeTruthy()
      expect(tooLong.errors.ipa).toBeTruthy()
      expect(tooLong.errors.partOfSpeech).toBeTruthy()
      expect(tooLong.errors.example).toBeTruthy()
    }

    const valid = validateCardForm({
      word: '  ubiquitous ',
      meaning: ' có mặt ở khắp nơi ',
      ipa: '   ',
      partOfSpeech: ' adjective ',
      example: '',
    })
    expect(valid).toEqual({
      valid: true,
      data: {
        word: 'ubiquitous',
        meaning: 'có mặt ở khắp nơi',
        ipa: null,
        partOfSpeech: 'adjective',
        example: null,
      },
    })

    expect(
      mapCardErrorMessage(
        new ApiError({
          code: 'card_duplicate',
          message: 'dup',
          status: 409,
          isNetworkError: false,
          isTimeout: false,
        }),
        'fallback',
      ),
    ).toContain('đã tồn tại')
  })

  it('handles Create, duplicate warning, and Edit flows on CardFormScreen in Light & Dark mode', async () => {
    mockColorScheme = 'dark'
    mockSearchParams = { deckId: 'deck-1' }

    const createSpy = jest
      .spyOn(cardsApi, 'createCard')
      .mockResolvedValueOnce({ created: [], duplicates: ['ubiquitous'] })
      .mockResolvedValueOnce({
        created: [{ ...makeCard(1), status: 'new', dueAt: null }],
        duplicates: [],
      })

    const createView = await render(React.createElement(CardFormScreen))
    await fireEvent.press(createView.getByTestId('card-form-submit'))
    expect(createView.getByTestId('card-form-word-error')).toBeTruthy()
    expect(createView.getByTestId('card-form-meaning-error')).toBeTruthy()
    expect(createSpy).not.toHaveBeenCalled()

    await fireEvent.changeText(createView.getByTestId('card-form-word-input'), 'ubiquitous')
    await fireEvent.changeText(createView.getByTestId('card-form-meaning-input'), 'phổ biến')
    await fireEvent.press(createView.getByTestId('card-form-submit'))

    await waitFor(() => expect(createView.getByTestId('card-form-duplicate-banner')).toBeTruthy())
    expect(mockBack).not.toHaveBeenCalled()

    await fireEvent.changeText(createView.getByTestId('card-form-word-input'), 'resilient')
    await fireEvent.press(createView.getByTestId('card-form-submit'))
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))

    // Edit mode using cache
    const cachedCard = makeCard(99, { word: 'mitigate', meaning: 'giảm nhẹ' })
    setCachedDeckCards('deck-1', [cachedCard])
    mockSearchParams = { deckId: 'deck-1', cardId: 'card-99' }
    const updateSpy = jest
      .spyOn(cardsApi, 'updateCard')
      .mockRejectedValueOnce(
        new ApiError({
          code: 'card_duplicate',
          message: 'duplicate',
          status: 409,
          isNetworkError: false,
          isTimeout: false,
        }),
      )
      .mockResolvedValueOnce({ ...cachedCard, meaning: 'làm dịu bớt' })

    const editView = await render(React.createElement(CardFormScreen))
    await waitFor(() =>
      expect(editView.getByTestId('card-form-word-input').props.value).toBe('mitigate'),
    )
    await fireEvent.changeText(editView.getByTestId('card-form-meaning-input'), 'làm dịu bớt')
    await fireEvent.press(editView.getByTestId('card-form-submit'))

    await waitFor(() => expect(editView.getByTestId('card-form-error-banner')).toBeTruthy())

    await fireEvent.press(editView.getByTestId('card-form-submit'))
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(2))
    expect(mockBack).toHaveBeenCalledTimes(2)
  })

  it('supports search, empty state CTA, and card delete confirm/cancel/error on DeckDetailScreen', async () => {
    mockSearchParams = { id: 'deck-1' }
    const cards = [
      makeCard(1, { word: 'alpha', meaning: 'đầu tiên' }),
      makeCard(2, { word: 'beta', meaning: 'thứ hai' }),
      makeCard(3, { word: 'gamma', meaning: 'thứ ba' }),
      makeCard(4, { word: 'delta', meaning: 'thứ tư' }),
      makeCard(5, { word: 'epsilon', meaning: 'thứ năm' }),
    ]

    jest.spyOn(decksApi, 'getDeck').mockResolvedValue(sampleDeck)
    const listCardsSpy = jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue(cards)
    const deleteCardSpy = jest
      .spyOn(cardsApi, 'deleteCard')
      .mockRejectedValueOnce(
        new ApiError({
          code: 'NETWORK_ERROR',
          message: 'Network',
          status: 0,
          isNetworkError: true,
          isTimeout: false,
        }),
      )
      .mockResolvedValueOnce(undefined)
    const alertSpy = jest.spyOn(Alert, 'alert')

    const { getByTestId, queryByTestId } = await render(React.createElement(DeckDetailScreen))
    await waitFor(() => expect(getByTestId('deck-detail-card-search')).toBeTruthy())

    // Search by meaning
    await fireEvent.changeText(getByTestId('deck-detail-card-search'), 'thứ năm')
    expect(queryByTestId('deck-card-item-card-1')).toBeNull()
    expect(getByTestId('deck-card-item-card-5')).toBeTruthy()

    // No search match
    await fireEvent.changeText(getByTestId('deck-detail-card-search'), 'zzzzz')
    expect(getByTestId('deck-detail-search-empty')).toBeTruthy()

    await fireEvent.press(getByTestId('deck-detail-card-search-clear'))
    expect(getByTestId('deck-card-item-card-1')).toBeTruthy()

    // Delete cancel -> not called
    await fireEvent.press(getByTestId('deck-card-delete-card-1'))
    expect(alertSpy).toHaveBeenCalledTimes(1)
    const cancelBtn = (
      alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[]
    ).find((b) => b.text === 'Hủy')
    cancelBtn?.onPress?.()
    expect(deleteCardSpy).not.toHaveBeenCalled()

    // Delete confirm -> fails -> keeps card and shows error
    const confirmFailBtn = (
      alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[]
    ).find((b) => b.text === 'Xóa')
    await act(async () => {
      confirmFailBtn?.onPress?.()
    })
    await waitFor(() => expect(getByTestId('deck-detail-card-error')).toBeTruthy())
    expect(getByTestId('deck-card-item-card-1')).toBeTruthy()

    // Delete confirm -> succeeds and refreshes
    await fireEvent.press(getByTestId('deck-card-delete-card-1'))
    const confirmOkBtn = (
      alertSpy.mock.calls[1]?.[2] as { text: string; onPress?: () => void }[]
    ).find((b) => b.text === 'Xóa')
    await act(async () => {
      confirmOkBtn?.onPress?.()
    })
    await waitFor(() => expect(deleteCardSpy).toHaveBeenCalledTimes(2))
    expect(listCardsSpy).toHaveBeenCalledTimes(2)
  })

  it('filterAndSortCards handles search, status filter, sorting, and immutability', () => {
    const cards: CardItem[] = [
      makeCard(1, {
        word: 'banana',
        meaning: 'quả chuối',
        status: 'learning',
        createdAt: '2026-12-02T00:00:00.000Z',
      }),
      makeCard(2, {
        word: 'Apple',
        meaning: 'quả táo',
        status: 'new',
        createdAt: '2026-12-03T00:00:00.000Z',
      }),
      makeCard(3, {
        word: 'Cherry',
        meaning: 'quả anh đào',
        status: 'mastered',
        createdAt: '2026-12-01T00:00:00.000Z',
      }),
      makeCard(4, {
        word: 'apricot',
        meaning: 'quả mơ',
        status: 'new',
        createdAt: 'invalid-date',
      }),
    ]
    const originalOrder = cards.map((c) => c.id)

    // Default preserves Backend order
    expect(filterAndSortCards(cards, { query: '', status: 'all', sort: 'default' }).map((c) => c.id)).toEqual(
      originalOrder,
    )

    // Case-insensitive & whitespace-tolerant search on word and meaning
    expect(
      filterAndSortCards(cards, { query: '  APPLE ', status: 'all', sort: 'default' }).map((c) => c.id),
    ).toEqual(['card-2'])
    expect(
      filterAndSortCards(cards, { query: 'ANH   ĐÀO', status: 'all', sort: 'default' }).map((c) => c.id),
    ).toEqual(['card-3'])

    // A -> Z and Z -> A
    expect(
      filterAndSortCards(cards, { query: '', status: 'all', sort: 'az' }).map((c) => c.word),
    ).toEqual(['Apple', 'apricot', 'banana', 'Cherry'])
    expect(
      filterAndSortCards(cards, { query: '', status: 'all', sort: 'za' }).map((c) => c.word),
    ).toEqual(['Cherry', 'banana', 'apricot', 'Apple'])

    // Newest and Oldest (handles invalid dates safely by placing them last)
    expect(
      filterAndSortCards(cards, { query: '', status: 'all', sort: 'newest' }).map((c) => c.id),
    ).toEqual(['card-2', 'card-1', 'card-3', 'card-4'])
    expect(
      filterAndSortCards(cards, { query: '', status: 'all', sort: 'oldest' }).map((c) => c.id),
    ).toEqual(['card-3', 'card-1', 'card-2', 'card-4'])

    // Status filters
    expect(
      filterAndSortCards(cards, { query: '', status: 'new', sort: 'default' }).map((c) => c.id),
    ).toEqual(['card-2', 'card-4'])
    expect(
      filterAndSortCards(cards, { query: '', status: 'learning', sort: 'default' }).map((c) => c.id),
    ).toEqual(['card-1'])
    expect(
      filterAndSortCards(cards, { query: '', status: 'mastered', sort: 'default' }).map((c) => c.id),
    ).toEqual(['card-3'])

    // Combined search + status filter + sorting
    expect(
      filterAndSortCards(cards, { query: 'ap', status: 'new', sort: 'za' }).map((c) => c.id),
    ).toEqual(['card-4', 'card-2'])

    // Original array not mutated
    expect(cards.map((c) => c.id)).toEqual(originalOrder)
  })

  it('shows search/filter/sort for 1 card and 2-4 cards, hides for 0 cards, and clears combined filters', async () => {
    mockSearchParams = { id: 'deck-1' }

    // 0 cards -> genuine empty state, no search bar
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue({ ...sampleDeck, cardCount: 0 })
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue([])
    const emptyView = await render(React.createElement(DeckDetailScreen))
    await waitFor(() => expect(emptyView.getByTestId('deck-detail-empty-cards')).toBeTruthy())
    expect(emptyView.queryByTestId('deck-detail-card-search')).toBeNull()

    // 1 card -> search bar, filter trigger, sort trigger appear
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue({ ...sampleDeck, cardCount: 1 })
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue([makeCard(1, { word: 'solo' })])
    const oneCardView = await render(React.createElement(DeckDetailScreen))
    await waitFor(() => expect(oneCardView.getByTestId('deck-detail-card-search')).toBeTruthy())
    expect(oneCardView.getByTestId('deck-card-filter-trigger')).toBeTruthy()
    expect(oneCardView.getByTestId('deck-card-sort-trigger')).toBeTruthy()

    // 3 cards -> combined filter + sort + clear filters
    const threeCards = [
      makeCard(1, { word: 'zebra', meaning: 'ngựa vằn', status: 'new', createdAt: '2026-12-01T00:00:00.000Z' }),
      makeCard(2, { word: 'apple', meaning: 'táo', status: 'learning', createdAt: '2026-12-03T00:00:00.000Z' }),
      makeCard(3, { word: 'ant', meaning: 'kiến', status: 'new', createdAt: '2026-12-02T00:00:00.000Z' }),
    ]
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue({ ...sampleDeck, cardCount: 3 })
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue(threeCards)

    const threeView = await render(React.createElement(DeckDetailScreen))
    await waitFor(() => expect(threeView.getByTestId('deck-detail-card-search')).toBeTruthy())

    // Open status picker and select 'new'
    await fireEvent.press(threeView.getByTestId('deck-card-filter-trigger'))
    await fireEvent.press(threeView.getByTestId('deck-card-filter-new'))

    // Open sort picker and select A-Z
    await fireEvent.press(threeView.getByTestId('deck-card-sort-trigger'))
    await fireEvent.press(threeView.getByTestId('deck-card-sort-az'))
    expect(threeView.queryByTestId('deck-card-item-card-2')).toBeNull()
    expect(threeView.getByTestId('deck-card-item-card-1')).toBeTruthy()
    expect(threeView.getByTestId('deck-card-item-card-3')).toBeTruthy()

    // Search with no matching result -> shows dedicated empty-result state
    await fireEvent.changeText(threeView.getByTestId('deck-detail-card-search'), 'apple')
    expect(threeView.getByTestId('deck-detail-search-empty')).toBeTruthy()

    // Press clear filters CTA -> restores complete list
    await fireEvent.press(threeView.getByText('Xóa bộ lọc'))
    expect(threeView.getByTestId('deck-card-item-card-1')).toBeTruthy()
    expect(threeView.getByTestId('deck-card-item-card-2')).toBeTruthy()
    expect(threeView.getByTestId('deck-card-item-card-3')).toBeTruthy()
  })
})
