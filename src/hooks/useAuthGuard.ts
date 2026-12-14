import { useRouter, useSegments, type Href } from 'expo-router'
import { useEffect } from 'react'
import { type AuthSessionStatus, useAuthStore } from '@/stores/auth.store'

export type AuthRedirectInput = {
  isInitialized: boolean
  isAuthenticated: boolean
  sessionStatus?: AuthSessionStatus
  needsOnboarding?: boolean
  segments: string[]
}

export function resolveAuthRedirect({
  isInitialized,
  isAuthenticated,
  sessionStatus = 'verified',
  needsOnboarding = false,
  segments,
}: AuthRedirectInput): Href | null {
  if (!isInitialized) {
    return null
  }

  const rootSegment = segments[0]
  const inAuthGroup = rootSegment === '(auth)'

  if (!isAuthenticated && !inAuthGroup) {
    return '/(auth)/login'
  }

  // Only enforce onboarding when the session is online-verified; exclude onboarding/placement to prevent redirect loops.
  if (isAuthenticated && sessionStatus === 'verified' && needsOnboarding) {
    if (rootSegment === 'onboarding' || rootSegment === 'placement') {
      return null
    }
    return '/onboarding'
  }

  if (isAuthenticated && inAuthGroup) {
    return '/(tabs)'
  }

  return null
}

export function useAuthGuard() {
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const sessionStatus = useAuthStore((s) => s.sessionStatus)
  const needsOnboarding = useAuthStore((s) => Boolean(s.user?.needsOnboarding))
  const segments = useSegments()
  const router = useRouter()

  useEffect(() => {
    const target = resolveAuthRedirect({
      isInitialized,
      isAuthenticated,
      sessionStatus,
      needsOnboarding,
      segments: segments as string[],
    })
    if (target) {
      router.replace(target)
    }
  }, [isInitialized, isAuthenticated, sessionStatus, needsOnboarding, segments, router])
}
