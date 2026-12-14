import type {
  ForgettingCurveResponse,
  OverviewStats,
  StatsRangeDays,
  TimelineResponse,
} from '@/types/stats'
import { apiClient, type ApiClient } from './client'

export function createStatsApi(client: ApiClient = apiClient) {
  return {
    getOverview() {
      return client.get<OverviewStats>('/v1/stats/overview')
    },

    getTimeline(days: StatsRangeDays) {
      return client.get<TimelineResponse>(`/v1/stats/timeline?days=${days}`)
    },

    getForgettingCurve(days: StatsRangeDays) {
      return client.get<ForgettingCurveResponse>(`/v1/stats/forgetting-curve?days=${days}`)
    },
  }
}

export const statsApi = createStatsApi()
