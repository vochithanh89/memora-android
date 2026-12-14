import { Pressable, Text, View } from 'react-native'

export type SectionHeaderProps = {
  title: string
  actionLabel?: string
  onActionPress?: () => void
  actionTestID?: string
}

export function SectionHeader({
  title,
  actionLabel,
  onActionPress,
  actionTestID,
}: SectionHeaderProps) {
  return (
    <View className="flex-row items-center justify-between gap-4">
      <Text className="text-lg font-semibold leading-6 text-foreground">{title}</Text>
      {actionLabel && onActionPress ? (
        <Pressable
          testID={actionTestID}
          onPress={onActionPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          className="py-1 active:opacity-75"
        >
          <Text className="text-sm font-semibold text-primary">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}
