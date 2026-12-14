import { apiClient, type ApiClient } from './client'

export function createSystemApi(client: ApiClient = apiClient) {
  return {
    checkHealth(): Promise<{ ok: boolean }> {
      return client.get<{ ok: boolean }>('/v1/health', { skipAuth: true, timeoutMs: 5000 })
    },
  }
}

export const systemApi = createSystemApi()
