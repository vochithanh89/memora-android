import type { TokenStorage } from '@/services/token-storage'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import type { MobileRefreshRequest, MobileRefreshResponse } from '@/types/auth'

export type SingleFlightRefresherDeps = {
  storage: Pick<TokenStorage, 'getRefreshToken' | 'updateTokens' | 'clearTokens'>
  refreshFn: (body: MobileRefreshRequest) => Promise<MobileRefreshResponse>
  onSessionExpired: () => void
}

/**
 * Ensures at most one refresh request runs at a time.
 * Concurrent 401 callers await the same in-flight promise and share its result.
 */
export function createSingleFlightRefresher(deps: SingleFlightRefresherDeps) {
  let inFlight: Promise<boolean> | null = null

  async function handleExpired(): Promise<false> {
    try {
      await deps.storage.clearTokens()
    } catch {
      // Best-effort cleanup; still transition app state to unauthenticated
    }
    deps.onSessionExpired()
    return false
  }

  async function executeRefresh(): Promise<boolean> {
    let refreshToken: string | null
    try {
      refreshToken = await deps.storage.getRefreshToken()
    } catch {
      return handleExpired()
    }

    if (!refreshToken) {
      return handleExpired()
    }

    try {
      const tokens = await deps.refreshFn({ refreshToken })
      await deps.storage.updateTokens({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      })
      useNetworkStore.getState().markOnline()
      return true
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        useNetworkStore.getState().markError(err)
        return false
      }
      return handleExpired()
    }
  }

  return {
    refresh(): Promise<boolean> {
      if (inFlight) {
        return inFlight
      }
      inFlight = executeRefresh().finally(() => {
        inFlight = null
      })
      return inFlight
    },
  }
}

export type SingleFlightRefresher = ReturnType<typeof createSingleFlightRefresher>
