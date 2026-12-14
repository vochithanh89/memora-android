import * as SecureStore from 'expo-secure-store'
import { SECURE_STORAGE_KEYS } from '@/constants/storage'
import type { StoredToken, TokenPair } from '@/types/auth'

export class TokenStorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TokenStorageError'
  }
}

export interface TokenStorage {
  saveTokens(tokens: TokenPair): Promise<void>
  getAccessToken(): Promise<string | null>
  getRefreshToken(): Promise<string | null>
  updateTokens(tokens: TokenPair): Promise<void>
  clearTokens(): Promise<void>
}

function assertValidTokenPair(tokens: TokenPair): void {
  if (!tokens.accessToken.trim() || !tokens.refreshToken.trim()) {
    throw new TokenStorageError('Access token and refresh token must be non-empty')
  }
}

async function safeDelete(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key)
  } catch {
    // Best-effort rollback / cleanup without exposing key contents
  }
}

export function createTokenStorage(store: typeof SecureStore = SecureStore): TokenStorage {
  async function writePair(tokens: TokenPair): Promise<void> {
    assertValidTokenPair(tokens)

    try {
      await store.setItemAsync(SECURE_STORAGE_KEYS.ACCESS_TOKEN, tokens.accessToken)
    } catch {
      throw new TokenStorageError('Failed to save access token to secure storage')
    }

    try {
      await store.setItemAsync(SECURE_STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken)
    } catch {
      // Roll back access token so storage is never left half-updated
      try {
        await store.deleteItemAsync(SECURE_STORAGE_KEYS.ACCESS_TOKEN)
      } catch {
        // Ignore rollback failure and report primary write error
      }
      throw new TokenStorageError('Failed to save refresh token to secure storage')
    }
  }

  async function readItem(key: string, label: string): Promise<StoredToken | null> {
    try {
      const value = await store.getItemAsync(key)
      if (!value) return null
      return { value }
    } catch {
      throw new TokenStorageError(`Failed to read ${label} from secure storage`)
    }
  }

  return {
    saveTokens: writePair,
    updateTokens: writePair,

    async getAccessToken(): Promise<string | null> {
      const token = await readItem(SECURE_STORAGE_KEYS.ACCESS_TOKEN, 'access token')
      return token ? token.value : null
    },

    async getRefreshToken(): Promise<string | null> {
      const token = await readItem(SECURE_STORAGE_KEYS.REFRESH_TOKEN, 'refresh token')
      return token ? token.value : null
    },

    async clearTokens(): Promise<void> {
      const results = await Promise.allSettled([
        store.deleteItemAsync(SECURE_STORAGE_KEYS.ACCESS_TOKEN),
        store.deleteItemAsync(SECURE_STORAGE_KEYS.REFRESH_TOKEN),
      ])

      const failed = results.some((r) => r.status === 'rejected')
      if (failed) {
        // Ensure best-effort cleanup on both keys before throwing
        await safeDelete(SECURE_STORAGE_KEYS.ACCESS_TOKEN)
        await safeDelete(SECURE_STORAGE_KEYS.REFRESH_TOKEN)
        throw new TokenStorageError('Failed to clear tokens from secure storage')
      }
    },
  }
}

export const tokenStorage = createTokenStorage()

export const saveTokens = (tokens: TokenPair) => tokenStorage.saveTokens(tokens)
export const getAccessToken = () => tokenStorage.getAccessToken()
export const getRefreshToken = () => tokenStorage.getRefreshToken()
export const updateTokens = (tokens: TokenPair) => tokenStorage.updateTokens(tokens)
export const clearTokens = () => tokenStorage.clearTokens()
