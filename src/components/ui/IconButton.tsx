import type { ReactNode } from 'react'
import { Pressable } from 'react-native'

export type IconButtonProps = {
  icon: ReactNode
  accessibilityLabel: string
  onPress?: () => void
  variant?: 'surface' | 'soft' | 'ghost'
  disabled?: boolean
  className?: string
  testID?: string
}

const VARIANT_CLASSES: Record<'surface' | 'soft' | 'ghost', string> = {
  surface: 'border border-border bg-surface',
  soft: 'bg-primary-soft',
  ghost: 'bg-transparent',
}

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'surface',
  disabled = false,
  className = '',
  testID,
}: IconButtonProps) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      className={`h-12 w-12 items-center justify-center rounded-xl active:opacity-80 disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {icon}
    </Pressable>
  )
}
