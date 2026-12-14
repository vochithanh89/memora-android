import { ENV, requireApiUrl } from '@/constants/env'
import { tokenStorage, type TokenStorage } from '@/services/token-storage'
import type { ApiRequestConfig } from '@/types/api'
import { ApiError, normalizeHttpError, normalizeThrownError } from './errors'

const DEFAULT_TIMEOUT_MS = 15_000
// Exclude auth lifecycle endpoints from 401 refresh interception to avoid infinite retry loops.
const NON_REFRESHABLE_PATHS = new Set([
  '/v1/auth/mobile/login',
  '/v1/auth/mobile/refresh',
  '/v1/auth/mobile/logout',
])

export type UnauthorizedHandler = (
  path: string,
  config: ApiRequestConfig,
) => Promise<boolean>

export type ApiClientDeps = {
  getBaseUrl?: () => string
  fetchFn?: typeof fetch
  storage?: Pick<TokenStorage, 'getAccessToken'>
  defaultTimeoutMs?: number
  /** Hook prepared for Checkpoint 3 token refresh interception */
  onUnauthorized?: UnauthorizedHandler
}

function buildUrl(baseUrl: string, path: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '')
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${normalizedBase}${normalizedPath}`
}

export function createApiClient(deps: ApiClientDeps = {}) {
  const getBaseUrl = deps.getBaseUrl ?? (() => requireApiUrl(ENV))
  const fetchFn = deps.fetchFn ?? fetch
  const storage = deps.storage ?? tokenStorage
  const defaultTimeoutMs = deps.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS
  let onUnauthorized = deps.onUnauthorized

  function setUnauthorizedHandler(handler?: UnauthorizedHandler) {
    onUnauthorized = handler
  }

  async function request<T>(
    path: string,
    config: ApiRequestConfig = {},
    allowRetry = true,
  ): Promise<T> {
    let baseUrl: string
    try {
      baseUrl = getBaseUrl()
    } catch (error) {
      throw new ApiError({
        status: 0,
        code: 'config_error',
        message: error instanceof Error ? error.message : 'API URL is not configured',
      })
    }

    const method = config.method ?? 'GET'
    const timeoutMs = config.timeoutMs ?? defaultTimeoutMs
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...config.headers,
    }

    if (config.body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }

    if (!config.skipAuth) {
      const accessToken = await storage.getAccessToken()
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`
      }
    }

    const controller = new AbortController()
    let didTimeout = false

    const timeoutId = setTimeout(() => {
      didTimeout = true
      controller.abort()
    }, timeoutMs)

    const onExternalAbort = () => controller.abort()
    if (config.signal) {
      if (config.signal.aborted) {
        clearTimeout(timeoutId)
        throw normalizeThrownError(new DOMException('Aborted', 'AbortError'), false)
      }
      config.signal.addEventListener('abort', onExternalAbort, { once: true })
    }

    let response: Response
    try {
      response = await fetchFn(buildUrl(baseUrl, path), {
        method,
        headers,
        body: config.body !== undefined ? JSON.stringify(config.body) : undefined,
        signal: controller.signal,
      })
    } catch (error) {
      throw normalizeThrownError(error, didTimeout)
    } finally {
      clearTimeout(timeoutId)
      config.signal?.removeEventListener('abort', onExternalAbort)
    }

    if (
      response.status === 401 &&
      allowRetry &&
      !config.skipAuth &&
      !NON_REFRESHABLE_PATHS.has(path) &&
      onUnauthorized
    ) {
      const shouldRetry = await onUnauthorized(path, config)
      if (shouldRetry) {
        // Replay at most once (allowRetry=false) so a still-rejected refreshed token fails cleanly.
        return request<T>(path, config, false)
      }
    }

    if (response.status === 204) {
      return undefined as T
    }

    const contentType = response.headers.get('content-type') ?? ''
    const parsedBody = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : null

    if (!response.ok) {
      throw normalizeHttpError(response.status, parsedBody)
    }

    return parsedBody as T
  }

  return {
    request,
    setUnauthorizedHandler,
    get: <T>(path: string, config?: Omit<ApiRequestConfig, 'method' | 'body'>) =>
      request<T>(path, { ...config, method: 'GET' }),
    post: <T>(path: string, body?: unknown, config?: Omit<ApiRequestConfig, 'method' | 'body'>) =>
      request<T>(path, { ...config, method: 'POST', body }),
    put: <T>(path: string, body?: unknown, config?: Omit<ApiRequestConfig, 'method' | 'body'>) =>
      request<T>(path, { ...config, method: 'PUT', body }),
    patch: <T>(path: string, body?: unknown, config?: Omit<ApiRequestConfig, 'method' | 'body'>) =>
      request<T>(path, { ...config, method: 'PATCH', body }),
    delete: <T>(path: string, body?: unknown, config?: Omit<ApiRequestConfig, 'method' | 'body'>) =>
      request<T>(path, { ...config, method: 'DELETE', body }),
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

export const apiClient = createApiClient()
