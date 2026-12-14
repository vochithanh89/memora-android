import type { CardWithStatus } from '@/types/deck'

const deckCardsCache = new Map<string, CardWithStatus[]>()

export function setCachedDeckCards(deckId: string, cards: CardWithStatus[]): void {
  deckCardsCache.set(deckId, cards)
}

export function getCachedDeckCard(deckId: string, cardId: string): CardWithStatus | undefined {
  return deckCardsCache.get(deckId)?.find((c) => c.id === cardId)
}

export function clearCachedDeckCards(deckId?: string): void {
  if (deckId) {
    deckCardsCache.delete(deckId)
  } else {
    deckCardsCache.clear()
  }
}
