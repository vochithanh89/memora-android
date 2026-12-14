import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { decksApi } from '@/api/decks.api'
import { setCachedDeckCards } from '@/features/cards/card-cache'
import { pendingCreateToCardItem, syncService } from '@/features/offline/sync-service'
import { offlineCache } from '@/services/offline-cache'
import { useAuthStore } from '@/stores/auth.store'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import type { CardItem, Deck } from '@/types/deck'
import { mapDeckErrorMessage } from './validation'

export function useDeckDetail(deckId: string | undefined) {
  const userId = useAuthStore((s) => s.user?.id ?? '')

  const [deck, setDeck] = useState<Deck | null>(null)
  const [cards, setCards] = useState<CardItem[]>([])
  const [pendingLocalIds, setPendingLocalIds] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isFromCache, setIsFromCache] = useState(false)
  const [cachedSyncedAt, setCachedSyncedAt] = useState<string | null>(null)

  const hasLoadedRef = useRef(false)

  const load = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (!deckId) {
        setError('Thiếu mã bộ từ.')
        setIsLoading(false)
        setIsRefreshing(false)
        return
      }

      const net = useNetworkStore.getState()
      if (mode === 'initial') {
        setIsLoading(true)
      } else {
        setIsRefreshing(true)
      }
      setError(null)

      const pendingForDeck = userId
        ? await offlineCache.getPendingCardCreates(userId, deckId)
        : []
      const pendingAll = userId
        ? await offlineCache.getPendingCardCreates(userId)
        : []
      net.setPendingCount(pendingAll.length)

      try {
        const [deckRes, cardsRes] = await Promise.all([
          decksApi.getDeck(deckId),
          decksApi.listDeckCards(deckId),
        ])

        net.markOnline()
        setIsFromCache(false)
        const now = new Date().toISOString()
        setCachedSyncedAt(now)

        const pendingCards = pendingForDeck.map(pendingCreateToCardItem)
        const mergedCards = [...cardsRes, ...pendingCards]
        setDeck(deckRes)
        setCards(mergedCards)
        setPendingLocalIds(new Set(pendingCards.map((c) => c.id)))
        setCachedDeckCards(deckId, cardsRes)
        hasLoadedRef.current = true

        if (userId) {
          await offlineCache.saveDeckDetail(userId, deckRes, cardsRes, now)
        }
      } catch (err) {
        if (isOfflineOrNetworkError(err)) {
          net.markError(err)
          if (userId) {
            const cachedDetail = await offlineCache.getDeckDetail(userId, deckId)
            if (cachedDetail) {
              const pendingCards = pendingForDeck.map(pendingCreateToCardItem)
              const mergedCards = [...cachedDetail.cards, ...pendingCards]
              setDeck({
                ...cachedDetail.deck,
                cardCount: mergedCards.length,
              })
              setCards(mergedCards)
              setPendingLocalIds(new Set(pendingCards.map((c) => c.id)))
              setCachedDeckCards(deckId, cachedDetail.cards)
              setIsFromCache(true)
              setCachedSyncedAt(cachedDetail.syncedAt)
              setError(null)
              hasLoadedRef.current = true
              return
            }
          }
          setError('Không có kết nối mạng và bộ từ này chưa được lưu ngoại tuyến.')
          return
        }

        setError(mapDeckErrorMessage(err, 'Không thể tải thông tin bộ từ.'))
      } finally {
        setIsLoading(false)
        setIsRefreshing(false)
      }
    },
    [deckId, userId],
  )

  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current ? 'refresh' : 'initial')
    }, [load]),
  )

  const refresh = useCallback(() => {
    void load('refresh')
  }, [load])

  const retry = useCallback(() => {
    void load('initial')
  }, [load])

  const syncNow = useCallback(async () => {
    if (!userId) return
    await syncService.syncPendingCards(userId)
    await load('refresh')
  }, [load, userId])

  return {
    deck,
    cards,
    pendingLocalIds,
    isLoading,
    isRefreshing,
    error,
    isFromCache,
    cachedSyncedAt,
    refresh,
    retry,
    syncNow,
  }
}
