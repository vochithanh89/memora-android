import { useMemo, useState } from 'react'
import { type LayoutChangeEvent, Text, View } from 'react-native'
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg'
import { Card } from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { TimelineDay } from '@/types/stats'

const CHART_HEIGHT = 180
const MARGIN = { top: 12, right: 8, bottom: 26, left: 32 }

function niceMax(value: number): number {
  if (value <= 4) return 4
  const pow = 10 ** Math.floor(Math.log10(value))
  for (const step of [1, 2, 5, 10]) {
    if (value <= step * pow) return step * pow
  }
  return 10 * pow
}

function shortDate(iso: string): string {
  const parts = iso.split('-')
  if (parts.length < 3) return iso
  const day = Number(parts[2])
  const month = Number(parts[1])
  if (!Number.isFinite(day) || !Number.isFinite(month)) return iso
  return `${day}/${month}`
}

function selectLabelIndices(count: number): Set<number> {
  if (count <= 0) return new Set()
  if (count <= 7) {
    return new Set(Array.from({ length: count }, (_, i) => i))
  }

  const targetTicks = count <= 31 ? 5 : 4
  const indices = new Set<number>([0, count - 1])
  for (let i = 1; i < targetTicks - 1; i++) {
    indices.add(Math.round((i * (count - 1)) / (targetTicks - 1)))
  }
  return indices
}

type NormalizedDay = {
  date: string
  label: string
  reviews: number
  recalled: number
  missed: number
  newCards: number
}

export type TimelineChartProps = {
  days: TimelineDay[]
  testID?: string
}

export function TimelineChart({ days, testID = 'timeline-chart' }: TimelineChartProps) {
  const colors = useThemeColors()
  const [svgWidth, setSvgWidth] = useState(320)

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width)
    if (nextWidth > 0 && nextWidth !== svgWidth) {
      setSvgWidth(nextWidth)
    }
  }

  const normalized = useMemo(() => {
    let totalReviews = 0
    let totalRecalled = 0
    let totalNewCards = 0
    let maxReviews = 0

    const items: NormalizedDay[] = days.map((d) => {
      const reviews = Math.max(0, Number.isFinite(d.reviews) ? d.reviews : 0)
      const recalled = Math.min(
        reviews,
        Math.max(0, Number.isFinite(d.recalled) ? d.recalled : 0),
      )
      const missed = Math.max(0, reviews - recalled)
      const newCards = Math.max(0, Number.isFinite(d.newCards) ? d.newCards : 0)

      totalReviews += reviews
      totalRecalled += recalled
      totalNewCards += newCards
      if (reviews > maxReviews) maxReviews = reviews

      return {
        date: d.date,
        label: shortDate(d.date),
        reviews,
        recalled,
        missed,
        newCards,
      }
    })

    return {
      items,
      totalReviews,
      totalRecalled,
      totalNewCards,
      yMax: niceMax(maxReviews),
    }
  }, [days])

  const geometry = useMemo(() => {
    const plotWidth = Math.max(80, svgWidth - MARGIN.left - MARGIN.right)
    const plotHeight = CHART_HEIGHT - MARGIN.top - MARGIN.bottom
    const count = normalized.items.length
    const slotWidth = count > 0 ? plotWidth / count : plotWidth
    const barWidth = Math.min(20, Math.max(2, slotWidth * 0.65))
    const labelIndices = selectLabelIndices(count)
    const yTicks = [0, Math.round(normalized.yMax / 2), normalized.yMax]

    const bars = normalized.items.map((item, index) => {
      const x = MARGIN.left + index * slotWidth + (slotWidth - barWidth) / 2
      const recalledHeight = (item.recalled / normalized.yMax) * plotHeight
      const missedHeight = (item.missed / normalized.yMax) * plotHeight
      const recalledY = MARGIN.top + plotHeight - recalledHeight
      const missedY = recalledY - missedHeight

      return {
        key: `${item.date}-${index}`,
        x,
        width: barWidth,
        recalledY,
        recalledHeight,
        missedY,
        missedHeight,
        label: labelIndices.has(index) ? item.label : null,
        labelX: MARGIN.left + index * slotWidth + slotWidth / 2,
      }
    })

    return { plotWidth, plotHeight, yTicks, bars }
  }, [normalized, svgWidth])

  return (
    <Card
      testID={testID}
      variant="outlined"
      className="gap-3"
      accessibilityLabel={`Biểu đồ lượt ôn theo ngày: tổng ${normalized.totalReviews} lượt ôn, ${normalized.totalRecalled} lượt nhớ`}
    >
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-base font-bold text-foreground">Lượt ôn theo ngày</Text>
        <Text className="text-xs font-medium text-muted">
          {days.length} ngày
        </Text>
      </View>

      <View className="flex-row flex-wrap gap-4">
        <View>
          <Text className="text-xs text-muted">Tổng lượt ôn</Text>
          <Text testID={`${testID}-total-reviews`} className="text-lg font-bold text-foreground">
            {normalized.totalReviews}
          </Text>
        </View>
        <View>
          <Text className="text-xs text-muted">Tổng lượt nhớ</Text>
          <Text testID={`${testID}-total-recalled`} className="text-lg font-bold text-primary">
            {normalized.totalRecalled}
          </Text>
        </View>
        <View>
          <Text className="text-xs text-muted">Thẻ mới</Text>
          <Text testID={`${testID}-total-new`} className="text-lg font-bold text-foreground">
            {normalized.totalNewCards}
          </Text>
        </View>
      </View>

      <View onLayout={handleLayout} className="w-full overflow-hidden">
        <Svg width={svgWidth} height={CHART_HEIGHT}>
          {geometry.yTicks.map((tick) => {
            const y = MARGIN.top + geometry.plotHeight - (tick / normalized.yMax) * geometry.plotHeight
            return (
              <Line
                key={`grid-${tick}`}
                x1={MARGIN.left}
                y1={y}
                x2={MARGIN.left + geometry.plotWidth}
                y2={y}
                stroke={colors.border}
                strokeWidth={1}
              />
            )
          })}

          {geometry.yTicks.map((tick) => {
            const y = MARGIN.top + geometry.plotHeight - (tick / normalized.yMax) * geometry.plotHeight
            return (
              <SvgText
                key={`ylabel-${tick}`}
                x={MARGIN.left - 6}
                y={y + 4}
                fontSize={10}
                fill={colors.muted}
                textAnchor="end"
              >
                {String(tick)}
              </SvgText>
            )
          })}

          {geometry.bars.map((bar) => (
            <ViewLikeGroup key={bar.key} bar={bar} primary={colors.primary} warning={colors.warning} />
          ))}

          {geometry.bars.map((bar) =>
            bar.label ? (
              <SvgText
                key={`xlabel-${bar.key}`}
                x={bar.labelX}
                y={CHART_HEIGHT - 6}
                fontSize={10}
                fill={colors.muted}
                textAnchor="middle"
              >
                {bar.label}
              </SvgText>
            ) : null,
          )}
        </Svg>
      </View>

      {normalized.totalReviews === 0 ? (
        <Text testID={`${testID}-empty-hint`} className="text-xs text-muted">
          Chưa có lượt ôn nào trong khoảng thời gian này.
        </Text>
      ) : null}

      <View className="flex-row items-center gap-4 pt-1">
        <View className="flex-row items-center gap-1.5">
          <View className="h-2.5 w-2.5 rounded-sm bg-primary" />
          <Text className="text-xs text-muted">Đã nhớ</Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <View className="h-2.5 w-2.5 rounded-sm bg-warning" />
          <Text className="text-xs text-muted">Chưa nhớ</Text>
        </View>
      </View>
    </Card>
  )
}

function ViewLikeGroup({
  bar,
  primary,
  warning,
}: {
  bar: {
    x: number
    width: number
    recalledY: number
    recalledHeight: number
    missedY: number
    missedHeight: number
  }
  primary: string
  warning: string
}) {
  return (
    <>
      {bar.recalledHeight > 0 ? (
        <Rect
          x={bar.x}
          y={bar.recalledY}
          width={bar.width}
          height={bar.recalledHeight}
          rx={2}
          fill={primary}
        />
      ) : null}
      {bar.missedHeight > 0 ? (
        <Rect
          x={bar.x}
          y={bar.missedY}
          width={bar.width}
          height={bar.missedHeight}
          rx={2}
          fill={warning}
        />
      ) : null}
    </>
  )
}
