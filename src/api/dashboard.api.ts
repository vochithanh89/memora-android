import type {
  DashboardData,
  DeckListResponse,
  LibraryDeck,
  OverviewStats,
  PublicAnnouncement,
  PublicSettingsResponse,
} from '@/types/dashboard'
import { apiClient, type ApiClient } from './client'

export function createDashboardApi(client: ApiClient = apiClient) {
  return {
    getOverview() {
      return client.get<OverviewStats>('/v1/stats/overview')
    },

    getRecentDecks(limit = 3) {
      return client.get<DeckListResponse>(`/v1/decks?limit=${limit}&sort=updated`)
    },

    getRecommendedLibrary(limit = 3) {
      return client.get<{ items: LibraryDeck[] }>(`/v1/library/recommended?limit=${limit}`)
    },

    getPublicSettings() {
      return client.get<PublicSettingsResponse>('/v1/settings/public', { skipAuth: true })
    },

    async fetchDashboard(): Promise<DashboardData> {
      const [stats, recent, recommended, publicSettings] = await Promise.all([
        this.getOverview(),
        this.getRecentDecks(3),
        this.getRecommendedLibrary(3),
        Promise.resolve(this.getPublicSettings()).catch(() => null),
      ])

      const rawAnnouncement = publicSettings?.announcement ?? null
      const announcement: PublicAnnouncement | null =
        rawAnnouncement &&
        rawAnnouncement.active === true &&
        typeof rawAnnouncement.message === 'string' &&
        rawAnnouncement.message.trim().length > 0
          ? {
              active: true,
              message: rawAnnouncement.message.trim(),
              tone: rawAnnouncement.tone === 'warning' ? 'warning' : 'info',
            }
          : null

      return {
        stats,
        recentDecks: recent.items,
        recommendedDecks: recommended.items,
        ...(announcement ? { announcement } : {}),
      }
    },
  }
}

export const dashboardApi = createDashboardApi()
