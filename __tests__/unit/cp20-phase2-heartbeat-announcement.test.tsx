import { act, render, waitFor } from '@testing-library/react-native'
import React from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import type { ApiClient } from '@/api/client'
import { createDashboardApi, dashboardApi } from '@/api/dashboard.api'
import { ApiError } from '@/api/errors'
import { profileApi } from '@/api/profile.api'
import { TRIAL_HEARTBEAT_INTERVAL_MS, useTrialHeartbeat } from '@/hooks/useTrialHeartbeat'
import { useAuthStore } from '@/stores/auth.store'
import { useNetworkStore } from '@/stores/network.store'
import type { PublicUser } from '@/types/auth'
import type { DashboardData, PublicSettingsResponse } from '@/types/dashboard'
import type { TrialAccessResponse } from '@/types/profile'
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

function makeUser(overrides: Partial<PublicUser> = {}): PublicUser {
  return {
    id: 'user-1',
    email: 'learner@memora.app',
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
  }
}

function makeDashboardData(overrides: Partial<DashboardData> = {}): DashboardData {
  return {
    stats: {
      deckCount: 2,
      totalCards: 20,
      learned: 10,
      mastered: 5,
      new: 10,
      due: 3,
      totalReviews: 15,
      reviewsToday: 4,
      accuracy: 0.8,
      streakDays: 2,
    },
    recentDecks: [],
    recommendedDecks: [],
    announcement: null,
    ...overrides,
  }
}

function HeartbeatHarness() {
  useTrialHeartbeat()
  return null
}

describe('CP20 Phase 2 — Trial Heartbeat & Announcement Banner', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    jest.clearAllMocks()
    useNetworkStore.setState({ connectivity: 'online' })
    useAuthStore.setState({
      user: makeUser(),
      isAuthenticated: true,
      sessionStatus: 'verified',
      isInitialized: true,
      isLoading: false,
    })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  describe('Task A — useTrialHeartbeat', () => {
    let appStateListener: ((state: AppStateStatus) => void) | null = null
    const mockRemove = jest.fn()

    beforeEach(() => {
      jest.useFakeTimers()
      appStateListener = null
      Object.defineProperty(AppState, 'currentState', {
        configurable: true,
        value: 'active',
      })
      jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
        appStateListener = handler
        return { remove: mockRemove } as unknown as ReturnType<typeof AppState.addEventListener>
      })
    })

    it('1 & 2. Sends immediate heartbeat and repeats every 30s when eligible', async () => {
      const spy = jest
        .spyOn(profileApi, 'recordTrialHeartbeat')
        .mockResolvedValueOnce({ isPremium: false, premiumUntil: null, trialSecondsLeft: 570 })
        .mockResolvedValueOnce({ isPremium: false, premiumUntil: null, trialSecondsLeft: 540 })

      await render(<HeartbeatHarness />)
      await act(async () => {
        await Promise.resolve()
      })

      expect(spy).toHaveBeenCalledTimes(1)
      expect(useAuthStore.getState().user?.trialSecondsLeft).toBe(570)
      expect(useAuthStore.getState().user?.name).toBe('Minh Anh')

      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS)
        await Promise.resolve()
      })

      expect(spy).toHaveBeenCalledTimes(2)
      expect(useAuthStore.getState().user?.trialSecondsLeft).toBe(540)
    })

    it('3 & 4. Stops heartbeat in background and resumes when returning active', async () => {
      const spy = jest
        .spyOn(profileApi, 'recordTrialHeartbeat')
        .mockResolvedValue({ isPremium: false, premiumUntil: null, trialSecondsLeft: 570 })

      await render(<HeartbeatHarness />)
      await act(async () => {
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(1)

      await act(async () => {
        appStateListener?.('background')
      })

      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS * 2)
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(1)

      await act(async () => {
        appStateListener?.('active')
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(2)
    })

    it('5. Stops heartbeat immediately on logout', async () => {
      const spy = jest
        .spyOn(profileApi, 'recordTrialHeartbeat')
        .mockResolvedValue({ isPremium: false, premiumUntil: null, trialSecondsLeft: 570 })

      await render(<HeartbeatHarness />)
      await act(async () => {
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(1)

      await act(async () => {
        useAuthStore.setState({ isAuthenticated: false, user: null, sessionStatus: 'unauthenticated' })
      })

      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS * 2)
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(1)
    })

    it('6 & 7. Does not run for Premium users or when trialSecondsLeft is 0', async () => {
      const spy = jest.spyOn(profileApi, 'recordTrialHeartbeat')

      useAuthStore.setState({ user: makeUser({ isPremium: true, trialSecondsLeft: 600 }) })
      const view1 = await render(<HeartbeatHarness />)
      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS)
        await Promise.resolve()
      })
      expect(spy).not.toHaveBeenCalled()
      await view1.unmount()

      useAuthStore.setState({ user: makeUser({ isPremium: false, trialSecondsLeft: 0 }) })
      await render(<HeartbeatHarness />)
      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS)
        await Promise.resolve()
      })
      expect(spy).not.toHaveBeenCalled()
    })

    it('8. Skips heartbeat when offline and handles network errors silently', async () => {
      const spy = jest
        .spyOn(profileApi, 'recordTrialHeartbeat')
        .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Offline', isNetworkError: true }))

      useNetworkStore.setState({ connectivity: 'offline' })
      await render(<HeartbeatHarness />)
      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS)
        await Promise.resolve()
      })
      expect(spy).not.toHaveBeenCalled()

      await act(async () => {
        useNetworkStore.setState({ connectivity: 'online' })
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(1)
      expect(useAuthStore.getState().isAuthenticated).toBe(true)
    })

    it('9 & 10. Cleans up on unmount, ignores late responses, and prevents overlapping requests', async () => {
      let resolveReq!: (val: TrialAccessResponse) => void
      const spy = jest.spyOn(profileApi, 'recordTrialHeartbeat').mockImplementation(
        () =>
          new Promise<TrialAccessResponse>((resolve) => {
            resolveReq = resolve
          }),
      )

      const view = await render(<HeartbeatHarness />)
      expect(spy).toHaveBeenCalledTimes(1)

      // Advancing 30s while first request is still in-flight must NOT start a duplicate request
      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS)
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(1)

      await view.unmount()
      expect(mockRemove).toHaveBeenCalled()

      // Resolving after unmount must not mutate store state
      await act(async () => {
        resolveReq({ isPremium: false, premiumUntil: null, trialSecondsLeft: 123 })
        await Promise.resolve()
      })
      expect(useAuthStore.getState().user?.trialSecondsLeft).toBe(600)
    })

    it('11. Does not send heartbeat while needsOnboarding=true (onboarding or failed save), and starts immediately after Save/Skip sets needsOnboarding=false', async () => {
      const spy = jest
        .spyOn(profileApi, 'recordTrialHeartbeat')
        .mockResolvedValue({ isPremium: false, premiumUntil: null, trialSecondsLeft: 570 })

      useAuthStore.setState({ user: makeUser({ needsOnboarding: true, trialSecondsLeft: 600 }) })
      const view = await render(<HeartbeatHarness />)

      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS * 3)
        await Promise.resolve()
      })
      expect(spy).not.toHaveBeenCalled()

      // Save fails -> needsOnboarding remains true -> heartbeat remains inactive
      await act(async () => {
        useAuthStore.setState({ user: makeUser({ needsOnboarding: true, trialSecondsLeft: 600 }) })
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS)
        await Promise.resolve()
      })
      expect(spy).not.toHaveBeenCalled()

      // Save or Skip succeeds -> needsOnboarding becomes false -> heartbeat starts immediately
      await act(async () => {
        useAuthStore.setState({ user: makeUser({ needsOnboarding: false, trialSecondsLeft: 600 }) })
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(1)

      await act(async () => {
        jest.advanceTimersByTime(TRIAL_HEARTBEAT_INTERVAL_MS)
        await Promise.resolve()
      })
      expect(spy).toHaveBeenCalledTimes(2)
      await view.unmount()
    })
  })

  describe('Task B — Announcement Banner & Public Settings', () => {
    it('fetches /v1/settings/public cleanly and stays resilient if settings endpoint fails', async () => {
      const client = {
        get: jest.fn((path: string) => {
          if (path === '/v1/stats/overview') return Promise.resolve(makeDashboardData().stats)
          if (path.startsWith('/v1/decks')) return Promise.resolve({ items: [], total: 0, page: 1, limit: 3 })
          if (path.startsWith('/v1/library/recommended')) return Promise.resolve({ items: [] })
          if (path === '/v1/settings/public') return Promise.reject(new Error('Settings down'))
          return Promise.resolve({})
        }),
      } as unknown as ApiClient

      const api = createDashboardApi(client)
      const data = await api.fetchDashboard()
      expect(client.get).toHaveBeenCalledWith('/v1/settings/public', { skipAuth: true })
      expect(data.announcement).toBeUndefined()
      expect(data.stats.deckCount).toBe(2)
    })

    it('filters out inactive or empty announcements from /v1/settings/public', async () => {
      const makeClientWithSettings = (announcement: PublicSettingsResponse['announcement']) =>
        ({
          get: jest.fn((path: string) => {
            if (path === '/v1/stats/overview') return Promise.resolve(makeDashboardData().stats)
            if (path.startsWith('/v1/decks')) return Promise.resolve({ items: [], total: 0, page: 1, limit: 3 })
            if (path.startsWith('/v1/library/recommended')) return Promise.resolve({ items: [] })
            return Promise.resolve({
              premiumPriceVnd: 99000,
              premiumDays: 30,
              trialMinutes: 10,
              freeDeckLimit: 3,
              aiDailyLimit: 50,
              aiEnabled: true,
              announcement,
            })
          }),
        }) as unknown as ApiClient

      const inactive = await createDashboardApi(
        makeClientWithSettings({ active: false, message: 'Hidden', tone: 'info' }),
      ).fetchDashboard()
      expect(inactive.announcement).toBeUndefined()

      const emptyMsg = await createDashboardApi(
        makeClientWithSettings({ active: true, message: '   ', tone: 'warning' }),
      ).fetchDashboard()
      expect(emptyMsg.announcement).toBeUndefined()
    })

    it('1, 2, 5. Hides AnnouncementBanner when announcement is null, inactive, or empty', async () => {
      jest
        .spyOn(dashboardApi, 'fetchDashboard')
        .mockResolvedValueOnce(makeDashboardData({ announcement: null }))
        .mockResolvedValueOnce(
          makeDashboardData({ announcement: { active: false, message: 'Tắt', tone: 'info' } }),
        )
        .mockResolvedValueOnce(
          makeDashboardData({ announcement: { active: true, message: '   ', tone: 'warning' } }),
        )

      const view1 = await render(<HomeDashboardScreen />)
      await waitFor(() => expect(view1.getByTestId('dashboard-greeting')).toBeTruthy())
      expect(view1.queryByTestId('dashboard-announcement-banner')).toBeNull()
      await view1.unmount()

      const view2 = await render(<HomeDashboardScreen />)
      await waitFor(() => expect(view2.getByTestId('dashboard-greeting')).toBeTruthy())
      expect(view2.queryByTestId('dashboard-announcement-banner')).toBeNull()
      await view2.unmount()

      const view3 = await render(<HomeDashboardScreen />)
      await waitFor(() => expect(view3.getByTestId('dashboard-greeting')).toBeTruthy())
      expect(view3.queryByTestId('dashboard-announcement-banner')).toBeNull()
    })

    it('3, 4, 8. Renders info, warning, and long announcement messages cleanly', async () => {
      const longMessage =
        'Hệ thống sẽ bảo trì nâng cấp cơ sở dữ liệu vào lúc 23:00 hôm nay trong khoảng 15 phút. Vui lòng hoàn thành phiên ôn tập sớm.'
      jest
        .spyOn(dashboardApi, 'fetchDashboard')
        .mockResolvedValueOnce(
          makeDashboardData({
            announcement: { active: true, message: 'Chào mừng bản cập nhật mới!', tone: 'info' },
          }),
        )
        .mockResolvedValueOnce(
          makeDashboardData({
            announcement: { active: true, message: longMessage, tone: 'warning' },
          }),
        )

      const infoView = await render(<HomeDashboardScreen />)
      await waitFor(() => expect(infoView.getByTestId('dashboard-announcement-banner')).toBeTruthy())
      expect(infoView.getByTestId('dashboard-announcement-message').props.children).toBe(
        'Chào mừng bản cập nhật mới!',
      )
      await infoView.unmount()

      const warningView = await render(<HomeDashboardScreen />)
      await waitFor(() =>
        expect(warningView.getByTestId('dashboard-announcement-banner')).toBeTruthy(),
      )
      expect(warningView.getByTestId('dashboard-announcement-message').props.children).toBe(
        longMessage,
      )
    })

    it('6 & 7. Keeps Dashboard working if settings fetch fails or device is offline', async () => {
      useNetworkStore.setState({ connectivity: 'offline' })
      jest.spyOn(dashboardApi, 'fetchDashboard').mockResolvedValueOnce(makeDashboardData())

      const { getByTestId, queryByTestId } = await render(<HomeDashboardScreen />)
      await waitFor(() => expect(getByTestId('dashboard-greeting')).toBeTruthy())
      expect(queryByTestId('dashboard-announcement-banner')).toBeNull()
    })
  })
})
