import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { ApiError } from '@/api/errors'
import { libraryApi } from '@/api/library.api'
import { onboardingApi } from '@/api/onboarding.api'
import { resolveAuthRedirect } from '@/hooks/useAuthGuard'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { LibraryDeck } from '@/types/dashboard'
import OnboardingScreen from '../../app/onboarding/index'

const mockPush = jest.fn()
const mockReplace = jest.fn()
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
    useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
    useLocalSearchParams: () => mockSearchParams,
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

const baseUser: PublicUser = {
  id: 'user-1',
  email: 'learner@example.com',
  name: 'Minh Anh',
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

function makeDeck(id: string, title: string, addedDeckId: string | null = null): LibraryDeck {
  return {
    id,
    slug: id,
    title,
    description: `Mô tả ${title}`,
    level: 'B1',
    topic: 'Communication',
    interests: ['daily_life'],
    ageGroups: ['adults'],
    language: 'en',
    cardCount: 20,
    sampleWords: ['hello', 'world'],
    addedDeckId,
  }
}

async function completeWizardToSave() {
  const view = await render(React.createElement(OnboardingScreen))
  await fireEvent.press(view.getByTestId('onboarding-age-adults'))
  await fireEvent.press(view.getByTestId('onboarding-next-button'))
  await fireEvent.press(view.getByTestId('onboarding-level-B1'))
  await fireEvent.press(view.getByTestId('onboarding-next-button'))
  await fireEvent.press(view.getByTestId('onboarding-goal-communication'))
  await fireEvent.press(view.getByTestId('onboarding-next-button'))
  await fireEvent.press(view.getByTestId('onboarding-interest-daily_life'))
  await fireEvent.press(view.getByTestId('onboarding-next-button'))
  await fireEvent.press(view.getByTestId('onboarding-minutes-10'))
  await fireEvent.press(view.getByTestId('onboarding-submit-button'))
  return view
}

describe('CP22.2C Phase 4 — Recommended Decks UI', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockPush.mockClear()
    mockReplace.mockClear()
    mockBack.mockClear()
    mockSearchParams = {}
    mockColorScheme = 'light'

    useAuthStore.setState({
      user: baseUser,
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })

    jest.spyOn(onboardingApi, 'saveLearnerProfile').mockResolvedValue({
      user: { ...baseUser, needsOnboarding: false, level: 'B1', dailyNewLimit: 10 },
      profile: {
        level: 'B1',
        targetLevel: 'B2',
        goals: ['communication'],
        interests: ['daily_life'],
        dailyMinutes: 10,
        ageGroup: 'adults',
        completedAt: '2026-12-14T00:00:00.000Z',
        skippedAt: null,
      },
    })
  })

  it('calls recommended API once after save, caps to 3 decks, adds deck without duplicates, and opens detail', async () => {
    const recSpy = jest.spyOn(libraryApi, 'getRecommendedLibrary').mockResolvedValue({
      items: [
        makeDeck('lib-1', 'Daily English'),
        makeDeck('lib-2', 'Office English'),
        makeDeck('lib-3', 'Travel English'),
        makeDeck('lib-4', 'Extra Overflow Deck'),
      ],
    })

    let resolveAdd!: (res: { deck: any; alreadyAdded: boolean }) => void
    const addSpy = jest.spyOn(libraryApi, 'addLibraryDeck').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveAdd = resolve
        }),
    )

    const view = await completeWizardToSave()

    await waitFor(() => expect(view.getByTestId('recommended-deck-card-lib-1')).toBeTruthy())
    expect(recSpy).toHaveBeenCalledTimes(1)
    expect(recSpy).toHaveBeenCalledWith(3)

    // Renders at most 3 decks
    expect(view.getByTestId('recommended-deck-card-lib-2')).toBeTruthy()
    expect(view.getByTestId('recommended-deck-card-lib-3')).toBeTruthy()
    expect(view.queryByTestId('recommended-deck-card-lib-4')).toBeNull()

    // Re-render does NOT refetch recommended API
    await view.rerender(React.createElement(OnboardingScreen))
    expect(recSpy).toHaveBeenCalledTimes(1)

    // Double press Add -> only 1 API call
    await fireEvent.press(view.getByTestId('recommended-add-button-lib-1'))
    await fireEvent.press(view.getByTestId('recommended-add-button-lib-1'))
    expect(addSpy).toHaveBeenCalledTimes(1)
    expect(addSpy).toHaveBeenCalledWith('lib-1')

    await act(async () => {
      resolveAdd({
        deck: { id: 'my-deck-1', title: 'Daily English' },
        alreadyAdded: false,
      })
    })

    await waitFor(() =>
      expect(view.getByTestId('recommended-add-button-lib-1').props.accessibilityState?.disabled).toBe(
        true,
      ),
    )

    // Open deck detail
    await fireEvent.press(view.getByTestId('recommended-detail-button-lib-2'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/library/[id]',
      params: { id: 'lib-2' },
    })

    // Finish -> Dashboard without redirect loop
    await fireEvent.press(view.getByTestId('onboarding-finish-button'))
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
    expect(
      resolveAuthRedirect({
        isInitialized: true,
        isAuthenticated: true,
        sessionStatus: 'verified',
        needsOnboarding: useAuthStore.getState().user?.needsOnboarding,
        segments: ['(tabs)'],
      }),
    ).toBeNull()
  })

  it('completes onboarding and allows entering Dashboard when recommended API fails', async () => {
    jest
      .spyOn(libraryApi, 'getRecommendedLibrary')
      .mockRejectedValue(
        new ApiError({ status: 500, code: 'server_error', message: 'Boom' }),
      )

    const view = await completeWizardToSave()

    await waitFor(() => expect(view.getByTestId('recommended-decks-error')).toBeTruthy())
    expect(view.getByTestId('onboarding-complete-title')).toBeTruthy()
    expect(view.queryByTestId('onboarding-error-banner')).toBeNull()

    await fireEvent.press(view.getByTestId('onboarding-finish-button'))
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  })

  it('shows EmptyState and Dashboard button when recommended API returns empty list', async () => {
    jest.spyOn(libraryApi, 'getRecommendedLibrary').mockResolvedValue({ items: [] })

    const view = await completeWizardToSave()

    await waitFor(() => expect(view.getByTestId('recommended-decks-empty')).toBeTruthy())
    await fireEvent.press(view.getByTestId('onboarding-finish-button'))
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
  })

  it('handles Redo mode completion to Recommended Decks and finishes to /(tabs) in Dark Mode', async () => {
    mockSearchParams = { mode: 'redo' }
    mockColorScheme = 'dark'
    useAuthStore.setState({ user: { ...baseUser, needsOnboarding: false, level: 'B1' } })

    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({
      profile: {
        level: 'B1',
        targetLevel: 'B2',
        goals: ['communication'],
        interests: ['daily_life'],
        dailyMinutes: 10,
        ageGroup: 'adults',
        completedAt: '2026-12-10T00:00:00.000Z',
        skippedAt: null,
      },
    })
    jest.spyOn(libraryApi, 'getRecommendedLibrary').mockResolvedValue({
      items: [makeDeck('lib-1', 'Dark Mode Deck')],
    })

    const view = await render(React.createElement(OnboardingScreen))
    await waitFor(() => expect(view.getByTestId('onboarding-back-button')).toBeTruthy())
    expect(view.queryByTestId('onboarding-skip-button')).toBeNull()

    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-submit-button'))

    await waitFor(() => expect(view.getByTestId('recommended-deck-card-lib-1')).toBeTruthy())
    await fireEvent.press(view.getByTestId('onboarding-finish-button'))
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
    expect(mockBack).not.toHaveBeenCalled()
  })
})
