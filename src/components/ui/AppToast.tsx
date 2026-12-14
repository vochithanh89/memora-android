import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useToastStore, type ToastVariant } from '@/stores/toast.store'
import { useThemeColors } from '@/theme'

const VARIANT_CLASSES: Record<ToastVariant, { border: string; text: string }> = {
  success: { border: 'border-success/40', text: 'text-success' },
  error: { border: 'border-destructive/40', text: 'text-destructive' },
  warning: { border: 'border-warning/40', text: 'text-warning' },
  info: { border: 'border-primary/40', text: 'text-primary' },
}

export function ToastHost() {
  const insets = useSafeAreaInsets()
  const colors = useThemeColors()
  const current = useToastStore((s) => s.current)
  const dismiss = useToastStore((s) => s.dismiss)

  if (!current) {
    return null
  }

  const style = VARIANT_CLASSES[current.variant]
  const iconColor =
    current.variant === 'success'
      ? colors.success
      : current.variant === 'error'
        ? colors.destructive
        : current.variant === 'warning'
          ? colors.warning
          : colors.primary

  const Icon =
    current.variant === 'success'
      ? CheckCircle2
      : current.variant === 'error'
        ? AlertCircle
        : current.variant === 'warning'
          ? AlertTriangle
          : Info

  return (
    <View
      pointerEvents="box-none"
      style={{ top: insets.top + 8 }}
      className="absolute left-4 right-4 z-50"
    >
      <View
        testID="app-toast"
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className={`flex-row items-center gap-3 rounded-2xl border bg-surface px-4 py-3 shadow-sm ${style.border}`}
      >
        <Icon size={18} color={iconColor} strokeWidth={2} />
        <Text
          testID="app-toast-message"
          className={`flex-1 text-sm font-medium ${style.text}`}
        >
          {current.message}
        </Text>
        <Pressable
          testID="app-toast-dismiss"
          accessibilityRole="button"
          accessibilityLabel="Đóng thông báo"
          hitSlop={12}
          onPress={dismiss}
          className="min-h-[32px] min-w-[32px] items-center justify-center rounded-full"
        >
          <X size={16} color={colors.muted} strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  )
}
