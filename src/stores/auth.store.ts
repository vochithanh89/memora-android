import { create } from 'zustand'
import { authApi } from '@/api/auth.api'
import { apiClient } from '@/api/client'
import { createSingleFlightRefresher } from '@/api/refresh'
import { clearCachedDeckCards } from '@/features/cards/card-cache'
import { offlineCache } from '@/services/offline-cache'
import { tokenStorage, type TokenStorage } from '@/services/token-storage'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import type { MobileLoginResponse, PublicUser } from '@/types/auth'

export type AuthSessionStatus = 'unauthenticated' | 'verified' | 'unverified'

export type AuthState = {
  user: PublicUser | null
  isAuthenticated: boolean
  sessionStatus: AuthSessionStatus
  isLoading: boolean
  isInitialized: boolean
  initializeAuth: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  loginWithGoogle: (idToken: string, timezone?: string) => Promise<void>
  logout: () => Promise<void>
  refreshSession: () => Promise<boolean>
  setUser: (user: PublicUser | null) => void
  forceUnauthenticated: () => void
}

export type AuthStoreDeps = {
  api: Pick<typeof authApi, 'login' | 'refresh' | 'logout' | 'getMe'> &
    Partial<Pick<typeof authApi, 'googleLogin'>>
  storage: TokenStorage
  onRefreshStateChange?: (refresher: ReturnType<typeof createSingleFlightRefresher>) => void
  onLogout?: () => Promise<void>
}

export function createAuthStore(deps: AuthStoreDeps) {
  // Monotonic epoch prevents stale async initializeAuth/getMe results from overwriting newer login/logout state.
  let authEpoch = 0
  let initInFlight: Promise<void> | null = null

  const store = create<AuthState>((set, get) => {
    const forceUnauthenticated = () => {
      authEpoch += 1
      clearCachedDeckCards()
      void offlineCache.clearLastActiveUser().catch(() => undefined)
      useNetworkStore.getState().resetSyncState()
      set({
        user: null,
        isAuthenticated: false,
        sessionStatus: 'unauthenticated',
        isLoading: false,
        isInitialized: true,
      })
    }

    const refresher = createSingleFlightRefresher({
      storage: deps.storage,
      refreshFn: (body) => deps.api.refresh(body),
      onSessionExpired: forceUnauthenticated,
    })

    const completeLoginSession = async (res: MobileLoginResponse) => {
      await deps.storage.saveTokens({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
      })
      useNetworkStore.getState().markOnline()
      await offlineCache.saveLastActiveUser(res.user).catch(() => undefined)
      set({
        user: res.user,
        isAuthenticated: true,
        sessionStatus: 'verified',
        isLoading: false,
        isInitialized: true,
      })
    }

    deps.onRefreshStateChange?.(refresher)

    return {
      user: null,
      isAuthenticated: false,
      sessionStatus: 'unauthenticated',
      isLoading: false,
      isInitialized: false,

      setUser(user) {
        set({
          user,
          isAuthenticated: user !== null,
          sessionStatus: user !== null ? 'verified' : 'unauthenticated',
        })
      },

      forceUnauthenticated,

      async refreshSession() {
        const ok = await refresher.refresh()
        if (ok) {
          set({ sessionStatus: 'verified' })
        }
        return ok
      },

      async initializeAuth() {
        if (initInFlight) {
          return initInFlight
        }

        const startEpoch = authEpoch
        set({ isLoading: true })

        initInFlight = (async () => {
          try {
            const [accessToken, refreshToken] = await Promise.all([
              deps.storage.getAccessToken(),
              deps.storage.getRefreshToken(),
            ])

            if (authEpoch !== startEpoch) return

            if (!accessToken && !refreshToken) {
              set({
                user: null,
                isAuthenticated: false,
                sessionStatus: 'unauthenticated',
                isLoading: false,
                isInitialized: true,
              })
              return
            }

            const { user } = await deps.api.getMe()

            if (authEpoch !== startEpoch) return

            useNetworkStore.getState().markOnline()
            await offlineCache.saveLastActiveUser(user).catch(() => undefined)

            set({
              user,
              isAuthenticated: true,
              sessionStatus: 'verified',
              isLoading: false,
              isInitialized: true,
            })
          } catch (err) {
            // Keep cached user authenticated as 'unverified' on network/timeout errors so offline study remains available.
            if (isOfflineOrNetworkError(err)) {
              useNetworkStore.getState().markError(err)
              const cachedUser = await offlineCache.getLastActiveUser().catch(() => null)
              if (authEpoch !== startEpoch) return

              set({
                user: cachedUser ?? get().user,
                isAuthenticated: true,
                sessionStatus: 'unverified',
                isLoading: false,
                isInitialized: true,
              })
              return
            }

            try {
              await deps.storage.clearTokens()
            } catch {
              // Best-effort cleanup
            }
            await offlineCache.clearLastActiveUser().catch(() => undefined)

            if (authEpoch !== startEpoch) return

            set({
              user: null,
              isAuthenticated: false,
              sessionStatus: 'unauthenticated',
              isLoading: false,
              isInitialized: true,
            })
          } finally {
            initInFlight = null
          }
        })()

        return initInFlight
      },

      async login(email, password) {
        authEpoch += 1
        set({ isLoading: true })
        try {
          const res = await deps.api.login({ email, password })
          await completeLoginSession(res)
        } catch (error) {
          set({ isLoading: false })
          throw error
        }
      },

      async loginWithGoogle(idToken, timezone) {
        if (!deps.api.googleLogin) {
          throw new Error('Google login API is not configured')
        }
        authEpoch += 1
        set({ isLoading: true })
        try {
          const res = await deps.api.googleLogin({
            idToken,
            ...(timezone ? { timezone } : {}),
          })
          await completeLoginSession(res)
        } catch (error) {
          set({ isLoading: false })
          throw error
        }
      },

      async logout() {
        authEpoch += 1
        set({ isLoading: true })
        try {
          // Revoke the server session before clearing tokens; always clear local state in finally even if offline.
          const refreshToken = await deps.storage.getRefreshToken().catch(() => null)
          if (refreshToken) {
            await deps.api.logout({ refreshToken }).catch(() => undefined)
          }
        } finally {
          await deps.onLogout?.().catch(() => undefined)
          await deps.storage.clearTokens().catch(() => undefined)
          await offlineCache.clearLastActiveUser().catch(() => undefined)
          clearCachedDeckCards()
          useNetworkStore.getState().resetSyncState()
          set({
            user: null,
            isAuthenticated: false,
            sessionStatus: 'unauthenticated',
            isLoading: false,
            isInitialized: true,
          })
        }
      },
    }
  })

  return store
}

export const useAuthStore = createAuthStore({
  api: authApi,
  storage: tokenStorage,
  onRefreshStateChange: (refresher) => {
    apiClient.setUnauthorizedHandler(() => refresher.refresh())
  },
  onLogout: async () => {
    const { signOutGoogleNative } = await import('@/services/google-auth')
    await signOutGoogleNative()
  },
})
