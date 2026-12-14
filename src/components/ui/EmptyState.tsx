import { Inbox } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { useThemeColors } from '@/theme'
import { Button } from './Button'

export type EmptyStateProps = {
  title: string
  description: string
  icon?: ReactNode
  actionLabel?: string
  onActionPress?: () => void
  testID?: string
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onActionPress,
  testID,
}: EmptyStateProps) {
  const colors = useThemeColors()

  return (
    <View
      testID={testID}
      className="items-center gap-3 rounded-2xl border border-dashed border-border bg-surface p-6"
    >
      <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-soft">
        {icon ?? <Inbox size={24} color={colors.primary} strokeWidth={2} />}
      </View>
      <Text className="text-center text-base font-semibold text-foreground">{title}</Text>
      <Text className="text-center text-xs leading-5 text-muted">{description}</Text>
      {actionLabel && onActionPress ? (
        <Button title={actionLabel} size="sm" onPress={onActionPress} />
      ) : null}
    </View>
  )
}
