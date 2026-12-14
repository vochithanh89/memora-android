import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { SHADOWS } from '@/theme'

export type CardProps = {
  children: ReactNode
  variant?: 'outlined' | 'elevated' | 'soft'
  onPress?: () => void
  className?: string
  testID?: string
  accessibilityLabel?: string
}

const VARIANT_CLASSES: Record<'outlined' | 'elevated' | 'soft', string> = {
  outlined: 'border border-border bg-surface',
  elevated: 'border border-border/60 bg-surface',
  soft: 'bg-primary-soft',
}

export function Card({
  children,
  variant = 'outlined',
  onPress,
  className = '',
  testID,
  accessibilityLabel,
}: CardProps) {
  const shadowStyle = variant === 'elevated' ? SHADOWS.sm : SHADOWS.none
  const baseClass = `rounded-2xl p-4 ${VARIANT_CLASSES[variant]} ${className}`

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={shadowStyle}
        className={`active:opacity-85 ${baseClass}`}
      >
        {children}
      </Pressable>
    )
  }

  return (
    <View testID={testID} style={shadowStyle} className={baseClass}>
      {children}
    </View>
  )
}
