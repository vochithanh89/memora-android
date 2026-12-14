import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import { createLibraryApi, libraryApi } from '@/api/library.api'
import { createOnboardingApi, onboardingApi } from '@/api/onboarding.api'
import { createPlacementApi, placementApi } from '@/api/placement.api'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { LibraryDeck } from '@/types/dashboard'
import LibraryScreen from '../../app/(tabs)/library'
import LibraryDeckDetailScreen from '../../app/library/[id]'
import OnboardingScreen from '../../app/onboarding/index'
import PlacementTestScreen from '../../app/placement/index'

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

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockReact = require('react')
  return {
    useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
    useLocalSearchParams: () => mockSearchParams,
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

const sampleUser: PublicUser = {
  id: 'user-1',
  email: 'learner@example.com',
  name: 'Learner',
  timezone: 'Asia/Ho_Chi_Minh',
  level: 'A1',
  dailyNewLimit: 10,
  role: 'user',
  isPremium: false,
  premiumUntil: null,
  trialSecondsLeft: 600,
  needsOnboarding: true,
  hasPassword: true,
  googleLinked: false,
}

const sampleLibraryDeck: LibraryDeck = {
  id: 'lib-1',
  slug: 'ielts-core',
  title: 'IELTS Core',
  description: 'Từ vựng học thuật',
  level: 'B2',
  topic: 'Education',
  interests: ['education'],
  ageGroups: ['teens', 'adults'],
  language: 'en',
  cardCount: 25,
  sampleWords: ['resilient', 'ubiquitous'],
  addedDeckId: null,
}

describe('CP16 — Library, Placement & Onboarding APIs', () => {
  it('calls Library, Placement, and Onboarding endpoints with exact query and body shapes', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce({ items: [sampleLibraryDeck] })
      .mockResolvedValueOnce({ deck: sampleLibraryDeck, cards: [] })
      .mockResolvedValueOnce({ questions: [], perLevel: 5, passMark: 3 })
      .mockResolvedValueOnce({ profile: null })
      .mockResolvedValueOnce({ items: [sampleLibraryDeck] })
      .mockResolvedValueOnce({ items: [sampleLibraryDeck] })
    const post = jest
      .fn()
      .mockResolvedValueOnce({ deck: { id: 'deck-new' }, alreadyAdded: false })
      .mockResolvedValueOnce({ level: 'B1', correct: 15, total: 30, byLevel: [] })
      .mockResolvedValueOnce(undefined)
    const put = jest.fn().mockResolvedValueOnce({
      user: { ...sampleUser, needsOnboarding: false, level: 'B1' },
      profile: { level: 'B1' },
    })

    const client = { get, post, put } as unknown as ApiClient
    const lib = createLibraryApi(client)
    const place = createPlacementApi(client)
    const onb = createOnboardingApi(client)

    await lib.listLibrary({ level: 'B2', age: 'adults', q: 'ielts' })
    expect(get).toHaveBeenNthCalledWith(1, '/v1/library?level=B2&age=adults&q=ielts')

    await lib.getLibraryDeck('lib-1')
    expect(get).toHaveBeenNthCalledWith(2, '/v1/library/lib-1')

    await lib.addLibraryDeck('lib-1')
    expect(post).toHaveBeenNthCalledWith(1, '/v1/library/lib-1/add')

    await place.getPlacementTest()
    expect(get).toHaveBeenNthCalledWith(3, '/v1/placement-test')

    await place.submitPlacementTest([{ id: 'q1', answer: null }])
    expect(post).toHaveBeenNthCalledWith(2, '/v1/placement-test', {
      answers: [{ id: 'q1', answer: null }],
    })

    await onb.getLearnerProfile()
    expect(get).toHaveBeenNthCalledWith(4, '/v1/me/learning-profile')

    const recommendedDefault = await lib.getRecommendedLibrary()
    expect(get).toHaveBeenNthCalledWith(5, '/v1/library/recommended?limit=3')
    expect(recommendedDefault.items).toHaveLength(1)

    await lib.getRecommendedLibrary(6)
    expect(get).toHaveBeenNthCalledWith(6, '/v1/library/recommended?limit=6')

    await onb.saveLearnerProfile({
      level: 'B1',
      targetLevel: 'B2',
      goals: ['exam'],
      interests: ['education'],
      dailyMinutes: 10,
      ageGroup: 'adults',
    })
    expect(put).toHaveBeenCalledWith('/v1/me/learning-profile', {
      level: 'B1',
      targetLevel: 'B2',
      goals: ['exam'],
      interests: ['education'],
      dailyMinutes: 10,
      ageGroup: 'adults',
    })

    await onb.skipOnboarding()
    expect(post).toHaveBeenNthCalledWith(3, '/v1/me/learning-profile/skip')
  })
})

describe('CP16 — Library Screens', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = {}
  })

  it('renders LibraryScreen list, error retry, filter, and empty state', async () => {
    const listSpy = jest
      .spyOn(libraryApi, 'listLibrary')
      .mockRejectedValueOnce(
        new ApiError({ code: 'NETWORK_ERROR', message: 'net', status: 0, isNetworkError: true }),
      )
      .mockResolvedValueOnce({ items: [sampleLibraryDeck] })
      .mockResolvedValueOnce({ items: [] })

    const view = await render(React.createElement(LibraryScreen))
    await waitFor(() => expect(view.getByTestId('library-error')).toBeTruthy())

    await fireEvent.press(view.getByTestId('library-retry-button'))
    await waitFor(() => expect(view.getByTestId('library-deck-card-lib-1')).toBeTruthy())

    // Filter by level C2 -> empty
    await fireEvent.press(view.getByTestId('library-level-trigger'))
    await fireEvent.press(view.getByTestId('library-level-C2'))
    await waitFor(() => expect(view.getByTestId('library-empty')).toBeTruthy())
    expect(listSpy).toHaveBeenCalledTimes(3)
  })

  it('handles Add Library Deck success and Premium 402 error on LibraryDeckDetailScreen', async () => {
    mockSearchParams = { id: 'lib-1' }
    jest.spyOn(libraryApi, 'getLibraryDeck').mockResolvedValue({
      deck: sampleLibraryDeck,
      cards: [
        {
          id: 'lc-1',
          word: 'resilient',
          meaning: 'kiên cường',
          ipa: '/rɪˈzɪl.i.ənt/',
          partOfSpeech: 'adjective',
          example: null,
        },
      ],
    })

    const addSpy = jest
      .spyOn(libraryApi, 'addLibraryDeck')
      .mockRejectedValueOnce(
        new ApiError({ code: 'premium_required', message: 'Premium', status: 402 }),
      )
      .mockResolvedValueOnce({
        deck: {
          id: 'my-deck-1',
          title: 'IELTS Core',
          description: 'Từ vựng học thuật',
          language: 'en',
          cardCount: 25,
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
          progress: { new: 25, learning: 0, mastered: 0, due: 0 },
        },
        alreadyAdded: false,
      })

    const view = await render(React.createElement(LibraryDeckDetailScreen))
    await waitFor(() => expect(view.getByTestId('library-add-button')).toBeTruthy())

    // 402 Premium error
    await fireEvent.press(view.getByTestId('library-add-button'))
    await waitFor(() => expect(view.getByTestId('library-premium-error')).toBeTruthy())

    // Retry success -> shows Mở bộ từ của tôi
    await fireEvent.press(view.getByTestId('library-add-button'))
    await waitFor(() => expect(view.getByTestId('library-open-deck-button')).toBeTruthy())
    expect(addSpy).toHaveBeenCalledTimes(2)
  })
})

describe('CP16 — Placement Test & Onboarding Screens', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = {}
    useAuthStore.getState().setUser(sampleUser)
  })

  it('completes Placement Test flow including "Tôi không biết" and CEFR result', async () => {
    jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValue({
      perLevel: 1,
      passMark: 1,
      questions: [
        {
          id: 'q1',
          word: 'apple',
          ipa: '/ˈæp.əl/',
          level: 'A1',
          options: ['quả táo', 'quả cam', 'cái bàn', 'quyển sách'],
        },
        {
          id: 'q2',
          word: 'ephemeral',
          ipa: null,
          level: 'C1',
          options: ['ngắn ngủi', 'vĩnh cửu', 'mạnh mẽ', 'rộng lớn'],
        },
      ],
    })
    const submitSpy = jest.spyOn(placementApi, 'submitPlacementTest').mockResolvedValue({
      level: 'A2',
      correct: 1,
      total: 2,
      byLevel: [
        { level: 'A1', correct: 1, total: 1 },
        { level: 'C1', correct: 0, total: 1 },
      ],
    })

    const view = await render(React.createElement(PlacementTestScreen))
    await fireEvent.press(view.getByTestId('placement-start-button'))
    await waitFor(() => expect(view.getByTestId('placement-word')).toBeTruthy())

    await fireEvent.press(view.getByTestId('placement-option-0'))
    await fireEvent.press(view.getByTestId('placement-next-button'))

    await fireEvent.press(view.getByTestId('placement-idk-button'))
    await fireEvent.press(view.getByTestId('placement-submit-button'))

    await waitFor(() => expect(view.getByTestId('placement-result-card')).toBeTruthy())
    expect(view.getByTestId('placement-result-level').props.children).toBe('A2')
    expect(submitSpy).toHaveBeenCalledWith([
      { id: 'q1', answer: 'quả táo' },
      { id: 'q2', answer: null },
    ])
  })

  it('saves Onboarding profile and supports skipping onboarding without breaking Auth', async () => {
    const saveSpy = jest.spyOn(onboardingApi, 'saveLearnerProfile').mockResolvedValue({
      user: { ...sampleUser, needsOnboarding: false, level: 'B1', dailyNewLimit: 20 },
      profile: {
        level: 'B1',
        targetLevel: 'B2',
        goals: ['communication'],
        interests: ['daily_life'],
        dailyMinutes: 20,
        ageGroup: 'adults',
        completedAt: '2026-12-10T00:00:00.000Z',
        skippedAt: null,
      },
    })
    const skipSpy = jest.spyOn(onboardingApi, 'skipOnboarding').mockResolvedValue(undefined)
    jest.spyOn(libraryApi, 'getRecommendedLibrary').mockResolvedValue({ items: [] })

    const view1 = await render(React.createElement(OnboardingScreen))
    await fireEvent.press(view1.getByTestId('onboarding-age-adults'))
    await fireEvent.press(view1.getByTestId('onboarding-next-button'))
    await fireEvent.press(view1.getByTestId('onboarding-level-B1'))
    await fireEvent.press(view1.getByTestId('onboarding-next-button'))
    await fireEvent.press(view1.getByTestId('onboarding-goal-communication'))
    await fireEvent.press(view1.getByTestId('onboarding-next-button'))
    await fireEvent.press(view1.getByTestId('onboarding-interest-daily_life'))
    await fireEvent.press(view1.getByTestId('onboarding-next-button'))
    await fireEvent.press(view1.getByTestId('onboarding-minutes-20'))
    await fireEvent.press(view1.getByTestId('onboarding-submit-button'))

    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1))
    expect(useAuthStore.getState().user?.needsOnboarding).toBe(false)
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
    await waitFor(() => expect(view1.getByTestId('onboarding-finish-button')).toBeTruthy())
    await fireEvent.press(view1.getByTestId('onboarding-finish-button'))
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')

    // Skip flow
    useAuthStore.getState().setUser(sampleUser)
    const view2 = await render(React.createElement(OnboardingScreen))
    await fireEvent.press(view2.getByTestId('onboarding-skip-button'))
    await waitFor(() => expect(skipSpy).toHaveBeenCalledTimes(1))
    expect(useAuthStore.getState().user?.needsOnboarding).toBe(false)
  })
})
