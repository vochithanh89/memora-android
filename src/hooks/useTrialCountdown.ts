import { useEffect } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import { create } from 'zustand'
import { useAuthStore } from '@/stores/auth.store'

export function formatTrialCountdown(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00'
  const totalSeconds = Math.floor(seconds)
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

type TrialCountdownStoreState = {
  userId: string | null
  isPremium: boolean
  syncedSecondsLeft: number
  syncedAtMs: number | null
  activeSecondsLeft: number
  appState: AppStateStatus
  syncFromUser: (
    user: { id: string; isPremium: boolean; trialSecondsLeft: number } | null,
    nowMs?: number,
  ) => void
  setAppState: (nextState: AppStateStatus, nowMs?: number) => void
  tick: (nowMs?: number) => void
}

function clampSeconds(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.floor(value)
}

function currentAppState(): AppStateStatus {
  const current = AppState.currentState as AppStateStatus | null | undefined
  if (current === 'background' || current === 'inactive') {
    return current
  }
  return 'active'
}

export function createTrialCountdownStore() {
  return create<TrialCountdownStoreState>((set, get) => ({
    userId: null,
    isPremium: false,
    syncedSecondsLeft: 0,
    syncedAtMs: null,
    activeSecondsLeft: 0,
    appState: currentAppState(),

    syncFromUser(user, nowMs = Date.now()) {
      if (!user) {
        set({
          userId: null,
          isPremium: false,
          syncedSecondsLeft: 0,
          syncedAtMs: null,
          activeSecondsLeft: 0,
        })
        return
      }

      const nextSeconds = user.isPremium ? 0 : clampSeconds(user.trialSecondsLeft)
      const isActive = get().appState === 'active'
      set({
        userId: user.id,
        isPremium: user.isPremium,
        syncedSecondsLeft: nextSeconds,
        syncedAtMs: isActive && nextSeconds > 0 ? nowMs : null,
        activeSecondsLeft: nextSeconds,
      })
    },

    setAppState(nextState, nowMs = Date.now()) {
      const prev = get()
      if (prev.appState === nextState) return

      if (nextState === 'active') {
        set({
          appState: nextState,
          syncedAtMs: !prev.isPremium && prev.activeSecondsLeft > 0 ? nowMs : null,
        })
        return
      }

      // Leaving active state: freeze remaining seconds without counting background time
      let frozenSeconds = prev.activeSecondsLeft
      if (prev.syncedAtMs !== null && !prev.isPremium && prev.syncedSecondsLeft > 0) {
        const elapsed = Math.max(0, Math.floor((nowMs - prev.syncedAtMs) / 1000))
        frozenSeconds = Math.max(0, prev.syncedSecondsLeft - elapsed)
      }

      set({
        appState: nextState,
        syncedSecondsLeft: frozenSeconds,
        activeSecondsLeft: frozenSeconds,
        syncedAtMs: null,
      })
    },

    tick(nowMs = Date.now()) {
      const state = get()
      if (
        state.appState !== 'active' ||
        state.isPremium ||
        state.syncedAtMs === null ||
        state.syncedSecondsLeft <= 0
      ) {
        return
      }
      const elapsed = Math.max(0, Math.floor((nowMs - state.syncedAtMs) / 1000))
      const nextActive = Math.max(0, state.syncedSecondsLeft - elapsed)
      if (nextActive !== state.activeSecondsLeft) {
        set({
          activeSecondsLeft: nextActive,
          ...(nextActive === 0 ? { syncedSecondsLeft: 0, syncedAtMs: null } : {}),
        })
      }
    },
  }))
}

export const useTrialCountdownStore = createTrialCountdownStore()

let activeSubscribers = 0
let intervalId: ReturnType<typeof setInterval> | null = null
let appStateSubscription: { remove: () => void } | null = null

function updateInterval() {
  const state = useTrialCountdownStore.getState()
  const shouldTick =
    activeSubscribers > 0 &&
    state.appState === 'active' &&
    !state.isPremium &&
    state.activeSecondsLeft > 0

  if (shouldTick && !intervalId) {
    intervalId = setInterval(() => {
      useTrialCountdownStore.getState().tick()
    }, 1000)
  } else if (!shouldTick && intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
}

export function resetTrialCountdownManagerForTest() {
  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
  appStateSubscription?.remove()
  appStateSubscription = null
  activeSubscribers = 0
  useTrialCountdownStore.setState({
    userId: null,
    isPremium: false,
    syncedSecondsLeft: 0,
    syncedAtMs: null,
    activeSecondsLeft: 0,
    appState: currentAppState(),
  })
}

export function useTrialCountdown() {
  const user = useAuthStore((s) => s.user)
  const secondsLeft = useTrialCountdownStore((s) => s.activeSecondsLeft)
  const appState = useTrialCountdownStore((s) => s.appState)

  useEffect(() => {
    useTrialCountdownStore.getState().syncFromUser(user)
    updateInterval()
  }, [user?.id, user?.isPremium, user?.trialSecondsLeft])

  useEffect(() => {
    activeSubscribers += 1
    if (!appStateSubscription) {
      appStateSubscription = AppState.addEventListener('change', (nextState) => {
        useTrialCountdownStore.getState().setAppState(nextState)
        updateInterval()
      })
    }
    updateInterval()

    return () => {
      activeSubscribers = Math.max(0, activeSubscribers - 1)
      if (activeSubscribers === 0) {
        if (intervalId) {
          clearInterval(intervalId)
          intervalId = null
        }
        appStateSubscription?.remove()
        appStateSubscription = null
      }
    }
  }, [])

  useEffect(() => {
    updateInterval()
  }, [secondsLeft, appState])

  const isPremiumActive = Boolean(user?.isPremium)
  const isTrialActive = Boolean(user && !user.isPremium && secondsLeft > 0)

  return {
    secondsLeft: isPremiumActive ? 0 : secondsLeft,
    formatted: formatTrialCountdown(isPremiumActive ? 0 : secondsLeft),
    isTrialActive,
    isPremiumActive,
  }
}
