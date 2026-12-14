import type {
  AiAutofillRequest,
  AiAutofillResponse,
  AiQuota,
  AiTextToDeckRequest,
  AiTextToDeckResponse,
} from '@/types/ai'
import { apiClient, type ApiClient } from './client'

export function createAiApi(client: ApiClient = apiClient) {
  return {
    getQuota(): Promise<AiQuota> {
      return client.get<AiQuota>('/v1/ai/quota')
    },

    autofill(input: AiAutofillRequest): Promise<AiAutofillResponse> {
      return client.post<AiAutofillResponse>('/v1/ai/autofill', input, {
        timeoutMs: 25_000,
      })
    },

    textToDeck(input: AiTextToDeckRequest): Promise<AiTextToDeckResponse> {
      return client.post<AiTextToDeckResponse>('/v1/ai/text-to-deck', input, {
        timeoutMs: 50_000,
      })
    },
  }
}

export const aiApi = createAiApi()
