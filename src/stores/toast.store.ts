import { create } from 'zustand'

export type ToastVariant = 'success' | 'error' | 'info' | 'warning'

export type ToastOptions = {
  durationMs?: number | null
}

export type ToastItem = {
  id: number
  variant: ToastVariant
  message: string
  durationMs: number | null
}

type ToastStoreState = {
  current: ToastItem | null
  show: (variant: ToastVariant, message: string, options?: ToastOptions) => void
  dismiss: () => void
}

const DEFAULT_DURATION_MS = 3200
let nextToastId = 1
let dismissTimer: ReturnType<typeof setTimeout> | null = null

function clearDismissTimer() {
  if (dismissTimer) {
    clearTimeout(dismissTimer)
    dismissTimer = null
  }
}

export const useToastStore = create<ToastStoreState>((set) => ({
  current: null,

  show(variant, message, options) {
    clearDismissTimer()
    const trimmed = message.trim()
    if (!trimmed) return

    const durationMs =
      options?.durationMs !== undefined
        ? options.durationMs
        : trimmed.length > 90
          ? null
          : DEFAULT_DURATION_MS
    const id = nextToastId++

    set({
      current: {
        id,
        variant,
        message: trimmed,
        durationMs,
      },
    })

    if (durationMs !== null && durationMs > 0) {
      dismissTimer = setTimeout(() => {
        set((state) => (state.current?.id === id ? { current: null } : state))
        dismissTimer = null
      }, durationMs)
    }
  },

  dismiss() {
    clearDismissTimer()
    set({ current: null })
  },
}))

export const toast = {
  success(message: string, options?: ToastOptions) {
    useToastStore.getState().show('success', message, options)
  },
  error(message: string, options?: ToastOptions) {
    useToastStore.getState().show('error', message, options)
  },
  info(message: string, options?: ToastOptions) {
    useToastStore.getState().show('info', message, options)
  },
  warning(message: string, options?: ToastOptions) {
    useToastStore.getState().show('warning', message, options)
  },
  dismiss() {
    useToastStore.getState().dismiss()
  },
}
