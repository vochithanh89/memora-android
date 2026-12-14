import type {
  PlacementAnswerInput,
  PlacementResultResponse,
  PlacementTestResponse,
} from '@/types/placement'
import { apiClient, type ApiClient } from './client'

export function createPlacementApi(client: ApiClient = apiClient) {
  return {
    getPlacementTest(): Promise<PlacementTestResponse> {
      return client.get<PlacementTestResponse>('/v1/placement-test')
    },

    submitPlacementTest(answers: PlacementAnswerInput[]): Promise<PlacementResultResponse> {
      return client.post<PlacementResultResponse>('/v1/placement-test', { answers })
    },
  }
}

export const placementApi = createPlacementApi()
