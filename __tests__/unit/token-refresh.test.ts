import { createApiClient } from '@/api/client'
import { createSingleFlightRefresher } from '@/api/refresh'
import type { MobileRefreshResponse } from '@/types/auth'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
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

describe('Single-Flight Token Refresh', () => {
  it('refreshes on 401 and retries original request once with new access token', async () => {
    const storage = createMemoryStorage({ access: 'expired-access', refresh: 'valid-refresh' })
    const onSessionExpired = jest.fn()

    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: 'unauthorized' } }))
      .mockResolvedValueOnce(jsonResponse(200, { user: { id: 'u1' } }))

    const refreshFn = jest.fn(async (): Promise<MobileRefreshResponse> => ({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
    }))

    const refresher = createSingleFlightRefresher({ storage, refreshFn, onSessionExpired })
    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage,
      onUnauthorized: () => refresher.refresh(),
    })

    const res = await client.get<{ user: { id: string } }>('/v1/me')
    expect(res.user.id).toBe('u1')
    expect(refreshFn).toHaveBeenCalledTimes(1)
    expect(refreshFn).toHaveBeenCalledWith({ refreshToken: 'valid-refresh' })
    expect(storage.updateTokens).toHaveBeenCalledWith({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    })

    const retryHeaders = (fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1]
      .headers as Record<string, string>
    expect(retryHeaders.Authorization).toBe('Bearer new-access')
    expect(onSessionExpired).not.toHaveBeenCalled()
  })

  it('clears tokens and calls onSessionExpired when refresh fails', async () => {
    const storage = createMemoryStorage({ access: 'expired-access', refresh: 'revoked-refresh' })
    const onSessionExpired = jest.fn()
    const fetchMock = jest.fn(async () => jsonResponse(401, { error: { code: 'unauthorized' } }))
    const refreshFn = jest.fn(async () => {
      throw new Error('invalid_refresh_token')
    })

    const refresher = createSingleFlightRefresher({ storage, refreshFn, onSessionExpired })
    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage,
      onUnauthorized: () => refresher.refresh(),
    })

    await expect(client.get('/v1/me')).rejects.toMatchObject({ status: 401 })
    expect(storage.clearTokens).toHaveBeenCalledTimes(1)
    expect(onSessionExpired).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not refresh for login or skipAuth requests', async () => {
    const storage = createMemoryStorage({ access: 'some-access', refresh: 'some-refresh' })
    const onUnauthorized = jest.fn(async () => true)
    const fetchMock = jest.fn(async () =>
      jsonResponse(401, { error: { code: 'invalid_credentials' } }),
    )

    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage,
      onUnauthorized,
    })

    await expect(
      client.post('/v1/auth/mobile/login', { email: 'a@b.com', password: 'bad' }),
    ).rejects.toMatchObject({ status: 401 })

    await expect(client.get('/v1/public-check', { skipAuth: true })).rejects.toMatchObject({
      status: 401,
    })

    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('never retries more than once if retried request still returns 401', async () => {
    const storage = createMemoryStorage({ access: 'old-access', refresh: 'valid-refresh' })
    const onSessionExpired = jest.fn()
    const fetchMock = jest.fn(async () => jsonResponse(401, { error: { code: 'unauthorized' } }))
    const refreshFn = jest.fn(async (): Promise<MobileRefreshResponse> => ({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
    }))

    const refresher = createSingleFlightRefresher({ storage, refreshFn, onSessionExpired })
    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage,
      onUnauthorized: () => refresher.refresh(),
    })

    await expect(client.get('/v1/me')).rejects.toMatchObject({ status: 401 })
    expect(refreshFn).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('triggers only one refresh request for concurrent 401 responses', async () => {
    const storage = createMemoryStorage({ access: 'expired-access', refresh: 'valid-refresh' })
    const onSessionExpired = jest.fn()

    let resolveRefresh!: (val: MobileRefreshResponse) => void
    const refreshFn = jest.fn(
      () =>
        new Promise<MobileRefreshResponse>((resolve) => {
          resolveRefresh = resolve
        }),
    )

    const fetchMock = jest.fn(async (_url: string, init?: RequestInit) => {
      const auth = (init?.headers as Record<string, string>)?.Authorization
      if (auth === 'Bearer fresh-access') {
        return jsonResponse(200, { ok: true })
      }
      return jsonResponse(401, { error: { code: 'unauthorized' } })
    })

    const refresher = createSingleFlightRefresher({ storage, refreshFn, onSessionExpired })
    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage,
      onUnauthorized: () => refresher.refresh(),
    })

    const req1 = client.get<{ ok: boolean }>('/v1/decks')
    const req2 = client.get<{ ok: boolean }>('/v1/me')
    const req3 = client.get<{ ok: boolean }>('/v1/stats/overview')

    await new Promise((r) => setTimeout(r, 10))
    expect(refreshFn).toHaveBeenCalledTimes(1)

    resolveRefresh({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
    })

    const results = await Promise.all([req1, req2, req3])
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }])
    expect(refreshFn).toHaveBeenCalledTimes(1)
    expect(storage.updateTokens).toHaveBeenCalledTimes(1)
  })
})
