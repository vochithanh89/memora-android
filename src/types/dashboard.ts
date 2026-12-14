import type { CefrLevel } from './auth'

export type OverviewStats = {
  deckCount: number
  totalCards: number
  learned: number
  mastered: number
  new: number
  due: number
  totalReviews: number
  reviewsToday: number
  accuracy: number | null
  streakDays: number
}

export type DeckProgress = {
  new: number
  learning: number
  mastered: number
  due: number
}

export type Deck = {
  id: string
  title: string
  description: string | null
  language: string
  cardCount: number
  createdAt: string
  updatedAt: string
  progress: DeckProgress
}

export type DeckListResponse = {
  items: Deck[]
  total: number
  page: number
  limit: number
}

export type LibraryDeck = {
  id: string
  slug: string
  title: string
  description: string
  level: CefrLevel
  topic: string
  interests: string[]
  ageGroups: ('kids' | 'teens' | 'adults')[]
  language: string
  cardCount: number
  sampleWords?: string[]
  addedDeckId: string | null
}

export type AnnouncementTone = 'info' | 'warning'

export type PublicAnnouncement = {
  active: boolean
  message: string
  tone: AnnouncementTone
}

export type PublicSettingsResponse = {
  premiumPriceVnd: number
  premiumDays: number
  trialMinutes: number
  freeDeckLimit: number
  aiDailyLimit: number
  aiEnabled: boolean
  announcement: PublicAnnouncement | null
}

export type DashboardData = {
  stats: OverviewStats
  recentDecks: Deck[]
  recommendedDecks: LibraryDeck[]
  announcement?: PublicAnnouncement | null
}
