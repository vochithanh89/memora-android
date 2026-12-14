import { useMemo, useState } from 'react'
import { type LayoutChangeEvent, Text, View } from 'react-native'
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg'
import { Card } from '@/components/ui'
import { useThemeColors } from '@/theme'
import type { ForgettingBucket } from '@/types/stats'

const CHART_HEIGHT = 180
const MARGIN = { top: 14, right: 14, bottom: 28, left: 36 }
const Y_TICKS = [0, 0.5, 1] as const

function formatPercent(rate: number): string {
  const clamped = Math.max(0, Math.min(1, rate))
  return `${Math.round(clamped * 100)}%`
}

export type ForgettingCurveChartProps = {
  buckets: ForgettingBucket[]
  testID?: string
}

export function ForgettingCurveChart({
  buckets,
  testID = 'forgetting-curve-chart',
}: ForgettingCurveChartProps) {
  const colors = useThemeColors()
  const [svgWidth, setSvgWidth] = useState(320)

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width)
    if (nextWidth > 0 && nextWidth !== svgWidth) {
      setSvgWidth(nextWidth)
    }
  }

  const geometry = useMemo(() => {
    const plotWidth = Math.max(80, svgWidth - MARGIN.left - MARGIN.right)
    const plotHeight = CHART_HEIGHT - MARGIN.top - MARGIN.bottom
    const count = buckets.length

    const points = buckets.map((bucket, index) => {
      const x =
        count <= 1
          ? MARGIN.left + plotWidth / 2
          : MARGIN.left + (index / (count - 1)) * plotWidth
      const hasValue =
        bucket.recallRate !== null && Number.isFinite(bucket.recallRate)
      const clampedRate = hasValue
        ? Math.max(0, Math.min(1, bucket.recallRate as number))
        : null
      const y =
        clampedRate !== null
          ? MARGIN.top + plotHeight - clampedRate * plotHeight
          : null

      return {
        index,
        label: bucket.label,
        reviews: Math.max(0, Number.isFinite(bucket.reviews) ? bucket.reviews : 0),
        recallRate: clampedRate,
        x,
        y,
      }
    })

    const validPoints = points.filter(
      (p): p is typeof p & { y: number; recallRate: number } => p.y !== null,
    )
    const polylinePoints = validPoints.map((p) => `${p.x},${p.y}`).join(' ')

    return {
      plotWidth,
      plotHeight,
      points,
      validPoints,
      polylinePoints,
    }
  }, [buckets, svgWidth])

  const hasEnoughData = geometry.validPoints.length > 0

  return (
    <Card
      testID={testID}
      variant="outlined"
      className="gap-3"
      accessibilityLabel={`Biểu đồ đường cong quên với ${buckets.length} mốc thời gian`}
    >
      <View className="gap-1">
        <Text className="text-base font-bold text-foreground">Đường cong quên</Text>
        <Text className="text-xs text-muted">
          Tỷ lệ nhớ lại theo khoảng thời gian kể từ lần ôn trước
        </Text>
      </View>

      {hasEnoughData ? (
        <View onLayout={handleLayout} className="w-full overflow-hidden">
          <Svg width={svgWidth} height={CHART_HEIGHT}>
            {Y_TICKS.map((tick) => {
              const y = MARGIN.top + geometry.plotHeight - tick * geometry.plotHeight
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

            {Y_TICKS.map((tick) => {
              const y = MARGIN.top + geometry.plotHeight - tick * geometry.plotHeight
              return (
                <SvgText
                  key={`ylabel-${tick}`}
                  x={MARGIN.left - 6}
                  y={y + 4}
                  fontSize={10}
                  fill={colors.muted}
                  textAnchor="end"
                >
                  {`${Math.round(tick * 100)}%`}
                </SvgText>
              )
            })}

            {geometry.validPoints.length >= 2 ? (
              <Polyline
                points={geometry.polylinePoints}
                fill="none"
                stroke={colors.primary}
                strokeWidth={2.5}
              />
            ) : null}

            {geometry.validPoints.map((point) => (
              <Circle
                key={`point-${point.index}`}
                cx={point.x}
                cy={point.y}
                r={4.5}
                fill={colors.primary}
                stroke={colors.surface}
                strokeWidth={2}
              />
            ))}

            {geometry.points.map((point, idx) => (
              <SvgText
                key={`xlabel-${point.index}`}
                x={point.x}
                y={CHART_HEIGHT - 8}
                fontSize={8.5}
                fill={colors.muted}
                textAnchor={
                  idx === 0
                    ? 'start'
                    : idx === geometry.points.length - 1
                      ? 'end'
                      : 'middle'
                }
              >
                {point.label}
              </SvgText>
            ))}
          </Svg>
        </View>
      ) : (
        <View
          testID={`${testID}-insufficient`}
          className="rounded-xl border border-dashed border-border bg-background px-4 py-6"
        >
          <Text className="text-center text-sm font-medium text-foreground">
            Chưa đủ dữ liệu đường cong quên
          </Text>
          <Text className="mt-1 text-center text-xs text-muted">
            Ôn tập lại các thẻ flashcard để hệ thống ghi nhận tỷ lệ nhớ theo khoảng thời gian.
          </Text>
        </View>
      )}

      {/* Bảng số liệu chi tiết */}
      <View testID={`${testID}-table`} className="gap-1.5 border-t border-border pt-3">
        {buckets.map((bucket, index) => (
          <View
            key={`${bucket.label}-${index}`}
            testID={`${testID}-row-${index}`}
            className="flex-row items-center justify-between py-1"
          >
            <Text className="flex-1 text-xs font-medium text-foreground">
              {bucket.label}
            </Text>
            <Text className="w-20 text-right text-xs text-muted">
              {bucket.reviews} lượt
            </Text>
            <Text
              testID={`${testID}-rate-${index}`}
              className={`w-28 text-right text-xs font-semibold ${
                bucket.recallRate === null ? 'text-muted' : 'text-foreground'
              }`}
            >
              {bucket.recallRate === null ? 'Chưa có dữ liệu' : formatPercent(bucket.recallRate)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  )
}
