import type {
  CardItem,
  CreateDeckInput,
  Deck,
  DeckListResponse,
  ListDecksParams,
  UpdateDeckInput,
} from '@/types/deck'
import { apiClient, type ApiClient } from './client'

function buildListQuery(params: ListDecksParams = {}): string {
  const searchParams = new URLSearchParams()

  if (params.page !== undefined) {
    searchParams.set('page', String(params.page))
  }
  if (params.limit !== undefined) {
    searchParams.set('limit', String(params.limit))
  }
  if (params.q && params.q.trim().length > 0) {
    searchParams.set('q', params.q.trim())
  }
  if (params.sort) {
    searchParams.set('sort', params.sort)
  }

  const query = searchParams.toString()
  return query ? `?${query}` : ''
}

export function createDecksApi(client: ApiClient = apiClient) {
  return {
    listDecks(params?: ListDecksParams) {
      return client.get<DeckListResponse>(`/v1/decks${buildListQuery(params)}`)
    },

    async getDeck(id: string): Promise<Deck> {
      const response = await client.get<{ deck: Deck }>(`/v1/decks/${id}`)
      return response.deck
    },

    async createDeck(input: CreateDeckInput): Promise<Deck> {
      const response = await client.post<{ deck: Deck }>('/v1/decks', input)
      return response.deck
    },

    async updateDeck(id: string, input: UpdateDeckInput): Promise<Deck> {
      const response = await client.patch<{ deck: Deck }>(`/v1/decks/${id}`, input)
      return response.deck
    },

    async deleteDeck(id: string): Promise<void> {
      await client.delete<void>(`/v1/decks/${id}`)
    },

    async listDeckCards(id: string): Promise<CardItem[]> {
      const response = await client.get<{ cards: CardItem[] }>(`/v1/decks/${id}/cards`)
      return response.cards
    },
  }
}

export const decksApi = createDecksApi()
