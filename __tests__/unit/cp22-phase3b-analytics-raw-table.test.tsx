import { fireEvent, render, waitFor, within } from '@testing-library/react-native'
import React from 'react'
import { ApiError } from '@/api/errors'
import { statsApi } from '@/api/stats.api'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { ForgettingCurveResponse, OverviewStats, TimelineResponse } from '@/types/stats'
import AnalyticsScreen from '../../app/analytics'

const mockBack = jest.fn()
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

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack }),
}))

const sampleUser: PublicUser = {
  id: 'user-1',
  email: 'learner@example.com',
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
}

const sampleOverview: OverviewStats = {
  deckCount: 2,
  totalCards: 20,
  learned: 10,
  mastered: 5,
  new: 10,
  due: 4,
  totalReviews: 30,
  reviewsToday: 6,
  accuracy: 0.85,
  streakDays: 3,
}

const sampleTimeline30: TimelineResponse = {
  days: [
    { date: '2026-12-01', reviews: 5, recalled: 4, newCards: 2 },
    { date: '2026-12-02', reviews: 0, recalled: 0, newCards: 0 },
    { date: '2026-12-05', reviews: 10, recalled: 8, newCards: 3 },
  ],
}

const sampleTimeline7: TimelineResponse = {
  days: [{ date: '2026-12-10', reviews: 4, recalled: 3, newCards: 1 }],
}

const sampleCurve: ForgettingCurveResponse = {
  buckets: [
    { label: 'Trong ngày', fromDays: 0, toDays: 1, reviews: 12, recallRate: 0.916 },
    { label: '1–3 ngày', fromDays: 1, toDays: 3, reviews: 0, recallRate: null },
  ],
}

describe('CP22.3B — W-12 Analytics Raw Data Table', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockBack.mockClear()
    mockColorScheme = 'light'
    useAuthStore.setState({
      user: sampleUser,
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })
  })

  it('1, 2, 3, 4, 5, 6, 7. toggles raw data tables without refetching, filters 0-review days, reverses order, and renders — for null recallRate', async () => {
    jest.spyOn(statsApi, 'getOverview').mockResolvedValue(sampleOverview)
    const timelineSpy = jest.spyOn(statsApi, 'getTimeline').mockResolvedValue(sampleTimeline30)
    const curveSpy = jest.spyOn(statsApi, 'getForgettingCurve').mockResolvedValue(sampleCurve)

    const view = await render(React.createElement(AnalyticsScreen))

    await waitFor(() => expect(view.getByTestId('analytics-raw-toggle')).toBeTruthy())
    expect(view.queryByTestId('analytics-raw-data-tables')).toBeNull()
    expect(view.getByText('Xem bảng số liệu')).toBeTruthy()
    expect(timelineSpy).toHaveBeenCalledTimes(1)
    expect(curveSpy).toHaveBeenCalledTimes(1)

    // Open raw tables
    await fireEvent.press(view.getByTestId('analytics-raw-toggle'))
    expect(view.getByTestId('analytics-raw-data-tables')).toBeTruthy()
    expect(view.getByTestId('analytics-raw-timeline-card')).toBeTruthy()
    expect(view.getByTestId('analytics-raw-forgetting-card')).toBeTruthy()
    expect(view.getByText('Ẩn bảng số liệu')).toBeTruthy()

    // Does NOT refetch APIs on toggle
    expect(timelineSpy).toHaveBeenCalledTimes(1)
    expect(curveSpy).toHaveBeenCalledTimes(1)

    // Day with reviews = 0 must NOT be rendered
    expect(view.queryByTestId('analytics-raw-timeline-row-2026-12-02')).toBeNull()
    expect(view.getByTestId('analytics-raw-timeline-row-2026-12-05')).toBeTruthy()
    expect(view.getByTestId('analytics-raw-timeline-row-2026-12-01')).toBeTruthy()

    // Newest date comes first in rendered tree & DD/MM + % formatting
    const timelineCard = within(view.getByTestId('analytics-raw-timeline-card'))
    const rows = view.getAllByTestId(/^analytics-raw-timeline-row-/)
    expect(rows.map((r) => r.props.testID)).toEqual([
      'analytics-raw-timeline-row-2026-12-05',
      'analytics-raw-timeline-row-2026-12-01',
    ])
    expect(timelineCard.getByText('05/12')).toBeTruthy()
    expect(timelineCard.getByText('01/12')).toBeTruthy()
    expect(timelineCard.getAllByText('80%')).toHaveLength(2)

    // Forgetting curve null recallRate renders '—' and non-null renders rounded %
    const forgettingCard = within(view.getByTestId('analytics-raw-forgetting-card'))
    expect(forgettingCard.getByText('Trong ngày')).toBeTruthy()
    expect(forgettingCard.getByText('92%')).toBeTruthy()
    expect(forgettingCard.getByText('1–3 ngày')).toBeTruthy()
    expect(forgettingCard.getByText('—')).toBeTruthy()

    // Close raw tables -> still no extra API calls
    await fireEvent.press(view.getByTestId('analytics-raw-toggle'))
    expect(view.queryByTestId('analytics-raw-data-tables')).toBeNull()
    expect(view.getByText('Xem bảng số liệu')).toBeTruthy()
    expect(timelineSpy).toHaveBeenCalledTimes(1)
    expect(curveSpy).toHaveBeenCalledTimes(1)
  })

  it('8. updates raw data tables when changing range (30 -> 7 days)', async () => {
    jest.spyOn(statsApi, 'getOverview').mockResolvedValue(sampleOverview)
    jest
      .spyOn(statsApi, 'getTimeline')
      .mockResolvedValueOnce(sampleTimeline30)
      .mockResolvedValueOnce(sampleTimeline7)
    jest.spyOn(statsApi, 'getForgettingCurve').mockResolvedValue(sampleCurve)

    const view = await render(React.createElement(AnalyticsScreen))
    await waitFor(() => expect(view.getByTestId('analytics-raw-toggle')).toBeTruthy())
    await fireEvent.press(view.getByTestId('analytics-raw-toggle'))
    expect(view.getByTestId('analytics-raw-timeline-row-2026-12-05')).toBeTruthy()

    await fireEvent.press(view.getByTestId('analytics-range-7'))
    await waitFor(() =>
      expect(view.getByTestId('analytics-raw-timeline-row-2026-12-10')).toBeTruthy(),
    )
    expect(view.queryByTestId('analytics-raw-timeline-row-2026-12-05')).toBeNull()
    expect(view.getByText('10/12')).toBeTruthy()
  })

  it('9. hides toggle when Premium gate (402) or Empty State is active', async () => {
    jest.spyOn(statsApi, 'getOverview').mockResolvedValue(sampleOverview)
    jest
      .spyOn(statsApi, 'getTimeline')
      .mockRejectedValueOnce(new ApiError({ status: 402, code: 'premium_required', message: 'Premium' }))
      .mockResolvedValueOnce({ days: [{ date: '2026-12-01', reviews: 0, recalled: 0, newCards: 0 }] })
    jest
      .spyOn(statsApi, 'getForgettingCurve')
      .mockRejectedValueOnce(new ApiError({ status: 402, code: 'premium_required', message: 'Premium' }))
      .mockResolvedValueOnce({ buckets: [{ label: 'Trong ngày', fromDays: 0, toDays: 1, reviews: 0, recallRate: null }] })

    const view1 = await render(React.createElement(AnalyticsScreen))
    await waitFor(() => expect(view1.getByTestId('analytics-premium-gate')).toBeTruthy())
    expect(view1.queryByTestId('analytics-raw-toggle')).toBeNull()
    await view1.unmount()

    const view2 = await render(React.createElement(AnalyticsScreen))
    await waitFor(() => expect(view2.getByTestId('analytics-charts-empty')).toBeTruthy())
    expect(view2.queryByTestId('analytics-raw-toggle')).toBeNull()
    await view2.unmount()
  })

  it('10. renders cleanly in Dark Mode', async () => {
    mockColorScheme = 'dark'
    jest.spyOn(statsApi, 'getOverview').mockResolvedValue(sampleOverview)
    jest.spyOn(statsApi, 'getTimeline').mockResolvedValue(sampleTimeline30)
    jest.spyOn(statsApi, 'getForgettingCurve').mockResolvedValue(sampleCurve)

    const view = await render(React.createElement(AnalyticsScreen))
    await waitFor(() => expect(view.getByTestId('analytics-raw-toggle')).toBeTruthy())
    await fireEvent.press(view.getByTestId('analytics-raw-toggle'))
    expect(view.getByTestId('analytics-raw-data-tables')).toBeTruthy()
  })
})
