import type {
  DeckStudyQueueResponse,
  DueCountResponse,
  DueReviewsResponse,
  StudyQueueMode,
  SubmitReviewInput,
  SubmitReviewResponse,
} from '@/types/review'
import { apiClient, type ApiClient } from './client'

export type GetDeckStudyQueueParams = {
  mode?: StudyQueueMode
  limit?: number
}

export function createReviewsApi(client: ApiClient = apiClient) {
  return {
    getDeckStudyQueue(
      deckId: string,
      params: GetDeckStudyQueueParams = {},
    ): Promise<DeckStudyQueueResponse> {
      const searchParams = new URLSearchParams()
      if (params.mode) searchParams.set('mode', params.mode)
      if (params.limit !== undefined) searchParams.set('limit', String(params.limit))
      const query = searchParams.toString()
      return client.get<DeckStudyQueueResponse>(
        `/v1/decks/${deckId}/study${query ? `?${query}` : ''}`,
      )
    },

    getDueReviews(limit = 100): Promise<DueReviewsResponse> {
      return client.get<DueReviewsResponse>(`/v1/reviews/due?limit=${limit}`)
    },

    getDueCount(): Promise<DueCountResponse> {
      return client.get<DueCountResponse>('/v1/reviews/due/count')
    },

    submitReview(input: SubmitReviewInput): Promise<SubmitReviewResponse> {
      return client.post<SubmitReviewResponse>('/v1/reviews', {
        ...input,
        source: input.source ?? 'flashcard',
      })
    },
  }
}

export const reviewsApi = createReviewsApi()
