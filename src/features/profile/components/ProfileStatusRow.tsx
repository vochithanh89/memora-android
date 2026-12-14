import { Text, View } from 'react-native'

export function ProfileStatusRow({
  label,
  value,
  testID,
}: {
  label: string
  value: string
  testID?: string
}) {
  return (
    <View className="flex-row items-start justify-between gap-4">
      <Text className="text-sm text-muted">{label}</Text>
      <Text testID={testID} className="shrink text-right text-sm font-medium text-foreground">
        {value}
      </Text>
    </View>
  )
}
