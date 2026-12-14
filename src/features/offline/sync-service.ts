import { cardsApi } from '@/api/cards.api'
import { ApiError } from '@/api/errors'
import { offlineCache, type PendingCardCreate } from '@/services/offline-cache'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import type { CardItem } from '@/types/deck'

export type SyncResult = {
  syncedCount: number
  failedCount: number
  conflictCount: number
  remainingCount: number
}

let syncInFlight: Promise<SyncResult> | null = null

export function pendingCreateToCardItem(op: PendingCardCreate): CardItem {
  return {
    id: op.localId,
    deckId: op.deckId,
    word: op.input.word,
    meaning: op.input.meaning,
    ipa: op.input.ipa ?? null,
    partOfSpeech: op.input.partOfSpeech ?? null,
    example: op.input.example ?? null,
    createdAt: op.createdAt,
    updatedAt: op.createdAt,
    status: 'new',
    dueAt: null,
    recallProbability: null,
    difficulty: null,
    wordLevel: null,
  }
}

export function createSyncService(
  deps: {
    cache: typeof offlineCache
    cards: Pick<typeof cardsApi, 'createCard'>
  } = { cache: offlineCache, cards: cardsApi },
) {
  return {
    async syncPendingCards(userId: string): Promise<SyncResult> {
      if (!userId) {
        return { syncedCount: 0, failedCount: 0, conflictCount: 0, remainingCount: 0 }
      }
      // Single-flight sequential flush preserves offline creation order and avoids duplicate server writes.
      if (syncInFlight) return syncInFlight

      syncInFlight = (async () => {
        const net = useNetworkStore.getState()
        const pending = await deps.cache.getPendingCardCreates(userId)
        net.setPendingCount(pending.length)

        if (pending.length === 0) {
          return { syncedCount: 0, failedCount: 0, conflictCount: 0, remainingCount: 0 }
        }

        net.setSyncStatus('syncing', null)

        let syncedCount = 0
        let failedCount = 0
        let conflictCount = 0
        const remaining: PendingCardCreate[] = []

        for (const op of pending) {
          try {
            const res = await deps.cards.createCard(op.deckId, op.input)
            net.markOnline()

            if (res.created.length > 0) {
              syncedCount += 1
              const created = res.created[0]!
              const cachedDetail = await deps.cache.getDeckDetail(userId, op.deckId)
              if (cachedDetail) {
                const mappedCard: CardItem = {
                  ...created,
                  recallProbability: null,
                  difficulty: null,
                  wordLevel: null,
                }
                const withoutLocal = cachedDetail.cards.filter((c) => c.id !== op.localId)
                await deps.cache.saveDeckDetail(
                  userId,
                  {
                    ...cachedDetail.deck,
                    cardCount: withoutLocal.length + 1,
                  },
                  [...withoutLocal, mappedCard],
                )
              }
            } else if (res.duplicates.length > 0) {
              conflictCount += 1
              remaining.push({
                ...op,
                status: 'conflict',
                errorMessage: `Từ "${op.input.word}" đã tồn tại trên máy chủ (không ghi đè).`,
              })
            }
          } catch (err) {
            if (isOfflineOrNetworkError(err)) {
              net.markError(err)
              failedCount += 1
              remaining.push({
                ...op,
                status: 'failed',
                errorMessage: 'Mất kết nối trong quá trình đồng bộ.',
              })
            } else if (err instanceof ApiError && err.status === 404) {
              failedCount += 1
              remaining.push({
                ...op,
                status: 'failed',
                errorMessage: 'Bộ từ không còn tồn tại trên máy chủ.',
              })
            } else {
              failedCount += 1
              remaining.push({
                ...op,
                status: 'failed',
                errorMessage:
                  err instanceof ApiError ? err.message : 'Không thể đồng bộ thẻ.',
              })
            }
          }
        }

        await deps.cache.updatePendingCardCreates(userId, remaining)
        net.setPendingCount(remaining.length)

        if (failedCount > 0 || conflictCount > 0) {
          net.setSyncStatus(
            'failed',
            conflictCount > 0
              ? 'Có thẻ trùng với dữ liệu trên máy chủ, chưa tự động ghi đè.'
              : 'Một số thẻ chưa thể đồng bộ. Dữ liệu cục bộ vẫn được giữ nguyên.',
          )
        } else {
          const now = new Date().toISOString()
          net.setLastSyncedAt(now)
          net.setSyncStatus('synced', null)
        }

        return {
          syncedCount,
          failedCount,
          conflictCount,
          remainingCount: remaining.length,
        }
      })()

      try {
        return await syncInFlight
      } finally {
        syncInFlight = null
      }
    },
  }
}

export const syncService = createSyncService()
