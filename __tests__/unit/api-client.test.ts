import { createApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('ApiClient', () => {
  it('builds URL from base URL and sends JSON body', async () => {
    const fetchMock = jest.fn(async () => jsonResponse(200, { ok: true }))
    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test/',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage: { getAccessToken: async () => null },
    })

    const res = await client.post<{ ok: boolean }>('/v1/auth/mobile/login', {
      email: 'user@example.com',
      password: 'password123',
    })

    expect(res).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(call[0]).toBe('https://api.example.test/v1/auth/mobile/login')
    expect(call[1].method).toBe('POST')
    expect((call[1].headers as Record<string, string>)['Content-Type']).toBe('application/json')
  })

  it('attaches Authorization Bearer header only when token exists and skipAuth is false', async () => {
    const fetchMock = jest.fn(async () => jsonResponse(200, { user: { id: '1' } }))
    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage: { getAccessToken: async () => 'mock-jwt-token' },
    })

    await client.get('/v1/me')
    const authCall = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect((authCall[1].headers as Record<string, string>).Authorization).toBe(
      'Bearer mock-jwt-token',
    )

    await client.post('/v1/auth/mobile/login', { email: 'a@b.com', password: 'pw' }, { skipAuth: true })
    const skipCall = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    expect((skipCall[1].headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('omits Authorization header when user is not logged in', async () => {
    const fetchMock = jest.fn(async () => jsonResponse(200, { status: 'ok' }))
    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage: { getAccessToken: async () => null },
    })

    await client.get('/v1/health')
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect((call[1].headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('normalizes API error payloads into ApiError', async () => {
    const fetchMock = jest.fn(async () =>
      jsonResponse(400, {
        error: {
          code: 'validation_error',
          message: 'Invalid input',
          fields: { email: 'Invalid email' },
        },
      }),
    )
    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage: { getAccessToken: async () => null },
    })

    await expect(client.get('/v1/decks')).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'validation_error',
      message: 'Invalid input',
      fields: { email: 'Invalid email' },
    })
  })

  it('handles timeout via AbortController', async () => {
    const fetchMock = jest.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        }),
    )

    const client = createApiClient({
      getBaseUrl: () => 'https://api.example.test',
      fetchFn: fetchMock as unknown as typeof fetch,
      storage: { getAccessToken: async () => null },
      defaultTimeoutMs: 20,
    })

    await expect(client.get('/v1/health')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'request_timeout',
      isTimeout: true,
      isNetworkError: true,
    })
  })

  it('throws config_error if API base URL is not configured', async () => {
    const client = createApiClient({
      getBaseUrl: () => {
        throw new Error('EXPO_PUBLIC_API_URL is not configured')
      },
      storage: { getAccessToken: async () => null },
    })

    await expect(client.get('/v1/health')).rejects.toBeInstanceOf(ApiError)
    await expect(client.get('/v1/health')).rejects.toMatchObject({
      code: 'config_error',
    })
  })
})
