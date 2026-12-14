import { create } from 'zustand'
import { reviewsApi } from '@/api/reviews.api'
import { useAuthStore } from '@/stores/auth.store'

export const DUE_COUNT_COOLDOWN_MS = 20_000

export type ReviewBadgeState = {
  dueCount: number
  lastFetchedAt: number | null
  isLoading: boolean
  refreshDueCount: (opts?: { force?: boolean; nowMs?: number }) => Promise<number | null>
  setDueCount: (count: number, nowMs?: number) => void
  resetDueCount: () => void
}

export type ReviewBadgeStoreDeps = {
  fetchDueCount: () => Promise<{ count: number }>
  cooldownMs?: number
}

function normalizeCount(count: number): number {
  if (!Number.isFinite(count) || count < 0) return 0
  return Math.floor(count)
}

export function createReviewBadgeStore(deps: ReviewBadgeStoreDeps) {
  const cooldownMs = deps.cooldownMs ?? DUE_COUNT_COOLDOWN_MS
  let badgeEpoch = 0
  let inFlight: Promise<number | null> | null = null

  return create<ReviewBadgeState>((set, get) => ({
    dueCount: 0,
    lastFetchedAt: null,
    isLoading: false,

    setDueCount(count, nowMs = Date.now()) {
      set({
        dueCount: normalizeCount(count),
        lastFetchedAt: nowMs,
      })
    },

    resetDueCount() {
      badgeEpoch += 1
      inFlight = null
      set({
        dueCount: 0,
        lastFetchedAt: null,
        isLoading: false,
      })
    },

    async refreshDueCount(opts) {
      const force = opts?.force ?? false
      const nowMs = opts?.nowMs ?? Date.now()
      const { lastFetchedAt } = get()

      if (!force && lastFetchedAt !== null && nowMs - lastFetchedAt < cooldownMs) {
        return get().dueCount
      }

      if (inFlight) {
        return inFlight
      }

      const requestEpoch = badgeEpoch
      set({ isLoading: true })

      inFlight = (async () => {
        try {
          const res = await deps.fetchDueCount()
          if (badgeEpoch !== requestEpoch) return null
          const nextCount = normalizeCount(res.count)
          set({
            dueCount: nextCount,
            lastFetchedAt: Date.now(),
            isLoading: false,
          })
          return nextCount
        } catch {
          if (badgeEpoch === requestEpoch) {
            set({ isLoading: false })
          }
          return null
        } finally {
          inFlight = null
        }
      })()

      return inFlight
    },
  }))
}

export const useReviewBadgeStore = createReviewBadgeStore({
  fetchDueCount: () => reviewsApi.getDueCount(),
})

let previousAuthenticated = useAuthStore.getState().isAuthenticated
let previousUserId = useAuthStore.getState().user?.id ?? null

useAuthStore.subscribe((state) => {
  const currentUserId = state.user?.id ?? null
  if (!state.isAuthenticated || (previousAuthenticated && currentUserId !== previousUserId)) {
    useReviewBadgeStore.getState().resetDueCount()
  }
  previousAuthenticated = state.isAuthenticated
  previousUserId = currentUserId
})
