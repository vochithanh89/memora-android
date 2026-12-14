import type {
  AddLibraryDeckResponse,
  LibraryDeckDetailResponse,
  ListLibraryParams,
} from '@/types/library'
import type { LibraryDeck } from '@/types/dashboard'
import { apiClient, type ApiClient } from './client'

function buildLibraryQuery(params: ListLibraryParams = {}): string {
  const searchParams = new URLSearchParams()
  if (params.level) searchParams.set('level', params.level)
  if (params.age) searchParams.set('age', params.age)
  if (params.q && params.q.trim().length > 0) searchParams.set('q', params.q.trim())
  const query = searchParams.toString()
  return query ? `?${query}` : ''
}

export function createLibraryApi(client: ApiClient = apiClient) {
  return {
    listLibrary(params?: ListLibraryParams): Promise<{ items: LibraryDeck[] }> {
      return client.get<{ items: LibraryDeck[] }>(`/v1/library${buildLibraryQuery(params)}`)
    },

    getRecommendedLibrary(limit = 3): Promise<{ items: LibraryDeck[] }> {
      return client.get<{ items: LibraryDeck[] }>(`/v1/library/recommended?limit=${limit}`)
    },

    getLibraryDeck(id: string): Promise<LibraryDeckDetailResponse> {
      return client.get<LibraryDeckDetailResponse>(`/v1/library/${id}`)
    },

    addLibraryDeck(id: string): Promise<AddLibraryDeckResponse> {
      return client.post<AddLibraryDeckResponse>(`/v1/library/${id}/add`)
    },
  }
}

export const libraryApi = createLibraryApi()
