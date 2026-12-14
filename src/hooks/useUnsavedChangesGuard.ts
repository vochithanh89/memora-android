import { useNavigation } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BackHandler } from 'react-native'

export type UseUnsavedChangesGuardOptions = {
  isDirty: boolean
  isSaving?: boolean
  onDiscard?: () => void
}

type BeforeRemoveEvent = {
  data: { action: unknown }
  preventDefault: () => void
}

type GuardNavigation = {
  addListener?: (event: 'beforeRemove', cb: (e: BeforeRemoveEvent) => void) => () => void
  dispatch?: (action: unknown) => void
}

function useSafeNavigation(): GuardNavigation | null {
  try {
    return typeof useNavigation === 'function'
      ? (useNavigation() as unknown as GuardNavigation)
      : null
  } catch {
    return null
  }
}

export function useUnsavedChangesGuard({
  isDirty,
  isSaving = false,
  onDiscard,
}: UseUnsavedChangesGuardOptions) {
  const navigation = useSafeNavigation()
  const [showDialog, setShowDialog] = useState(false)

  const allowLeaveRef = useRef(false)
  const discardingRef = useRef(false)
  const showDialogRef = useRef(false)
  const pendingActionRef = useRef<unknown>(null)
  const fallbackBackRef = useRef<(() => void) | null>(null)

  showDialogRef.current = showDialog

  // Intercept gesture Back and router.back() via beforeRemove; Android hardware Back is handled separately below.
  useEffect(() => {
    if (!isDirty) {
      allowLeaveRef.current = false
      discardingRef.current = false
      pendingActionRef.current = null
      fallbackBackRef.current = null
      setShowDialog(false)
    }
  }, [isDirty])

  // Intercept gesture Back and router.back() via beforeRemove; Android hardware Back is handled separately below.
  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') return
    if (!isDirty && !isSaving) return

    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (allowLeaveRef.current) {
        return
      }
      if (isSaving) {
        event.preventDefault()
        return
      }
      if (isDirty) {
        event.preventDefault()
        if (!showDialogRef.current) {
          pendingActionRef.current = event.data.action
          setShowDialog(true)
        }
      }
    })

    return unsubscribe
  }, [isDirty, isSaving, navigation])

  // Intercept gesture Back and router.back() via beforeRemove; Android hardware Back is handled separately below.
  useEffect(() => {
    if (!isDirty && !isSaving) return

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (allowLeaveRef.current) return false
      if (isSaving) return true
      if (showDialogRef.current) {
        setShowDialog(false)
        pendingActionRef.current = null
        fallbackBackRef.current = null
        return true
      }
      if (isDirty) {
        setShowDialog(true)
        return true
      }
      return false
    })

    return () => {
      subscription.remove()
    }
  }, [isDirty, isSaving])

  const stay = useCallback(() => {
    pendingActionRef.current = null
    fallbackBackRef.current = null
    setShowDialog(false)
  }, [])

  const confirmDiscard = useCallback(
    (defaultBack?: () => void) => {
      if (isSaving || discardingRef.current) return
      discardingRef.current = true
      allowLeaveRef.current = true
      setShowDialog(false)

      const pendingAction = pendingActionRef.current
      const fallback = fallbackBackRef.current ?? defaultBack ?? null
      pendingActionRef.current = null
      fallbackBackRef.current = null

      onDiscard?.()

      if (pendingAction && navigation && typeof navigation.dispatch === 'function') {
        navigation.dispatch(pendingAction)
      } else {
        fallback?.()
      }
    },
    [isSaving, navigation, onDiscard],
  )

  const handleBackPress = useCallback(
    (performBack: () => void) => {
      if (isSaving) return
      if (isDirty && !allowLeaveRef.current) {
        if (!showDialogRef.current) {
          fallbackBackRef.current = performBack
          setShowDialog(true)
        }
        return
      }
      performBack()
    },
    [isDirty, isSaving],
  )

  const allowNavigation = useCallback(() => {
    allowLeaveRef.current = true
    pendingActionRef.current = null
    fallbackBackRef.current = null
    setShowDialog(false)
  }, [])

  return {
    showDialog,
    stay,
    confirmDiscard,
    handleBackPress,
    allowNavigation,
  }
}
