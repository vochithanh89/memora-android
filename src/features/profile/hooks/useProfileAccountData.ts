import { useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/api/errors'
import { onboardingApi } from '@/api/onboarding.api'
import { profileApi } from '@/api/profile.api'
import { useAuthStore } from '@/stores/auth.store'
import type { LearnerProfile } from '@/types/onboarding'
import type { BillingPlanResponse } from '@/types/profile'

export function useProfileAccountData() {
  const setUser = useAuthStore((s) => s.setUser)

  const [learnerProfile, setLearnerProfile] = useState<LearnerProfile | null>(null)
  const [billingPlan, setBillingPlan] = useState<BillingPlanResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [billingError, setBillingError] = useState<string | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)

  const hasLoadedRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadAccountData = useCallback(
    async (mode: 'initial' | 'refresh') => {
      if (mode === 'initial') {
        setIsLoading(true)
      } else {
        setIsRefreshing(true)
      }
      setLoadError(null)
      setBillingError(null)
      setProfileError(null)

      const [meResult, lpResult, planResult] = await Promise.allSettled([
        profileApi.getMe(),
        onboardingApi.getLearnerProfile(),
        profileApi.getBillingPlan(),
      ])

      if (!mountedRef.current) return

      if (meResult.status === 'fulfilled') {
        setUser(meResult.value.user)
      } else {
        const err = meResult.reason
        setLoadError(
          err instanceof ApiError
            ? err.message
            : 'Không thể tải thông tin tài khoản từ máy chủ.',
        )
      }

      if (lpResult.status === 'fulfilled') {
        setLearnerProfile(lpResult.value.profile)
      } else {
        const err = lpResult.reason
        setProfileError(
          err instanceof ApiError ? err.message : 'Không thể tải hồ sơ học tập.',
        )
      }

      if (planResult.status === 'fulfilled') {
        setBillingPlan(planResult.value)
      } else {
        const err = planResult.reason
        setBillingError(
          err instanceof ApiError ? err.message : 'Không thể tải thông tin gói dịch vụ.',
        )
      }

      hasLoadedRef.current = true
      setIsLoading(false)
      setIsRefreshing(false)
    },
    [setUser],
  )

  useFocusEffect(
    useCallback(() => {
      void loadAccountData(hasLoadedRef.current ? 'refresh' : 'initial')
    }, [loadAccountData]),
  )

  return {
    learnerProfile,
    billingPlan,
    isLoading,
    isRefreshing,
    loadError,
    billingError,
    profileError,
    loadAccountData,
  }
}
