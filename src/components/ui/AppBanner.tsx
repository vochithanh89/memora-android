import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { useThemeColors } from '@/theme'
import { Button } from './Button'

export type AppBannerVariant = 'info' | 'success' | 'warning' | 'error'

export type AppBannerProps = {
  variant: AppBannerVariant
  title?: string
  message: string
  actionLabel?: string
  onAction?: () => void
  dismissible?: boolean
  onDismiss?: () => void
  testID?: string
}

const BANNER_STYLES: Record<AppBannerVariant, { container: string; text: string }> = {
  info: {
    container: 'border-primary/30 bg-primary-soft',
    text: 'text-primary',
  },
  success: {
    container: 'border-success/30 bg-success/10',
    text: 'text-success',
  },
  warning: {
    container: 'border-warning/30 bg-warning/10',
    text: 'text-warning',
  },
  error: {
    container: 'border-destructive/30 bg-destructive/10',
    text: 'text-destructive',
  },
}

export function AppBanner({
  variant,
  title,
  message,
  actionLabel,
  onAction,
  dismissible = false,
  onDismiss,
  testID = 'app-banner',
}: AppBannerProps) {
  const colors = useThemeColors()
  const style = BANNER_STYLES[variant]

  const iconColor =
    variant === 'success'
      ? colors.success
      : variant === 'error'
        ? colors.destructive
        : variant === 'warning'
          ? colors.warning
          : colors.primary

  const Icon =
    variant === 'success'
      ? CheckCircle2
      : variant === 'error'
        ? AlertCircle
        : variant === 'warning'
          ? AlertTriangle
          : Info

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      className={`gap-2.5 rounded-xl border p-3.5 ${style.container}`}
    >
      <View className="flex-row items-start gap-2.5">
        <View className="mt-0.5">
          <Icon size={18} color={iconColor} strokeWidth={2} />
        </View>
        <View className="flex-1 gap-0.5">
          {title ? (
            <Text className={`text-sm font-bold ${style.text}`}>{title}</Text>
          ) : null}
          <Text className={`text-xs leading-5 ${style.text}`}>{message}</Text>
        </View>
        {dismissible && onDismiss ? (
          <Pressable
            testID={`${testID}-dismiss`}
            accessibilityRole="button"
            accessibilityLabel="Đóng cảnh báo"
            hitSlop={10}
            onPress={onDismiss}
            className="min-h-[32px] min-w-[32px] items-center justify-center rounded-full"
          >
            <X size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>

      {actionLabel && onAction ? (
        <View className="self-start">
          <Button
            testID={`${testID}-action`}
            title={actionLabel}
            size="sm"
            variant="outline"
            onPress={onAction}
          />
        </View>
      ) : null}
    </View>
  )
}
