import type { CefrLevel } from './auth'
import type { Deck, LibraryDeck } from './dashboard'

export type AgeGroup = 'kids' | 'teens' | 'adults'

export type ListLibraryParams = {
  level?: CefrLevel
  age?: AgeGroup
  q?: string
}

export type LibraryCardItem = {
  id: string
  word: string
  meaning: string
  ipa: string | null
  partOfSpeech: string | null
  example: string | null
}

export type LibraryDeckDetailResponse = {
  deck: LibraryDeck
  cards: LibraryCardItem[]
}

export type AddLibraryDeckResponse = {
  deck: Deck
  alreadyAdded: boolean
}
