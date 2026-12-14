import { act, renderHook, waitFor } from '@testing-library/react-native'
import { ApiError } from '@/api/errors'
import {
  type LearningAnalyticsApi,
  useLearningAnalytics,
} from '@/features/analytics/useLearningAnalytics'
import type {
  ForgettingCurveResponse,
  OverviewStats,
  StatsRangeDays,
  TimelineResponse,
} from '@/types/stats'

function makeOverview(overrides: Partial<OverviewStats> = {}): OverviewStats {
  return {
    deckCount: 3,
    totalCards: 60,
    learned: 25,
    mastered: 15,
    new: 35,
    due: 5,
    totalReviews: 120,
    reviewsToday: 12,
    accuracy: 0.85,
    streakDays: 6,
    ...overrides,
  }
}

function makeTimeline(days: StatsRangeDays): TimelineResponse {
  return {
    days: [
      {
        date: `2026-12-12-${days}`,
        reviews: days,
        recalled: Math.max(0, days - 2),
        newCards: 2,
      },
    ],
  }
}

function makeCurve(reviewsBase = 10): ForgettingCurveResponse {
  return {
    buckets: [
      { label: 'Trong ngày', fromDays: 0, toDays: 1, reviews: reviewsBase, recallRate: 0.9 },
      { label: 'Trên 1 tháng', fromDays: 31, toDays: null, reviews: 0, recallRate: null },
    ],
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useLearningAnalytics', () => {
  it('1 & 2. Initializes with 30 days default and calls all three APIs', async () => {
    const api: LearningAnalyticsApi = {
      getOverview: jest.fn().mockResolvedValue(makeOverview()),
      getTimeline: jest.fn().mockResolvedValue(makeTimeline(30)),
      getForgettingCurve: jest.fn().mockResolvedValue(makeCurve()),
    }

    const { result } = await renderHook(() => useLearningAnalytics(30, api))

    expect(result.current.days).toBe(30)
    await waitFor(() => {
      expect(result.current.overviewLoading).toBe(false)
      expect(result.current.chartsLoading).toBe(false)
    })

    expect(api.getOverview).toHaveBeenCalledTimes(1)
    expect(api.getTimeline).toHaveBeenCalledWith(30)
    expect(api.getForgettingCurve).toHaveBeenCalledWith(30)
    expect(result.current.overview?.deckCount).toBe(3)
    expect(result.current.timeline).toEqual(makeTimeline(30).days)
    expect(result.current.forgettingCurve).toEqual(makeCurve().buckets)
  })

  it('3. Runs timeline and forgetting-curve requests in parallel', async () => {
    const tDef = deferred<TimelineResponse>()
    const cDef = deferred<ForgettingCurveResponse>()
    const api: LearningAnalyticsApi = {
      getOverview: jest.fn().mockResolvedValue(makeOverview()),
      getTimeline: jest.fn().mockReturnValue(tDef.promise),
      getForgettingCurve: jest.fn().mockReturnValue(cDef.promise),
    }

    await renderHook(() => useLearningAnalytics(30, api))

    await waitFor(() => {
      expect(api.getTimeline).toHaveBeenCalledWith(30)
      expect(api.getForgettingCurve).toHaveBeenCalledWith(30)
    })

    await act(async () => {
      tDef.resolve(makeTimeline(30))
      cDef.resolve(makeCurve())
    })
  })

  it('4. Changing days (7/30/90) refetches charts only, without refetching overview', async () => {
    const api: LearningAnalyticsApi = {
      getOverview: jest.fn().mockResolvedValue(makeOverview()),
      getTimeline: jest.fn((d: StatsRangeDays) => Promise.resolve(makeTimeline(d))),
      getForgettingCurve: jest.fn((d: StatsRangeDays) => Promise.resolve(makeCurve(d))),
    }

    const { result } = await renderHook(() => useLearningAnalytics(30, api))
    await waitFor(() => expect(result.current.chartsLoading).toBe(false))

    await act(async () => {
      result.current.setDays(7)
    })
    await waitFor(() => expect(result.current.chartsLoading).toBe(false))

    expect(result.current.days).toBe(7)
    expect(result.current.timeline?.[0]?.reviews).toBe(7)

    await act(async () => {
      result.current.setDays(90)
    })
    await waitFor(() => expect(result.current.chartsLoading).toBe(false))

    expect(result.current.days).toBe(90)
    expect(result.current.timeline?.[0]?.reviews).toBe(90)
    expect(api.getOverview).toHaveBeenCalledTimes(1)
    expect(api.getTimeline).toHaveBeenCalledTimes(3)
    expect(api.getForgettingCurve).toHaveBeenCalledTimes(3)
  })

  it('5. Prevents race condition when switching 30 -> 7 -> 90 rapidly', async () => {
    const t30 = deferred<TimelineResponse>()
    const c30 = deferred<ForgettingCurveResponse>()
    const t7 = deferred<TimelineResponse>()
    const c7 = deferred<ForgettingCurveResponse>()
    const t90 = deferred<TimelineResponse>()
    const c90 = deferred<ForgettingCurveResponse>()

    const api: LearningAnalyticsApi = {
      getOverview: jest.fn().mockResolvedValue(makeOverview()),
      getTimeline: jest.fn((d: StatsRangeDays) => {
        if (d === 30) return t30.promise
        if (d === 7) return t7.promise
        return t90.promise
      }),
      getForgettingCurve: jest.fn((d: StatsRangeDays) => {
        if (d === 30) return c30.promise
        if (d === 7) return c7.promise
        return c90.promise
      }),
    }

    const { result } = await renderHook(() => useLearningAnalytics(30, api))

    await act(async () => {
      result.current.setDays(7)
      result.current.setDays(90)
    })

    // Resolve newest (90) first, then stale ones (7 and 30) later
    await act(async () => {
      t90.resolve(makeTimeline(90))
      c90.resolve(makeCurve(90))
    })
    await waitFor(() => expect(result.current.chartsLoading).toBe(false))
    expect(result.current.timeline?.[0]?.reviews).toBe(90)

    await act(async () => {
      t7.resolve(makeTimeline(7))
      c7.resolve(makeCurve(7))
      t30.resolve(makeTimeline(30))
      c30.resolve(makeCurve(30))
    })

    // Must still show 90, never overwritten by stale 7 or 30
    expect(result.current.days).toBe(90)
    expect(result.current.timeline?.[0]?.reviews).toBe(90)
    expect(result.current.forgettingCurve?.[0]?.reviews).toBe(90)
  })

  it('6. Keeps overview when charts return 402 premium_required and does not auto-retry', async () => {
    const premiumErr = new ApiError({
      status: 402,
      code: 'premium_required',
      message: 'This feature requires Memora Premium',
    })
    const api: LearningAnalyticsApi = {
      getOverview: jest.fn().mockResolvedValue(makeOverview({ streakDays: 9 })),
      getTimeline: jest.fn().mockRejectedValue(premiumErr),
      getForgettingCurve: jest.fn().mockRejectedValue(premiumErr),
    }

    const { result } = await renderHook(() => useLearningAnalytics(30, api))

    await waitFor(() => {
      expect(result.current.overviewLoading).toBe(false)
      expect(result.current.chartsLoading).toBe(false)
    })

    expect(result.current.overview?.streakDays).toBe(9)
    expect(result.current.overviewError).toBeNull()
    expect(result.current.isPremiumRequired).toBe(true)
    expect(result.current.chartsError).toBeNull()
    expect(api.getTimeline).toHaveBeenCalledTimes(1)
  })

  it('7. Preserves 401 error without implementing custom auth flow', async () => {
    const err401 = new ApiError({
      status: 401,
      code: 'unauthorized',
      message: 'Phiên đăng nhập đã hết hạn.',
    })
    const api: LearningAnalyticsApi = {
      getOverview: jest.fn().mockRejectedValue(err401),
      getTimeline: jest.fn().mockRejectedValue(err401),
      getForgettingCurve: jest.fn().mockRejectedValue(err401),
    }

    const { result } = await renderHook(() => useLearningAnalytics(30, api))

    await waitFor(() => {
      expect(result.current.overviewLoading).toBe(false)
      expect(result.current.chartsLoading).toBe(false)
    })

    expect(result.current.isPremiumRequired).toBe(false)
    expect(result.current.overviewError).toBeTruthy()
    expect(result.current.chartsError).toBeTruthy()
  })

  it('8 & 9. Offline/network error supports Retry and preserves existing overview/charts data', async () => {
    const netErr = new ApiError({
      status: 0,
      code: 'network_error',
      message: 'Network error',
      isNetworkError: true,
    })

    const api: LearningAnalyticsApi = {
      getOverview: jest
        .fn()
        .mockResolvedValueOnce(makeOverview({ deckCount: 4 }))
        .mockRejectedValueOnce(netErr),
      getTimeline: jest
        .fn()
        .mockRejectedValueOnce(netErr)
        .mockResolvedValueOnce(makeTimeline(30)),
      getForgettingCurve: jest
        .fn()
        .mockRejectedValueOnce(netErr)
        .mockResolvedValueOnce(makeCurve(15)),
    }

    const { result } = await renderHook(() => useLearningAnalytics(30, api))

    await waitFor(() => {
      expect(result.current.overviewLoading).toBe(false)
      expect(result.current.chartsLoading).toBe(false)
    })

    expect(result.current.overview?.deckCount).toBe(4)
    expect(result.current.chartsError).toBeTruthy()
    expect(result.current.isPremiumRequired).toBe(false)

    // Retry charts succeeds
    await act(async () => {
      result.current.retryCharts()
    })
    await waitFor(() => expect(result.current.chartsLoading).toBe(false))

    expect(result.current.chartsError).toBeNull()
    expect(result.current.timeline).toEqual(makeTimeline(30).days)
    expect(result.current.forgettingCurve?.[0]?.reviews).toBe(15)

    // Refresh fails on overview -> previous overview data is preserved
    await act(async () => {
      await result.current.refresh()
    })
    expect(result.current.overview?.deckCount).toBe(4)
    expect(result.current.overviewError).toBeTruthy()
  })

  it('10. Does not update state after unmount', async () => {
    const oDef = deferred<OverviewStats>()
    const tDef = deferred<TimelineResponse>()
    const cDef = deferred<ForgettingCurveResponse>()

    const api: LearningAnalyticsApi = {
      getOverview: jest.fn().mockReturnValue(oDef.promise),
      getTimeline: jest.fn().mockReturnValue(tDef.promise),
      getForgettingCurve: jest.fn().mockReturnValue(cDef.promise),
    }

    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = await renderHook(() => useLearningAnalytics(30, api))

    await unmount()

    await act(async () => {
      oDef.resolve(makeOverview())
      tDef.resolve(makeTimeline(30))
      cDef.resolve(makeCurve())
    })

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    consoleErrorSpy.mockRestore()
  })

  it('11. Refresh reloads overview and charts without duplicate concurrent calls', async () => {
    const oDef = deferred<OverviewStats>()
    const tDef = deferred<TimelineResponse>()
    const cDef = deferred<ForgettingCurveResponse>()

    const api: LearningAnalyticsApi = {
      getOverview: jest
        .fn()
        .mockResolvedValueOnce(makeOverview({ totalReviews: 10 }))
        .mockReturnValueOnce(oDef.promise),
      getTimeline: jest
        .fn()
        .mockResolvedValueOnce(makeTimeline(30))
        .mockReturnValueOnce(tDef.promise),
      getForgettingCurve: jest
        .fn()
        .mockResolvedValueOnce(makeCurve(10))
        .mockReturnValueOnce(cDef.promise),
    }

    const { result } = await renderHook(() => useLearningAnalytics(30, api))
    await waitFor(() => expect(result.current.chartsLoading).toBe(false))

    let refreshPromise1!: Promise<void>
    let refreshPromise2!: Promise<void>
    await act(async () => {
      refreshPromise1 = result.current.refresh()
      refreshPromise2 = result.current.refresh()
    })

    expect(result.current.refreshing).toBe(true)
    expect(api.getOverview).toHaveBeenCalledTimes(2)
    expect(api.getTimeline).toHaveBeenCalledTimes(2)
    expect(api.getForgettingCurve).toHaveBeenCalledTimes(2)

    await act(async () => {
      oDef.resolve(makeOverview({ totalReviews: 99 }))
      tDef.resolve(makeTimeline(30))
      cDef.resolve(makeCurve(99))
      await Promise.all([refreshPromise1, refreshPromise2])
    })

    expect(result.current.refreshing).toBe(false)
    expect(result.current.overview?.totalReviews).toBe(99)
    expect(result.current.forgettingCurve?.[0]?.reviews).toBe(99)
  })
})
