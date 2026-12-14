import type {
  CardWithStatus,
  CreateCardInput,
  CreateCardsResponse,
  ImportCardsRequest,
  ImportCardsResponse,
  UpdateCardInput,
} from '@/types/deck'
import { apiClient, type ApiClient } from './client'

export function createCardsApi(client: ApiClient = apiClient) {
  return {
    createCard(deckId: string, input: CreateCardInput): Promise<CreateCardsResponse> {
      return client.post<CreateCardsResponse>(`/v1/decks/${deckId}/cards`, input)
    },

    createCards(deckId: string, cards: CreateCardInput[]): Promise<CreateCardsResponse> {
      return client.post<CreateCardsResponse>(`/v1/decks/${deckId}/cards`, { cards })
    },

    async updateCard(cardId: string, input: UpdateCardInput): Promise<CardWithStatus> {
      const response = await client.patch<{ card: CardWithStatus }>(`/v1/cards/${cardId}`, input)
      return response.card
    },

    async deleteCard(cardId: string): Promise<void> {
      await client.delete<void>(`/v1/cards/${cardId}`)
    },

    importCards(deckId: string, body: ImportCardsRequest): Promise<ImportCardsResponse> {
      return client.post<ImportCardsResponse>(`/v1/decks/${deckId}/cards/import`, body)
    },
  }
}

export const cardsApi = createCardsApi()
