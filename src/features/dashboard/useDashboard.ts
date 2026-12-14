import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { dashboardApi } from '@/api/dashboard.api'
import { mapAuthErrorMessage } from '@/features/auth/validation'
import type { DashboardData } from '@/types/dashboard'

export function useDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const inFlightRef = useRef(false)
  const dataRef = useRef<DashboardData | null>(null)

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (inFlightRef.current) return
    inFlightRef.current = true

    if (mode === 'refresh' && dataRef.current) {
      setIsRefreshing(true)
    } else if (!dataRef.current) {
      setIsLoading(true)
    }
    setErrorMessage(null)

    try {
      const result = await dashboardApi.fetchDashboard()
      dataRef.current = result
      setData(result)
    } catch (err) {
      setErrorMessage(
        mapAuthErrorMessage(err, 'Không thể tải dữ liệu trang chủ. Vui lòng thử lại.'),
      )
    } finally {
      inFlightRef.current = false
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void load(dataRef.current ? 'refresh' : 'initial')
    }, [load]),
  )

  const retry = useCallback(() => {
    void load('initial')
  }, [load])

  const refresh = useCallback(() => {
    void load('refresh')
  }, [load])

  return {
    data,
    isLoading,
    isRefreshing,
    errorMessage,
    retry,
    refresh,
  }
}
