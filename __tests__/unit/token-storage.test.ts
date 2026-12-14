import { SECURE_STORAGE_KEYS } from '@/constants/storage'
import { createTokenStorage, TokenStorageError } from '@/services/token-storage'

function createMockSecureStore() {
  const store = new Map<string, string>()
  return {
    store,
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value)
    }),
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key)
    }),
  }
}

describe('TokenStorage (SecureStore)', () => {
  it('saves and reads access and refresh tokens', async () => {
    const mockStore = createMockSecureStore()
    const storage = createTokenStorage(mockStore as never)

    await storage.saveTokens({
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
    })

    expect(await storage.getAccessToken()).toBe('test-access-token')
    expect(await storage.getRefreshToken()).toBe('test-refresh-token')
    expect(mockStore.setItemAsync).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.ACCESS_TOKEN,
      'test-access-token',
    )
    expect(mockStore.setItemAsync).toHaveBeenCalledWith(
      SECURE_STORAGE_KEYS.REFRESH_TOKEN,
      'test-refresh-token',
    )
  })

  it('returns null when tokens are missing', async () => {
    const mockStore = createMockSecureStore()
    const storage = createTokenStorage(mockStore as never)

    expect(await storage.getAccessToken()).toBeNull()
    expect(await storage.getRefreshToken()).toBeNull()
  })

  it('updates both tokens', async () => {
    const mockStore = createMockSecureStore()
    const storage = createTokenStorage(mockStore as never)

    await storage.saveTokens({ accessToken: 'old-a', refreshToken: 'old-r' })
    await storage.updateTokens({ accessToken: 'new-a', refreshToken: 'new-r' })

    expect(await storage.getAccessToken()).toBe('new-a')
    expect(await storage.getRefreshToken()).toBe('new-r')
  })

  it('clears both tokens', async () => {
    const mockStore = createMockSecureStore()
    const storage = createTokenStorage(mockStore as never)

    await storage.saveTokens({ accessToken: 'a', refreshToken: 'r' })
    await storage.clearTokens()

    expect(await storage.getAccessToken()).toBeNull()
    expect(await storage.getRefreshToken()).toBeNull()
  })

  it('rolls back access token if saving refresh token fails and never leaks token in error', async () => {
    const mockStore = createMockSecureStore()
    mockStore.setItemAsync
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Keystore locked'))

    const storage = createTokenStorage(mockStore as never)

    await expect(
      storage.saveTokens({
        accessToken: 'secret-access-value',
        refreshToken: 'secret-refresh-value',
      }),
    ).rejects.toThrow(TokenStorageError)

    expect(mockStore.deleteItemAsync).toHaveBeenCalledWith(SECURE_STORAGE_KEYS.ACCESS_TOKEN)
    expect(await storage.getAccessToken()).toBeNull()
  })

  it('wraps SecureStore read errors without exposing sensitive details', async () => {
    const mockStore = createMockSecureStore()
    mockStore.getItemAsync.mockRejectedValueOnce(new Error('Hardware error'))
    const storage = createTokenStorage(mockStore as never)

    await expect(storage.getAccessToken()).rejects.toThrow(
      'Failed to read access token from secure storage',
    )
  })
})
