import { ActivityIndicator, Text, View } from 'react-native'
import { useThemeColors } from '@/theme'

export type LoadingStateProps = {
  variant?: 'skeleton' | 'spinner'
  message?: string
  testID?: string
}

export function LoadingState({
  variant = 'skeleton',
  message,
  testID,
}: LoadingStateProps) {
  const colors = useThemeColors()

  if (variant === 'spinner') {
    return (
      <View
        testID={testID}
        accessibilityRole="progressbar"
        accessibilityLabel={message ?? 'Đang tải dữ liệu'}
        className="items-center justify-center gap-3 py-12"
      >
        <ActivityIndicator size="large" color={colors.primary} />
        {message ? <Text className="text-sm text-muted">{message}</Text> : null}
      </View>
    )
  }

  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel="Đang tải dữ liệu"
      className="gap-4"
    >
      <View className="h-24 rounded-2xl border border-border bg-surface opacity-70" />
      <View className="flex-row gap-3">
        <View className="h-28 flex-1 rounded-2xl border border-border bg-surface opacity-70" />
        <View className="h-28 flex-1 rounded-2xl border border-border bg-surface opacity-70" />
      </View>
      <View className="flex-row gap-3">
        <View className="h-28 flex-1 rounded-2xl border border-border bg-surface opacity-70" />
        <View className="h-28 flex-1 rounded-2xl border border-border bg-surface opacity-70" />
      </View>
    </View>
  )
}
