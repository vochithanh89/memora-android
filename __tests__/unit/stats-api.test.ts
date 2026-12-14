import type { ApiClient } from '@/api/client'
import { ApiError } from '@/api/errors'
import { createStatsApi } from '@/api/stats.api'
import type {
  ForgettingCurveResponse,
  OverviewStats,
  StatsRangeDays,
  TimelineResponse,
} from '@/types/stats'

function createMockClient(getImpl: jest.Mock): ApiClient {
  return {
    get: getImpl,
  } as unknown as ApiClient
}

describe('statsApi', () => {
  it('calls GET /v1/stats/timeline with days=7, 30, 90', async () => {
    const sampleTimeline: TimelineResponse = {
      days: [
        { date: '2026-12-11', reviews: 12, recalled: 10, newCards: 3 },
        { date: '2026-12-12', reviews: 0, recalled: 0, newCards: 0 },
      ],
    }
    const getMock = jest.fn().mockResolvedValue(sampleTimeline)
    const api = createStatsApi(createMockClient(getMock))

    const ranges: StatsRangeDays[] = [7, 30, 90]
    for (const days of ranges) {
      const result = await api.getTimeline(days)
      expect(getMock).toHaveBeenCalledWith(`/v1/stats/timeline?days=${days}`)
      expect(result).toEqual(sampleTimeline)
    }

    expect(getMock).toHaveBeenCalledTimes(3)
  })

  it('calls GET /v1/stats/forgetting-curve with days=7, 30, 90 and preserves null/zero fields', async () => {
    const sampleCurve: ForgettingCurveResponse = {
      buckets: [
        { label: 'Trong ngày', fromDays: 0, toDays: 1, reviews: 5, recallRate: 0.8 },
        { label: '1 ngày', fromDays: 1, toDays: 2, reviews: 2, recallRate: 0 },
        { label: '2–3 ngày', fromDays: 2, toDays: 4, reviews: 0, recallRate: null },
        { label: 'Trên 1 tháng', fromDays: 31, toDays: null, reviews: 0, recallRate: null },
      ],
    }
    const getMock = jest.fn().mockResolvedValue(sampleCurve)
    const api = createStatsApi(createMockClient(getMock))

    const ranges: StatsRangeDays[] = [7, 30, 90]
    for (const days of ranges) {
      const result = await api.getForgettingCurve(days)
      expect(getMock).toHaveBeenCalledWith(`/v1/stats/forgetting-curve?days=${days}`)
      expect(result).toEqual(sampleCurve)
      expect(result.buckets[1]?.recallRate).toBe(0)
      expect(result.buckets[2]?.recallRate).toBeNull()
      expect(result.buckets[3]?.toDays).toBeNull()
      expect(result.buckets[3]?.recallRate).toBeNull()
    }

    expect(getMock).toHaveBeenCalledTimes(3)
  })

  it('calls GET /v1/stats/overview and preserves OverviewStats structure', async () => {
    const sampleOverview: OverviewStats = {
      deckCount: 3,
      totalCards: 45,
      learned: 20,
      mastered: 12,
      new: 25,
      due: 4,
      totalReviews: 80,
      reviewsToday: 10,
      accuracy: null,
      streakDays: 5,
    }
    const getMock = jest.fn().mockResolvedValue(sampleOverview)
    const api = createStatsApi(createMockClient(getMock))

    const result = await api.getOverview()
    expect(getMock).toHaveBeenCalledWith('/v1/stats/overview')
    expect(result).toEqual(sampleOverview)
    expect(result.accuracy).toBeNull()
  })

  it('preserves 402 premium_required ApiError without swallowing it', async () => {
    const premiumErr = new ApiError({
      status: 402,
      code: 'premium_required',
      message: 'This feature requires Memora Premium',
    })
    const getMock = jest.fn().mockRejectedValue(premiumErr)
    const api = createStatsApi(createMockClient(getMock))

    await expect(api.getTimeline(30)).rejects.toMatchObject({
      name: 'ApiError',
      status: 402,
      code: 'premium_required',
      message: 'This feature requires Memora Premium',
    })

    await expect(api.getForgettingCurve(30)).rejects.toMatchObject({
      name: 'ApiError',
      status: 402,
      code: 'premium_required',
      message: 'This feature requires Memora Premium',
    })
  })

  it('propagates 401 unauthorized and network errors without returning fake success', async () => {
    const unauthorizedErr = new ApiError({
      status: 401,
      code: 'unauthorized',
      message: 'Unauthorized',
    })
    const networkErr = new ApiError({
      status: 0,
      code: 'network_error',
      message: 'Network request failed',
      isNetworkError: true,
    })

    const getMock = jest
      .fn()
      .mockRejectedValueOnce(unauthorizedErr)
      .mockRejectedValueOnce(networkErr)
      .mockRejectedValueOnce(unauthorizedErr)
      .mockRejectedValueOnce(networkErr)

    const api = createStatsApi(createMockClient(getMock))

    await expect(api.getTimeline(7)).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    })
    await expect(api.getTimeline(90)).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
      isNetworkError: true,
    })
    await expect(api.getForgettingCurve(7)).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    })
    await expect(api.getForgettingCurve(90)).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
      isNetworkError: true,
    })
  })
})
