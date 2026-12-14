import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/api/errors'
import { statsApi } from '@/api/stats.api'
import { mapAuthErrorMessage } from '@/features/auth/validation'
import type {
  ForgettingBucket,
  OverviewStats,
  StatsRangeDays,
  TimelineDay,
} from '@/types/stats'

export type LearningAnalyticsApi = Pick<
  typeof statsApi,
  'getOverview' | 'getTimeline' | 'getForgettingCurve'
>

function isPremiumRequiredError(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.status === 402 || err.code === 'premium_required')
  )
}

export function useLearningAnalytics(
  initialDays: StatsRangeDays = 30,
  api: LearningAnalyticsApi = statsApi,
) {
  const [days, setDaysState] = useState<StatsRangeDays>(initialDays)
  const [overview, setOverview] = useState<OverviewStats | null>(null)
  const [timeline, setTimeline] = useState<TimelineDay[] | null>(null)
  const [forgettingCurve, setForgettingCurve] = useState<ForgettingBucket[] | null>(null)

  const [overviewLoading, setOverviewLoading] = useState(true)
  const [chartsLoading, setChartsLoading] = useState(true)
  const [overviewError, setOverviewError] = useState<string | null>(null)
  const [chartsError, setChartsError] = useState<string | null>(null)
  const [isPremiumRequired, setIsPremiumRequired] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const mountedRef = useRef(true)
  const daysRef = useRef<StatsRangeDays>(initialDays)
  const overviewRef = useRef<OverviewStats | null>(null)
  const overviewReqIdRef = useRef(0)
  const chartsReqIdRef = useRef(0)
  const refreshingRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const fetchOverview = useCallback(
    async (options?: { silentLoading?: boolean }) => {
      const reqId = ++overviewReqIdRef.current
      if (!options?.silentLoading || !overviewRef.current) {
        setOverviewLoading(true)
      }
      setOverviewError(null)

      try {
        const result = await api.getOverview()
        if (!mountedRef.current || reqId !== overviewReqIdRef.current) return
        overviewRef.current = result
        setOverview(result)
      } catch (err) {
        if (!mountedRef.current || reqId !== overviewReqIdRef.current) return
        setOverviewError(
          mapAuthErrorMessage(err, 'Không thể tải tổng quan học tập. Vui lòng thử lại.'),
        )
      } finally {
        if (mountedRef.current && reqId === overviewReqIdRef.current) {
          setOverviewLoading(false)
        }
      }
    },
    [api],
  )

  const fetchCharts = useCallback(
    async (targetDays: StatsRangeDays, options?: { silentLoading?: boolean }) => {
      const reqId = ++chartsReqIdRef.current
      if (!options?.silentLoading) {
        setChartsLoading(true)
      }
      setChartsError(null)
      setIsPremiumRequired(false)

      try {
        const [timelineRes, curveRes] = await Promise.all([
          api.getTimeline(targetDays),
          api.getForgettingCurve(targetDays),
        ])
        if (!mountedRef.current || reqId !== chartsReqIdRef.current) return
        setTimeline(timelineRes.days)
        setForgettingCurve(curveRes.buckets)
      } catch (err) {
        if (!mountedRef.current || reqId !== chartsReqIdRef.current) return
        if (isPremiumRequiredError(err)) {
          setIsPremiumRequired(true)
          setChartsError(null)
        } else {
          setIsPremiumRequired(false)
          setChartsError(
            mapAuthErrorMessage(err, 'Không thể tải biểu đồ học tập. Vui lòng thử lại.'),
          )
        }
      } finally {
        if (mountedRef.current && reqId === chartsReqIdRef.current) {
          setChartsLoading(false)
        }
      }
    },
    [api],
  )

  useEffect(() => {
    void fetchOverview()
    void fetchCharts(daysRef.current)
  }, [fetchOverview, fetchCharts])

  const setDays = useCallback(
    (nextDays: StatsRangeDays) => {
      if (nextDays === daysRef.current) return
      daysRef.current = nextDays
      setDaysState(nextDays)
      void fetchCharts(nextDays)
    },
    [fetchCharts],
  )

  const retryOverview = useCallback(() => {
    void fetchOverview()
  }, [fetchOverview])

  const retryCharts = useCallback(() => {
    void fetchCharts(daysRef.current)
  }, [fetchCharts])

  const retry = useCallback(() => {
    void fetchOverview()
    void fetchCharts(daysRef.current)
  }, [fetchOverview, fetchCharts])

  const refresh = useCallback(async () => {
    if (refreshingRef.current) return
    refreshingRef.current = true
    setRefreshing(true)
    try {
      await Promise.all([
        fetchOverview({ silentLoading: true }),
        fetchCharts(daysRef.current, { silentLoading: true }),
      ])
    } finally {
      refreshingRef.current = false
      if (mountedRef.current) {
        setRefreshing(false)
      }
    }
  }, [fetchOverview, fetchCharts])

  return {
    days,
    overview,
    timeline,
    forgettingCurve,
    overviewLoading,
    chartsLoading,
    overviewError,
    chartsError,
    isPremiumRequired,
    refreshing,
    setDays,
    retryOverview,
    retryCharts,
    retry,
    refresh,
  }
}
