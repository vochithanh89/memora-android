import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { Alert } from 'react-native'
import type { ApiClient } from '@/api/client'
import { createDecksApi, decksApi } from '@/api/decks.api'
import { ApiError } from '@/api/errors'
import { mapDeckErrorMessage, validateDeckForm } from '@/features/decks/validation'
import type { CardItem, Deck } from '@/types/deck'
import DecksScreen from '../../app/(tabs)/decks'
import DeckDetailScreen from '../../app/decks/[id]'
import DeckFormScreen from '../../app/decks/form'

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

const sampleDeck: Deck = {
  id: 'deck-1',
  title: 'IELTS Core',
  description: 'Từ vựng học thuật',
  language: 'en',
  cardCount: 2,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  progress: { new: 1, learning: 0, mastered: 1, due: 1 },
}

const sampleCards: CardItem[] = [
  {
    id: 'card-1',
    deckId: 'deck-1',
    word: 'ubiquitous',
    meaning: 'có mặt ở khắp nơi',
    ipa: '/juːˈbɪk.wɪ.təs/',
    partOfSpeech: 'adjective',
    example: 'Smartphones are ubiquitous today.',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    status: 'mastered',
    dueAt: null,
    recallProbability: 0.92,
    difficulty: 6,
    wordLevel: 'C1',
  },
]

describe('Deck Management — API, Validation & Screens', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = {}
  })

  it('calls real deck endpoints with expected query params and payloads', async () => {
    const get = jest.fn()
      .mockResolvedValueOnce({ items: [sampleDeck], total: 1, page: 1, limit: 12 })
      .mockResolvedValueOnce({ deck: sampleDeck })
      .mockResolvedValueOnce({ cards: sampleCards })
    const post = jest.fn().mockResolvedValueOnce({ deck: sampleDeck })
    const patch = jest.fn().mockResolvedValueOnce({ deck: sampleDeck })
    const del = jest.fn().mockResolvedValueOnce(undefined)

    const api = createDecksApi({ get, post, patch, delete: del } as unknown as ApiClient)

    const listRes = await api.listDecks({ page: 2, limit: 12, q: 'ielts', sort: 'title' })
    expect(listRes.items).toHaveLength(1)
    expect(get).toHaveBeenNthCalledWith(1, '/v1/decks?page=2&limit=12&q=ielts&sort=title')

    const detail = await api.getDeck('deck-1')
    expect(detail.id).toBe('deck-1')
    expect(get).toHaveBeenNthCalledWith(2, '/v1/decks/deck-1')

    const cards = await api.listDeckCards('deck-1')
    expect(cards).toHaveLength(1)
    expect(get).toHaveBeenNthCalledWith(3, '/v1/decks/deck-1/cards')

    await api.createDeck({ title: 'New Deck', description: null, language: 'en' })
    expect(post).toHaveBeenCalledWith('/v1/decks', {
      title: 'New Deck',
      description: null,
      language: 'en',
    })

    await api.updateDeck('deck-1', { title: 'Updated' })
    expect(patch).toHaveBeenCalledWith('/v1/decks/deck-1', { title: 'Updated' })

    await api.deleteDeck('deck-1')
    expect(del).toHaveBeenCalledWith('/v1/decks/deck-1')
  })

  it('validates deck form fields and maps backend/network errors', () => {
    const invalid = validateDeckForm({ title: '   ', description: '', language: 'invalid_lang' })
    expect(invalid.valid).toBe(false)
    if (!invalid.valid) {
      expect(invalid.errors.title).toBeTruthy()
      expect(invalid.errors.language).toBeTruthy()
    }

    const valid = validateDeckForm({ title: '  TOEIC 600  ', description: '   ', language: 'en-GB' })
    expect(valid).toEqual({
      valid: true,
      data: { title: 'TOEIC 600', description: null, language: 'en-GB' },
    })

    expect(
      mapDeckErrorMessage(
        new ApiError({
          code: 'PREMIUM_REQUIRED',
          message: 'Giới hạn',
          status: 403,
          isNetworkError: false,
          isTimeout: false,
        }),
        'fallback',
      ),
    ).toBe('Giới hạn')
    expect(
      mapDeckErrorMessage(
        new ApiError({
          code: 'NOT_FOUND',
          message: 'Not found',
          status: 404,
          isNetworkError: false,
          isTimeout: false,
        }),
        'fallback',
      ),
    ).toContain('Không tìm thấy')
    expect(
      mapDeckErrorMessage(
        new ApiError({
          code: 'NETWORK_ERROR',
          message: 'Network',
          status: 0,
          isNetworkError: true,
          isTimeout: false,
        }),
        'fallback',
      ),
    ).toContain('Không thể kết nối')
  })

  it('renders DecksScreen list, empty state, error retry, and pagination', async () => {
    const listSpy = jest.spyOn(decksApi, 'listDecks')

    // Error -> retry -> empty
    listSpy.mockRejectedValueOnce(
      new ApiError({
        code: 'INTERNAL_ERROR',
        message: 'Server down',
        status: 500,
        isNetworkError: false,
        isTimeout: false,
      }),
    )
    listSpy.mockResolvedValueOnce({ items: [], total: 0, page: 1, limit: 12 })

    const firstRender = await render(React.createElement(DecksScreen))
    await waitFor(() => expect(firstRender.getByTestId('decks-error')).toBeTruthy())

    await fireEvent.press(firstRender.getByTestId('decks-retry-button'))
    await waitFor(() => expect(firstRender.getByTestId('decks-empty')).toBeTruthy())

    // Paginated list
    listSpy.mockResolvedValueOnce({
      items: [sampleDeck],
      total: 2,
      page: 1,
      limit: 12,
    })
    listSpy.mockResolvedValueOnce({
      items: [{ ...sampleDeck, id: 'deck-2', title: 'Business English' }],
      total: 2,
      page: 2,
      limit: 12,
    })

    const secondRender = await render(React.createElement(DecksScreen))
    await waitFor(() => expect(secondRender.getByTestId('deck-card-deck-1')).toBeTruthy())

    await fireEvent.press(secondRender.getByTestId('decks-load-more'))
    await waitFor(() => expect(secondRender.getByTestId('deck-card-deck-2')).toBeTruthy())
  })

  it('renders DeckDetailScreen, supports empty cards and confirmed delete only', async () => {
    mockSearchParams = { id: 'deck-1' }
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue({ ...sampleDeck, cardCount: 0 })
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValue([])
    const deleteSpy = jest.spyOn(decksApi, 'deleteDeck').mockResolvedValue(undefined)
    const alertSpy = jest.spyOn(Alert, 'alert')

    const { getByTestId } = await render(React.createElement(DeckDetailScreen))
    await waitFor(() => expect(getByTestId('deck-detail-title')).toBeTruthy())
    expect(getByTestId('deck-detail-empty-cards')).toBeTruthy()

    await fireEvent.press(getByTestId('deck-detail-delete'))
    expect(alertSpy).toHaveBeenCalledTimes(1)

    // Simulate cancel: deleteDeck not called
    const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[]
    const cancelBtn = buttons.find((b) => b.text === 'Hủy')
    cancelBtn?.onPress?.()
    expect(deleteSpy).not.toHaveBeenCalled()

    // Simulate confirm: deleteDeck called + router.back()
    const confirmBtn = buttons.find((b) => b.text === 'Xóa')
    await act(async () => {
      confirmBtn?.onPress?.()
    })
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('deck-1'))
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('handles Create and Edit flows on DeckFormScreen', async () => {
    const createSpy = jest.spyOn(decksApi, 'createDeck').mockResolvedValue(sampleDeck)

    const createView = await render(React.createElement(DeckFormScreen))
    await fireEvent.press(createView.getByTestId('deck-form-submit'))
    expect(createView.getByTestId('deck-form-title-error')).toBeTruthy()
    expect(createSpy).not.toHaveBeenCalled()

    await fireEvent.changeText(createView.getByTestId('deck-form-title-input'), 'Academic Words')
    await fireEvent.press(createView.getByTestId('deck-form-submit'))
    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith({
        title: 'Academic Words',
        description: null,
        language: 'en',
      }),
    )
    expect(mockBack).toHaveBeenCalledTimes(1)

    // Edit mode
    mockSearchParams = { id: 'deck-1' }
    jest.spyOn(decksApi, 'getDeck').mockResolvedValue(sampleDeck)
    const updateSpy = jest.spyOn(decksApi, 'updateDeck').mockResolvedValue({
      ...sampleDeck,
      title: 'IELTS Core Updated',
    })

    const editView = await render(React.createElement(DeckFormScreen))
    await waitFor(() =>
      expect(editView.getByTestId('deck-form-title-input').props.value).toBe('IELTS Core'),
    )
    await fireEvent.changeText(
      editView.getByTestId('deck-form-title-input'),
      'IELTS Core Updated',
    )
    await fireEvent.press(editView.getByTestId('deck-form-submit'))
    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith('deck-1', {
        title: 'IELTS Core Updated',
        description: 'Từ vựng học thuật',
        language: 'en',
      }),
    )
  })
})
