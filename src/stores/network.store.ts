import { create } from 'zustand'
import { apiClient } from '@/api/client'
import { ApiError } from '@/api/errors'

export type ConnectivityState = 'online' | 'offline' | 'backend_unreachable'
export type SyncState = 'idle' | 'syncing' | 'synced' | 'failed'

export type NetworkStoreState = {
  connectivity: ConnectivityState
  syncStatus: SyncState
  lastSyncedAt: string | null
  syncError: string | null
  pendingCount: number
  markOnline: () => void
  markError: (err: unknown) => void
  setConnectivity: (state: ConnectivityState) => void
  setSyncStatus: (status: SyncState, error?: string | null) => void
  setLastSyncedAt: (iso: string | null) => void
  setPendingCount: (count: number) => void
  checkBackendHealth: () => Promise<boolean>
  resetSyncState: () => void
}

export function isOfflineOrNetworkError(err: unknown): boolean {
  return err instanceof ApiError && (err.isNetworkError || err.isTimeout)
}

export const useNetworkStore = create<NetworkStoreState>((set) => ({
  connectivity: 'online',
  syncStatus: 'idle',
  lastSyncedAt: null,
  syncError: null,
  pendingCount: 0,

  markOnline() {
    set({ connectivity: 'online' })
  },

  markError(err) {
    if (err instanceof ApiError) {
      if (err.isNetworkError) {
        set({ connectivity: 'offline' })
      } else if (err.isTimeout || err.status >= 500) {
        set({ connectivity: 'backend_unreachable' })
      }
    }
  },

  setConnectivity(connectivity) {
    set({ connectivity })
  },

  setSyncStatus(syncStatus, error = null) {
    set({ syncStatus, syncError: error })
  },

  setLastSyncedAt(lastSyncedAt) {
    set({ lastSyncedAt })
  },

  setPendingCount(pendingCount) {
    set({ pendingCount: Math.max(0, pendingCount) })
  },

  async checkBackendHealth() {
    try {
      await apiClient.get<{ ok: boolean }>('/v1/health', { skipAuth: true, timeoutMs: 5000 })
      set({ connectivity: 'online' })
      return true
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) {
        set({ connectivity: 'offline' })
      } else {
        set({ connectivity: 'backend_unreachable' })
      }
      return false
    }
  },

  resetSyncState() {
    set({
      syncStatus: 'idle',
      lastSyncedAt: null,
      syncError: null,
      pendingCount: 0,
    })
  },
}))
