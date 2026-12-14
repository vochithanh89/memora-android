import { AlertCircle } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { useThemeColors } from '@/theme'
import { Button } from './Button'

export type ErrorStateProps = {
  title: string
  message: string
  onRetry?: () => void
  retryLabel?: string
  testID?: string
  retryTestID?: string
}

export function ErrorState({
  title,
  message,
  onRetry,
  retryLabel = 'Thử lại',
  testID,
  retryTestID,
}: ErrorStateProps) {
  const colors = useThemeColors()

  return (
    <View
      testID={testID}
      className="items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6"
    >
      <View className="h-12 w-12 items-center justify-center rounded-full bg-destructive/15">
        <AlertCircle size={24} color={colors.destructive} strokeWidth={2} />
      </View>
      <Text className="text-center text-base font-semibold text-destructive">{title}</Text>
      <Text className="text-center text-sm leading-5 text-muted">{message}</Text>
      {onRetry ? (
        <Button
          testID={retryTestID}
          title={retryLabel}
          size="sm"
          onPress={onRetry}
        />
      ) : null}
    </View>
  )
}
