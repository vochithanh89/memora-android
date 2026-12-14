import type {
  LearnerProfile,
  SaveLearnerProfileInput,
  SaveLearnerProfileResponse,
} from '@/types/onboarding'
import { apiClient, type ApiClient } from './client'

export function createOnboardingApi(client: ApiClient = apiClient) {
  return {
    getLearnerProfile(): Promise<{ profile: LearnerProfile | null }> {
      return client.get<{ profile: LearnerProfile | null }>('/v1/me/learning-profile')
    },

    saveLearnerProfile(input: SaveLearnerProfileInput): Promise<SaveLearnerProfileResponse> {
      return client.put<SaveLearnerProfileResponse>('/v1/me/learning-profile', input)
    },

    async skipOnboarding(): Promise<void> {
      await client.post<void>('/v1/me/learning-profile/skip')
    },
  }
}

export const onboardingApi = createOnboardingApi()
