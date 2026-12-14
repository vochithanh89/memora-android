import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { TextInput } from 'react-native'
import { cardsApi } from '@/api/cards.api'
import { decksApi } from '@/api/decks.api'
import { ApiError } from '@/api/errors'
import { offlineCache } from '@/services/offline-cache'
import { useAuthStore } from '@/stores/auth.store'
import { useNetworkStore } from '@/stores/network.store'
import type { PublicUser } from '@/types/auth'
import CardFormScreen from '../../app/cards/form'

const mockBack = jest.fn()
let mockSearchParams: Record<string, string | undefined> = { deckId: 'deck-1', language: 'en' }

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
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack }),
  useLocalSearchParams: () => mockSearchParams,
}))

const sampleUser: PublicUser = {
  id: 'user-1',
  email: 'learner@example.com',
  name: 'Minh Anh',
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

async function fillCardForm(view: Awaited<ReturnType<typeof render>>) {
  await fireEvent.changeText(view.getByTestId('card-form-word-input'), 'resilient')
  await fireEvent.changeText(view.getByTestId('card-form-meaning-input'), 'kiên cường')
  await fireEvent.changeText(view.getByTestId('card-form-ipa-input'), '/rɪˈzɪl.i.ənt/')
  await fireEvent.changeText(view.getByTestId('card-form-pos-input'), 'adjective')
  await fireEvent.changeText(view.getByTestId('card-form-example-input'), 'She is resilient.')
}

describe('CP22.3A — W-17 Flashcard Save & Add Another', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockBack.mockClear()
    mockSearchParams = { deckId: 'deck-1', language: 'en' }
    useNetworkStore.setState({ connectivity: 'online', pendingCount: 0 })
    useAuthStore.setState({
      user: sampleUser,
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })
  })

  it('1. addAnother online success: calls createCard once, stays on form, resets fields, shows success notice, and focuses word', async () => {
    const focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(jest.fn())
    const createSpy = jest.spyOn(cardsApi, 'createCard').mockResolvedValue({
      created: [
        {
          id: 'card-new',
          deckId: 'deck-1',
          word: 'resilient',
          meaning: 'kiên cường',
          ipa: '/rɪˈzɪl.i.ənt/',
          partOfSpeech: 'adjective',
          example: 'She is resilient.',
          createdAt: '2026-12-14T00:00:00.000Z',
          updatedAt: '2026-12-14T00:00:00.000Z',
          status: 'new',
          dueAt: null,
        },
      ],
      duplicates: [],
    })

    const view = await render(React.createElement(CardFormScreen))
    await fillCardForm(view)

    await fireEvent.press(view.getByTestId('card-form-submit-add-another'))

    await waitFor(() => expect(view.getByTestId('card-form-success-banner')).toBeTruthy())
    expect(createSpy).toHaveBeenCalledTimes(1)
    expect(mockBack).not.toHaveBeenCalled()
    expect(view.getByText('Đã thêm thẻ “resilient”')).toBeTruthy()
    expect(view.getByTestId('card-form-word-input').props.value).toBe('')
    expect(view.getByTestId('card-form-meaning-input').props.value).toBe('')
    expect(view.getByTestId('card-form-ipa-input').props.value).toBe('')
    expect(view.getByTestId('card-form-pos-input').props.value).toBe('')
    expect(view.getByTestId('card-form-example-input').props.value).toBe('')
    expect(focusSpy).toHaveBeenCalled()
  })

  it('2. duplicate on addAnother: preserves form values, shows duplicate banner, no success notice, no router.back()', async () => {
    jest.spyOn(cardsApi, 'createCard').mockResolvedValue({
      created: [],
      duplicates: ['resilient'],
    })

    const view = await render(React.createElement(CardFormScreen))
    await fillCardForm(view)

    await fireEvent.press(view.getByTestId('card-form-submit-add-another'))

    await waitFor(() => expect(view.getByTestId('card-form-duplicate-banner')).toBeTruthy())
    expect(view.queryByTestId('card-form-success-banner')).toBeNull()
    expect(mockBack).not.toHaveBeenCalled()
    expect(view.getByTestId('card-form-word-input').props.value).toBe('resilient')
    expect(view.getByTestId('card-form-meaning-input').props.value).toBe('kiên cường')
  })

  it('3. prevents double submit across rapid addAnother presses and alternating addAnother + back presses', async () => {
    let resolveReq!: (val: { created: any[]; duplicates: string[] }) => void
    const createSpy = jest.spyOn(cardsApi, 'createCard').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveReq = resolve
        }),
    )

    const view = await render(React.createElement(CardFormScreen))
    await fillCardForm(view)

    await fireEvent.press(view.getByTestId('card-form-submit-add-another'))
    await fireEvent.press(view.getByTestId('card-form-submit-add-another'))
    await fireEvent.press(view.getByTestId('card-form-submit'))

    expect(createSpy).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveReq({ created: [{ id: 'c1' }], duplicates: [] })
    })
    await waitFor(() => expect(view.getByTestId('card-form-success-banner')).toBeTruthy())
  })

  it('4. offline addAnother: enqueues card, updates pendingCount, resets form, shows offline notice, stays on form', async () => {
    jest
      .spyOn(cardsApi, 'createCard')
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'network_error', message: 'Offline', isNetworkError: true }))
    const enqueueSpy = jest
      .spyOn(offlineCache, 'enqueueCardCreate')
      .mockResolvedValueOnce([{ localId: 'local-1' } as any])

    const view = await render(React.createElement(CardFormScreen))
    await fillCardForm(view)

    await fireEvent.press(view.getByTestId('card-form-submit-add-another'))

    await waitFor(() => expect(view.getByTestId('card-form-success-banner')).toBeTruthy())
    expect(enqueueSpy).toHaveBeenCalledTimes(1)
    expect(useNetworkStore.getState().pendingCount).toBe(1)
    expect(view.getByText('Đã lưu vào hàng đợi offline')).toBeTruthy()
    expect(view.getByTestId('card-form-word-input').props.value).toBe('')
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('5. offline enqueue failure: preserves form data and displays error banner', async () => {
    jest
      .spyOn(cardsApi, 'createCard')
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'network_error', message: 'Offline', isNetworkError: true }))
    jest.spyOn(offlineCache, 'enqueueCardCreate').mockRejectedValueOnce(new Error('Disk full'))

    const view = await render(React.createElement(CardFormScreen))
    await fillCardForm(view)

    await fireEvent.press(view.getByTestId('card-form-submit-add-another'))

    await waitFor(() => expect(view.getByTestId('card-form-error-banner')).toBeTruthy())
    expect(view.queryByTestId('card-form-success-banner')).toBeNull()
    expect(view.getByTestId('card-form-word-input').props.value).toBe('resilient')
    expect(view.getByTestId('card-form-meaning-input').props.value).toBe('kiên cường')
  })

  it('6. edit mode: hides addAnother button, shows Lưu thay đổi, and navigates back on save', async () => {
    mockSearchParams = { deckId: 'deck-1', cardId: 'card-1', language: 'en' }
    jest.spyOn(decksApi, 'listDeckCards').mockResolvedValueOnce([
      {
        id: 'card-1',
        deckId: 'deck-1',
        word: 'ubiquitous',
        meaning: 'phổ biến',
        ipa: '/juːˈbɪk.wɪ.təs/',
        partOfSpeech: 'adjective',
        example: null,
        createdAt: '2026-12-14T00:00:00.000Z',
        updatedAt: '2026-12-14T00:00:00.000Z',
        difficulty: null,
        wordLevel: null,
        status: 'new',
        dueAt: null,
        recallProbability: null,
      },
    ])
    const updateSpy = jest.spyOn(cardsApi, 'updateCard').mockResolvedValueOnce({
      id: 'card-1',
      deckId: 'deck-1',
      word: 'ubiquitous',
      meaning: 'có mặt khắp nơi',
      ipa: '/juːˈbɪk.wɪ.təs/',
      partOfSpeech: 'adjective',
      example: null,
      createdAt: '2026-12-14T00:00:00.000Z',
      updatedAt: '2026-12-14T00:00:00.000Z',
      difficulty: null,
      wordLevel: null,
      status: 'new',
      dueAt: null,
      recallProbability: null,
    })

    const view = await render(React.createElement(CardFormScreen))
    await waitFor(() => expect(view.getByTestId('card-form-submit')).toBeTruthy())

    expect(view.queryByTestId('card-form-submit-add-another')).toBeNull()
    expect(view.getByText('Lưu thay đổi')).toBeTruthy()

    await fireEvent.changeText(view.getByTestId('card-form-meaning-input'), 'có mặt khắp nơi')
    await fireEvent.press(view.getByTestId('card-form-submit'))

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1))
    expect(mockBack).toHaveBeenCalledTimes(1)
  })
})
