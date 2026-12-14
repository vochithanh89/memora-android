import { fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { dashboardApi } from '@/api/dashboard.api'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { profileApi } from '@/api/profile.api'
import { statsApi } from '@/api/stats.api'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type {
  ForgettingCurveResponse,
  OverviewStats,
  StatsRangeDays,
  TimelineResponse,
} from '@/types/stats'
import HomeDashboardScreen from '../../app/(tabs)/index'
import ProfileScreen from '../../app/(tabs)/profile'
import AnalyticsScreen from '../../app/analytics'

const mockPush = jest.fn()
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

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mockReact = require('react')
  return {
    useRouter: () => ({ push: mockPush, replace: jest.fn(), back: mockBack }),
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

jest.mock('react-native-svg', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactLib = require('react')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View, Text } = require('react-native')
  const wrap = (name: string) => {
    const Comp = ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) =>
      ReactLib.createElement(View, { accessibilityLabel: name, ...props }, children)
    Comp.displayName = name
    return Comp
  }
  return {
    __esModule: true,
    default: wrap('Svg'),
    Svg: wrap('Svg'),
    Line: wrap('SvgLine'),
    Rect: wrap('SvgRect'),
    Circle: wrap('SvgCircle'),
    Polygon: wrap('SvgPolygon'),
    Polyline: wrap('SvgPolyline'),
    Path: wrap('SvgPath'),
    G: wrap('SvgG'),
    Defs: wrap('SvgDefs'),
    ClipPath: wrap('SvgClipPath'),
    Text: ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) =>
      ReactLib.createElement(Text, props, children),
  }
})

const freeTrialUser: PublicUser = {
  id: 'user-1',
  email: 'learner@example.com',
  name: 'Minh Anh',
  timezone: 'Asia/Ho_Chi_Minh',
  level: 'B1',
  dailyNewLimit: 20,
  role: 'user',
  isPremium: false,
  premiumUntil: null,
  trialSecondsLeft: 300,
  needsOnboarding: false,
  hasPassword: true,
  googleLinked: false,
}

const sampleOverview: OverviewStats = {
  deckCount: 4,
  totalCards: 80,
  learned: 32,
  mastered: 20,
  new: 48,
  due: 7,
  totalReviews: 140,
  reviewsToday: 14,
  accuracy: 0.85,
  streakDays: 6,
}

function makeTimeline(days: StatsRangeDays): TimelineResponse {
  return {
    days: Array.from({ length: days }, (_, i) => ({
      date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
      reviews: i === 0 ? 10 : 2,
      recalled: i === 0 ? 8 : 2,
      newCards: 1,
    })),
  }
}

const sampleCurve: ForgettingCurveResponse = {
  buckets: [
    { label: 'Trong ngày', fromDays: 0, toDays: 1, reviews: 10, recallRate: 0.9 },
    { label: '1 ngày', fromDays: 1, toDays: 2, reviews: 5, recallRate: 0.8 },
    { label: '2–3 ngày', fromDays: 2, toDays: 4, reviews: 0, recallRate: null },
    { label: '4–7 ngày', fromDays: 4, toDays: 8, reviews: 0, recallRate: null },
    { label: '1–2 tuần', fromDays: 8, toDays: 15, reviews: 0, recallRate: null },
    { label: '2–4 tuần', fromDays: 15, toDays: 31, reviews: 0, recallRate: null },
    { label: 'Trên 1 tháng', fromDays: 31, toDays: null, reviews: 0, recallRate: null },
  ],
}

describe('AnalyticsScreen & Navigation', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockPush.mockReset()
    mockBack.mockReset()
    mockColorScheme = 'light'
    useAuthStore.setState({ user: freeTrialUser, isAuthenticated: true, isInitialized: true })
  })

  it('1, 2, 5. Loads overview and charts (including Free user with active Trial) and switches 7/30/90 days', async () => {
    const overviewSpy = jest.spyOn(statsApi, 'getOverview').mockResolvedValue(sampleOverview)
    const timelineSpy = jest
      .spyOn(statsApi, 'getTimeline')
      .mockImplementation((d) => Promise.resolve(makeTimeline(d)))
    const curveSpy = jest
      .spyOn(statsApi, 'getForgettingCurve')
      .mockResolvedValue(sampleCurve)

    const { getByTestId } = await render(<AnalyticsScreen />)

    await waitFor(() => {
      expect(getByTestId('analytics-overview-grid')).toBeTruthy()
      expect(getByTestId('timeline-chart')).toBeTruthy()
      expect(getByTestId('forgetting-curve-chart')).toBeTruthy()
    })

    expect(getByTestId('analytics-overview-decks').props.children).toBe('4')
    expect(getByTestId('analytics-overview-cards').props.children).toBe('80')
    expect(getByTestId('analytics-overview-learned').props.children).toBe('32')
    expect(getByTestId('analytics-overview-mastered').props.children).toBe('20')
    expect(getByTestId('analytics-overview-new').props.children).toBe('48')
    expect(getByTestId('analytics-overview-due').props.children).toBe('7')
    expect(getByTestId('analytics-overview-today').props.children).toBe('14')
    expect(getByTestId('analytics-overview-accuracy').props.children).toBe('85%')
    expect(getByTestId('analytics-overview-streak')).toBeTruthy()
    expect(timelineSpy).toHaveBeenCalledWith(30)
    expect(curveSpy).toHaveBeenCalledWith(30)

    fireEvent.press(getByTestId('analytics-range-7'))
    await waitFor(() => expect(timelineSpy).toHaveBeenCalledWith(7))
    expect(curveSpy).toHaveBeenCalledWith(7)

    fireEvent.press(getByTestId('analytics-range-90'))
    await waitFor(() => expect(timelineSpy).toHaveBeenCalledWith(90))
    expect(curveSpy).toHaveBeenCalledWith(90)
    expect(overviewSpy).toHaveBeenCalledTimes(1)
  })

  it('3 & 4. Shows Overview + Premium Gate on 402 and navigates to upgrade', async () => {
    const premiumErr = new ApiError({
      status: 402,
      code: 'premium_required',
      message: 'This feature requires Memora Premium',
    })

    jest.spyOn(statsApi, 'getOverview').mockResolvedValue(sampleOverview)
    jest.spyOn(statsApi, 'getTimeline').mockRejectedValue(premiumErr)
    jest.spyOn(statsApi, 'getForgettingCurve').mockRejectedValue(premiumErr)

    const { getByTestId, queryByTestId } = await render(<AnalyticsScreen />)

    await waitFor(() => {
      expect(getByTestId('analytics-overview-grid')).toBeTruthy()
      expect(getByTestId('analytics-premium-gate')).toBeTruthy()
    })

    expect(queryByTestId('analytics-charts-error')).toBeNull()

    fireEvent.press(getByTestId('analytics-upgrade-button'))
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/profile')
  })

  it('6. Displays "Chưa có dữ liệu" when overview.accuracy is null', async () => {
    jest
      .spyOn(statsApi, 'getOverview')
      .mockResolvedValue({ ...sampleOverview, totalReviews: 0, accuracy: null })
    jest.spyOn(statsApi, 'getTimeline').mockResolvedValue(makeTimeline(30))
    jest.spyOn(statsApi, 'getForgettingCurve').mockResolvedValue(sampleCurve)

    const { getByTestId } = await render(<AnalyticsScreen />)

    await waitFor(() => {
      expect(getByTestId('analytics-overview-accuracy').props.children).toBe('Chưa có dữ liệu')
    })
  })

  it('7 & 11. Handles Loading, Empty, Error, and Retry cleanly without crash', async () => {
    const netErr = new ApiError({
      status: 0,
      code: 'network_error',
      message: 'Không có kết nối mạng.',
      isNetworkError: true,
    })

    let rejectTimeline!: (err: unknown) => void
    let rejectCurve!: (err: unknown) => void
    const pendingTimeline = new Promise<TimelineResponse>((_, rej) => {
      rejectTimeline = rej
    })
    const pendingCurve = new Promise<ForgettingCurveResponse>((_, rej) => {
      rejectCurve = rej
    })

    jest.spyOn(statsApi, 'getOverview').mockResolvedValue(sampleOverview)
    jest
      .spyOn(statsApi, 'getTimeline')
      .mockReturnValueOnce(pendingTimeline)
      .mockResolvedValueOnce({
        days: [{ date: '2026-12-12', reviews: 0, recalled: 0, newCards: 0 }],
      })
    jest
      .spyOn(statsApi, 'getForgettingCurve')
      .mockReturnValueOnce(pendingCurve)
      .mockResolvedValueOnce({
        buckets: sampleCurve.buckets.map((b) => ({ ...b, reviews: 0, recallRate: null })),
      })

    const { getByTestId } = await render(<AnalyticsScreen />)

    expect(getByTestId('analytics-charts-loading')).toBeTruthy()

    rejectTimeline(netErr)
    rejectCurve(netErr)

    await waitFor(() => {
      expect(getByTestId('analytics-overview-grid')).toBeTruthy()
      expect(getByTestId('analytics-charts-error')).toBeTruthy()
    })

    fireEvent.press(getByTestId('analytics-charts-retry'))

    await waitFor(() => {
      expect(getByTestId('analytics-charts-empty')).toBeTruthy()
    })
  })

  it('8. Navigates from Dashboard to /analytics', async () => {
    jest.spyOn(dashboardApi, 'fetchDashboard').mockResolvedValue({
      stats: sampleOverview,
      recentDecks: [],
      recommendedDecks: [],
    })

    const { getByTestId } = await render(<HomeDashboardScreen />)

    await waitFor(() => {
      expect(getByTestId('dashboard-analytics-button')).toBeTruthy()
    })

    fireEvent.press(getByTestId('dashboard-analytics-button'))
    expect(mockPush).toHaveBeenCalledWith('/analytics')
  })

  it('9. Navigates from Profile to /analytics', async () => {
    jest.spyOn(onboardingApi, 'getLearnerProfile').mockResolvedValue({
      profile: {
        level: 'B1',
        targetLevel: 'B2',
        goals: [],
        dailyMinutes: 10,
        interests: [],
        ageGroup: null,
        completedAt: null,
        skippedAt: null,
      },
    })
    jest.spyOn(profileApi, 'getBillingPlan').mockResolvedValue({
      isPremium: false,
      premiumUntil: null,
      trialSecondsLeft: 300,
      price: 99000,
      currency: 'VND',
      days: 30,
      trialSeconds: 600,
      freeDeckLimit: 3,
      paymentEnabled: false,
      sandbox: true,
      payments: [],
    })

    const { getByTestId } = await render(<ProfileScreen />)

    await waitFor(() => {
      expect(getByTestId('profile-analytics-button')).toBeTruthy()
    })

    fireEvent.press(getByTestId('profile-analytics-button'))
    expect(mockPush).toHaveBeenCalledWith('/analytics')
  })

  it('10. Renders cleanly in Light and Dark Mode', async () => {
    jest.spyOn(statsApi, 'getOverview').mockResolvedValue(sampleOverview)
    jest.spyOn(statsApi, 'getTimeline').mockResolvedValue(makeTimeline(30))
    jest.spyOn(statsApi, 'getForgettingCurve').mockResolvedValue(sampleCurve)

    mockColorScheme = 'light'
    const light = await render(<AnalyticsScreen />)
    await waitFor(() => expect(light.getByTestId('timeline-chart')).toBeTruthy())

    mockColorScheme = 'dark'
    const dark = await render(<AnalyticsScreen />)
    await waitFor(() => expect(dark.getByTestId('timeline-chart')).toBeTruthy())
  })
})
