import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { AppState } from 'react-native'
import { dashboardApi } from '@/api/dashboard.api'
import { resolvePremiumSummary } from '@/features/profile/constants'
import {
  formatTrialCountdown,
  resetTrialCountdownManagerForTest,
} from '@/hooks/useTrialCountdown'
import { createTrialNoticeStorage, trialNoticeStorage } from '@/services/trial-notice-storage'
import { useAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { DashboardData } from '@/types/dashboard'
import HomeDashboardScreen from '../../app/(tabs)/index'

const mockPush = jest.fn()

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
    useRouter: () => ({ push: mockPush, replace: jest.fn() }),
    useFocusEffect: (cb: () => void) => {
      mockReact.useEffect(() => {
        cb()
      }, [cb])
    },
  }
})

const makeUser = (overrides: Partial<PublicUser> = {}): PublicUser => ({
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
  ...overrides,
})

const sampleDashboard: DashboardData = {
  stats: {
    deckCount: 1,
    totalCards: 10,
    learned: 5,
    mastered: 2,
    new: 5,
    due: 3,
    totalReviews: 12,
    reviewsToday: 4,
    accuracy: 0.8,
    streakDays: 2,
  },
  recentDecks: [],
  recommendedDecks: [],
  announcement: null,
}

describe('CP22.2B — Premium Trial Welcome Banner & Status', () => {
  const memoryStore = new Map<string, string>()

  beforeEach(() => {
    jest.restoreAllMocks()
    resetTrialCountdownManagerForTest()
    memoryStore.clear()
    mockPush.mockClear()

    jest.spyOn(dashboardApi, 'fetchDashboard').mockResolvedValue(sampleDashboard)
    jest.spyOn(trialNoticeStorage, 'hasDismissed').mockImplementation(async (userId) => {
      const raw = memoryStore.get('dismissed')
      if (!raw) return false
      return (JSON.parse(raw) as string[]).includes(userId)
    })
    jest.spyOn(trialNoticeStorage, 'dismiss').mockImplementation(async (userId) => {
      const raw = memoryStore.get('dismissed')
      const list = raw ? (JSON.parse(raw) as string[]) : []
      if (!list.includes(userId)) list.push(userId)
      memoryStore.set('dismissed', JSON.stringify(list))
    })

    useAuthStore.setState({
      user: makeUser(),
      isAuthenticated: true,
      sessionStatus: 'verified',
      isLoading: false,
      isInitialized: true,
    })
  })

  it('1. shows Welcome Banner and 10:00 remaining for new user with trialSecondsLeft = 600', async () => {
    const { getByTestId, getByText, unmount } = await render(<HomeDashboardScreen />)

    await waitFor(() => {
      expect(getByTestId('dashboard-trial-welcome-banner')).toBeTruthy()
    })
    expect(
      getByText('Chúc mừng! Bạn được trải nghiệm Premium miễn phí trong 10 phút.'),
    ).toBeTruthy()
    expect(getByText('Còn 10:00')).toBeTruthy()
    expect(getByText('Dùng thử · còn 10:00')).toBeTruthy()

    await unmount()
  })

  it('2. formats MM:SS accurately and re-syncs when heartbeat updates trialSecondsLeft', async () => {
    expect(formatTrialCountdown(600)).toBe('10:00')
    expect(formatTrialCountdown(582)).toBe('09:42')
    expect(formatTrialCountdown(65)).toBe('01:05')
    expect(formatTrialCountdown(9)).toBe('00:09')
    expect(formatTrialCountdown(0)).toBe('00:00')
    expect(formatTrialCountdown(-5)).toBe('00:00')

    useAuthStore.setState({ user: makeUser({ trialSecondsLeft: 582 }) })
    const { getByText, unmount } = await render(<HomeDashboardScreen />)

    await waitFor(() => {
      expect(getByText('Còn 09:42')).toBeTruthy()
      expect(getByText('Dùng thử · còn 09:42')).toBeTruthy()
    })

    await act(async () => {
      useAuthStore.setState({ user: makeUser({ trialSecondsLeft: 65 }) })
    })

    await waitFor(() => {
      expect(getByText('Còn 01:05')).toBeTruthy()
      expect(getByText('Dùng thử · còn 01:05')).toBeTruthy()
    })

    await unmount()
  })

  it('3, 4, 5, 9. hides banner on X press, stays hidden across re-render & re-mount, while keeping trial badge', async () => {
    useAuthStore.setState({ user: makeUser({ id: 'user-a', trialSecondsLeft: 480 }) })
    const first = await render(<HomeDashboardScreen />)

    await waitFor(() => {
      expect(first.getByTestId('dashboard-trial-welcome-banner')).toBeTruthy()
    })

    await fireEvent.press(first.getByTestId('dashboard-trial-welcome-dismiss'))
    expect(first.queryByTestId('dashboard-trial-welcome-banner')).toBeNull()
    expect(first.getByText('Dùng thử · còn 08:00')).toBeTruthy()

    // Re-render same instance
    await first.rerender(<HomeDashboardScreen />)
    expect(first.queryByTestId('dashboard-trial-welcome-banner')).toBeNull()
    expect(first.getByText('Dùng thử · còn 08:00')).toBeTruthy()
    await first.unmount()

    // Re-open Dashboard (fresh mount for same user)
    const reopened = await render(<HomeDashboardScreen />)
    await waitFor(() => {
      expect(reopened.getByText('Dùng thử · còn 08:00')).toBeTruthy()
    })
    expect(reopened.queryByTestId('dashboard-trial-welcome-banner')).toBeNull()
    await reopened.unmount()
  })

  it('6. shows Welcome Banner for a different user ID even after first user dismissed it', async () => {
    useAuthStore.setState({ user: makeUser({ id: 'user-a', trialSecondsLeft: 600 }) })
    const first = await render(<HomeDashboardScreen />)
    await waitFor(() => expect(first.getByTestId('dashboard-trial-welcome-banner')).toBeTruthy())
    await fireEvent.press(first.getByTestId('dashboard-trial-welcome-dismiss'))
    await first.unmount()

    // Switch to another user
    useAuthStore.setState({ user: makeUser({ id: 'user-b', trialSecondsLeft: 600 }) })
    const second = await render(<HomeDashboardScreen />)
    await waitFor(() => {
      expect(second.getByTestId('dashboard-trial-welcome-banner')).toBeTruthy()
    })
    await second.unmount()
  })

  it('7. hides banner and shows Miễn phí badge when trialSecondsLeft = 0', async () => {
    useAuthStore.setState({ user: makeUser({ trialSecondsLeft: 0 }) })
    const { getByText, queryByTestId, unmount } = await render(<HomeDashboardScreen />)

    await waitFor(() => {
      expect(getByText('Miễn phí')).toBeTruthy()
    })
    expect(queryByTestId('dashboard-trial-welcome-banner')).toBeNull()

    await unmount()
  })

  it('8. hides banner and shows Premium badge when isPremium = true', async () => {
    useAuthStore.setState({ user: makeUser({ isPremium: true, trialSecondsLeft: 0 }) })
    const { getByText, queryByTestId, unmount } = await render(<HomeDashboardScreen />)

    await waitFor(() => {
      expect(getByText('Premium')).toBeTruthy()
    })
    expect(queryByTestId('dashboard-trial-welcome-banner')).toBeNull()

    await unmount()
  })

  it('10. handles storage errors gracefully without crashing Dashboard or trialNoticeStorage', async () => {
    const failingAdapter = {
      read: jest.fn().mockRejectedValue(new Error('Disk read error')),
      write: jest.fn().mockRejectedValue(new Error('Disk write error')),
      remove: jest.fn().mockRejectedValue(new Error('Disk remove error')),
    }
    const safeStorage = createTrialNoticeStorage(failingAdapter)
    await expect(safeStorage.hasDismissed('u1')).resolves.toBe(false)
    await expect(safeStorage.dismiss('u1')).resolves.toBeUndefined()

    jest.spyOn(trialNoticeStorage, 'hasDismissed').mockRejectedValueOnce(new Error('Read error'))
    const { getByTestId, unmount } = await render(<HomeDashboardScreen />)
    await waitFor(() => {
      expect(getByTestId('dashboard-greeting')).toBeTruthy()
    })
    await unmount()
  })

  it('11. decrements every second when active, pauses in background, and switches to Miễn phí at 00:00', async () => {
    jest.useFakeTimers()
    let appStateListener: ((state: 'active' | 'background' | 'inactive') => void) | null = null
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, listener: (state: any) => void) => {
        appStateListener = listener
        return { remove: jest.fn() }
      })

    try {
      useAuthStore.setState({ user: makeUser({ trialSecondsLeft: 9 }) })
      const { getByText, queryByTestId, unmount } = await render(<HomeDashboardScreen />)

      await waitFor(() => {
        expect(getByText('Còn 00:09')).toBeTruthy()
        expect(getByText('Dùng thử · còn 00:09')).toBeTruthy()
      })

      await act(async () => {
        jest.advanceTimersByTime(1000)
      })
      expect(getByText('Còn 00:08')).toBeTruthy()

      // App goes to background: timer must pause and not consume seconds while inactive
      await act(async () => {
        appStateListener?.('background')
        jest.advanceTimersByTime(5000)
      })
      expect(getByText('Còn 00:08')).toBeTruthy()

      // App returns to active: resumes from 00:08 and counts down to 00:00
      await act(async () => {
        appStateListener?.('active')
        jest.advanceTimersByTime(8000)
      })
      expect(getByText('Miễn phí')).toBeTruthy()
      expect(queryByTestId('dashboard-trial-welcome-banner')).toBeNull()

      await unmount()
    } finally {
      jest.useRealTimers()
    }
  })

  it('12. isolates countdown across logout/account switch and formats Profile summary in MM:SS', async () => {
    jest.useFakeTimers()
    try {
      useAuthStore.setState({ user: makeUser({ id: 'user-1', trialSecondsLeft: 582 }) })
      const { getByText, unmount } = await render(<HomeDashboardScreen />)

      await waitFor(() => {
        expect(getByText('Còn 09:42')).toBeTruthy()
      })

      const profileSummary = resolvePremiumSummary(
        makeUser({ id: 'user-1', trialSecondsLeft: 582 }),
        null,
        582,
      )
      expect(profileSummary.detail).toBe('Còn 09:42 sử dụng tính năng Premium.')

      // Logout clears user
      await act(async () => {
        useAuthStore.setState({ user: null, isAuthenticated: false })
      })

      // Login as a different account
      await act(async () => {
        useAuthStore.setState({
          user: makeUser({ id: 'user-2', trialSecondsLeft: 65 }),
          isAuthenticated: true,
        })
      })

      await waitFor(() => {
        expect(getByText('Còn 01:05')).toBeTruthy()
      })

      await unmount()
    } finally {
      jest.useRealTimers()
    }
  })
})
