import { validateQuizParams } from '@/features/quiz/validation'
import type { QuizDirection, QuizResponse } from '@/types/quiz'
import { apiClient, type ApiClient } from './client'
import { ApiError } from './errors'

export type GetDeckQuizParams = {
  count?: number
  direction?: QuizDirection
}

export function createQuizApi(client: ApiClient = apiClient) {
  return {
    getDeckQuiz(deckId: string, params: GetDeckQuizParams = {}): Promise<QuizResponse> {
      const count = params.count ?? 10
      const direction = params.direction ?? 'word_to_meaning'
      const validation = validateQuizParams(deckId, count, direction)

      if (!validation.valid) {
        return Promise.reject(
          new ApiError({
            code: 'invalid_quiz_params',
            message: validation.message,
            status: 400,
            isNetworkError: false,
            isTimeout: false,
          }),
        )
      }

      const searchParams = new URLSearchParams({
        count: String(validation.count),
        direction: validation.direction,
      })

      return client.get<QuizResponse>(
        `/v1/decks/${validation.deckId}/quiz?${searchParams.toString()}`,
      )
    },
  }
}

export const quizApi = createQuizApi()
