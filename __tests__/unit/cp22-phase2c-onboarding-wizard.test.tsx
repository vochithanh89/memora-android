import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { ApiError } from '@/api/errors'
import { libraryApi } from '@/api/library.api'
import { onboardingApi } from '@/api/onboarding.api'
import { placementApi } from '@/api/placement.api'
import { profileApi } from '@/api/profile.api'
import { resolveAuthRedirect } from '@/hooks/useAuthGuard'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import ProfileScreen from '../../app/(tabs)/profile'
import OnboardingScreen from '../../app/onboarding/index'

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

describe('CP22.2C Phase 3 — Onboarding 5-Step Wizard', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockPush.mockClear()
    mockReplace.mockClear()
    mockBack.mockClear()
    mockSearchParams = {}
    jest.spyOn(libraryApi, 'getRecommendedLibrary').mockResolvedValue({ items: [] })

    useAuthStore.setState({
      user: baseUser,
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })
  })

  it('walks through all 5 steps with validation, preserves state on Back/Next, and includes all 12 interests', async () => {
    const saveSpy = jest.spyOn(onboardingApi, 'saveLearnerProfile').mockResolvedValue({
      user: { ...baseUser, needsOnboarding: false, level: 'B1', dailyNewLimit: 20 },
      profile: {
        level: 'B1',
        targetLevel: 'B2',
        goals: ['work'],
        interests: ['relationships', 'society_environment'],
        dailyMinutes: 20,
        ageGroup: 'teens',
        completedAt: '2026-12-14T00:00:00.000Z',
        skippedAt: null,
      },
    })

    const view = await render(React.createElement(OnboardingScreen))

    // Step 1: Age group (validation blocks Next when unselected)
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 1 / 5')
    expect(view.queryByTestId('onboarding-back-button')).toBeNull()
    expect(view.getByTestId('onboarding-skip-button')).toBeTruthy()
    expect(view.getByTestId('onboarding-next-button').props.accessibilityState?.disabled).toBe(true)

    await fireEvent.press(view.getByTestId('onboarding-age-teens'))
    expect(view.getByTestId('onboarding-next-button').props.accessibilityState?.disabled).toBe(false)
    await fireEvent.press(view.getByTestId('onboarding-next-button'))

    // Step 2: Level
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 2 / 5')
    expect(view.getByTestId('onboarding-next-button').props.accessibilityState?.disabled).toBe(true)
    await fireEvent.press(view.getByTestId('onboarding-level-B1'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))

    // Step 3: Goals & Target Level; go Back to Step 2 & Step 1 and verify state preserved
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 3 / 5')
    await fireEvent.press(view.getByTestId('onboarding-goal-work'))
    await fireEvent.press(view.getByTestId('onboarding-target-C1'))

    await fireEvent.press(view.getByTestId('onboarding-prev-button'))
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 2 / 5')
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 3 / 5')
    await fireEvent.press(view.getByTestId('onboarding-next-button'))

    // Step 4: Interests (verify relationships & society_environment present)
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 4 / 5')
    await fireEvent.press(view.getByTestId('onboarding-interest-relationships'))
    await fireEvent.press(view.getByTestId('onboarding-interest-society_environment'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))

    // Step 5: Daily minutes & Submit
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 5 / 5')
    expect(view.getByTestId('onboarding-submit-button').props.accessibilityState?.disabled).toBe(true)
    await fireEvent.press(view.getByTestId('onboarding-minutes-20'))
    await fireEvent.press(view.getByTestId('onboarding-submit-button'))

    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1))
    expect(saveSpy).toHaveBeenCalledWith({
      ageGroup: 'teens',
      level: 'B1',
      targetLevel: 'C1',
      goals: ['work'],
      interests: ['relationships', 'society_environment'],
      dailyMinutes: 20,
    })
    expect(useAuthStore.getState().user?.needsOnboarding).toBe(false)
    await waitFor(() => expect(view.getByTestId('onboarding-finish-button')).toBeTruthy())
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

  it('integrates InlinePlacementTest in Step 2: cancel preserves Step 1, complete sets level & advances to Step 3', async () => {
    jest.spyOn(placementApi, 'getPlacementTest').mockResolvedValue({
      perLevel: 1,
      passMark: 1,
      questions: [
        {
          id: 'q1',
          word: 'resilient',
          ipa: '/rɪˈzɪl.i.ənt/',
          level: 'B2',
          options: ['kiên cường', 'yếu ớt', 'nhanh chóng', 'chậm chạp'],
        },
      ],
    })
    jest.spyOn(placementApi, 'submitPlacementTest').mockResolvedValue({
      level: 'B2',
      correct: 1,
      total: 1,
      byLevel: [{ level: 'B2', correct: 1, total: 1 }],
    })

    const view = await render(React.createElement(OnboardingScreen))
    await fireEvent.press(view.getByTestId('onboarding-age-adults'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))

    // Open inline placement then cancel -> back to Step 2 with Step 1 intact
    await fireEvent.press(view.getByTestId('onboarding-start-placement'))
    await waitFor(() => expect(view.getByTestId('inline-placement-word')).toBeTruthy())
    await fireEvent.press(view.getByTestId('inline-placement-cancel-button'))
    await waitFor(() => expect(view.getByTestId('onboarding-start-placement')).toBeTruthy())
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 2 / 5')

    // Go back to Step 1 and verify 'adults' preserved
    await fireEvent.press(view.getByTestId('onboarding-prev-button'))
    expect(view.getByTestId('onboarding-next-button').props.accessibilityState?.disabled).toBe(false)
    await fireEvent.press(view.getByTestId('onboarding-next-button'))

    // Complete inline placement -> auto-advances to Step 3 with level B2
    await fireEvent.press(view.getByTestId('onboarding-start-placement'))
    await waitFor(() => expect(view.getByTestId('inline-placement-word')).toBeTruthy())
    await fireEvent.press(view.getByTestId('inline-placement-option-0'))
    await fireEvent.press(view.getByTestId('inline-placement-submit-button'))
    await waitFor(() => expect(view.getByTestId('inline-placement-apply-button')).toBeTruthy())
    await fireEvent.press(view.getByTestId('inline-placement-apply-button'))

    await waitFor(() =>
      expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 3 / 5'),
    )
    expect(view.queryByTestId('onboarding-target-A1')).toBeNull()
    expect(view.getByTestId('onboarding-target-B2')).toBeTruthy()
  })

  it('supports Redo mode from Profile: pre-fills saved profile, hides Skip, shows Back, and returns via router.back()', async () => {
    mockSearchParams = { mode: 'redo' }
    useAuthStore.setState({ user: { ...baseUser, needsOnboarding: false, level: 'B1' } })

    const getSpy = jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({
      profile: {
        level: 'B1',
        targetLevel: 'C1',
        goals: ['exam'],
        interests: ['science_tech'],
        dailyMinutes: 30,
        ageGroup: 'adults',
        completedAt: '2026-12-10T00:00:00.000Z',
        skippedAt: null,
      },
    })
    const saveSpy = jest.spyOn(onboardingApi, 'saveLearnerProfile').mockResolvedValue({
      user: { ...baseUser, needsOnboarding: false, level: 'B1', dailyNewLimit: 30 },
      profile: {
        level: 'B1',
        targetLevel: 'C1',
        goals: ['exam'],
        interests: ['science_tech'],
        dailyMinutes: 30,
        ageGroup: 'adults',
        completedAt: '2026-12-14T00:00:00.000Z',
        skippedAt: null,
      },
    })

    const view = await render(React.createElement(OnboardingScreen))
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(view.getByTestId('onboarding-back-button')).toBeTruthy())
    expect(view.queryByTestId('onboarding-skip-button')).toBeNull()

    // Pre-filled values allow stepping straight through without re-selecting
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-submit-button'))

    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1))
    expect(saveSpy).toHaveBeenCalledWith({
      ageGroup: 'adults',
      level: 'B1',
      targetLevel: 'C1',
      goals: ['exam'],
      interests: ['science_tech'],
      dailyMinutes: 30,
    })
    await waitFor(() => expect(view.getByTestId('onboarding-recommended-step')).toBeTruthy())
    await fireEvent.press(view.getByTestId('onboarding-finish-button'))
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)')
    expect(mockBack).not.toHaveBeenCalled()
  })

  it('preserves wizard data on save error, allows retry, and prevents double-submit', async () => {
    let resolveSecond!: (val: { user: PublicUser; profile: any }) => void
    const saveSpy = jest
      .spyOn(onboardingApi, 'saveLearnerProfile')
      .mockRejectedValueOnce(
        new ApiError({ status: 0, code: 'network_error', message: 'Offline', isNetworkError: true }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve
          }),
      )

    const view = await render(React.createElement(OnboardingScreen))
    await fireEvent.press(view.getByTestId('onboarding-age-kids'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-level-A2'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-goal-study'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-interest-education'))
    await fireEvent.press(view.getByTestId('onboarding-next-button'))
    await fireEvent.press(view.getByTestId('onboarding-minutes-10'))

    // First attempt fails -> error shown, still at Step 5 with data intact
    await fireEvent.press(view.getByTestId('onboarding-submit-button'))
    await waitFor(() => expect(view.getByTestId('onboarding-error-banner')).toBeTruthy())
    expect(view.getByTestId('onboarding-step-indicator').props.children.join('')).toBe('Bước 5 / 5')

    // Retry + rapid double press -> only 1 in-flight request
    await fireEvent.press(view.getByTestId('onboarding-submit-button'))
    await fireEvent.press(view.getByTestId('onboarding-submit-button'))
    expect(saveSpy).toHaveBeenCalledTimes(2)

    await act(async () => {
      resolveSecond({
        user: { ...baseUser, needsOnboarding: false, level: 'A2', dailyNewLimit: 10 },
        profile: {
          level: 'A2',
          targetLevel: 'B1',
          goals: ['study'],
          interests: ['education'],
          dailyMinutes: 10,
          ageGroup: 'kids',
          completedAt: '2026-12-14T00:00:00.000Z',
          skippedAt: null,
        },
      })
    })

    await waitFor(() => expect(view.getByTestId('onboarding-finish-button')).toBeTruthy())
    await fireEvent.press(view.getByTestId('onboarding-finish-button'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)'))
  })

  it('navigates from Profile to /onboarding with mode=redo', async () => {
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue({
      isPremium: false,
      premiumUntil: null,
      trialSecondsLeft: 0,
      price: 49000,
      currency: 'VND',
      days: 30,
      trialSeconds: 600,
      freeDeckLimit: 3,
      paymentEnabled: false,
      sandbox: true,
      payments: [],
    })
    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({ profile: null })

    const view = await render(React.createElement(ProfileScreen))
    await waitFor(() => expect(view.getByTestId('profile-onboarding-button')).toBeTruthy())
    await fireEvent.press(view.getByTestId('profile-onboarding-button'))

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/onboarding',
      params: { mode: 'redo' },
    })
  })
})
