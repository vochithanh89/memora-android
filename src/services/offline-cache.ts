import { Directory, File, Paths } from 'expo-file-system'
import type { PublicUser } from '@/types/auth'
import type { CardItem, CreateCardInput, Deck } from '@/types/deck'

export type PendingCardStatus = 'pending' | 'failed' | 'conflict'

export type PendingCardCreate = {
  localId: string
  deckId: string
  input: CreateCardInput
  createdAt: string
  status: PendingCardStatus
  errorMessage?: string
}

export type CachedDeckDetail = {
  deck: Deck
  cards: CardItem[]
  syncedAt: string
}

export type UserOfflineData = {
  userId: string
  decks: Deck[]
  decksSyncedAt: string | null
  deckDetails: Record<string, CachedDeckDetail>
  pendingCardCreates: PendingCardCreate[]
}

export interface OfflineStorageAdapter {
  read(key: string): Promise<string | null>
  write(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

function createEmptyUserData(userId: string): UserOfflineData {
  return {
    userId,
    decks: [],
    decksSyncedAt: null,
    deckDetails: {},
    pendingCardCreates: [],
  }
}

function sanitizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9_-]/g, '_')
}

export function createFileSystemStorageAdapter(): OfflineStorageAdapter {
  const memoryFallback = new Map<string, string>()

  function resolveFile(key: string): File | null {
    try {
      const docDir = Paths.document
      if (!docDir || !docDir.uri) return null
      const cacheDir = new Directory(docDir, 'memora-offline-cache')
      if (!cacheDir.exists) {
        cacheDir.create({ intermediates: true, idempotent: true })
      }
      return new File(cacheDir, `${sanitizeKey(key)}.json`)
    } catch {
      return null
    }
  }

  return {
    async read(key) {
      const file = resolveFile(key)
      if (!file) {
        return memoryFallback.get(key) ?? null
      }
      try {
        if (!file.exists) return null
        return await file.text()
      } catch {
        return memoryFallback.get(key) ?? null
      }
    },

    async write(key, value) {
      memoryFallback.set(key, value)
      const file = resolveFile(key)
      if (!file) return
      try {
        file.write(value)
      } catch {
        // Fallback already stored in memory for current session
      }
    },

    async remove(key) {
      memoryFallback.delete(key)
      const file = resolveFile(key)
      if (!file) return
      try {
        if (file.exists) {
          file.delete()
        }
      } catch {
        // Best-effort cleanup
      }
    },
  }
}

export function createOfflineCache(
  storage: OfflineStorageAdapter = createFileSystemStorageAdapter(),
) {
  function storageKey(userId: string): string {
    return `user_${userId}`
  }

  async function loadUserData(userId: string): Promise<UserOfflineData> {
    if (!userId) return createEmptyUserData('')
    const raw = await storage.read(storageKey(userId))
    if (!raw) return createEmptyUserData(userId)

    try {
      const parsed = JSON.parse(raw) as Partial<UserOfflineData>
      if (parsed.userId !== userId) {
        return createEmptyUserData(userId)
      }
      return {
        userId,
        decks: Array.isArray(parsed.decks) ? parsed.decks : [],
        decksSyncedAt: typeof parsed.decksSyncedAt === 'string' ? parsed.decksSyncedAt : null,
        deckDetails:
          parsed.deckDetails && typeof parsed.deckDetails === 'object'
            ? parsed.deckDetails
            : {},
        pendingCardCreates: Array.isArray(parsed.pendingCardCreates)
          ? parsed.pendingCardCreates
          : [],
      }
    } catch {
      return createEmptyUserData(userId)
    }
  }

  async function saveUserData(data: UserOfflineData): Promise<void> {
    if (!data.userId) return
    await storage.write(storageKey(data.userId), JSON.stringify(data))
  }

  return {
    loadUserData,

    async getDecks(userId: string): Promise<{ decks: Deck[]; syncedAt: string | null }> {
      const data = await loadUserData(userId)
      return { decks: data.decks, syncedAt: data.decksSyncedAt }
    },

    async saveDecks(userId: string, decks: Deck[], syncedAt = new Date().toISOString()): Promise<void> {
      const data = await loadUserData(userId)
      data.decks = decks
      data.decksSyncedAt = syncedAt
      await saveUserData(data)
    },

    async getDeckDetail(userId: string, deckId: string): Promise<CachedDeckDetail | null> {
      const data = await loadUserData(userId)
      return data.deckDetails[deckId] ?? null
    },

    async saveDeckDetail(
      userId: string,
      deck: Deck,
      cards: CardItem[],
      syncedAt = new Date().toISOString(),
    ): Promise<void> {
      const data = await loadUserData(userId)
      data.deckDetails[deck.id] = { deck, cards, syncedAt }
      const existingIdx = data.decks.findIndex((d) => d.id === deck.id)
      if (existingIdx >= 0) {
        data.decks[existingIdx] = deck
      }
      await saveUserData(data)
    },

    async getPendingCardCreates(userId: string, deckId?: string): Promise<PendingCardCreate[]> {
      const data = await loadUserData(userId)
      return deckId
        ? data.pendingCardCreates.filter((op) => op.deckId === deckId)
        : data.pendingCardCreates
    },

    async enqueueCardCreate(
      userId: string,
      op: PendingCardCreate,
    ): Promise<PendingCardCreate[]> {
      const data = await loadUserData(userId)
      data.pendingCardCreates.push(op)
      await saveUserData(data)
      return data.pendingCardCreates
    },

    async updatePendingCardCreates(
      userId: string,
      pendingCardCreates: PendingCardCreate[],
    ): Promise<void> {
      const data = await loadUserData(userId)
      data.pendingCardCreates = pendingCardCreates
      await saveUserData(data)
    },

    async clearUserCache(userId: string): Promise<void> {
      if (!userId) return
      await storage.remove(storageKey(userId))
    },

    async getLastActiveUser(): Promise<PublicUser | null> {
      const raw = await storage.read('last_active_user')
      if (!raw) return null
      try {
        const parsed = JSON.parse(raw) as PublicUser
        return parsed && typeof parsed.id === 'string' ? parsed : null
      } catch {
        return null
      }
    },

    async saveLastActiveUser(user: PublicUser): Promise<void> {
      await storage.write('last_active_user', JSON.stringify(user))
    },

    async clearLastActiveUser(): Promise<void> {
      await storage.remove('last_active_user')
    },
  }
}

export const offlineCache = createOfflineCache()
