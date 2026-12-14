import { createAuthStore } from '@/stores/auth.store'
import type { PublicUser } from '@/types/auth'

const mockUser: PublicUser = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'learner@example.com',
  name: 'Learner',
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

function createMemoryStorage(initial?: { access?: string | null; refresh?: string | null }) {
  let accessToken = initial?.access ?? null
  let refreshToken = initial?.refresh ?? null
  return {
    getAccessToken: jest.fn(async () => accessToken),
    getRefreshToken: jest.fn(async () => refreshToken),
    saveTokens: jest.fn(async (t: { accessToken: string; refreshToken: string }) => {
      accessToken = t.accessToken
      refreshToken = t.refreshToken
    }),
    updateTokens: jest.fn(async (t: { accessToken: string; refreshToken: string }) => {
      accessToken = t.accessToken
      refreshToken = t.refreshToken
    }),
    clearTokens: jest.fn(async () => {
      accessToken = null
      refreshToken = null
    }),
  }
}

describe('Auth Zustand Store', () => {
  it('initializes as unauthenticated when no tokens exist', async () => {
    const storage = createMemoryStorage()
    const api = {
      login: jest.fn(),
      refresh: jest.fn(),
      logout: jest.fn(),
      getMe: jest.fn(),
    }
    const store = createAuthStore({ api, storage })

    await store.getState().initializeAuth()
    const state = store.getState()
    expect(state.isInitialized).toBe(true)
    expect(state.isAuthenticated).toBe(false)
    expect(state.user).toBeNull()
    expect(api.getMe).not.toHaveBeenCalled()
  })

  it('initializes as authenticated when tokens exist and getMe succeeds', async () => {
    const storage = createMemoryStorage({ access: 'a', refresh: 'r' })
    const api = {
      login: jest.fn(),
      refresh: jest.fn(),
      logout: jest.fn(),
      getMe: jest.fn(async () => ({ user: mockUser })),
    }
    const store = createAuthStore({ api, storage })

    await store.getState().initializeAuth()
    const state = store.getState()
    expect(state.isInitialized).toBe(true)
    expect(state.isAuthenticated).toBe(true)
    expect(state.user?.email).toBe(mockUser.email)
    expect(state).not.toHaveProperty('accessToken')
    expect(state).not.toHaveProperty('refreshToken')
  })

  it('logs in successfully and saves tokens to SecureStore without keeping tokens in state', async () => {
    const storage = createMemoryStorage()
    const api = {
      login: jest.fn(async () => ({
        user: mockUser,
        accessToken: 'jwt-1',
        refreshToken: 'ref-1',
        tokenType: 'Bearer' as const,
        expiresIn: 900,
      })),
      refresh: jest.fn(),
      logout: jest.fn(),
      getMe: jest.fn(),
    }
    const store = createAuthStore({ api, storage })

    await store.getState().login('learner@example.com', 'password123')
    expect(storage.saveTokens).toHaveBeenCalledWith({
      accessToken: 'jwt-1',
      refreshToken: 'ref-1',
    })
    expect(store.getState().isAuthenticated).toBe(true)
    expect(store.getState().user).toEqual(mockUser)
  })

  it('keeps unauthenticated state when login fails', async () => {
    const storage = createMemoryStorage()
    const api = {
      login: jest.fn(async () => {
        throw new Error('invalid_credentials')
      }),
      refresh: jest.fn(),
      logout: jest.fn(),
      getMe: jest.fn(),
    }
    const store = createAuthStore({ api, storage })

    await expect(store.getState().login('learner@example.com', 'wrong')).rejects.toThrow(
      'invalid_credentials',
    )
    expect(store.getState().isAuthenticated).toBe(false)
    expect(store.getState().isLoading).toBe(false)
    expect(storage.saveTokens).not.toHaveBeenCalled()
  })

  it('logs out via API and clears local tokens', async () => {
    const storage = createMemoryStorage({ access: 'a', refresh: 'ref-1' })
    const api = {
      login: jest.fn(),
      refresh: jest.fn(),
      logout: jest.fn(async () => undefined),
      getMe: jest.fn(),
    }
    const store = createAuthStore({ api, storage })
    store.getState().setUser(mockUser)

    await store.getState().logout()
    expect(api.logout).toHaveBeenCalledWith({ refreshToken: 'ref-1' })
    expect(storage.clearTokens).toHaveBeenCalledTimes(1)
    expect(store.getState().isAuthenticated).toBe(false)
    expect(store.getState().user).toBeNull()
  })

  it('still clears local tokens when logout API call fails', async () => {
    const storage = createMemoryStorage({ access: 'a', refresh: 'ref-1' })
    const api = {
      login: jest.fn(),
      refresh: jest.fn(),
      logout: jest.fn(async () => {
        throw new Error('network_error')
      }),
      getMe: jest.fn(),
    }
    const store = createAuthStore({ api, storage })
    store.getState().setUser(mockUser)

    await store.getState().logout()
    expect(storage.clearTokens).toHaveBeenCalledTimes(1)
    expect(store.getState().isAuthenticated).toBe(false)
    expect(store.getState().user).toBeNull()
  })

  it('transitions to unauthenticated when refreshSession fails', async () => {
    const storage = createMemoryStorage({ access: 'a', refresh: 'bad-refresh' })
    const api = {
      login: jest.fn(),
      refresh: jest.fn(async () => {
        throw new Error('invalid_refresh_token')
      }),
      logout: jest.fn(),
      getMe: jest.fn(),
    }
    const store = createAuthStore({ api, storage })
    store.getState().setUser(mockUser)

    const ok = await store.getState().refreshSession()
    expect(ok).toBe(false)
    expect(storage.clearTokens).toHaveBeenCalledTimes(1)
    expect(store.getState().isAuthenticated).toBe(false)
    expect(store.getState().user).toBeNull()
  })

  it('does not let slow initializeAuth overwrite state after login or logout', async () => {
    const storage = createMemoryStorage({ access: 'stale-a', refresh: 'stale-r' })
    let rejectGetMe!: (err: Error) => void
    const api = {
      login: jest.fn(async () => ({
        user: mockUser,
        accessToken: 'fresh-a',
        refreshToken: 'fresh-r',
        tokenType: 'Bearer' as const,
        expiresIn: 900,
      })),
      refresh: jest.fn(),
      logout: jest.fn(),
      getMe: jest.fn(
        () =>
          new Promise<{ user: PublicUser }>((_resolve, reject) => {
            rejectGetMe = reject
          }),
      ),
    }

    const store = createAuthStore({ api, storage })
    const initPromise = store.getState().initializeAuth()
    await new Promise((r) => setTimeout(r, 10))

    // User logs in while initializeAuth's getMe is still in flight
    await store.getState().login('learner@example.com', 'password123')
    expect(store.getState().isAuthenticated).toBe(true)

    // Slow initializeAuth rejects afterwards -> must NOT overwrite authenticated state
    rejectGetMe(new Error('stale_error'))
    await initPromise

    expect(store.getState().isAuthenticated).toBe(true)
    expect(store.getState().user).toEqual(mockUser)
  })
})
