import {
  createFileSystemStorageAdapter,
  type OfflineStorageAdapter,
} from '@/services/offline-cache'

const TRIAL_NOTICE_DISMISSED_KEY = 'memora_trial_welcome_dismissed_users'

function parseDismissedUserIds(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
  } catch {
    return []
  }
}

export function createTrialNoticeStorage(
  adapter: OfflineStorageAdapter = createFileSystemStorageAdapter(),
) {
  return {
    async hasDismissed(userId: string): Promise<boolean> {
      const trimmed = userId.trim()
      if (!trimmed) return false
      try {
        const raw = await adapter.read(TRIAL_NOTICE_DISMISSED_KEY)
        return parseDismissedUserIds(raw).includes(trimmed)
      } catch {
        return false
      }
    },

    async dismiss(userId: string): Promise<void> {
      const trimmed = userId.trim()
      if (!trimmed) return
      try {
        const raw = await adapter.read(TRIAL_NOTICE_DISMISSED_KEY)
        const existing = parseDismissedUserIds(raw)
        if (existing.includes(trimmed)) return
        await adapter.write(TRIAL_NOTICE_DISMISSED_KEY, JSON.stringify([...existing, trimmed]))
      } catch {
        // Best-effort persistence: never crash UI on storage failure
      }
    },
  }
}

export const trialNoticeStorage = createTrialNoticeStorage()
