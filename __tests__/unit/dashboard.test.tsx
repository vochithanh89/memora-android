import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import type { ApiClient } from '@/api/client'
import { createDashboardApi, dashboardApi } from '@/api/dashboard.api'
import { ApiError } from '@/api/errors'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { DashboardData } from '@/types/dashboard'
import HomeDashboardScreen from '../../app/(tabs)/index'

const mockPush = jest.fn()
const mockToggleColorScheme = jest.fn()

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'View',
  SafeAreaProvider: 'View',
}))

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: 'light',
    toggleColorScheme: mockToggleColorScheme,
  }),
}))

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockReact = require('react')
  return {
    useRouter: () => ({ push: mockPush, replace: jest.fn() }),
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

const mockUser: PublicUser = {
  id: '00000000-0000-0000-0000-000000000001',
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

const sampleDashboard: DashboardData = {
  stats: {
    deckCount: 2,
    totalCards: 40,
    learned: 15,
    mastered: 10,
    new: 25,
    due: 5,
    totalReviews: 50,
    reviewsToday: 8,
    accuracy: 0.84,
    streakDays: 4,
  },
  recentDecks: [
    {
      id: 'd1',
      title: 'IELTS Core',
      description: 'Academic words',
      language: 'en',
      cardCount: 25,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-08T00:00:00Z',
      progress: { new: 10, learning: 5, mastered: 10, due: 5 },
    },
  ],
  recommendedDecks: [
    {
      id: 'l1',
      slug: 'b1-work',
      title: 'B1 Business English',
      description: 'Essential office vocabulary',
      level: 'B1',
      topic: 'work',
      interests: ['work_business'],
      ageGroups: ['adults'],
      language: 'en',
      cardCount: 30,
      addedDeckId: null,
    },
  ],
}

describe('Dashboard API & HomeDashboardScreen', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockPush.mockClear()
    mockToggleColorScheme.mockClear()
    useAuthStore.setState({
      user: mockUser,
      isAuthenticated: true,
      isInitialized: true,
    })
  })

  it('calls overview, recent decks, and recommended library endpoints via dashboardApi', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce(sampleDashboard.stats)
      .mockResolvedValueOnce({ items: sampleDashboard.recentDecks, total: 1, page: 1, limit: 3 })
      .mockResolvedValueOnce({ items: sampleDashboard.recommendedDecks })

    const api = createDashboardApi({ get } as unknown as ApiClient)
    const result = await api.fetchDashboard()

    expect(get).toHaveBeenCalledWith('/v1/stats/overview')
    expect(get).toHaveBeenCalledWith('/v1/decks?limit=3&sort=updated')
    expect(get).toHaveBeenCalledWith('/v1/library/recommended?limit=3')
    expect(result).toEqual(sampleDashboard)
  })

  it('shows loading skeleton while fetching and renders stats, recent decks, and recommendations', async () => {
    let resolveFetch!: (data: DashboardData) => void
    jest.spyOn(dashboardApi, 'fetchDashboard').mockImplementation(
      () =>
        new Promise<DashboardData>((resolve) => {
          resolveFetch = resolve
        }),
    )

    const { getByTestId, queryByTestId } = await render(React.createElement(HomeDashboardScreen))
    expect(getByTestId('dashboard-loading')).toBeTruthy()
    expect(getByTestId('dashboard-greeting').props.children).toEqual([
      'Xin chào, ',
      'Minh Anh',
      '!',
    ])

    resolveFetch(sampleDashboard)

    await waitFor(() => {
      expect(queryByTestId('dashboard-loading')).toBeNull()
      expect(getByTestId('dashboard-due-banner')).toBeTruthy()
      expect(getByTestId('dashboard-stats-grid')).toBeTruthy()
      expect(getByTestId('dashboard-progress-bar')).toBeTruthy()
      expect(getByTestId('dashboard-recent-decks')).toBeTruthy()
      expect(getByTestId('dashboard-recommended')).toBeTruthy()
    })
  })

  it('renders empty state when user has no decks', async () => {
    jest.spyOn(dashboardApi, 'fetchDashboard').mockResolvedValueOnce({
      stats: {
        deckCount: 0,
        totalCards: 0,
        learned: 0,
        mastered: 0,
        new: 0,
        due: 0,
        totalReviews: 0,
        reviewsToday: 0,
        accuracy: null,
        streakDays: 0,
      },
      recentDecks: [],
      recommendedDecks: sampleDashboard.recommendedDecks,
    })

    const { getByTestId } = await render(React.createElement(HomeDashboardScreen))

    await waitFor(() => {
      expect(getByTestId('dashboard-empty-decks')).toBeTruthy()
    })
  })

  it('renders error state on failure and retries successfully', async () => {
    const fetchSpy = jest
      .spyOn(dashboardApi, 'fetchDashboard')
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: 'network_error',
          message: 'Unable to reach the server',
          isNetworkError: true,
        }),
      )
      .mockResolvedValueOnce(sampleDashboard)

    const { getByTestId } = await render(React.createElement(HomeDashboardScreen))

    await waitFor(() => {
      expect(getByTestId('dashboard-error')).toBeTruthy()
    })

    await fireEvent.press(getByTestId('dashboard-retry-button'))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2)
      expect(getByTestId('dashboard-stats-grid')).toBeTruthy()
    })
  })

  it('navigates via Quick Actions and toggles theme', async () => {
    jest.spyOn(dashboardApi, 'fetchDashboard').mockResolvedValueOnce(sampleDashboard)

    const { getByTestId } = await render(React.createElement(HomeDashboardScreen))

    await waitFor(() => {
      expect(getByTestId('quick-action-review')).toBeTruthy()
    })

    await fireEvent.press(getByTestId('quick-action-review'))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/review')

    await fireEvent.press(getByTestId('quick-action-decks'))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/decks')

    await fireEvent.press(getByTestId('quick-action-library'))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/library')

    await fireEvent.press(getByTestId('quick-action-profile'))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/profile')

    await fireEvent.press(getByTestId('dashboard-theme-toggle'))
    expect(mockToggleColorScheme).toHaveBeenCalledTimes(1)
  })

  it('uses high-contrast semantic primary/primary-foreground tokens on DueBanner review button and navigates to review', async () => {
    jest.spyOn(dashboardApi, 'fetchDashboard').mockResolvedValueOnce(sampleDashboard)

    const { getByTestId, getByText } = await render(React.createElement(HomeDashboardScreen))

    await waitFor(() => {
      expect(getByTestId('dashboard-due-review-button')).toBeTruthy()
    })

    const cta = getByTestId('dashboard-due-review-button')
    const ctaLabel = getByText('Ôn tập ngay')
    expect(cta.props.className).toContain('bg-primary')
    expect(ctaLabel.props.className).toContain('text-primary-foreground')

    await fireEvent.press(cta)
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/review')
  })
})
