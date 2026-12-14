import { ApiError } from '@/api/errors'
import { createSingleFlightRefresher } from '@/api/refresh'
import { resolveAuthRedirect } from '@/hooks/useAuthGuard'
import { offlineCache } from '@/services/offline-cache'
import type { TokenStorage } from '@/services/token-storage'
import { createAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'
import type { Deck } from '@/types/deck'

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSegments: () => ['(tabs)'],
}))

const userA: PublicUser = {
  id: 'user-a',
  email: 'a@example.com',
  name: 'User A',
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

const sampleDeck: Deck = {
  id: 'deck-1',
  title: 'Offline Auth Deck',
  description: null,
  language: 'en',
  cardCount: 1,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  progress: { new: 1, learning: 0, mastered: 0, due: 0 },
}

function createMockTokenStorage(initialAccess: string | null = 'acc-1', initialRefresh: string | null = 'ref-1'): TokenStorage {
  let access = initialAccess
  let refresh = initialRefresh

  return {
    getAccessToken: jest.fn(async () => access),
    getRefreshToken: jest.fn(async () => refresh),
    saveTokens: jest.fn(async (tokens) => {
      access = tokens.accessToken
      refresh = tokens.refreshToken
    }),
    updateTokens: jest.fn(async (tokens) => {
      access = tokens.accessToken
      refresh = tokens.refreshToken
    }),
    clearTokens: jest.fn(async () => {
      access = null
      refresh = null
    }),
  }
}

const networkErr = new ApiError({
  code: 'NETWORK_ERROR',
  message: 'Network request failed',
  status: 0,
  isNetworkError: true,
  isTimeout: false,
})

const timeoutErr = new ApiError({
  code: 'TIMEOUT',
  message: 'Request timed out',
  status: 0,
  isNetworkError: false,
  isTimeout: true,
})

const unauthorizedErr = new ApiError({
  code: 'UNAUTHORIZED',
  message: 'Invalid or revoked token',
  status: 401,
  isNetworkError: false,
  isTimeout: false,
})

describe('Auth Session Resilience Under Temporary Offline', () => {
  beforeEach(async () => {
    jest.clearAllMocks()
    await offlineCache.clearLastActiveUser()
    await offlineCache.clearUserCache('user-a')
    await offlineCache.clearUserCache('user-b')
  })

  it('1 & 2 & 9: keeps session, tokens, userId, and offline cache when initializeAuth hits network/timeout error', async () => {
    await offlineCache.saveLastActiveUser(userA)
    await offlineCache.saveDecks('user-a', [sampleDeck])

    const storage = createMockTokenStorage('acc-1', 'ref-1')
    const store = createAuthStore({
      storage,
      api: {
        login: jest.fn(),
        refresh: jest.fn(),
        logout: jest.fn(),
        getMe: jest.fn().mockRejectedValue(networkErr),
      },
    })

    await store.getState().initializeAuth()

    const state = store.getState()
    expect(state.isInitialized).toBe(true)
    expect(state.isAuthenticated).toBe(true)
    expect(state.sessionStatus).toBe('unverified')
    expect(state.user?.id).toBe('user-a')
    expect(storage.clearTokens).not.toHaveBeenCalled()
    expect(await storage.getAccessToken()).toBe('acc-1')
    expect(await storage.getRefreshToken()).toBe('ref-1')

    // Route guard must NOT redirect to Login
    expect(
      resolveAuthRedirect({
        isInitialized: state.isInitialized,
        isAuthenticated: state.isAuthenticated,
        segments: ['(tabs)'],
      }),
    ).toBeNull()

    // Offline cache remains accessible for userA
    const cached = await offlineCache.getDecks(state.user!.id)
    expect(cached.decks).toHaveLength(1)
  })

  it('3 & 4 & 6: refresh timeout/network error preserves tokens and allows retry when Backend returns', async () => {
    const storage = createMockTokenStorage('expired-acc', 'valid-ref')
    const onSessionExpired = jest.fn()
    const refreshFn = jest
      .fn()
      .mockRejectedValueOnce(timeoutErr)
      .mockRejectedValueOnce(networkErr)
      .mockResolvedValueOnce({ accessToken: 'new-acc', refreshToken: 'new-ref' })

    const refresher = createSingleFlightRefresher({
      storage,
      refreshFn,
      onSessionExpired,
    })

    // Timeout does NOT clear tokens or expire session
    expect(await refresher.refresh()).toBe(false)
    expect(storage.clearTokens).not.toHaveBeenCalled()
    expect(onSessionExpired).not.toHaveBeenCalled()
    expect(await storage.getRefreshToken()).toBe('valid-ref')

    // Network error does NOT clear tokens or logout
    expect(await refresher.refresh()).toBe(false)
    expect(storage.clearTokens).not.toHaveBeenCalled()
    expect(onSessionExpired).not.toHaveBeenCalled()

    // Backend comes back -> retry succeeds
    expect(await refresher.refresh()).toBe(true)
    expect(await storage.getAccessToken()).toBe('new-acc')
    expect(await storage.getRefreshToken()).toBe('new-ref')
  })

  it('5: real 401 from Backend clears tokens and transitions to unauthenticated', async () => {
    const storage = createMockTokenStorage('bad-acc', 'revoked-ref')
    const onSessionExpired = jest.fn()

    const refresher = createSingleFlightRefresher({
      storage,
      refreshFn: jest.fn().mockRejectedValue(unauthorizedErr),
      onSessionExpired,
    })

    expect(await refresher.refresh()).toBe(false)
    expect(storage.clearTokens).toHaveBeenCalledTimes(1)
    expect(onSessionExpired).toHaveBeenCalledTimes(1)
    expect(await storage.getRefreshToken()).toBeNull()

    // Also test initializeAuth receiving 401
    const storage2 = createMockTokenStorage('bad-acc', 'revoked-ref')
    const store = createAuthStore({
      storage: storage2,
      api: {
        login: jest.fn(),
        refresh: jest.fn(),
        logout: jest.fn(),
        getMe: jest.fn().mockRejectedValue(unauthorizedErr),
      },
    })

    await store.getState().initializeAuth()
    expect(store.getState().isAuthenticated).toBe(false)
    expect(store.getState().sessionStatus).toBe('unauthenticated')
    expect(storage2.clearTokens).toHaveBeenCalledTimes(1)
  })

  it('7 & 10: active logout clears tokens and lastActiveUser without leaking data to another user', async () => {
    await offlineCache.saveDecks('user-a', [sampleDeck])
    const storage = createMockTokenStorage('acc-a', 'ref-a')
    const store = createAuthStore({
      storage,
      api: {
        login: jest.fn(),
        refresh: jest.fn(),
        logout: jest.fn().mockResolvedValue({ success: true }),
        getMe: jest.fn().mockResolvedValue({ user: userA }),
      },
    })

    await store.getState().initializeAuth()
    expect(await offlineCache.getLastActiveUser()).toMatchObject({ id: 'user-a' })

    await store.getState().logout()
    expect(storage.clearTokens).toHaveBeenCalledTimes(1)
    expect(store.getState().isAuthenticated).toBe(false)
    expect(store.getState().user).toBeNull()
    expect(await offlineCache.getLastActiveUser()).toBeNull()
    expect((await offlineCache.getDecks('user-b')).decks).toHaveLength(0)
  })

  it('8: missing tokens redirects to Login when initialized', async () => {
    const storage = createMockTokenStorage(null, null)
    const store = createAuthStore({
      storage,
      api: {
        login: jest.fn(),
        refresh: jest.fn(),
        logout: jest.fn(),
        getMe: jest.fn(),
      },
    })

    await store.getState().initializeAuth()
    expect(store.getState().isInitialized).toBe(true)
    expect(store.getState().isAuthenticated).toBe(false)
    expect(
      resolveAuthRedirect({
        isInitialized: store.getState().isInitialized,
        isAuthenticated: store.getState().isAuthenticated,
        segments: ['(tabs)'],
      }),
    ).toBe('/(auth)/login')
  })
})
