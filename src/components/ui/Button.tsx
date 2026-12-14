import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useThemeColors } from '@/theme'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'
export type ButtonSize = 'sm' | 'md' | 'lg'

export type ButtonProps = {
  title: string
  onPress?: () => void
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  disabled?: boolean
  leftIcon?: ReactNode
  className?: string
  testID?: string
  accessibilityLabel?: string
}

const CONTAINER_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  secondary: 'bg-primary-soft',
  outline: 'border border-border bg-surface',
  ghost: 'bg-transparent',
  destructive: 'bg-destructive',
}

const TEXT_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'text-primary-foreground',
  secondary: 'text-primary',
  outline: 'text-foreground',
  ghost: 'text-primary',
  destructive: 'text-primary-foreground',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 py-2 rounded-lg',
  md: 'min-h-[48px] px-4 py-3 rounded-xl',
  lg: 'min-h-[52px] px-5 py-3.5 rounded-xl',
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  className = '',
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const colors = useThemeColors()
  const isDisabled = disabled || loading
  const spinnerColor =
    variant === 'primary' || variant === 'destructive'
      ? colors.primaryForeground
      : colors.primary

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className={`flex-row items-center justify-center gap-2 active:opacity-80 disabled:opacity-50 ${CONTAINER_VARIANTS[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor} />
      ) : (
        <>
          {leftIcon ? <View>{leftIcon}</View> : null}
          <Text
            className={`px-1 text-center text-[15px] font-semibold leading-5 ${TEXT_VARIANTS[variant]}`}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  )
}
