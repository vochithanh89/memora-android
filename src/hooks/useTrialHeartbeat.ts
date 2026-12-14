import { useEffect, useRef, useState } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import { profileApi } from '@/api/profile.api'
import { useAuthStore } from '@/stores/auth.store'
import { useNetworkStore } from '@/stores/network.store'

export const TRIAL_HEARTBEAT_INTERVAL_MS = 30_000

export function useTrialHeartbeat() {
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const user = useAuthStore((s) => s.user)
  const connectivity = useNetworkStore((s) => s.connectivity)

  const [appState, setAppState] = useState<AppStateStatus>(
    (AppState.currentState as AppStateStatus | null | undefined) ?? 'active',
  )
  const inFlightRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (mountedRef.current) {
        setAppState(nextState)
      }
    })
    return () => {
      mountedRef.current = false
      subscription.remove()
    }
  }, [])

  const isEligible =
    isInitialized &&
    isAuthenticated &&
    user !== null &&
    !user.needsOnboarding &&
    !user.isPremium &&
    user.trialSecondsLeft > 0 &&
    appState === 'active' &&
    connectivity !== 'offline'

  useEffect(() => {
    if (!isEligible) return

    let cancelled = false

    async function sendHeartbeat() {
      if (cancelled || !mountedRef.current || inFlightRef.current) return

      const currentState = useAuthStore.getState()
      const currentUser = currentState.user
      if (
        !currentState.isAuthenticated ||
        !currentUser ||
        currentUser.needsOnboarding ||
        currentUser.isPremium ||
        currentUser.trialSecondsLeft <= 0 ||
        useNetworkStore.getState().connectivity === 'offline'
      ) {
        return
      }

      inFlightRef.current = true
      try {
        const access = await profileApi.recordTrialHeartbeat()
        if (cancelled || !mountedRef.current) return

        const latest = useAuthStore.getState()
        if (!latest.isAuthenticated || !latest.user) return

        latest.setUser({
          ...latest.user,
          isPremium: access.isPremium,
          premiumUntil: access.premiumUntil,
          trialSecondsLeft: access.trialSecondsLeft,
        })
      } catch {
        // Silent failure: 401 is handled by apiClient refresh interceptor;
        // network/timeout errors must not disrupt active study or trigger logout.
      } finally {
        inFlightRef.current = false
      }
    }

    void sendHeartbeat()

    const timerId = setInterval(() => {
      void sendHeartbeat()
    }, TRIAL_HEARTBEAT_INTERVAL_MS)

    return () => {
      cancelled = true
      clearInterval(timerId)
    }
  }, [isEligible])
}
