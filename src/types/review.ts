import type { CardStatus } from './deck'

export type StudyQueueMode = 'due' | 'all'

export type StudyCard = {
  id: string
  deckId: string
  word: string
  meaning: string
  ipa: string | null
  partOfSpeech: string | null
  example: string | null
  status: CardStatus
  recallProbability: number | null
}

export type DueReviewCard = StudyCard & {
  deckTitle: string
  deckLanguage: string
}

export type DeckStudyQueueResponse = {
  deck: {
    id: string
    title: string
    language: string
  }
  cards: StudyCard[]
  newRemaining: number | null
}

export type DueReviewsResponse = {
  cards: DueReviewCard[]
}

export type DueCountResponse = {
  count: number
}

export type ReviewSource = 'flashcard' | 'quiz'

export type SubmitReviewInput = {
  cardId: string
  recalled: boolean
  responseMs: number
  clientReviewId: string
  source?: ReviewSource
}

export type ReviewProgress = {
  cardId: string
  status: CardStatus
  dueAt: string
  intervalDays: number
  streak: number
  reviewCount: number
}

export type SubmitReviewResponse = {
  duplicate: boolean
  progress: ReviewProgress | null
}
