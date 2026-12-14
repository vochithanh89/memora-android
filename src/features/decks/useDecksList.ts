import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { decksApi } from '@/api/decks.api'
import { pendingCreateToCardItem, syncService } from '@/features/offline/sync-service'
import { offlineCache } from '@/services/offline-cache'
import { useAuthStore } from '@/stores/auth.store'
import { isOfflineOrNetworkError, useNetworkStore } from '@/stores/network.store'
import type { Deck, DeckSortOption } from '@/types/deck'
import { mapDeckErrorMessage } from './validation'

const DEFAULT_LIMIT = 12

function filterAndSortCachedDecks(
  decks: Deck[],
  query: string,
  sort: DeckSortOption,
): Deck[] {
  const q = query.trim().toLowerCase()
  const filtered = q
    ? decks.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          (d.description ?? '').toLowerCase().includes(q),
      )
    : [...decks]

  if (sort === 'title') {
    filtered.sort((a, b) => a.title.localeCompare(b.title, 'vi'))
  } else if (sort === 'created') {
    filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  } else {
    filtered.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  }
  return filtered
}

export function useDecksList() {
  const userId = useAuthStore((s) => s.user?.id ?? '')

  const [items, setItems] = useState<Deck[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [sort, setSort] = useState<DeckSortOption>('updated')
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isFromCache, setIsFromCache] = useState(false)
  const [cachedSyncedAt, setCachedSyncedAt] = useState<string | null>(null)

  const loadingMoreLockRef = useRef(false)
  const itemsRef = useRef<Deck[]>([])
  itemsRef.current = items

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const fetchPage = useCallback(
    async (targetPage: number, mode: 'initial' | 'refresh' | 'more') => {
      const net = useNetworkStore.getState()

      if (mode === 'initial') {
        setIsLoading(true)
        setError(null)
      } else if (mode === 'refresh') {
        setIsRefreshing(true)
        setError(null)
      } else {
        setIsLoadingMore(true)
      }

      if (userId) {
        const pending = await offlineCache.getPendingCardCreates(userId)
        net.setPendingCount(pending.length)
      }

      try {
        const res = await decksApi.listDecks({
          page: targetPage,
          limit: DEFAULT_LIMIT,
          q: debouncedQuery || undefined,
          sort,
        })

        net.markOnline()
        setIsFromCache(false)
        setTotal(res.total)
        setPage(res.page)
        setItems((prev) => {
          if (targetPage === 1) return res.items
          const seen = new Set(prev.map((d) => d.id))
          const appended = res.items.filter((d) => !seen.has(d.id))
          return [...prev, ...appended]
        })

        if (userId && targetPage === 1 && !debouncedQuery && sort === 'updated') {
          const now = new Date().toISOString()
          await offlineCache.saveDecks(userId, res.items, now)
          setCachedSyncedAt(now)
          net.setLastSyncedAt(now)
        }
      } catch (err) {
        if (isOfflineOrNetworkError(err)) {
          net.markError(err)
          if (userId && targetPage === 1) {
            const cached = await offlineCache.getDecks(userId)
            if (cached.decks.length > 0 || cached.syncedAt !== null) {
              const localDecks = filterAndSortCachedDecks(
                cached.decks,
                debouncedQuery,
                sort,
              )
              setItems(localDecks)
              setTotal(localDecks.length)
              setPage(1)
              setIsFromCache(true)
              setCachedSyncedAt(cached.syncedAt)
              setError(null)
              return
            }
          }
          if (mode !== 'more' || itemsRef.current.length === 0) {
            setError('Không có kết nối mạng và chưa có dữ liệu bộ từ lưu cục bộ.')
          }
          return
        }

        if (mode !== 'more' || itemsRef.current.length === 0) {
          setError(mapDeckErrorMessage(err, 'Không thể tải danh sách bộ từ.'))
        }
      } finally {
        setIsLoading(false)
        setIsRefreshing(false)
        setIsLoadingMore(false)
        loadingMoreLockRef.current = false
      }
    },
    [debouncedQuery, sort, userId],
  )

  useFocusEffect(
    useCallback(() => {
      void fetchPage(1, itemsRef.current.length === 0 ? 'initial' : 'refresh')
    }, [fetchPage]),
  )

  const refresh = useCallback(() => {
    void fetchPage(1, 'refresh')
  }, [fetchPage])

  const retry = useCallback(() => {
    void fetchPage(1, 'initial')
  }, [fetchPage])

  const hasMore = !isFromCache && items.length < total

  const loadMore = useCallback(() => {
    if (!hasMore || isLoading || isRefreshing || isLoadingMore || loadingMoreLockRef.current) {
      return
    }
    loadingMoreLockRef.current = true
    void fetchPage(page + 1, 'more')
  }, [fetchPage, hasMore, isLoading, isLoadingMore, isRefreshing, page])

  const removeDeckLocal = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
    setTotal((prev) => Math.max(0, prev - 1))
  }, [])

  const syncNow = useCallback(async () => {
    if (!userId) return
    const result = await syncService.syncPendingCards(userId)
    if (result.syncedCount > 0) {
      await fetchPage(1, 'refresh')
    }
  }, [fetchPage, userId])

  // Keep reference to pendingCreateToCardItem exported/used cleanly
  void pendingCreateToCardItem

  return {
    items,
    total,
    hasMore,
    searchInput,
    setSearchInput,
    sort,
    setSort,
    isLoading,
    isRefreshing,
    isLoadingMore,
    error,
    isFromCache,
    cachedSyncedAt,
    refresh,
    retry,
    loadMore,
    removeDeckLocal,
    syncNow,
  }
}
