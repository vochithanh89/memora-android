import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { aiApi, createAiApi } from '@/api/ai.api'
import { cardsApi } from '@/api/cards.api'
import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import { decksApi } from '@/api/decks.api'
import { useAuthStore } from '@/stores/auth.store'
import type { AiAutofillResponse, AiTextToDeckResponse } from '@/types/ai'
import type { PublicUser } from '@/types/auth'
import CardFormScreen from '../../app/cards/form'
import TextToDeckScreen from '../../app/decks/from-text'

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

function makeUser(overrides: Partial<PublicUser> = {}): PublicUser {
  return {
    id: 'user-1',
    email: 'learner@memora.app',
    name: 'Minh Anh',
    timezone: 'Asia/Ho_Chi_Minh',
    level: 'B1',
    dailyNewLimit: 20,
    role: 'user',
    isPremium: true,
    premiumUntil: '2027-01-01T00:00:00.000Z',
    trialSecondsLeft: 0,
    needsOnboarding: false,
    hasPassword: true,
    googleLinked: false,
    ...overrides,
  }
}

const VALID_SAMPLE_TEXT =
  'Resilient learners adapt quickly when facing challenging vocabulary in daily reading.'

describe('CP19 AI Features (AI Autofill & Text-to-Deck)', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    mockSearchParams = {}
    jest.spyOn(aiApi, 'getQuota').mockResolvedValue({ limit: 50, used: 2, remaining: 48 })
    useAuthStore.setState({
      user: makeUser(),
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })
  })

  it('calls correct AI endpoints and timeouts via aiApi', async () => {
    const client = {
      get: jest.fn().mockResolvedValue({}),
      post: jest.fn().mockResolvedValue({}),
    } as unknown as ApiClient

    const api = createAiApi(client)
    await api.getQuota()
    await api.autofill({ word: 'resilient', language: 'en' })
    await api.textToDeck({ text: VALID_SAMPLE_TEXT, level: 'B1' })

    expect(client.get).toHaveBeenCalledWith('/v1/ai/quota')
    expect(client.post).toHaveBeenCalledWith(
      '/v1/ai/autofill',
      { word: 'resilient', language: 'en' },
      { timeoutMs: 25_000 },
    )
    expect(client.post).toHaveBeenCalledWith(
      '/v1/ai/text-to-deck',
      { text: VALID_SAMPLE_TEXT, level: 'B1' },
      { timeoutMs: 50_000 },
    )
  })

  describe('Phase 1 — AI Autofill in CardFormScreen', () => {
    beforeEach(() => {
      mockSearchParams = { deckId: 'deck-1', language: 'en' }
    })

    it('fills flashcard fields from AI without auto-saving', async () => {
      const autofillSpy = jest.spyOn(aiApi, 'autofill').mockResolvedValue({
        card: {
          word: 'resilient',
          meaning: 'kiên cường, bền bỉ',
          ipa: '/rɪˈzɪl.i.ənt/',
          partOfSpeech: 'adjective',
          example: 'She remained resilient under pressure.',
        },
        cached: false,
        quota: { limit: 50, used: 3, remaining: 47 },
      })
      const createCardSpy = jest.spyOn(cardsApi, 'createCard')

      const { getByTestId } = await render(<CardFormScreen />)
      await fireEvent.changeText(getByTestId('card-form-word-input'), 'resilient')
      await fireEvent.press(getByTestId('card-form-autofill-button'))

      await waitFor(() => {
        expect(autofillSpy).toHaveBeenCalledWith({ word: 'resilient', language: 'en' })
        expect(getByTestId('card-form-meaning-input').props.value).toBe('kiên cường, bền bỉ')
        expect(getByTestId('card-form-ipa-input').props.value).toBe('/rɪˈzɪl.i.ənt/')
        expect(getByTestId('card-form-pos-input').props.value).toBe('adjective')
        expect(getByTestId('card-form-example-input').props.value).toBe(
          'She remained resilient under pressure.',
        )
        expect(getByTestId('card-form-autofill-notice')).toBeTruthy()
      })

      expect(createCardSpy).not.toHaveBeenCalled()
    })

    it('preserves user-entered fields when AI response omits some fields', async () => {
      jest.spyOn(aiApi, 'autofill').mockResolvedValue({
        card: {
          word: 'resilient',
          meaning: 'kiên cường',
        },
        cached: true,
        quota: { limit: 50, used: 3, remaining: 47 },
      })

      const { getByTestId } = await render(<CardFormScreen />)
      await fireEvent.changeText(getByTestId('card-form-word-input'), 'resilient')
      await fireEvent.changeText(getByTestId('card-form-ipa-input'), '/custom/')
      await fireEvent.changeText(getByTestId('card-form-example-input'), 'Custom example')
      await fireEvent.press(getByTestId('card-form-autofill-button'))

      await waitFor(() => {
        expect(getByTestId('card-form-meaning-input').props.value).toBe('kiên cường')
      })
      expect(getByTestId('card-form-ipa-input').props.value).toBe('/custom/')
      expect(getByTestId('card-form-example-input').props.value).toBe('Custom example')
    })

    it('preserves form data and shows error on API failure (402/429/503)', async () => {
      jest.spyOn(aiApi, 'autofill').mockRejectedValueOnce(
        new ApiError({
          status: 429,
          code: 'ai_quota_exceeded',
          message: 'Daily AI limit reached',
        }),
      )

      const { getByTestId, getByText } = await render(<CardFormScreen />)
      await fireEvent.changeText(getByTestId('card-form-word-input'), 'resilient')
      await fireEvent.changeText(getByTestId('card-form-meaning-input'), 'nghĩa tự nhập')
      await fireEvent.press(getByTestId('card-form-autofill-button'))

      await waitFor(() => {
        expect(getByTestId('card-form-autofill-error')).toBeTruthy()
        expect(getByText(/hết lượt AI hôm nay/)).toBeTruthy()
      })
      expect(getByTestId('card-form-word-input').props.value).toBe('resilient')
      expect(getByTestId('card-form-meaning-input').props.value).toBe('nghĩa tự nhập')
    })

    it('preserves form data and shows message on timeout or network error', async () => {
      jest.spyOn(aiApi, 'autofill').mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: 'TIMEOUT',
          message: 'Request timed out',
          isTimeout: true,
        }),
      )

      const { getByTestId, getByText } = await render(<CardFormScreen />)
      await fireEvent.changeText(getByTestId('card-form-word-input'), 'resilient')
      await fireEvent.press(getByTestId('card-form-autofill-button'))

      await waitFor(() => {
        expect(getByTestId('card-form-autofill-error')).toBeTruthy()
        expect(getByText(/quá thời gian chờ/)).toBeTruthy()
      })
      expect(getByTestId('card-form-word-input').props.value).toBe('resilient')
    })

    it('prevents duplicate requests on rapid repeated taps', async () => {
      let resolveAutofill!: (val: AiAutofillResponse) => void
      const autofillSpy = jest.spyOn(aiApi, 'autofill').mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveAutofill = resolve
          }),
      )

      const { getByTestId } = await render(<CardFormScreen />)
      await fireEvent.changeText(getByTestId('card-form-word-input'), 'resilient')
      await fireEvent.press(getByTestId('card-form-autofill-button'))
      await fireEvent.press(getByTestId('card-form-autofill-button'))

      expect(autofillSpy).toHaveBeenCalledTimes(1)

      resolveAutofill({
        card: { word: 'resilient', meaning: 'kiên cường' },
        cached: false,
        quota: { limit: 50, used: 3, remaining: 47 },
      })
      await waitFor(() =>
        expect(getByTestId('card-form-meaning-input').props.value).toBe('kiên cường'),
      )
    })
  })

  describe('Phase 2 — Text-to-Deck in TextToDeckScreen', () => {
    it('validates empty input without calling API', async () => {
      const textToDeckSpy = jest.spyOn(aiApi, 'textToDeck')
      const { getByTestId, getByText } = await render(<TextToDeckScreen />)

      await fireEvent.press(getByTestId('text-to-deck-generate-button'))

      expect(getByText('Vui lòng nhập hoặc dán đoạn văn bản tiếng Anh.')).toBeTruthy()
      expect(textToDeckSpy).not.toHaveBeenCalled()
    })

    it('handles invalid response and empty card list safely', async () => {
      const textToDeckSpy = jest
        .spyOn(aiApi, 'textToDeck')
        .mockResolvedValueOnce({ invalid: true } as unknown as AiTextToDeckResponse)
        .mockResolvedValueOnce({
          title: 'Bộ từ trống',
          cards: [],
          cached: false,
          quota: { limit: 50, used: 3, remaining: 47 },
        })

      const { getByTestId } = await render(<TextToDeckScreen />)
      await fireEvent.changeText(getByTestId('text-to-deck-input'), VALID_SAMPLE_TEXT)

      await fireEvent.press(getByTestId('text-to-deck-generate-button'))
      await waitFor(() => expect(getByTestId('text-to-deck-error')).toBeTruthy())

      await fireEvent.press(getByTestId('text-to-deck-generate-button'))
      await waitFor(() => expect(getByTestId('text-to-deck-empty')).toBeTruthy())
      expect(textToDeckSpy).toHaveBeenCalledTimes(2)
    })

    it('generates flashcards, allows editing/deselecting/canceling without saving', async () => {
      jest.spyOn(aiApi, 'textToDeck').mockResolvedValue({
        title: 'Học tập hiệu quả',
        cards: [
          {
            word: 'resilient',
            meaning: 'kiên cường',
            ipa: '/rɪˈzɪl.i.ənt/',
            partOfSpeech: 'adjective',
            example: 'Be resilient.',
          },
          {
            word: 'adapt',
            meaning: 'thích nghi',
            ipa: '/əˈdæpt/',
            partOfSpeech: 'verb',
            example: 'Adapt quickly.',
          },
        ],
        cached: false,
        quota: { limit: 50, used: 3, remaining: 47 },
      })
      const createDeckSpy = jest.spyOn(decksApi, 'createDeck')
      const createCardsSpy = jest.spyOn(cardsApi, 'createCards')

      const { getByTestId } = await render(<TextToDeckScreen />)
      await fireEvent.changeText(getByTestId('text-to-deck-input'), VALID_SAMPLE_TEXT)
      await fireEvent.press(getByTestId('text-to-deck-generate-button'))

      await waitFor(() => expect(getByTestId('text-to-deck-title-input')).toBeTruthy())
      expect(createDeckSpy).not.toHaveBeenCalled()

      await fireEvent.press(getByTestId('text-to-deck-cancel-button'))
      await waitFor(() => expect(getByTestId('text-to-deck-input')).toBeTruthy())
      expect(createDeckSpy).not.toHaveBeenCalled()
      expect(createCardsSpy).not.toHaveBeenCalled()
    })

    it('edits, deselects, and saves selected flashcards successfully', async () => {
      jest.spyOn(aiApi, 'textToDeck').mockResolvedValue({
        title: 'Học tập hiệu quả',
        cards: [
          {
            word: 'resilient',
            meaning: 'kiên cường',
            ipa: '/rɪˈzɪl.i.ənt/',
            partOfSpeech: 'adjective',
            example: 'Be resilient.',
          },
          {
            word: 'adapt',
            meaning: 'thích nghi',
            ipa: '/əˈdæpt/',
            partOfSpeech: 'verb',
            example: 'Adapt quickly.',
          },
        ],
        cached: false,
        quota: { limit: 50, used: 3, remaining: 47 },
      })
      const createDeckSpy = jest.spyOn(decksApi, 'createDeck').mockResolvedValue({
        id: 'new-deck-1',
        title: 'Bộ từ đã sửa',
        description: null,
        language: 'en',
        cardCount: 0,
        createdAt: '2026-12-12T00:00:00.000Z',
        updatedAt: '2026-12-12T00:00:00.000Z',
        progress: { new: 0, learning: 0, mastered: 0, due: 0 },
      })
      const createCardsSpy = jest.spyOn(cardsApi, 'createCards').mockResolvedValue({
        created: [
          {
            id: 'c1',
            deckId: 'new-deck-1',
            word: 'resilient',
            meaning: 'bền bỉ (đã sửa)',
            ipa: '/rɪˈzɪl.i.ənt/',
            partOfSpeech: 'adjective',
            example: 'Be resilient.',
            createdAt: '2026-12-12T00:00:00.000Z',
            updatedAt: '2026-12-12T00:00:00.000Z',
            status: 'new',
            dueAt: null,
          },
        ],
        duplicates: [],
      })

      const { getByTestId } = await render(<TextToDeckScreen />)
      await fireEvent.changeText(getByTestId('text-to-deck-input'), VALID_SAMPLE_TEXT)
      await fireEvent.press(getByTestId('text-to-deck-generate-button'))

      await waitFor(() => expect(getByTestId('text-to-deck-title-input')).toBeTruthy())

      await fireEvent.changeText(getByTestId('text-to-deck-title-input'), 'Bộ từ đã sửa')
      await fireEvent.changeText(getByTestId('text-to-deck-meaning-0'), 'bền bỉ (đã sửa)')
      await fireEvent.press(getByTestId('text-to-deck-toggle-1'))
      await fireEvent.press(getByTestId('text-to-deck-save-button'))

      await waitFor(() => {
        expect(createDeckSpy).toHaveBeenCalledWith({ title: 'Bộ từ đã sửa', language: 'en' })
        expect(createCardsSpy).toHaveBeenCalledWith('new-deck-1', [
          {
            word: 'resilient',
            meaning: 'bền bỉ (đã sửa)',
            ipa: '/rɪˈzɪl.i.ənt/',
            partOfSpeech: 'adjective',
            example: 'Be resilient.',
          },
        ])
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: '/decks/[id]',
          params: { id: 'new-deck-1' },
        })
      })
    })

    it('handles partial duplicates and save retry without creating duplicate deck', async () => {
      jest.spyOn(aiApi, 'textToDeck').mockResolvedValue({
        title: 'Deck Test',
        cards: [
          {
            word: 'resilient',
            meaning: 'kiên cường',
            ipa: '/rɪˈzɪl.i.ənt/',
            partOfSpeech: 'adjective',
            example: 'Be resilient.',
          },
          {
            word: 'adapt',
            meaning: 'thích nghi',
            ipa: '/əˈdæpt/',
            partOfSpeech: 'verb',
            example: 'Adapt quickly.',
          },
        ],
        cached: false,
        quota: { limit: 50, used: 3, remaining: 47 },
      })
      const createDeckSpy = jest.spyOn(decksApi, 'createDeck').mockResolvedValue({
        id: 'new-deck-2',
        title: 'Deck Test',
        description: null,
        language: 'en',
        cardCount: 0,
        createdAt: '2026-12-12T00:00:00.000Z',
        updatedAt: '2026-12-12T00:00:00.000Z',
        progress: { new: 0, learning: 0, mastered: 0, due: 0 },
      })
      const createCardsSpy = jest
        .spyOn(cardsApi, 'createCards')
        .mockRejectedValueOnce(new ApiError({ status: 500, code: 'server_error', message: 'Lỗi lưu thẻ' }))
        .mockResolvedValueOnce({
          created: [
            {
              id: 'c1',
              deckId: 'new-deck-2',
              word: 'resilient',
              meaning: 'kiên cường',
              ipa: '/rɪˈzɪl.i.ənt/',
              partOfSpeech: 'adjective',
              example: 'Be resilient.',
              createdAt: '2026-12-12T00:00:00.000Z',
              updatedAt: '2026-12-12T00:00:00.000Z',
              status: 'new',
              dueAt: null,
            },
          ],
          duplicates: ['adapt'],
        })

      const { getByTestId } = await render(<TextToDeckScreen />)
      await fireEvent.changeText(getByTestId('text-to-deck-input'), VALID_SAMPLE_TEXT)
      await fireEvent.press(getByTestId('text-to-deck-generate-button'))

      await waitFor(() => expect(getByTestId('text-to-deck-save-button')).toBeTruthy())
      await fireEvent.press(getByTestId('text-to-deck-save-button'))
      await waitFor(() => expect(getByTestId('text-to-deck-save-error')).toBeTruthy())

      // Retry should reuse new-deck-2 instead of calling createDeck again
      await fireEvent.press(getByTestId('text-to-deck-save-button'))
      await waitFor(() => expect(getByTestId('text-to-deck-partial-notice')).toBeTruthy())
      expect(createDeckSpy).toHaveBeenCalledTimes(1)
      expect(createCardsSpy).toHaveBeenCalledTimes(2)
    })
  })
})
