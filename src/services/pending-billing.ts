import {
  createFileSystemStorageAdapter,
  type OfflineStorageAdapter,
} from '@/services/offline-cache'

const PENDING_TXN_STORAGE_KEY = 'memora_pending_billing_txn'

type PendingBillingRecord = {
  txnRef: string
  createdAt: string
}

export function createPendingBillingStorage(
  adapter: OfflineStorageAdapter = createFileSystemStorageAdapter(),
) {
  return {
    async savePendingTxnRef(txnRef: string): Promise<void> {
      const trimmed = txnRef.trim()
      if (!trimmed) return
      const payload: PendingBillingRecord = {
        txnRef: trimmed,
        createdAt: new Date().toISOString(),
      }
      await adapter.write(PENDING_TXN_STORAGE_KEY, JSON.stringify(payload))
    },

    async getPendingTxnRef(): Promise<string | null> {
      const raw = await adapter.read(PENDING_TXN_STORAGE_KEY)
      if (!raw) return null
      try {
        const parsed = JSON.parse(raw) as Partial<PendingBillingRecord>
        return typeof parsed.txnRef === 'string' && parsed.txnRef.trim().length > 0
          ? parsed.txnRef.trim()
          : null
      } catch {
        return null
      }
    },

    async clearPendingTxnRef(): Promise<void> {
      await adapter.remove(PENDING_TXN_STORAGE_KEY)
    },
  }
}

export const pendingBillingStorage = createPendingBillingStorage()
