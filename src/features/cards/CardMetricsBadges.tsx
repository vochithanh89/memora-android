import { Text, View } from 'react-native'
import { Badge } from '@/components/ui'

export function DifficultyBadge({
  difficulty,
  wordLevel,
}: {
  difficulty: number | null
  wordLevel: string | null
}) {
  if (difficulty === null && !wordLevel) return null

  const difficultyMeta =
    difficulty === null
      ? null
      : difficulty <= 3
        ? { label: `Dễ (${difficulty}/10)`, variant: 'success' as const }
        : difficulty <= 6
          ? { label: `Vừa (${difficulty}/10)`, variant: 'warning' as const }
          : { label: `Khó (${difficulty}/10)`, variant: 'destructive' as const }

  return (
    <View className="flex-row flex-wrap items-center gap-1.5">
      {difficultyMeta ? (
        <Badge label={difficultyMeta.label} variant={difficultyMeta.variant} />
      ) : null}
      {wordLevel ? <Badge label={wordLevel} variant="primary" /> : null}
    </View>
  )
}

export function RecallMeter({
  recallProbability,
  compact = false,
  testID,
}: {
  recallProbability: number | null
  compact?: boolean
  testID?: string
}) {
  if (recallProbability === null || !Number.isFinite(recallProbability)) return null

  const clamped = Math.max(0, Math.min(1, recallProbability))
  const percent = Math.round(clamped * 100)
  const barColor =
    percent >= 75 ? 'bg-success' : percent >= 45 ? 'bg-warning' : 'bg-destructive'
  const textColor =
    percent >= 75 ? 'text-success' : percent >= 45 ? 'text-warning' : 'text-destructive'

  if (compact) {
    return (
      <View
        testID={testID}
        accessibilityLabel={`Khả năng nhớ ${percent}%`}
        className="flex-row items-center gap-1.5"
      >
        <View className="h-1.5 w-10 overflow-hidden rounded-full bg-border">
          <View className={`h-full rounded-full ${barColor}`} style={{ width: `${percent}%` }} />
        </View>
        <Text className={`text-xs font-semibold ${textColor}`}>{percent}%</Text>
      </View>
    )
  }

  return (
    <View testID={testID} className="gap-1">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-xs text-muted">Khả năng nhớ</Text>
        <Text className={`text-xs font-semibold ${textColor}`}>{percent}%</Text>
      </View>
      <View className="h-1.5 w-full overflow-hidden rounded-full bg-border">
        <View className={`h-full rounded-full ${barColor}`} style={{ width: `${percent}%` }} />
      </View>
    </View>
  )
}
