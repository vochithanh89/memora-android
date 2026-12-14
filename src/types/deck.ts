import type { Deck, DeckListResponse, DeckProgress } from './dashboard'

export type { Deck, DeckListResponse, DeckProgress }

export type DeckSortOption = 'updated' | 'created' | 'title'

export type ListDecksParams = {
  page?: number
  limit?: number
  q?: string
  sort?: DeckSortOption
}

export type CreateDeckInput = {
  title: string
  description?: string | null
  language?: string
}

export type UpdateDeckInput = {
  title?: string
  description?: string | null
  language?: string
}

export type CardStatus = 'new' | 'learning' | 'mastered'

export type CardWithStatus = {
  id: string
  deckId: string
  word: string
  meaning: string
  ipa: string | null
  partOfSpeech: string | null
  example: string | null
  createdAt: string
  updatedAt: string
  status: CardStatus
  dueAt: string | null
  recallProbability: number | null
  difficulty: number | null
  wordLevel: string | null
}

export type CardItem = CardWithStatus

export type CreateCardInput = {
  word: string
  meaning: string
  ipa?: string | null
  partOfSpeech?: string | null
  example?: string | null
}

export type UpdateCardInput = Partial<CreateCardInput>

export type CreatedCardItem = {
  id: string
  deckId: string
  word: string
  meaning: string
  ipa: string | null
  partOfSpeech: string | null
  example: string | null
  createdAt: string
  updatedAt: string
  status: 'new'
  dueAt: null
}

export type CreateCardsResponse = {
  created: CreatedCardItem[]
  duplicates: string[]
}

export type ImportRow = {
  line: number
  card: Partial<CreateCardInput>
  error?: string
  duplicate?: boolean
}

export type ImportCardsRequest = {
  csv: string
  dryRun?: boolean
}

export type ImportCardsResponse = {
  rows: ImportRow[]
  valid: number
  created: number
  maxRows: number
}
