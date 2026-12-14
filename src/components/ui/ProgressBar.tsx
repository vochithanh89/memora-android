import { View } from 'react-native'

export type ProgressSegment = {
  value: number
  colorClass: string
}

export type ProgressBarProps = {
  segments: ProgressSegment[]
  total: number
  heightClass?: string
  testID?: string
}

export function ProgressBar({
  segments,
  total,
  heightClass = 'h-2.5',
  testID,
}: ProgressBarProps) {
  const safeTotal = Math.max(1, total)

  return (
    <View
      testID={testID}
      className={`flex-row overflow-hidden rounded-full bg-border ${heightClass}`}
    >
      {segments.map((segment, index) => {
        const pct = Math.max(0, Math.min(100, Math.round((segment.value / safeTotal) * 100)))
        if (pct === 0) return null
        return (
          <View
            key={index}
            style={{ width: `${pct}%` }}
            className={`h-full ${segment.colorClass}`}
          />
        )
      })}
    </View>
  )
}
