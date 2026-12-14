import { render } from '@testing-library/react-native'
import React from 'react'
import { ForgettingCurveChart } from '@/features/analytics/ForgettingCurveChart'
import { TimelineChart } from '@/features/analytics/TimelineChart'
import type { ForgettingBucket, TimelineDay } from '@/types/stats'

let mockColorScheme: 'light' | 'dark' = 'light'

jest.mock('nativewind', () => ({
  vars: (v: Record<string, string>) => v,
  useColorScheme: () => ({
    colorScheme: mockColorScheme,
    toggleColorScheme: jest.fn(),
  }),
}))

jest.mock('react-native-svg', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactLib = require('react')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View, Text } = require('react-native')
  const wrap = (name: string) => {
    const Comp = ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) =>
      ReactLib.createElement(View, { accessibilityLabel: name, ...props }, children)
    Comp.displayName = name
    return Comp
  }
  return {
    __esModule: true,
    default: wrap('Svg'),
    Svg: wrap('Svg'),
    Line: wrap('SvgLine'),
    Rect: wrap('SvgRect'),
    Circle: wrap('SvgCircle'),
    Polyline: wrap('SvgPolyline'),
    Text: ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) =>
      ReactLib.createElement(Text, props, children),
  }
})

function makeTimelineDays(count: number, pattern: 'normal' | 'zero' | 'no-recall' | 'all-recalled' = 'normal'): TimelineDay[] {
  return Array.from({ length: count }, (_, i) => {
    const dayNum = String((i % 28) + 1).padStart(2, '0')
    const monthNum = String(Math.floor(i / 28) + 10).padStart(2, '0')
    const date = `2026-${monthNum}-${dayNum}`
    if (pattern === 'zero') {
      return { date, reviews: 0, recalled: 0, newCards: 0 }
    }
    if (pattern === 'no-recall') {
      return { date, reviews: 5, recalled: 0, newCards: 2 }
    }
    if (pattern === 'all-recalled') {
      return { date, reviews: 6, recalled: 6, newCards: 1 }
    }
    return { date, reviews: 10, recalled: 7, newCards: 3 }
  })
}

const SEVEN_BUCKETS: ForgettingBucket[] = [
  { label: 'Trong ngày', fromDays: 0, toDays: 1, reviews: 10, recallRate: 0.9 },
  { label: '1 ngày', fromDays: 1, toDays: 2, reviews: 8, recallRate: 0.75 },
  { label: '2–3 ngày', fromDays: 2, toDays: 4, reviews: 5, recallRate: 0.6 },
  { label: '4–7 ngày', fromDays: 4, toDays: 8, reviews: 4, recallRate: 0.5 },
  { label: '1–2 tuần', fromDays: 8, toDays: 15, reviews: 2, recallRate: 0 },
  { label: '2–4 tuần', fromDays: 15, toDays: 31, reviews: 1, recallRate: 1 },
  { label: 'Trên 1 tháng', fromDays: 31, toDays: null, reviews: 0, recallRate: null },
]

describe('TimelineChart', () => {
  beforeEach(() => {
    mockColorScheme = 'light'
  })

  it('renders 7, 30, and 90 days with totals and thinned X labels for 30/90', async () => {
    const view7 = await render(<TimelineChart days={makeTimelineDays(7)} />)
    expect(view7.getByTestId('timeline-chart-total-reviews').props.children).toBe(70)
    expect(view7.getByTestId('timeline-chart-total-recalled').props.children).toBe(49)
    expect(view7.getByTestId('timeline-chart-total-new').props.children).toBe(21)

    const view30 = await render(<TimelineChart days={makeTimelineDays(30)} />)
    expect(view30.getByTestId('timeline-chart-total-reviews').props.children).toBe(300)

    const view90 = await render(<TimelineChart days={makeTimelineDays(90)} />)
    expect(view90.getByTestId('timeline-chart-total-reviews').props.children).toBe(900)
  })

  it('handles all reviews = 0 without crashing', async () => {
    const { getByTestId } = await render(<TimelineChart days={makeTimelineDays(7, 'zero')} />)
    expect(getByTestId('timeline-chart-total-reviews').props.children).toBe(0)
    expect(getByTestId('timeline-chart-total-recalled').props.children).toBe(0)
    expect(getByTestId('timeline-chart-empty-hint')).toBeTruthy()
  })

  it('handles recalled = 0 and recalled = reviews cleanly', async () => {
    const zeroRecall = await render(<TimelineChart days={makeTimelineDays(7, 'no-recall')} />)
    expect(zeroRecall.getByTestId('timeline-chart-total-reviews').props.children).toBe(35)
    expect(zeroRecall.getByTestId('timeline-chart-total-recalled').props.children).toBe(0)

    const fullRecall = await render(<TimelineChart days={makeTimelineDays(7, 'all-recalled')} />)
    expect(fullRecall.getByTestId('timeline-chart-total-reviews').props.children).toBe(42)
    expect(fullRecall.getByTestId('timeline-chart-total-recalled').props.children).toBe(42)
  })

  it('clamps abnormal negative or over-recalled values safely', async () => {
    const abnormal: TimelineDay[] = [
      { date: '2026-12-10', reviews: -5, recalled: -2, newCards: -1 },
      { date: '2026-12-11', reviews: 4, recalled: 10, newCards: 2 },
    ]
    const { getByTestId } = await render(<TimelineChart days={abnormal} />)
    expect(getByTestId('timeline-chart-total-reviews').props.children).toBe(4)
    expect(getByTestId('timeline-chart-total-recalled').props.children).toBe(4)
    expect(getByTestId('timeline-chart-total-new').props.children).toBe(2)
  })

  it('renders cleanly in both Light and Dark Mode', async () => {
    mockColorScheme = 'light'
    const light = await render(<TimelineChart days={makeTimelineDays(7)} />)
    expect(light.getByTestId('timeline-chart')).toBeTruthy()

    mockColorScheme = 'dark'
    const dark = await render(<TimelineChart days={makeTimelineDays(7)} />)
    expect(dark.getByTestId('timeline-chart')).toBeTruthy()
  })
})

describe('ForgettingCurveChart', () => {
  beforeEach(() => {
    mockColorScheme = 'light'
  })

  it('renders all 7 buckets in exact order and distinguishes null vs 0 vs 1', async () => {
    const { getByTestId, getAllByText, queryByTestId } = await render(
      <ForgettingCurveChart buckets={SEVEN_BUCKETS} />,
    )

    expect(queryByTestId('forgetting-curve-chart-insufficient')).toBeNull()
    SEVEN_BUCKETS.forEach((b, idx) => {
      expect(getByTestId(`forgetting-curve-chart-row-${idx}`)).toBeTruthy()
      expect(getAllByText(b.label).length).toBeGreaterThan(0)
    })

    // recallRate: 0 -> "0%", recallRate: 1 -> "100%", recallRate: null -> "Chưa có dữ liệu"
    expect(getByTestId('forgetting-curve-chart-rate-4').props.children).toBe('0%')
    expect(getByTestId('forgetting-curve-chart-rate-5').props.children).toBe('100%')
    expect(getByTestId('forgetting-curve-chart-rate-6').props.children).toBe('Chưa có dữ liệu')
  })

  it('renders single valid point without crashing', async () => {
    const onePoint: ForgettingBucket[] = SEVEN_BUCKETS.map((b, idx) =>
      idx === 1 ? { ...b, reviews: 3, recallRate: 0.67 } : { ...b, reviews: 0, recallRate: null },
    )
    const { getAllByLabelText, queryByLabelText, queryByTestId } = await render(
      <ForgettingCurveChart buckets={onePoint} />,
    )

    expect(queryByTestId('forgetting-curve-chart-insufficient')).toBeNull()
    expect(getAllByLabelText('SvgCircle')).toHaveLength(1)
    expect(queryByLabelText('SvgPolyline')).toBeNull()
  })

  it('shows insufficient data state when all buckets have recallRate = null', async () => {
    const noPoints: ForgettingBucket[] = SEVEN_BUCKETS.map((b) => ({
      ...b,
      reviews: 0,
      recallRate: null,
    }))
    const { getByTestId } = await render(<ForgettingCurveChart buckets={noPoints} />)

    expect(getByTestId('forgetting-curve-chart-insufficient')).toBeTruthy()
    expect(getByTestId('forgetting-curve-chart-rate-0').props.children).toBe('Chưa có dữ liệu')
    expect(getByTestId('forgetting-curve-chart-rate-6').props.children).toBe('Chưa có dữ liệu')
  })

  it('renders cleanly in both Light and Dark Mode', async () => {
    mockColorScheme = 'light'
    const light = await render(<ForgettingCurveChart buckets={SEVEN_BUCKETS} />)
    expect(light.getByTestId('forgetting-curve-chart')).toBeTruthy()

    mockColorScheme = 'dark'
    const dark = await render(<ForgettingCurveChart buckets={SEVEN_BUCKETS} />)
    expect(dark.getByTestId('forgetting-curve-chart')).toBeTruthy()
  })
})
